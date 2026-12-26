# Contributing to RepoHealth

Thanks for your interest! RepoHealth is a zero-dependency static site:
plain HTML, CSS and ES modules. No build step, no framework, no CDN.

## Getting started

```bash
git clone https://github.com/mohanrathodmr/repo-health.git
cd repo-health
# Serve the folder (ES modules + service worker need http, not file://)
npx serve . -l 8080        # or: python3 -m http.server 8080
# Open http://localhost:8080
```

## Running tests

```bash
node --test "tests/*.test.mjs"   # unit tests for the scoring core
npm run check                    # syntax-check every JS module
```

CI runs both on every push and pull request (`.github/workflows/ci.yml`).

## Project layout

| Path | Purpose |
| --- | --- |
| `index.html` | App shell, sidebar, six screens |
| `assets/css/styles.css` | All styling (dark slate + emerald, print CSS) |
| `assets/js/core.js` | Pure logic: parsing, scoring, checks, reports (unit-tested) |
| `assets/js/api.js` | GitHub public API client + demo data |
| `assets/js/store.js` | localStorage history persistence |
| `assets/js/charts.js` | Hand-rolled SVG charts |
| `assets/js/utils.js` | DOM helpers, debounce, toast, download |
| `assets/js/app.js` | UI wiring and rendering |
| `tests/` | Node built-in test runner suites |
| `docs/` | Architecture and API/formula documentation |

## Ground rules

1. **Transparency first.** Any score change must update the formula in
   `docs/API.md`, the in-app formula cards, and the unit tests together.
2. **No fake data.** Demo data must stay clearly labelled; never present
   sample numbers as real GitHub data.
3. **No heavy dependencies.** No CDN scripts, fonts or chart libraries.
4. **Respect the API budget.** Unauthenticated limit is 60 requests/hour.
   New endpoints need a strong justification.
5. **Accessibility.** Keep skip link, aria labels, visible focus and full
   keyboard operation working.

## Pull requests

- Keep PRs focused; describe the why, not just the what.
- Add or update tests for logic changes in `core.js`.
- Screenshots for UI changes are appreciated.
