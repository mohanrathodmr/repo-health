# RepoHealth — GitHub Repository Health Analyzer

[![CI](https://github.com/mohanrathodmr/repo-health/actions/workflows/ci.yml/badge.svg)](https://github.com/mohanrathodmr/repo-health/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-emerald.svg)](LICENSE)
[![Zero dependencies](https://img.shields.io/badge/dependencies-0-blue.svg)](package.json)
[![Tests](https://img.shields.io/badge/unit%20tests-17%20passing-brightgreen.svg)](tests/core.test.mjs)
[![PWA](https://img.shields.io/badge/PWA-installable-5a0fc8.svg)](manifest.json)

Enter any public `owner/repo` and get a **transparent 0–100 health score**,
pass/warn/fail checks with explanations, a side-by-side comparison, score
history with trends, and exportable reports — using the **real public GitHub
API, no token required**. The exact scoring formula is shown in the app,
documented in [docs/API.md](docs/API.md), and unit-tested.

**Live demo:** https://repo-health-scorpion21.vercel.app/
Open it and click **Demo** to see every screen with clearly labelled
sample data, or analyze a real repository right away.

## Features

| Module | What it does |
| --- | --- |
| 🔎 **Analyze** | Fetches real data for any public repo (repository, contributors, languages, README, SECURITY.md) with language chart, top contributors and key stats |
| ◎ **Health Score** | 0–100 score across activity (25), community (20), issue load (15), documentation (20) and hygiene (20) — every point explained with a per-factor "why it matters", formula displayed |
| ✓ **Checks List** | 11 pass/warn/fail checks grouped by activity, documentation, security & legal, and community, each with a plain-English explanation |
| ⇄ **Compare** | Two repositories side by side: donuts, head-to-head table with better-value highlighting, category charts |
| ↺ **History** | Every analysis saved locally; score-trend chart, debounced search, re-analyze, delete, JSON import/export |
| ⤓ **Export** | Markdown report (download or copy), JSON download, print/PDF via print CSS |
| 🎭 **Demo mode** | Fictional, clearly labelled sample data for offline or rate-limited exploration; never saved to history |
| 📱 **PWA** | Installable, app shell cached for offline use; API data always live |

### Feature matrix

| Capability | RepoHealth |
| --- | --- |
| Real GitHub API data (no token) | ✅ |
| Transparent, documented score formula | ✅ |
| Unit-tested scoring core | ✅ 17 tests |
| Compare two repos | ✅ |
| History + trend chart (local only) | ✅ |
| Markdown / JSON / print export | ✅ |
| Works offline (demo mode + cached shell) | ✅ |
| Accounts, tracking, ads | ❌ never |
| Private repositories | ❌ public API only, by design |
| Runtime dependencies / CDN | ❌ zero |

## How it works

```mermaid
flowchart LR
    U[You enter owner/repo] --> P[core.js<br/>parse input]
    P --> A[api.js<br/>5 GitHub API calls]
    A --> GH[(api.github.com)]
    GH --> N[Normalise payloads]
    N --> S[core.js<br/>computeScore + buildChecks]
    S --> UI[app.js<br/>score · checks · charts]
    S --> H[(localStorage<br/>history)]
    S --> E[Markdown / JSON / print export]
```

Full details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) ·
Endpoints + formula: [docs/API.md](docs/API.md) ·
Why these weights: [docs/METHOD.md](docs/METHOD.md) ·
Problem & existing tools: [docs/RESEARCH.md](docs/RESEARCH.md)

## Score formula (summary)

| Category | Max | Basis |
| --- | ---: | --- |
| Activity | 25 | Days since last push (≤7d = 25 … >365d = 1; archived = 0) |
| Community | 20 | Log-scaled stars (≤12) + forks (≤8) |
| Issue load | 15 | Open issues (≤10 = 15 … >1000 = 2) |
| Documentation | 20 | README presence/size + description |
| Hygiene | 20 | License, not archived, not a fork, contributor count |

Grades: 85+ Excellent · 70+ Healthy · 55+ Fair · 40+ Needs attention ·
below 40 At risk. The score reads public metadata only — it cannot judge
code quality or maintainer responsiveness. Use it to compare and to spot
neglected projects, then read the checks. Every breakdown row in the app
shows the arithmetic **and** a "why it matters" explanation for that
factor; [docs/METHOD.md](docs/METHOD.md) argues the weights (including a
worked example, the log-scale rationale, bias against new repos, and
what the score does **not** mean), and [docs/RESEARCH.md](docs/RESEARCH.md)
covers the problem and how this differs from OpenSSF Scorecard and
GitHub's own insights.

## Install & run

No build step and no dependencies. You only need a static file server
(ES modules and the service worker require `http://`, not `file://`):

```bash
git clone https://github.com/mohanrathodmr/repo-health.git
cd repo-health

# Option A: Node
npx serve . -l 8080

# Option B: Python
python3 -m http.server 8080

# Then open http://localhost:8080
```

**Deploy:** push to GitHub and enable GitHub Pages (Settings → Pages →
deploy from `main`, root folder). Any static host works.

## Usage

1. Type `owner/repo` (or paste a GitHub URL) and click **Analyze** —
   or press `/` anywhere to jump to the input.
2. Read the **Health Score** breakdown and **Checks List**.
3. **Compare** two candidates before adopting a library.
4. Re-analyze over time; **History** charts the trend.
5. **Export** a Markdown report into an issue, PR or your notes.

**Rate limit:** GitHub allows 60 unauthenticated requests/hour per IP.
One analysis uses at most 5. The menu shows remaining quota, errors
explain the reset time, and Demo mode works regardless.

## Tests

```bash
node --test "tests/*.test.mjs"   # 17 unit tests, Node built-in runner
npm run check                    # syntax-check all JS modules
python3 -m unittest discover -s cli -v   # 11 CLI tests, offline fixtures
```

CI (`.github/workflows/ci.yml`) runs the JS tests, the Python CLI tests,
a SQLite schema check and a Docker build on every push and pull request.

## Tech stack (honest)

| Layer | Technology | Notes |
| --- | --- | --- |
| Web app | Vanilla JavaScript (ES modules), HTML, CSS | 6 JS modules, zero dependencies, no build step, no CDN. Hand-rolled SVG charts. Google Fonts (Space Grotesk / Inter / JetBrains Mono) is the only external asset besides Unsplash hero/feature photos. |
| Data | GitHub public REST API | 5 endpoints per analysis, unauthenticated, no token. History in `localStorage` only. |
| CLI | Python 3.10+ standard library | `cli/repohealth.py` — same scoring formula, terminal report or `--json`. No pip installs. |
| Database (optional) | SQL (`sql/schema.sql`) | SQLite/PostgreSQL-compatible snapshot-history schema for durable, queryable history. The web app itself uses no database. |
| Packaging | Shell + Docker | `install.sh` puts the CLI on your PATH; `Dockerfile` (python:3.12-alpine) serves the web app and can run the CLI. |
| CI | GitHub Actions | Node tests + Python tests + schema check + Docker build. |
| Hosting | Vercel (static) | Any static host works. |

## Command-line interface

Same score, in your terminal — Python standard library only:

```bash
python3 cli/repohealth.py facebook/react          # live GitHub API
python3 cli/repohealth.py vuejs/core --json       # machine-readable
python3 cli/repohealth.py --fixture cli/fixtures/healthy.json   # offline
./install.sh                                      # install as `repohealth`
repohealth torvalds/linux
```

Set `GITHUB_TOKEN` in the environment to raise the API rate limit; the
token is never stored or printed. For durable history, load
`sql/schema.sql` into SQLite/PostgreSQL and store `--json` output per run.

## Docker

```bash
docker build -t repohealth .
docker run --rm -p 8080:8080 repohealth        # web app on :8080
docker run --rm repohealth python3 cli/repohealth.py facebook/react
```

## Project structure

```
repo-health/
├── index.html                  # Cinematic hero + 6 screens
├── manifest.json · icon.svg · sw.js   # PWA
├── assets/
│   ├── css/styles.css          # Cinematic navy-black + electric lime, print CSS
│   └── js/
│       ├── app.js              # UI wiring + rendering
│       ├── core.js             # Pure logic (unit-tested)
│       ├── api.js              # GitHub API client + demo data
│       ├── store.js            # localStorage history
│       ├── charts.js           # Hand-rolled SVG charts
│       └── utils.js            # Helpers (debounce, toast, …)
├── tests/core.test.mjs         # 17 unit tests
├── cli/repohealth.py           # Python CLI (stdlib only, same formula)
├── cli/test_repohealth.py      # 11 offline CLI tests + fixtures/
├── sql/schema.sql              # Optional snapshot-history schema
├── install.sh · Dockerfile     # CLI installer · container image
├── docs/ARCHITECTURE.md · docs/API.md
├── docs/METHOD.md · docs/RESEARCH.md   # Why the weights / problem & prior tools
└── .github/                    # CI workflow + issue/PR templates
```

## Contributing

Contributions are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md).
Ground rules: score changes update docs + tests together, demo data stays
labelled, no new dependencies or CDN assets, accessibility is preserved.
Please also read the [Code of Conduct](CODE_OF_CONDUCT.md) and
[Security Policy](SECURITY.md). Planned ideas live in
[ROADMAP.md](ROADMAP.md); changes are logged in [CHANGELOG.md](CHANGELOG.md).

## Maintainer

Built and maintained by **Mohan Rathod**
([@mohanrathodmr](https://github.com/mohanrathodmr)) — final-year B.E.
CSE (AI & ML) student building open-source tools for students and developers.

## License

[MIT](LICENSE) © 2026 Mohan Rathod. Not affiliated with GitHub.
