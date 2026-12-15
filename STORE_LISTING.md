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

## Release notes: 0.3.0
If an earlier version is already on AMO:

> Wide tables are now much easier to read on phones: each row becomes a card labelled with the column names, and empty cells are hidden. Fixed: on phones, some fixed-width sites (for example ones with a desktop-only layout but mobile-style stylesheets) were wrongly treated as already mobile-friendly and left unfixed. Fixed: Firefox for Android no longer enlarges some text to giant sizes on pages Responsivify has reflowed.

If 0.3.0 is the first version you submit:

> First public release. Responsivify reflows fixed-width websites to fit your window or phone screen: wide columns, layout tables, grids, images and embeds are resized so you no longer need to scroll sideways. Pages that are already responsive are left alone, and you can choose Auto, Always on or Off for each site from the toolbar button. No data is collected.

## Notes to reviewer
> Responsivify has no build-time code processing: content.js, popup.js, popup.html and popup.css are hand-written and shipped as-is. The only build step copies the files and adds browser_specific_settings to manifest.json. There is no remote code, no network requests, no eval, and no data collection (data_collection_permissions: none).
>
> Permissions:
> - Content script on http/https pages: measures page layout and adds attributes and one stylesheet to elements that overflow the window. It never reads form data or sends anything.
> - storage: saves the global on/off switch and per-site choices in storage.local.
> - activeTab: lets the popup read the current tab's hostname to show per-site options.
>
> To test: open any old fixed-width site (no "width=device-width" viewport and no width media queries) and make the window narrow, about 400px. The page reflows instead of scrolling sideways. The toolbar popup switches the current site between Auto, Always on and Off, and the change applies live. A sample page is in the source repository at store/demo/index.html; serve it over http (e.g. `python3 -m http.server`), because content scripts don't run on file:// URLs.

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
