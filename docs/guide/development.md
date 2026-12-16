# Local development

This repo follows the official Payload plugin layout: plugin in `src/`, sandbox in `dev/`.

This page is for contributors working in a checkout of the repository (the documentation and `dev/` sandbox are not part of the npm tarball). The sandbox walkthrough is `dev/README.md` in the repo.

```bash
npm install
cp dev/.env.example dev/.env
npm run generate:importmap
npm run dev
```

| URL | Purpose |
| --- | --- |
| `http://localhost:3000/admin` | Payload admin (`dev@payloadcms.com` / `test`) |
| `http://localhost:3000` | Frontend demo (locked page password: `secret`) |

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Next.js sandbox (plugin via path aliases → `src/`) |
| `npm test` | Unit + e2e |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run validate` | tests + typecheck + doctor fixtures |
| `npm run docs:dev` | VitePress docs locally |
| `npm run docs:build` | Static site → `docs/.vitepress/dist` |
| `npm run generate:importmap` | Refresh admin import map (needed after Field path changes) |

## Package layout

```text
src/           plugin source
dev/           official-style Payload Next sandbox
docs/          this documentation site (VitePress)
tests/         unit + live e2e
fixtures/      doctor consumer fixtures
scripts/       doctor CLI
```
