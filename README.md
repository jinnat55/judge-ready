# Judge-Ready

> Placeholder README. The final README (problem, demo link, setup, AI disclosure,
> third-party libraries, limitations, event-window statement) is written in a later pass.
> See `docs/ARCHITECTURE.md` for the build contract.

## Quick start

```bash
npm install
npm run dev      # local dev server
npm test         # unit tests (Vitest)
npm run build    # static build in dist/
```

## Try it without a repository

Open the app and choose **Try sample reports**, or add `#sample-weak` / `#sample-strong` to the URL. The samples are
bundled, fictional repositories: they work offline and make no network requests, and their results carry a
"DEMO DATA - NOT A LIVE REPOSITORY SCAN" banner.

## Privacy

- A scan sends three read-only requests to `api.github.com` (repository metadata, latest 100 commits, file tree) and
  downloads up to 25 files from `raw.githubusercontent.com`. Nothing else is contacted: no analytics, no cookies,
  fonts are bundled.
- An optional GitHub token is sent only to `api.github.com` and is forgotten when the scan ends.
- Fetched files are cached in the tab's memory for up to an hour so "Check again" is cheaper. They are never written
  to browser storage; reload the tab or press "Clear cache" in the footer to drop them.
- GitHub allows 60 requests per hour for unauthenticated REST API use; its secondary limits may differ.

## Deploy to GitHub Pages

`.github/workflows/pages.yml` builds with `VITE_BASE=/judge-ready/` and deploys `dist/`. It runs only after you set
repository Settings -> Pages -> Source to "GitHub Actions".

License: MIT (see `LICENSE`). AI use: see `docs/AI_DISCLOSURE.md`. Third-party libraries: see `docs/DEPENDENCIES.md`.
