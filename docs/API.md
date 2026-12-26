# GitHub API usage & score formula

## Endpoints

RepoHealth uses the public GitHub REST API **without authentication**
(no token). Base URL: `https://api.github.com`.

| # | Endpoint | Used for | On 404 |
| --- | --- | --- | --- |
| 1 | `GET /repos/{owner}/{repo}` | Stars, forks, issues, license, archived/fork flags, dates, topics, description | Error: repo not found |
| 2 | `GET /repos/{owner}/{repo}/contributors?per_page=100` | Contributor count + top contributors | Treated as empty |
| 3 | `GET /repos/{owner}/{repo}/languages` | Language byte shares | Treated as empty |
| 4 | `GET /repos/{owner}/{repo}/readme` | README presence + size | No README |
| 5 | `GET /repos/{owner}/{repo}/contents/SECURITY.md` | Security policy presence | No policy |

One analysis = **at most 5 requests**; a comparison = at most 10.

### Rate limits

Unauthenticated requests are limited to **60 per hour per IP** by GitHub.
RepoHealth reads `x-ratelimit-remaining` / `x-ratelimit-reset` from response
headers, shows remaining quota in the sidebar, and on HTTP 403/429 explains
the limit and reset time instead of failing silently. Demo mode remains
available offline and while rate-limited.

### Error handling

| Situation | Behaviour |
| --- | --- |
| Repo not found / private (404) | Clear message; private repos need a token, which this app intentionally does not accept |
| Rate limited (403/429) | Message with reset time + demo-mode offer |
| Offline / network failure | Message + demo-mode offer |
| Enrichment endpoint fails | Analysis continues with that section empty |

## Health score formula (0–100)

Implemented in `assets/js/core.js` (`computeScore`) and unit-tested in
`tests/core.test.mjs`. The same formula is shown inside the app.

### Activity — 25 points
Days since `pushed_at`: ≤7 → 25, ≤30 → 21, ≤90 → 16, ≤180 → 10,
≤365 → 5, older → 1. Archived repositories score 0.

### Community — 20 points
`min(12, 4 × log10(stars + 1)) + min(8, 4 × log10(forks + 1))`
Log scale so small projects are not crushed by giants:
9 stars ≈ 4 pts, 999 stars = 12 pts (cap).

### Issue load — 15 points
Open issues: ≤10 → 15, ≤50 → 12, ≤200 → 9, ≤1000 → 5, more → 2.
This is a maintenance-burden proxy: these endpoints do not expose
closed-issue counts, so a true close-ratio is not available.

### Documentation — 20 points
README present → 12; README size ≥2 KB → +5 (≥500 B → +3, any → +1);
repository description → +3.

### Hygiene — 20 points
License → 8; not archived → 5; original repo (not a fork) → 3;
contributors ≥5 → 4, ≥2 → 3, exactly 1 → 1.

### Grades
85–100 Excellent · 70–84 Healthy · 55–69 Fair · 40–54 Needs attention ·
below 40 At risk.

### Honest limitations of the score
The score reads public metadata only. It cannot see code quality, test
coverage, review responsiveness or security posture. A feature-complete,
stable project may score low on activity while being perfectly safe to use;
a popular project may score high while carrying serious issues. Use the
score to compare candidates and spot neglected projects — then read the
checks and the repository itself before deciding.
