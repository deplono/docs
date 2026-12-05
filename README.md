# deplono docs

Customer documentation for [deplono](https://deplono.com), built with
[Fumadocs](https://fumadocs.dev) on Next.js and published as a static site on GitHub Pages.

```sh
npm install
npm run dev            # http://localhost:3000
npm run build          # static export in out/
```

## Writing

Pages are MDX under `content/docs/`; each folder's `meta.json` sets the sidebar order. Keep pages
short and take every fact (flags, limits, endpoints) from the deplono code, not from memory.

`content/docs/cli/*.mdx` (except `index.mdx`) is generated from the CLI's own help:

```sh
DEPLONO_BIN=$(command -v deplono) node scripts/gen-cli-reference.mjs
```

Run it against the release the docs describe, and commit the result.

## Deploying

`.github/workflows/pages.yml` builds on every push to `main` and deploys `out/` to GitHub Pages
(Settings → Pages → Source: **GitHub Actions**). Pull requests only build.

The site is served at `https://deplono.github.io/docs/`. The workflow passes the base path that
`actions/configure-pages` reports, so moving to a custom domain needs no code change:

1. DNS: `docs.deplono.com  CNAME  deplono.github.io`
2. Settings → Pages → Custom domain: `docs.deplono.com`, then enforce HTTPS.
3. Re-run the workflow; the base path becomes empty.
