# Deploying TruRando

The live site at `https://trurando.trujoedigital.com/` is served by the Cloudflare Worker **`trujoe-trurando`** (configured in `wrangler.toml` and `cloudflare/worker.mjs`), serving static assets from `dist/` via the `ASSETS` binding on route `trurando.trujoedigital.com/*` (zone `trujoedigital.com`).

## Manual Deploy

Use an existing `wrangler` login (for example via `npx wrangler@4 login` — never paste Cloudflare API keys or tokens into chat):

```bash
npm install --ignore-scripts --no-audit --no-fund
npm test
npm run privacy:audit
npm run build
npx wrangler@4 deploy
```

To verify the bundle without uploading, run:

```bash
npx wrangler@4 deploy --dry-run
```

(`package.json` also provides `"deploy:cf": "npm run build && wrangler deploy"` when `wrangler` is available on `PATH`.)

## Note on GitHub Pages

`.github/workflows/pages.yml` publishes to GitHub Pages, which does **not** update `https://trurando.trujoedigital.com/`. Always deploy via the Cloudflare Worker above to update the live domain.
