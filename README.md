# my-journal

A personal journal for Windows and Mac, in French and English: calendar, mood tracker, cleaning schedule, school, cinema, library, music, meals, brain dump, notes, small victories and memories. Everything is stored on your computer. It looks and turns like a paper journal: a cover you decorate, an index, then one section per bookmark.

- The window is the book itself. Drag it by the top edge or the binding, resize it with the corner grip; minimize, maximize and close are at the top right. Clicks around the book go to whatever is behind it.
- Turn pages with the folded corners or the arrow keys, or click a bookmark.
- Bookmarks are grouped: a group opens to show its sections. Drag a section or a group to reorder the book, or drop a section on another group to move it; rename with the pencil.
- School: courses with their work and exams, each with its own page (documents, to-do progress, idea block). Their dates show on the calendar in two colors that categories cannot use.
- School documents stay where they are on your computer: the journal remembers their location, and **backups do not include the files**. Meal and memory pictures are included.
- Settings: language, colors, bookmarks on the left or right, backup.
- Cleaning tasks, except daily ones, show on the calendar on the day they are due.

## Run it

```
npm install
npm run dev          # start the app while working on it
npm test             # unit tests
npm run test:e2e     # drives the real app with a temporary, empty journal
npm run dist:win     # Windows installer, in dist/
npm run icon         # redraw build/icon.png after changing logo.svg
```

## Rust version

`src-tauri/` holds the same journal built with Rust ([Tauri](https://tauri.app)): the same interface, with the Electron backend rewritten and Windows' own WebView2 instead of a bundled browser. It installs as **My Journal Rust**, next to the Electron one, and keeps its own journal in `%APPDATA%\com.myjournal.rust`. To bring your journal over, export a backup from one and import it in the other. [COMPARISON.md](COMPARISON.md) has the measurements.

It needs [Rust](https://rustup.rs), the Visual Studio C++ build tools and the Windows SDK.

```
npm run rust:dev     # start the app while working on it
npm run rust:test    # backend tests
npm run rust:dist    # Windows installer, in src-tauri/target/release/bundle/nsis/
```

Without an installed Windows SDK, run them through `powershell -File scripts/rust.ps1 rust:dist` (see the top of that script).

To run the interface tests against it, set `RUST_APP` to the built `my-journal.exe` and run `npx playwright test app.spec rust.spec`.

## Releasing

Push a version tag and GitHub builds the Windows installer and two Mac `.dmg` files, built on macOS 15: `arm64` for Apple Silicon and `x64` for Intel, then publishes them as a release:

```
git tag v0.4.0
git push origin v0.4.0
```

The app takes its version number from the tag. **Actions > Release > Run workflow** builds the same files without publishing them. The Mac version can only be built this way, or on a Mac.

The apps are not signed with a paid certificate, so the first launch shows a warning:

- Windows: **More info > Run anyway**.
- Mac: **System Settings > Privacy & Security > Open Anyway**.

## Updating

Install the new version over the old one. Before changing the structure of your journal, the app keeps a copy next to it (`journal.db.v2.bak`).

## Licence and privacy

Open source under the [MIT licence](LICENSE). What the app stores and sends is described in [PRIVACY.md](PRIVACY.md); report security problems as explained in [SECURITY.md](SECURITY.md). The licences of the libraries it is built with are in [THIRD-PARTY-NOTICES.txt](THIRD-PARTY-NOTICES.txt) (`npm run notices` rewrites it after changing dependencies).

## Online search

Books (Open Library) and songs (iTunes) work as is. Movies need a free [TMDB API key](https://www.themoviedb.org/settings/api), pasted in the app's Settings.

## Where your data is

- Windows: `%APPDATA%\my-journal`
- Mac: `~/Library/Application Support/my-journal`

Use **Settings → Export backup** regularly.

## Adding a feature

1. Create a folder in `src/renderer/features/` with the page.
2. Add it to `src/renderer/features/registry.ts`, put it in a group in `features/groups.ts`, add an icon with the same id in `src/renderer/core/icons.tsx`, and a `nav.<id>` text to both files in `src/renderer/locales/`.
3. To store new data, add a migration at the end of `src/main/migrations.ts` (never edit an old one), add the methods to `src/shared/types.ts` and `src/main/api.ts`, and list new tables in `src/main/backup.ts`.

## Android

The Rust version also runs on Android 7 or later. On a tall screen it shows one page at a time.

Building needs the Android SDK and NDK, and the Rust Android targets
(`rustup target add aarch64-linux-android armv7-linux-androideabi`). Set `ANDROID_HOME`, `NDK_HOME` and `JAVA_HOME`, then:

```powershell
powershell -File scripts/rust.ps1 android:apk -- --target aarch64 armv7
```

The APK is written to `src-tauri/gen/android/app/build/outputs/apk/universal/release/`.

It is signed with the key named in `src-tauri/gen/android/keystore.properties` (`storeFile`, `keyAlias`, `password`),
which is not in git. Keep a copy of the key: Android only installs an update signed with the same one.

## Online journal (optional)

The journal stays on the device. Someone can also choose to keep a copy online, in Settings, to have it on
their other devices. The copy is encrypted on the device with a passphrase only they know. Pictures and files
are never uploaded; other devices say that they are elsewhere.

A change is saved online a couple of seconds after it is made, and Firestore tells the other open devices
right away. Nothing is asked again and again: listening costs a read when it starts and one for each save.

To turn this on in your builds:

1. At <https://console.firebase.google.com>, create a project (the free Spark plan is enough).
2. Under Authentication, enable the Email/Password sign-in method.
3. Create a Firestore database in production mode.
4. Paste [firebase/firestore.rules](firebase/firestore.rules) into the database's Rules tab and publish it.
5. In Project settings, copy the project ID and the web API key into
   [src/renderer/core/sync/config.ts](src/renderer/core/sync/config.ts), then build the apps again.

Never put a service account file in the app.
