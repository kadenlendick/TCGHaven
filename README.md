# Pullbook

I keep track of my Pokémon cards in here. Scan one, see what it's worth, and the collection stays on this phone.

English cards only, from the free TCGdex API. No account and no scan limit.

## run it

```bash
npm install
npx expo start --web
```

Then open the localhost url. Scan opens the camera in the browser (localhost or https). You can still upload a photo. OCR loads Tesseract from a CDN the first time, so that part needs a network connection once. Appearance in Settings can follow the phone, or stay light or dark. The camera screen stays dark either way.

Cards are stored with a `game` field. Anything saved before that field existed loads as Pokemon. Lookup goes through a catalog interface; TCGdex is the Pokemon one.

```bash
npm test
```

## put it on netlify

```bash
npx expo export -p web
```

`netlify.toml` builds that and publishes `dist`. The `_redirects` file sends every path back to `index.html` so the router works. Drop the `dist` folder on Netlify if you don't want the git build.

The service worker caches the shell, card images, and TCGdex responses so it still opens offline after the first visit. It stays off on localhost unless you add `?sw=1`.

Collection data is in localStorage under `pullbook/state/v1`. Photos are in IndexedDB (`keyval-store` / `keyval`, keys like `idb:photo-...`). A backup from Settings is the same JSON, so an older copy of the app can still read it. Photos are not in the backup file.
