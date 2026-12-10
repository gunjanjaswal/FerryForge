=== Ferry Forge ===
Contributors: gunjanjaswal
Tags: blocks, block editor, patterns, export, import
Requires at least: 6.3
Tested up to: 7.2
Requires PHP: 7.4
Stable tag: 1.2.1
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Move blocks between sites. Export a selection or whole post, import it anywhere, and save selections as synced patterns.

== Description ==

Native copy and paste only works when both editors are open in the same browser at the same moment. That falls apart the second you need to send a layout to a client, move it between two sites you cannot have open together, or keep a copy for next month. Ferry Forge turns the blocks into a file you can save, share, and bring back whenever you want.

Select a few blocks (or leave nothing selected to grab the entire post), open the Ferry Forge sidebar, and you can:

* Copy the blocks to your clipboard to paste into any block editor.
* Download them as a file you can hand to a client or import on another site later.
* Import a file, or paste block markup, straight into the post you are editing.
* Save the selection as a synced pattern so you can reuse it across the site.

No accounts, no external service, no settings page to wade through. Everything happens in the editor.

The export uses standard block markup, so anything you copy or download will paste cleanly into a normal WordPress editor even without this plugin installed on the other end.

= Support the plugin =

If Ferry Forge saves you some time, you can buy me a coffee on Ko-fi: https://ko-fi.com/gunjanjaswal

Built by Gunjan Jaswal. Questions or ideas? Reach me at hello@gunjanjaswal.me or https://gunjanjaswal.me

== Installation ==

1. Upload the `ferryforge` folder to the `/wp-content/plugins/` directory, or install it from the Plugins screen in your dashboard.
2. Activate the plugin.
3. Open any post or page in the block editor and click the Ferry Forge icon in the top toolbar to open the sidebar.

== Frequently Asked Questions ==

= Where do I find it in the editor? =

Open the options menu (the three dots at the top right of the editor) and choose Ferry Forge, or click its icon in the toolbar. The sidebar opens with Export, Import, and Save as pattern sections.

= What gets exported when I have nothing selected? =

Every top-level block in the post. Select specific blocks first if you only want part of it.

= Can I import a file into a site that does not have Ferry Forge? =

The export is plain block markup, so you can open the file, copy the contents, and paste them directly into any block editor. The import panel here just makes it a click instead.

= Does it send my content anywhere? =

No. Copying, downloading, and importing all run in your browser. Saving a pattern uses your own site's REST API, the same way the editor already does.

== Screenshots ==

1. The Ferry Forge sidebar with the Export, Import, and Save as pattern sections.

== Changelog ==

= 1.2.1 =
* Moved the "Tested up to" value out of the main plugin file. It now lives only in readme.txt, as WordPress.org requires. No feature changes.

= 1.2.0 =
* New: synced patterns are now included in exports. Copy and download swap each synced pattern for the blocks inside it (patterns nested inside patterns too), so the layout arrives intact on a site that does not have those patterns. Before, the export only carried a reference to a pattern ID that meant nothing on the other site.
* An "Include synced pattern content" checkbox in the Export panel turns this off if you want to keep the references.
* If a pattern cannot be loaded, its reference is kept and you get a warning instead of a silent gap.

= 1.1.1 =
* Tested and confirmed compatible with WordPress 7.1.4.

= 1.1.0 =
* New: an "Also import images into this site" option in the Import panel. When you bring blocks in from another site, Ferry Forge can copy any external images into your own media library and update the links, so the layout no longer depends on the site it came from.

= 1.0.1 =
* Display name is now "Ferry Forge".

= 1.0.0 =
* First release.
* Export selected blocks, or the whole post, to the clipboard or a downloadable file.
* Import blocks from a file or pasted markup straight into the post you are editing.
* Save a selection as a synced pattern.

== Upgrade Notice ==

= 1.2.1 =
Housekeeping release with no feature changes.

= 1.2.0 =
Exports now include the content of synced patterns, so layouts that use them arrive complete on other sites.

= 1.1.0 =
Import can now pull external images into your media library and rewrite the links, so imported layouts no longer depend on the source site.

= 1.0.0 =
First release of Ferry Forge.
