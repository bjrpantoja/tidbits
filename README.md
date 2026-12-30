# Tidbits

Little notes, kept safe.

Tidbits is a private journal for small moments: something someone said, a coffee after class, the long way home. It installs on your phone, works offline and syncs through your own Firebase project.

## What it does

- **Quick capture:** log a moment as a note or as a back-and-forth conversation, with a quote, place, time of day and tags.
- **Photos and screenshots:** images are shrunk on your device before upload, which also strips their location data. Long screenshots stay readable.
- **Timeline:** moments grouped by day, one month at a time. Text search, favorites, and filters by tag, place and channel cover every month. A look-back card brings up an older moment.
- **Reflections:** a short note for any day, even one with no moments.
- **Quotes and calendar:** every saved line in one place, and a monthly heatmap of your days with a short recap.
- **Offline first:** read and write without a connection; changes sync when you're back online.
- **App lock:** an optional 4-digit PIN for each device.
- **Tags:** rename, merge, color or delete them across every moment.
- **Drafts and undo:** unsaved words survive the app locking or closing, and a deleted moment can be brought back for a few seconds.
- **Backup and import:** download everything as JSON and restore it later, or bring in a journal you kept as a Gmail draft.

One of the times of day is **Pauwi**, Filipino for "on the way home". Some of the best moments happen then.

## Built with

Vue 3, Pinia, Vue Router and Vite, with Firebase for Google sign-in, the Firestore database and hosting. There is no custom server.

## Run your own copy

You need Node.js 22 (22.22.2 or later), 24 (24.15 or later) or 26 and up, and a free Firebase project.

1. Install the dependencies:

   ```sh
   npm install
   ```

2. In the [Firebase console](https://console.firebase.google.com/), create a project and add a web app. Turn on **Google** under Authentication, and create a **Firestore** database.

3. Copy the example settings and fill them in with your web app's config:

   ```sh
   cp .env.example .env.local
   ```

4. Connect the folder to your project and publish the security rules. Don't skip the rules: they are what keeps each person's journal private.

   ```sh
   npx firebase-tools login
   npx firebase-tools use --add
   npx firebase-tools deploy --only firestore
   ```

5. Start the app:

   ```sh
   npm run dev
   ```

To put it online with Firebase Hosting:

```sh
npm run build
npx firebase-tools deploy --only hosting
```

### Other commands

| Command           | What it does                       |
| ----------------- | ---------------------------------- |
| `npm run preview` | Serve the production build locally |
| `npm test`        | Run the automated tests            |
| `npm run lint`    | Check the code and fix what it can |
| `npm run format`  | Format the files in `src/`         |

## Rules to keep when changing the code

- **Tag colors are listed in three places:** `src/lib/tagColors.js`, `src/assets/main.css` and `firestore.rules`.
- **Everything stays under `users/{uid}`**, and only that account can reach it. Keep it that way in `firestore.rules`.
- **Don't wait for saves.** Firestore writes don't finish while offline, so save in the background and let the local copy update the screen.
- **Dates are local.** Use `toISODate` and `parseISODate` from `src/lib/dates.js`; UTC puts late-night moments on the wrong day.
- **Old moments lack newer fields.** Handle missing values, and keep the limits in `src/lib/limits.js` and `firestore.rules` the same.
- **Any new form needs a draft.** The app lock removes the page, so keep unsaved text with `useDrafts` from `src/stores/drafts.js`.

## Privacy

- Each account's data sits under its own user ID, and [`firestore.rules`](firestore.rules) lets only that account read or write it.
- Entries are **not end-to-end encrypted**. Whoever runs the Firebase project can read them in the Firebase console.
- The PIN is a privacy screen, not encryption. Only a salted hash of it is stored, on the device.
- Unsaved drafts are kept on the device, unencrypted like the rest of the offline copy, and erased when you sign out.
- Signing out doesn't erase the offline copy from the device. On a shared device, clear the site's data too.

## Known limits

- Restoring a backup needs a connection, so it can check for newer edits first.
- The automated tests cover dates, search, drafts, limits, backup, suggestions, recaps and the Gmail import, not the screens.

## License

[MIT](LICENSE)
