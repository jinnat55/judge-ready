# Third-party dependencies

Judge-Ready ships only two runtime libraries. Everything else is a build or test tool and is not in the shipped bundle.
Exact versions are pinned in `package-lock.json`.

## Runtime (in the shipped bundle)

| Package | Version range | License | Purpose |
|---|---|---|---|
| react | ^18.3.1 | MIT | UI components |
| react-dom | ^18.3.1 | MIT | Renders React in the browser |

## Development only (not shipped)

| Package | Version range | License | Purpose |
|---|---|---|---|
| vite | ^8.4.1 | MIT | Dev server and static build |
| @vitejs/plugin-react | ^6.3.1 | MIT | React support for Vite |
| typescript | ~5.9.3 | Apache-2.0 | Type checking (strict) |
| vitest | ^5.1.2 | MIT | Unit tests |
| @types/react | ^18.3.12 | MIT | React type definitions |
| @types/react-dom | ^18.3.1 | MIT | React DOM type definitions |
| @types/node | ^22.12.0 | MIT | Node types for the Vite config |

## External services (called at runtime from the user's browser)

| Service | Used for | Auth |
|---|---|---|
| GitHub REST API (api.github.com) | Repository metadata, commit list, file tree (3 requests per scan) | None by default. An optional user token is kept in memory only |
| raw.githubusercontent.com | Reading up to 25 key text files | None |

No analytics, fonts, CDNs or other third-party services are used.

## Data and assets

- `src/core/data/osiLicenses.ts`: a list of SPDX ids and names from the Open Source Initiative license list.
- `src/core/fixtures/*.json`: hand-made, fictional sample repositories written for this project.
