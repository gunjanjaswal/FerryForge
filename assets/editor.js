( function ( wp ) {
	'use strict';

	var el = wp.element.createElement;
	var useState = wp.element.useState;
	var Fragment = wp.element.Fragment;
	var __ = wp.i18n.__;
	var registerPlugin = wp.plugins.registerPlugin;
	var PluginSidebar = wp.editPost.PluginSidebar;
	var PluginSidebarMoreMenuItem = wp.editPost.PluginSidebarMoreMenuItem;

	var Button = wp.components.Button;
	var PanelBody = wp.components.PanelBody;
	var TextareaControl = wp.components.TextareaControl;
	var TextControl = wp.components.TextControl;
	var CheckboxControl = wp.components.CheckboxControl;

	var SIDEBAR_NAME = 'ferryforge-sidebar';

	// How many levels of synced patterns inside synced patterns get inlined.
	var MAX_PATTERN_DEPTH = 5;

	function notice( type, message ) {
		var dispatch = wp.data.dispatch( 'core/notices' );
		var options = { type: 'snackbar', isDismissible: true };
		if ( type === 'error' ) {
			dispatch.createErrorNotice( message, { isDismissible: true } );
		} else if ( type === 'warning' ) {
			dispatch.createWarningNotice( message, { isDismissible: true } );
		} else {
			dispatch.createSuccessNotice( message, options );
		}
	}

	// Return the currently selected blocks, or every top-level block when the
	// selection is empty.
	function collectBlocks() {
		var store = wp.data.select( 'core/block-editor' );
		var ids = store.getSelectedBlockClientIds();

		if ( ids && ids.length ) {
			return store.getBlocksByClientId( ids );
		}

		return store.getBlocks();
	}

	function copyToClipboard( text ) {
		if ( navigator.clipboard && navigator.clipboard.writeText ) {
			return navigator.clipboard.writeText( text );
		}

		return new Promise( function ( resolve, reject ) {
			try {
				var area = document.createElement( 'textarea' );
				area.value = text;
				area.style.position = 'fixed';
				area.style.opacity = '0';
				document.body.appendChild( area );
				area.focus();
				area.select();
				document.execCommand( 'copy' );
				document.body.removeChild( area );
				resolve();
			} catch ( err ) {
				reject( err );
			}
		} );
	}

	// Copy text that is still being prepared. ClipboardItem accepts a promise,
	// so the write starts inside the click and survives the wait for the REST
	// requests (Safari refuses clipboard writes that start later).
	function copyWhenReady( textPromise ) {
		if ( window.ClipboardItem && navigator.clipboard && navigator.clipboard.write ) {
			try {
				var item = new window.ClipboardItem( {
					'text/plain': textPromise.then( function ( text ) {
						return new Blob( [ text ], { type: 'text/plain' } );
					} ),
				} );
				return navigator.clipboard.write( [ item ] ).catch( function () {
					return textPromise.then( copyToClipboard );
				} );
			} catch ( err ) {
				// Older ClipboardItem without promise support: use writeText below.
			}
		}
		return textPromise.then( copyToClipboard );
	}

	function hasPatternRef( blocks ) {
		return blocks.some( function ( block ) {
			if ( block.name === 'core/block' && block.attributes && block.attributes.ref ) {
				return true;
			}
			return !! ( block.innerBlocks && block.innerBlocks.length && hasPatternRef( block.innerBlocks ) );
		} );
	}

	// Pattern overrides are stored on the core/block reference, keyed by the
	// inner block's metadata name. Copy them onto the inlined blocks.
	function applyOverrides( blocks, overrides ) {
		return blocks.map( function ( block ) {
			var attrs = block.attributes || {};
			var name = attrs.metadata && attrs.metadata.name;
			var next = Object.assign( {}, block );
			if ( name && overrides[ name ] && typeof overrides[ name ] === 'object' ) {
				next.attributes = Object.assign( {}, attrs, overrides[ name ] );
			}
			if ( block.innerBlocks && block.innerBlocks.length ) {
				next.innerBlocks = applyOverrides( block.innerBlocks, overrides );
			}
			return next;
		} );
	}

	// Replace synced pattern references (core/block) with the blocks they hold,
	// so the export works on a site that does not have those patterns. A
	// reference that cannot be loaded, loops back on itself, or sits deeper than
	// MAX_PATTERN_DEPTH is kept as it is and counted in `skipped`.
	function inlineSyncedPatterns( blocks ) {
		var cache = {};
		var skipped = 0;

		function loadPattern( ref ) {
			if ( ! cache[ ref ] ) {
				cache[ ref ] = wp.apiFetch( { path: '/wp/v2/blocks/' + ref + '?context=edit' } ).then( function ( res ) {
					if ( ! res || ! res.content || typeof res.content.raw !== 'string' ) {
						throw new Error( 'Pattern ' + ref + ' has no content.' );
					}
					return res.content.raw;
				} );
			}
			return cache[ ref ];
		}

		function walk( list, depth, chain ) {
			return Promise.all(
				list.map( function ( block ) {
					var ref = block.name === 'core/block' && block.attributes && block.attributes.ref;
					if ( ref ) {
						ref = String( ref );
						if ( depth >= MAX_PATTERN_DEPTH || chain.indexOf( ref ) !== -1 ) {
							skipped++;
							return [ block ];
						}
						return loadPattern( ref ).then(
							function ( raw ) {
								var inner = wp.blocks.parse( raw ).filter( function ( child ) {
									return child && child.name;
								} );
								var overrides = block.attributes.content;
								if ( overrides && typeof overrides === 'object' ) {
									inner = applyOverrides( inner, overrides );
								}
								return walk( inner, depth + 1, chain.concat( ref ) );
							},
							function () {
								skipped++;
								return [ block ];
							}
						);
					}
					if ( block.innerBlocks && block.innerBlocks.length ) {
						return walk( block.innerBlocks, depth, chain ).then( function ( inner ) {
							return [ Object.assign( {}, block, { innerBlocks: inner } ) ];
						} );
					}
					return [ block ];
				} )
			).then( function ( groups ) {
				return [].concat.apply( [], groups );
			} );
		}

		return walk( blocks, 0, [] ).then( function ( result ) {
			return { blocks: result, skipped: skipped };
		} );
	}

	function downloadFile( text, filename ) {
		var blob = new Blob( [ text ], { type: 'text/html' } );
		var url = URL.createObjectURL( blob );
		var link = document.createElement( 'a' );
		link.href = url;
		link.download = filename;
		document.body.appendChild( link );
		link.click();
		document.body.removeChild( link );
		URL.revokeObjectURL( url );
	}

	function suggestedFilename() {
		var title = wp.data.select( 'core/editor' ).getEditedPostAttribute( 'title' );
		var slug = ( title || 'blocks' )
			.toLowerCase()
			.replace( /[^a-z0-9]+/g, '-' )
			.replace( /^-+|-+$/g, '' );

		if ( ! slug ) {
			slug = 'blocks';
		}

		return 'ferryforge-' + slug + '.html';
	}

	function FerryForgePanel() {
		var importState = useState( '' );
		var importValue = importState[ 0 ];
		var setImportValue = importState[ 1 ];

		var patternState = useState( '' );
		var patternName = patternState[ 0 ];
		var setPatternName = patternState[ 1 ];

		var savingState = useState( false );
		var saving = savingState[ 0 ];
		var setSaving = savingState[ 1 ];

		var mediaState = useState( false );
		var importMedia = mediaState[ 0 ];
		var setImportMedia = mediaState[ 1 ];

		var inlineState = useState( true );
		var includePatterns = inlineState[ 0 ];
		var setIncludePatterns = inlineState[ 1 ];

		var exportingState = useState( false );
		var exporting = exportingState[ 0 ];
		var setExporting = exportingState[ 1 ];

		function selectionLabel() {
			var ids = wp.data.select( 'core/block-editor' ).getSelectedBlockClientIds();
			if ( ids && ids.length ) {
				return __( 'Using your current selection.', 'ferryforge' );
			}
			return __( 'Nothing selected, so the whole post will be used.', 'ferryforge' );
		}

		// Resolves to { markup, skipped }. Any error becomes a rejection.
		function buildMarkup( blocks ) {
			return Promise.resolve().then( function () {
				if ( ! includePatterns ) {
					return { markup: wp.blocks.serialize( blocks ), skipped: 0 };
				}
				return inlineSyncedPatterns( blocks ).then( function ( result ) {
					return { markup: wp.blocks.serialize( result.blocks ), skipped: result.skipped };
				} );
			} );
		}

		function warnSkipped( skipped ) {
			if ( skipped > 0 ) {
				notice( 'warning', __( 'Some synced patterns could not be loaded, so they were exported as pattern references. Those only show up on a site that has the same patterns.', 'ferryforge' ) );
			}
		}

		function handleCopy() {
			var blocks = collectBlocks();
			if ( ! blocks.length ) {
				notice( 'error', __( 'There are no blocks to copy yet.', 'ferryforge' ) );
				return;
			}

			var copied = function () {
				notice( 'success', __( 'Blocks copied. Paste them into any block editor.', 'ferryforge' ) );
			};
			var clipboardError = __( 'Could not reach the clipboard. Try the download instead.', 'ferryforge' );

			// Nothing to fetch: copy straight away, inside the click.
			if ( ! includePatterns || ! hasPatternRef( blocks ) ) {
				copyToClipboard( wp.blocks.serialize( blocks ) ).then( copied, function () {
					notice( 'error', clipboardError );
				} );
				return;
			}

			var prepareFailed = false;
			var prepared = buildMarkup( blocks ).catch( function ( err ) {
				prepareFailed = true;
				throw err;
			} );

			setExporting( true );
			copyWhenReady(
				prepared.then( function ( result ) {
					return result.markup;
				} )
			)
				.then( function () {
					return prepared;
				} )
				.then(
					function ( result ) {
						setExporting( false );
						copied();
						warnSkipped( result.skipped );
					},
					function () {
						setExporting( false );
						notice( 'error', prepareFailed ? __( 'The blocks could not be prepared for export. Please try again.', 'ferryforge' ) : clipboardError );
					}
				);
		}

		function handleDownload() {
			var blocks = collectBlocks();
			if ( ! blocks.length ) {
				notice( 'error', __( 'There are no blocks to export yet.', 'ferryforge' ) );
				return;
			}

			setExporting( true );
			buildMarkup( blocks )
				.then( function ( result ) {
					downloadFile( result.markup, suggestedFilename() );
					notice( 'success', __( 'Export file downloaded.', 'ferryforge' ) );
					warnSkipped( result.skipped );
				} )
				.catch( function () {
					notice( 'error', __( 'The blocks could not be prepared for export. Please try again.', 'ferryforge' ) );
				} )
				.then( function () {
					setExporting( false );
				} );
		}

		// Pull image URLs out of raw block markup.
		function extractImageUrls( markup ) {
			var urls = [];
			var seen = {};
			var re = /https?:\/\/[^\s"'<>\\]+?\.(?:png|jpe?g|gif|webp|svg|avif)/gi;
			var match;
			while ( ( match = re.exec( markup ) ) !== null ) {
				var url = match[ 0 ];
				if ( ! seen[ url ] ) {
					seen[ url ] = true;
					urls.push( url );
				}
			}
			return urls;
		}

		function doInsert( markup ) {
			var parsed = wp.blocks.parse( markup );
			parsed = parsed.filter( function ( block ) {
				return block && block.name;
			} );

			if ( ! parsed.length ) {
				notice( 'error', __( 'That did not look like block markup.', 'ferryforge' ) );
				return;
			}

			wp.data.dispatch( 'core/block-editor' ).insertBlocks( parsed );
			notice( 'success', __( 'Blocks added to the post.', 'ferryforge' ) );
			setImportValue( '' );
		}

		function insertMarkup( markup, sideload ) {
			var trimmed = ( markup || '' ).trim();
			if ( ! trimmed ) {
				notice( 'error', __( 'Paste some block markup first.', 'ferryforge' ) );
				return;
			}

			if ( ! sideload ) {
				doInsert( trimmed );
				return;
			}

			var urls = extractImageUrls( trimmed );
			if ( ! urls.length ) {
				doInsert( trimmed );
				return;
			}

			notice( 'success', __( 'Importing images, one moment...', 'ferryforge' ) );
			wp.apiFetch( {
				path: '/ferryforge/v1/sideload',
				method: 'POST',
				data: { urls: urls },
			} ).then(
				function ( res ) {
					var map = ( res && res.map ) || {};
					var updated = trimmed;
					Object.keys( map ).forEach( function ( original ) {
						if ( map[ original ] && map[ original ] !== original ) {
							updated = updated.split( original ).join( map[ original ] );
						}
					} );
					doInsert( updated );
				},
				function () {
					notice( 'error', __( 'Could not import the images, so the blocks were added with their original links.', 'ferryforge' ) );
					doInsert( trimmed );
				}
			);
		}

		function handleFile( event ) {
			var file = event.target.files && event.target.files[ 0 ];
			if ( ! file ) {
				return;
			}
			var reader = new FileReader();
			reader.onload = function () {
				insertMarkup( String( reader.result ), importMedia );
			};
			reader.onerror = function () {
				notice( 'error', __( 'That file could not be read.', 'ferryforge' ) );
			};
			reader.readAsText( file );
			event.target.value = '';
		}

		function handleSavePattern() {
			var blocks = collectBlocks();
			if ( ! blocks.length ) {
				notice( 'error', __( 'Select the blocks you want to save first.', 'ferryforge' ) );
				return;
			}

			var title = ( patternName || '' ).trim();
			if ( ! title ) {
				notice( 'error', __( 'Give the pattern a name.', 'ferryforge' ) );
				return;
			}

			setSaving( true );
			wp.apiFetch( {
				path: '/wp/v2/blocks',
				method: 'POST',
				data: {
					title: title,
					content: wp.blocks.serialize( blocks ),
					status: 'publish',
				},
			} ).then(
				function () {
					setSaving( false );
					setPatternName( '' );
					notice( 'success', __( 'Saved as a synced pattern.', 'ferryforge' ) );
				},
				function () {
					setSaving( false );
					notice( 'error', __( 'The pattern could not be saved.', 'ferryforge' ) );
				}
			);
		}

		return el(
			Fragment,
			null,
			el(
				PanelBody,
				{ title: __( 'Export', 'ferryforge' ), initialOpen: true },
				el( 'p', { className: 'ferryforge-hint' }, selectionLabel() ),
				el( CheckboxControl, {
					label: __( 'Include synced pattern content', 'ferryforge' ),
					help: __( 'Swaps each synced pattern for the blocks inside it, so the export works on sites that do not have that pattern. Untick to keep them as pattern references.', 'ferryforge' ),
					checked: includePatterns,
					onChange: setIncludePatterns,
					disabled: exporting,
				} ),
				el(
					Button,
					{ variant: 'primary', onClick: handleCopy, isBusy: exporting, disabled: exporting, className: 'ferryforge-button' },
					__( 'Copy blocks', 'ferryforge' )
				),
				el(
					Button,
					{ variant: 'secondary', onClick: handleDownload, isBusy: exporting, disabled: exporting, className: 'ferryforge-button' },
					__( 'Download as file', 'ferryforge' )
				)
			),
			el(
				PanelBody,
				{ title: __( 'Import', 'ferryforge' ), initialOpen: false },
				el( TextareaControl, {
					label: __( 'Paste block markup', 'ferryforge' ),
					value: importValue,
					onChange: setImportValue,
					rows: 6,
					placeholder: '<!-- wp:paragraph -->...',
				} ),
				el( CheckboxControl, {
					label: __( 'Also import images into this site', 'ferryforge' ),
					help: __( 'Copies any external images into your media library and updates the links, so the layout does not depend on the other site.', 'ferryforge' ),
					checked: importMedia,
					onChange: setImportMedia,
				} ),
				el(
					Button,
					{
						variant: 'primary',
						onClick: function () {
							insertMarkup( importValue, importMedia );
						},
						className: 'ferryforge-button',
					},
					__( 'Add blocks', 'ferryforge' )
				),
				el( 'p', { className: 'ferryforge-hint' }, __( 'Or load a file exported from another site:', 'ferryforge' ) ),
				el( 'input', {
					type: 'file',
					accept: '.html,.htm,.txt',
					onChange: handleFile,
					className: 'ferryforge-file',
				} )
			),
			el(
				PanelBody,
				{ title: __( 'Save as pattern', 'ferryforge' ), initialOpen: false },
				el( 'p', { className: 'ferryforge-hint' }, selectionLabel() ),
				el( TextControl, {
					label: __( 'Pattern name', 'ferryforge' ),
					value: patternName,
					onChange: setPatternName,
				} ),
				el(
					Button,
					{
						variant: 'primary',
						onClick: handleSavePattern,
						isBusy: saving,
						disabled: saving,
						className: 'ferryforge-button',
					},
					saving ? __( 'Saving...', 'ferryforge' ) : __( 'Save synced pattern', 'ferryforge' )
				)
			)
		);
	}

	registerPlugin( SIDEBAR_NAME, {
		icon: 'migrate',
		render: function () {
			return el(
				Fragment,
				null,
				el(
					PluginSidebarMoreMenuItem,
					{ target: SIDEBAR_NAME, icon: 'migrate' },
					__( 'Ferry Forge', 'ferryforge' )
				),
				el(
					PluginSidebar,
					{ name: SIDEBAR_NAME, icon: 'migrate', title: __( 'Ferry Forge', 'ferryforge' ) },
					el( FerryForgePanel, null )
				)
			);
		},
	} );
} )( window.wp );
