# Soper Dart Comp: Firebase setup (free Spark plan)

## Important: test safely
This package is a new version of your app. Keep the existing GitHub version backed up before uploading. Do not publish until the login and security checks below pass. This is a client-side family competition app, not a tamper-proof official scoring service. Signed-in members can submit their own game records, including games involving any existing player profile.

## 1. Firebase console
- Keep project `soper-dart-comp` on **Spark**. Never enable billing.
- Authentication: Google and Email/Password enabled. Anonymous may remain enabled but is not accepted by membership rules unless you manually approve it. For your Option A, consider disabling Anonymous.
- Authentication > Settings > Authorised domains: `mfarrugia1987.github.io` (already configured).
- Firestore: database `(default)`.

## 2. Install Firestore security rules FIRST
In Firestore > Rules, replace the current deny-all rules with the contents of `firestore.rules`, then publish. This is safe to do before uploading the app: nobody has a membership record yet. Do not use `allow read, write: if true`.

## 3. Approve yourself as administrator
- Open the new app after uploading it to a TEST branch/site or preview, then sign in with Google or email. The approval screen displays your Firebase UID.
- In Firebase console > Firestore > Data, create collection `members`, document ID exactly your UID.
- Add fields: `active` (boolean) = `true`, `role` (string) = `admin`.
- This first admin document must be created using the Firebase console; client rules deliberately prevent self-approval.
- Reload the app. You should now be admitted and can add player profiles.

## 4. Approve family members
Each adult signs in once, then sends you their displayed UID. In Firestore > Data > `members`, create a document with that UID and fields `active` boolean true, `role` string `member`. They can then reload and play. Do not collect their passwords. Children use player profiles selected by an adult.

## 5. Shared game behaviour
- Player profiles are shared and can only be managed by the admin.
- Approved adults can start games using ANY player profile. Mark's points remain on Mark's player ID even if Dad operates the phone.
- Completed games are written as separate Firestore documents; leaderboard and history update from Firestore snapshots.
- An unfinished game remains in local browser storage on the device that started it. Do not start the same game on another device.
- Completed game edits are disabled. Admin may delete a mistaken game and have it replayed.
- Local historical scores are NOT automatically imported into the shared database. This avoids accidental duplicate or fake results. Keep JSON backups separately.
- Google sign-in popup can be blocked by browser settings. Allow popups for the app or use Email/Password.

## 6. Upload to GitHub
Back up your existing repository (download ZIP). Replace only matching files and add new files, keeping `assets/` and `tests/` unchanged. Deploy via GitHub Pages on main only after testing. Files to add: `js/firebase.js`, `js/boot.js`, `firestore.rules`, this guide. Files to replace: `index.html`, `js/app.js`, `css/styles.css`. Existing `js/rules.js`, `js/storage.js`, `js/ui.js`, `manifest.json` remain unchanged.

## 7. Test
1. Sign in as Mark, verify approved admin, create two player profiles.
2. Sign in on a second browser as an unapproved account: access must be denied.
3. Approve that UID as `member`; reload, verify profiles appear but add/edit/delete player controls are hidden.
4. Complete a 1-player game on one device, verify history appears on both devices and same player stats.
5. Play Mark vs Dad while signed in as Dad; verify both scores apply to their existing player IDs.
6. Verify a member cannot delete or edit a completed game.
7. Check Firebase Firestore Usage tab and remain on Spark.

## Limitations to understand
- A malicious approved member could fabricate a completed game through direct API calls. Firestore rules enforce membership and basic shape, not every dart calculation. For family fun this is usually sufficient; stronger server-side validation would require additional architecture.
- Firebase and GitHub free allowances can change. This design uses no paid services or billing account, but cannot promise free forever.
- Cloud writes can fail offline; the local completed game is not an automatic guaranteed retry queue. Verify the result appears in shared History before closing the browser.
