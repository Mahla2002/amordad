<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Amordad project notes

- Core logic lives in `src/lib` and is pure TypeScript with unit tests in `src/lib/__tests__` (`npm test`). Keep UI code out of it.
- Data lives in `src/data/*.json` (species, zones, soils, crops, irrigation, sources). Every user-facing string needs both `fa` and `en`, in `src/i18n/` or in the data's `{fa, en}` fields.
- Pages live under `src/app/[lang]/`; `/` redirects to `/fa`.
- MapLibre's worker is copied into `public/` by `scripts/copy-maplibre-worker.mjs` (runs before `dev` and `build`).
