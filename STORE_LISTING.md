# Responsivify: addons.mozilla.org listing

## Name
Responsivify

## Summary (max 250 characters)
Makes old fixed-width websites fit your window or phone screen. No more sideways scrolling: wide columns, tables, images and layouts reflow automatically, and sites that are already mobile-friendly are left alone.

## Description
Lots of the web was built for one screen size. Older sites, forums, documentation, intranet tools and personal homepages often have a fixed width, so on a phone or in a narrow window you have to scroll sideways to read every line.

Responsivify fixes that while the page loads. It finds the parts of a page that stick out past the edge of your window and reflows just those:

• Fixed-width columns and containers shrink to fit
• Side-by-side floated columns stack vertically
• Rows of items wrap onto new lines
• Fixed grids rearrange into as many columns as fit
• Tables used for page layout stack into a single column
• Wide data tables turn into easy-to-read cards on phones, one per row, labelled with the column names; smaller tables keep their columns and scroll sideways on their own
• Images, videos and embeds scale down and keep their proportions

It adjusts as you go. Make the window narrower and the page reflows; make it wider again and the original layout comes back. Content that loads after the page has opened is handled too.

It stays out of the way. Responsivify only touches pages that need it. Sites that are already responsive are left as they are, and so are scrolling areas, image sliders and carousels that are meant to extend beyond the screen.

You stay in control. Click the toolbar button to choose, for each site:
• Auto (default): fix the page only if it doesn't look responsive
• Always on: fix this site even if it claims to be responsive
• Off: never change this site
A single switch turns Responsivify off everywhere. Changes apply straight away to tabs that are already open.

Privacy: Responsivify collects no data and makes no network requests. Everything happens on your device, and your per-site choices are stored locally in your browser.

Why it needs access to all websites: to measure and reflow pages, it has to run on the sites you visit. It only reads page layout, never sends anything anywhere, and on responsive sites it does nothing.

Some very unusual layouts may still need a sideways scroll. If a site looks worse with Responsivify, choose "Off" for that site in the popup.

## Categories
- Firefox: Appearance
- Firefox for Android: Appearance (or Other)

## Tags
accessibility, mobile, layout, responsive, reader, zoom

## Release notes: 0.3.7
If 0.3.1 is the latest version on AMO:

> - Fixed: on some sites (for example boardgamegeek.com) pages stayed shrunk to fit with tiny text, even with Always on. Responsivify now makes sure its phone-width setting isn't overridden by the site.
> - Wide tables that scroll sideways inside their own box now turn into cards on phones too.
> - Card view keeps the table's sorting: a "Sort by" bar above the cards uses the site's own sort buttons.
> - Tidier cards: picture on the left, the name as a heading, and the details neatly aligned beside it. Repeated row buttons (like the same links on every row) are left out of the cards.
> - The popup shows how wide the page is laid out compared with your screen.

## Release notes: 0.3.3
If 0.3.2 is already on AMO:

> Wide tables that scroll sideways inside their own box (for example boardgamegeek.com collections) now turn into easy-to-read cards on phones, like other wide tables.

## Release notes: 0.3.2
If 0.3.1 is already on AMO:

> Fixed: on some sites (for example ones that set their own desktop page width from a script), pages stayed shrunk to fit with tiny text, even with Always on. The popup now also shows how wide the page is laid out compared with your screen.

## Release notes: 0.3.1
If 0.3.0 is already on AMO:

> The toolbar popup now shows what Responsivify is doing on the current page (fixing it, or why it left it alone), and the installed version. If Firefox hasn't given Responsivify access to websites, the popup says so and has a button to allow it.

If an earlier version is already on AMO:

> - The toolbar popup now shows what Responsivify is doing on the current page, the installed version, and a button to allow website access if Firefox hasn't granted it.
> - Wide tables are much easier to read on phones: each row becomes a card labelled with the column names, with pictures beside the details and empty columns hidden. Turn the phone sideways or widen the window and the normal table comes back.
> - Fixed: on phones, some fixed-width sites were wrongly treated as already mobile-friendly and left unfixed.
> - Firefox for Android's automatic text enlarging is switched off on pages Responsivify reflows, so text keeps its normal size.

If 0.3.1 is the first version you submit:

> First public release. Responsivify reflows fixed-width websites to fit your window or phone screen, so you no longer need to scroll sideways: wide columns, layout tables, grids, images and embeds are resized, and wide data tables on phones become easy-to-read cards labelled with the column names. Pages that are already mobile-friendly are left alone, and you can choose Auto, Always on or Off for each site from the toolbar button. No data is collected.

## Notes to reviewer
AMO limit: 3000 characters (this text: 2799).

> Changes since 0.3.1 (content.js, popup.js, popup.html, popup.css):
> - Viewport: the content script no longer edits the page's own viewport tags. It appends its own <meta name="viewport" content="width=device-width, initial-scale=1"> to the end of <head>, and a MutationObserver moves it back to the end if the page adds or changes a viewport tag (at most 50 times per page), because some sites add a desktop-width tag from script that would otherwise win. Turning the add-on off for the site removes the tag and the observer.
> - On screens up to 760px wide, data tables much wider than the screen that sit inside their own scrolling box are also shown as cards, one per row. Labels are copied from the header cells (innerText) into data-rsp-label attributes that CSS displays. Card rows with a picture get one inline custom property, --rsp-span, removed with the other marks. Row-action columns (same links/buttons and text in every row) are hidden in cards. If the header row has sort controls it is shown as a "Sort by" bar of the same header cells; a <br> in them gets a space text node after it, removed on undo. Other scrollers are untouched.
> - Popup: shows the page's layout width next to the screen width.
>
> No build-time code processing: content.js, popup.js, popup.html and popup.css are hand-written and shipped as-is. The build only copies files (plus LICENSE and PRIVACY.md) and adds browser_specific_settings to manifest.json. No remote code, network requests, eval or innerHTML, and no data collection (data_collection_permissions: none). Source: https://github.com/finalricecake/responsivify
>
> Permissions:
> - Content script (http/https): measures layout, then adds data-rsp-* attributes, one stylesheet and the viewport tag above so content fits the window. Everything is undone when the add-on is off for the site. It never reads form data or sends anything.
> - storage: on/off switch and per-site choices, in storage.local.
> - activeTab: lets the popup read the current tab's hostname.
> - host_permissions (http/https, same patterns as the content script): lets the popup offer an "Allow access to websites" button (permissions.request() on click) when site access is missing.
> - The popup gets a status line from the content script via tabs.sendMessage / runtime.onMessage: its decision for the tab and how many elements it changed. No page content is sent.
>
> To test: open an old fixed-width page in a window about 400px wide; it reflows instead of scrolling sideways, and the popup shows the status. Test pages in the source repo, served over http (e.g. python3 -m http.server): test/fixtures/collection-scroll.html (table in a scrolling box becomes cards) test/fixtures/vp-late.html (page adds a width=1024 viewport tag after load) and test/fixtures/sortable.html (tap a Sort by button).

## Privacy policy
Optional on AMO (no data is collected). To include one, paste the text of `PRIVACY.md`.

## Icon
`src/icons/icon128.png` is the listing icon. Source: `store/icon/icon.svg` (48px and up) and
`store/icon/icon-small.svg` (16, 32px); regenerate with `node store/icon/render.mjs`.

## License
MIT License (choose "MIT/X11 License" in the AMO form)

## Screenshots (store/screenshots/, 1280x800)
1. `1-before-after.png`: "The same fixed-width page in a phone-sized window, without and with Responsivify."
2. `2-per-site-control.png`: "Choose Auto, Always on or Off for each site from the toolbar button."
