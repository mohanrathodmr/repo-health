# RepoHealth Architecture

RepoHealth is a zero-dependency static web app. There is no build step and
no backend: the browser talks directly to the public GitHub REST API, and
all persistence is `localStorage` on the user's device.

## Module map

```mermaid
flowchart TD
    HTML[index.html<br/>shell + 6 screens] --> APP[assets/js/app.js<br/>UI wiring + rendering]
    APP --> CORE[assets/js/core.js<br/>pure logic: parse, score,<br/>checks, report]
    APP --> API[assets/js/api.js<br/>GitHub API client + demo data]
    APP --> STORE[assets/js/store.js<br/>localStorage history]
    APP --> CHARTS[assets/js/charts.js<br/>SVG donut / bars / trend]
    APP --> UTILS[assets/js/utils.js<br/>DOM helpers, debounce, toast]
    API --> CORE
    STORE --> UTILS
    CHARTS --> UTILS
    API --> GH[(api.github.com<br/>public, no token)]
    TESTS[tests/core.test.mjs<br/>Node test runner] --> CORE
```

## Design decisions

1. **Pure core, thin UI.** All scoring, checks, parsing and report
   generation live in `core.js` with no DOM, fetch or storage access. The
   same module runs in the browser and under Node's test runner, so the
   formula is unit-tested exactly as shipped.
2. **Fail fast, degrade gracefully.** `api.js` fetches the repository first
   (404 / rate-limit surface immediately), then runs the four enrichment
   calls in parallel. A failed enrichment call degrades to empty data
   instead of failing the whole analysis.
3. **API budget awareness.** One analysis costs at most 5 of the 60
   unauthenticated requests/hour. Remaining quota from
   `x-ratelimit-remaining` is shown in the sidebar.
4. **No CDN, no framework.** Hand-rolled SVG charts, system font stack and
   ES modules keep the app fast, auditable and offline-capable.
5. **Honest data labelling.** Demo mode uses fictional repositories marked
   DEMO in the UI and in exports, and is never written to history.
6. **Accessibility.** Skip link, semantic landmarks, aria labels on
   icon-only controls, visible focus, keyboard navigation (`/` focuses the
   repo input, `Esc` closes dialogs), reduced-motion support, and print CSS
   that outputs only the report.

## Data flow

1. User enters `owner/repo` (or a GitHub URL) → `core.parseRepoInput`.
2. `api.analyzeRepo` fetches + normalises GitHub payloads.
3. `core.computeScore` and `core.buildChecks` produce score + checks.
4. `app.js` renders Analyze / Score / Checks / Export screens and saves a
   compact snapshot to history via `store.js`.
5. Compare runs two analyses in parallel; History charts snapshots over
   time; Export renders `core.buildMarkdownReport` for download/copy/print.

## Persistence

- Key: `repoHealth.history.v1` in `localStorage` (max 200 snapshots).
- Snapshot: repo name, score, grade, stars, forks, open issues,
  contributors, timestamp. Full API payloads are not stored.
- Import validates every entry before merging.

## PWA

`manifest.json` + `sw.js` cache the app shell for offline/demo use.
GitHub API requests are never cached — analysis data is always live.
