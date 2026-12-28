# Golf Stats has moved

Golf Stats lives at **https://apexfoundryworks.com/golf/** since December 2026 (repo `apexfoundryworks/platform`). Fix and build it there.

What is left here is one page, https://centerlinesports.app/golf/, that helps people take their rounds with them. Rounds are kept in each browser's `localStorage`, which belongs to this address, so only a page here can read them.

| File | What it is |
|---|---|
| `index.html` + `golf.js` | The page. Saves rounds and courses to the same backup file the old app's **Export backup** made, and lists the settings a backup leaves out (name, bag, goals). It only reads the old data |
| `sw.js` | Replaces the old app's saved copy on devices that installed it, and keeps this page working offline |
| `manifest.webmanifest`, icons | Still used by Home Screen icons people already have |
| `how-to.html` | Sends old links to the guide here |
| `tests/smoke.mjs` | `cd golf/tests && npm install && npx playwright install chromium && node smoke.mjs` |

## Rules

- **Don't delete this folder or `sw.js`.** An installed icon keeps its own rounds, and this page is the only way to get them out. Without `sw.js`, installed copies would keep opening the old app.
- **Never clear or rewrite** `clsGolf.v1` or `clsGolf.settings`, and don't redirect to the new address without showing this page.
- Keep the `const VERSION = '2.0'` line in `golf.js`: old copies read it to notice the change.

The old app's source is in this repo's history: `git show c62d5ea:golf/golf.js`.
