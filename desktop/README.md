# Stabborn as a download

The itch.io build in its own window. Everything played alone works with no internet; online play still needs it.

```sh
npm run export:html5             # the game, as itch.io gets it
npm ci --prefix desktop
npm run build --prefix desktop   # dist/desktop/Stabborn-win32-x64
```

Zip that folder to share it. The **Windows app** workflow does the same, plays the result on Windows with the internet
cut off, and leaves the app on the run's page for 14 days. It publishes nothing.

- The app isn't signed, so Windows may show "Windows protected your PC" the first time. **More info**, then
  **Run anyway**, opens it.
- `npm run build --prefix desktop -- darwin arm64` makes a Mac app, but an unsigned one gets a malware warning.
- F11 switches full screen.
- An old download playing online against a newer server can disagree about the rules. Update the download with the
  itch.io build.
