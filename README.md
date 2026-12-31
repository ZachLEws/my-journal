# my-journal

A personal journal for Windows and Mac, in French and English: calendar, mood tracker, cleaning schedule, cinema, library and music. Everything is stored on your computer.

## Run it

```
npm install
npm run dev          # start the app while working on it
npm test             # unit tests
npm run test:e2e     # drives the real app with a temporary, empty journal
npm run dist:win     # Windows installer, in dist/
```

## Mac version

It can only be built on macOS. Push the repository to GitHub, open the **Actions** tab, run **Build installers** and download the `my-journal-macos-latest` file.

The app is not signed with an Apple certificate, so the first launch is blocked. Allow it in **System Settings → Privacy & Security → Open Anyway**.

## Online search

Books (Open Library) and songs (iTunes) work as is. Movies need a free [TMDB API key](https://www.themoviedb.org/settings/api), pasted in the app's Settings.

## Where your data is

- Windows: `%APPDATA%\my-journal`
- Mac: `~/Library/Application Support/my-journal`

Use **Settings → Export backup** regularly.

## Adding a feature

1. Create a folder in `src/renderer/features/` with the page.
2. Add it to `src/renderer/features/registry.ts`, and a `nav.<id>` text to both files in `src/renderer/locales/`.
3. To store new data, add a migration at the end of `src/main/migrations.ts` (never edit an old one), add the methods to `src/shared/types.ts` and `src/main/api.ts`, and list new tables in `src/main/backup.ts`.
