# Pet Life

Pet Life is a Victis app for keeping each pet's feeding, medicines, vet visits and vaccines, with reminders. Android first, built for F-Droid, and it runs in any web browser on a computer too.

The app is `index.html` (layout and styles), `js/core/*.js` (plain code: `util` dates and numbers, `store` the data and backups, `care` what's due and the reminders, `safety` the safe-food list and emergency signs, `sheets` the printed pages, `answers` the offline pet questions library and its health-question check) and `js/app.js` (the screens). Readable vanilla JavaScript, no build step, no libraries. `android-app/` wraps it with Capacitor 8.

## Rules

- **No Google at all.** No Google libraries, services, fonts, sign-in or ML Kit. The one exception is plain YouTube links (More > Learn), which stay in every Victis app.
- **No analytics, ads SDKs, or tracking libraries.**
- **Fully offline. No AI.** Life apps never use AI, the Victis brain or any Victis storage. Everything stays on the phone. No accounts, cloud sync or remote storage. The Android app's internet permission is only for Report a bug (Derek, 2026-12-07: "add the internet permission and say internet permission is optional for all these apps. It only is ever needed for you to send us a bug report"; "The bug report can reach Cloudflare and go to the servers there, but what I don't want is I don't want them to use our storage. They can use our bug report."). The internet permission is optional and is only ever used to send a bug report you write. Nothing else in the app goes online, and your data stays on your phone.
- **The app keeps the schedule the person or their vet set. It never suggests doses or diagnoses.**
- **Simple screens.** Big buttons, plain words, Undo for every tap on Today.
- **Permissive licenses only.** The app is Apache-2.0. No GPL, LGPL or AGPL code or libraries.
- **Secrets never go in the repo.** That includes signing keystores (`.jks`, `.keystore`), key passwords, `local.properties`, `.env` files and API keys. Check staged files before every commit.
- **Built for F-Droid.** Every Victis app follows the F-Droid standard in `.github/fdroid/F-DROID.md` (master copy in the victis-systems repo). Pet Life has no `ai-blocks` marker; its internet permission is only for Report a bug, which the check allows because `js/victis-report-bug.js` is in the repo. Keep the "F-Droid check" green.
- **Never name the developer's past employer** anywhere a user can see it.

## Existing network calls

Only Report a bug (More; `js/victis-report-bug.js`, an unchanged copy of `_kits/report-bug/web/`, added on Derek's word, 2026-12-07: "put it in all the new apps and all the apps being created"): `POST https://bugs.victis.systems/report`. Report a bug sends the person's words, the app version and the Android version to the Victis bug intake (`bugs.victis.systems`), only when they tap Send. A report written with no connection waits on the phone and goes when it's back online. Tests fake the intake; never send a test report to the real one. Do not add another network call without the owner's explicit approval. Links (each pet question's source article, the YouTube searches in More > Learn, Give back and Source code) open in the phone's own browser only when tapped; the app itself fetches nothing else.

## Pet questions

`js/core/answers.js` holds about 140 short answers to everyday, non-medical pet questions, each linking to the page it comes from. `docs/SOURCES.md` lists every page and the date it was checked. To add an entry:

- Write the answer in your own words, 2 to 4 short sentences. Never copy the page's wording.
- Open the source page yourself, check that it says what the answer says, and copy its exact address. Never guess or build a URL. One or two sources per entry.
- Nothing medical: no diagnosis, no symptoms, no medicines, doses or supplement amounts. Those questions get the vet card (`isHealthQuestion`), never an answer.
- Give it a unique id, the kinds it's for (`care.KINDS` ids), a topic, and `checked` as the date you read the page. Add the page to `docs/SOURCES.md`.
- Phone numbers on the vet card are written exactly as each service's own page shows them. Don't call anything free unless its own page says so.

## Data

Kept in `localStorage` under `victis-pet-life` (see the comments in `js/core/store.js`): `pets`, `feedings`, `fedLog`, `meds`, `medLog`, `vaccines`, `visits`, `weights`, `routines`, `routineLog`, `foods`, `household` and `settings`. Every record carries `petId`. Backups are a plain JSON file (`kind: "victis-pet-backup"`); "Add from another phone" adds records by id and never changes what's there.

## Tests

`npm ci && npm test` runs the core tests (`tests/core.test.cjs`) and a walk-through of the real `index.html` in jsdom (`tests/ui.test.cjs`), including junk saved data, the pet questions library and its vet card, and checks that nothing goes online unless Send on Report a bug is tapped, plus `tests/report-bug.test.cjs`, Report a bug in headless, muted Edge with Playwright borrowed from `LegacyLife/node_modules` (skipped where those aren't there), the intake faked.
