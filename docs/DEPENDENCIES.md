# Third-party dependencies

Judge-Ready ships two runtime libraries (plus React's transitive packages) and two self-hosted fonts. Everything
else is a build or test tool and is not in the shipped bundle. Exact versions are pinned in `package-lock.json`;
the versions below are the ones installed when this list was checked.

## Runtime (in the shipped bundle)

| Package | Version range | License | Purpose |
|---|---|---|---|
| react | 18.3.1 (^18.3.1) | MIT | UI components |
| react-dom | 18.3.1 (^18.3.1) | MIT | Renders React in the browser |
| scheduler | 0.23.2 (via react-dom) | MIT | React's internal task scheduler (transitive, bundled) |
| loose-envify, js-tokens | 1.4.0, 4.0.0 (via react) | MIT | Transitive install-time packages of React; not part of the Vite bundle |

## Fonts (bundled as files in `src/ui/fonts/`, served from the app itself)

| Font | Files | License | Purpose |
|---|---|---|---|
| Libre Caslon Text (Pablo Impallari) | latin 400 and 700 woff2 | SIL Open Font License 1.1 (`src/ui/fonts/OFL-LibreCaslonText.txt`) | Headings and score numerals |
| Atkinson Hyperlegible Next (Braille Institute) | latin variable woff2 | SIL Open Font License 1.1 (`src/ui/fonts/OFL-AtkinsonHyperlegibleNext.txt`) | Body text |

The font files were taken from the Fontsource npm packages (`@fontsource/libre-caslon-text`,
`@fontsource-variable/atkinson-hyperlegible-next`, version 5.3.0) and copied into the repository; those packages are
not dependencies. No font is loaded from a CDN.

## Development only (not shipped)

| Package | Version range | License | Purpose |
|---|---|---|---|
| vite | 8.4.1 (^8.4.1) | MIT | Dev server and static build |
| @vitejs/plugin-react | 6.3.1 (^6.3.1) | MIT | React support for Vite |
| typescript | 5.9.3 (~5.9.3) | Apache-2.0 | Type checking (strict) |
| vitest | 5.1.2 (^5.1.2) | MIT | Unit tests |
| @types/react | 18.3.32 (^18.3.12) | MIT | React type definitions |
| @types/react-dom | 18.3.7 (^18.3.1) | MIT | React DOM type definitions |
| @types/node | 22.20.7 (^22.12.0) | MIT | Node types for the Vite config and tests |

QA screenshots were taken with Playwright and a local Chrome outside this repository; neither is a dependency.

## CI (only if GitHub Pages deployment is enabled)

`.github/workflows/pages.yml` uses GitHub's own actions: `actions/checkout`, `actions/setup-node`,
`actions/configure-pages`, `actions/upload-pages-artifact` and `actions/deploy-pages`.

## External services (called at runtime from the user's browser)

| Service | Used for | Auth |
|---|---|---|
| GitHub REST API (api.github.com) | `GET /repos/{owner}/{repo}`, `GET /repos/{owner}/{repo}/commits?per_page=100&sha={ref}`, `GET /repos/{owner}/{repo}/git/trees/{sha}?recursive=1` (3 requests per cold scan, 2 when the snapshot is cached) | None by default. An optional user token is sent only here, kept in memory only |
| raw.githubusercontent.com | `GET /{owner}/{repo}/{sha}/{path}` for up to 25 key text files | Never sent a token |

No analytics, cookies, web fonts from other sites, CDNs or other third-party services are used. Fetched files are
cached in the tab's memory only (never in browser storage) and can be cleared with the "Clear cache" button.
The bundled sample reports make no network requests.

## Data and assets

- `src/core/data/osiLicenses.ts`: a list of SPDX ids and names from the Open Source Initiative license list.
- `src/core/fixtures/*.json`: hand-made, fictional sample repositories written for this project.
