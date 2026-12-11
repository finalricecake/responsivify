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
• Data tables keep their columns and scroll sideways on their own, so the rest of the page doesn't have to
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

## Support / notes for reviewers
No minified, bundled or remote code: content.js, popup.js, popup.html and popup.css are the hand-written sources.
Permissions: "storage" for per-site settings; "activeTab" so the popup can read the current site's hostname; content script on http/https pages to reflow them.

## Privacy policy
Optional on AMO (no data is collected). To include one, paste the text of `PRIVACY.md`.

## License
MIT License (choose "MIT/X11 License" in the AMO form)

## Screenshots (store/screenshots/, 1280x800)
1. `1-before-after.png`: "The same fixed-width page in a phone-sized window, without and with Responsivify."
2. `2-per-site-control.png`: "Choose Auto, Always on or Off for each site from the toolbar button."
