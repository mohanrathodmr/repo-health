# Method — how the RepoHealth score is built, and what it cannot say

This document is the reasoning behind the number. The formula itself is
short (see [API.md](API.md) and the "exact formula" panel in the app);
what needs defending is *why* those five factors, *why* those weights,
and *where the model is unfair*. If you only read one section, read
[What the score does not mean](#what-the-score-does-not-mean).

## The question the score answers

RepoHealth is built for one decision: *"I am about to depend on, learn
from, or contribute to a public repository I did not write. Is it
looked after, usable by a newcomer, and legally reusable — and how does
it compare with the alternative I am also considering?"*

That is deliberately narrower than "is this good software?" Public
metadata cannot answer the wider question, so the model does not
pretend to. Every input comes from five unauthenticated GitHub REST
calls (repository, contributors, languages, README, SECURITY.md), which
constrains the model to signals that are public, cheap, and checkable
by anyone who opens the same repository page.

## The model in one table

| Factor | Weight | Signal used | What it is a proxy for |
| --- | ---: | --- | --- |
| Activity | 25 | Days since last push (archived = 0) | Someone still maintains this |
| Community | 20 | Log-scaled stars (≤12) + forks (≤8) | Other people found it worth keeping |
| Issue load | 15 | Open issue count (bands) | Triage is keeping up |
| Documentation | 20 | README presence/size + description | A newcomer can start without reading source |
| Hygiene | 20 | Licence, not archived, not a fork, contributors | Legal reuse + no single point of failure |

Total is the rounded sum, clamped to 0–100. Grades: 85+ Excellent,
70+ Healthy, 55+ Fair, 40+ Needs attention, below 40 At risk.

## Why these weights

First, an honest disclosure: **the weights are a stated judgement, not
a fitted result.** There is no training set of "healthy" and "unhealthy"
repositories behind 25/20/15/20/20, and claiming otherwise would be
fabrication. What can be defended is the *ordering* and the *caps*,
which encode three design commitments:

1. **Abandonment is the biggest adoption risk, so Activity weighs most
   (25).** A brilliant library whose maintainer left two years ago
   still leaves you alone with its bugs and its future CVEs. Recency
   of the last push is a crude signal — a push is not a release, and a
   typo fix counts the same as a feature — but it is public, hard to
   fake for long, and available for every repo. Crude and universal
   beats precise and usually missing.

2. **Things the maintainer controls outweigh things the crowd controls
   (Documentation 20 + Hygiene 20 = 40 vs Community 20).** A solo
   student project can earn all 40 documentation/hygiene points on day
   one by writing a real README and picking a licence. It cannot earn
   community points quickly no matter how good it is. If popularity
   dominated, the score would mostly re-rank fame, and small projects
   — exactly the ones a student is likely to evaluate or contribute
   to — would all look "at risk" regardless of care.

3. **The most ambiguous signal gets the smallest weight (Issue load
   15).** A large open-issue count can mean neglect, but it can also
   mean the project is popular enough to attract reports, keeps
   feature requests open as a roadmap, or simply never closes stale
   threads. GitHub's `open_issues_count` also counts open pull
   requests, and these endpoints do not expose how many issues were
   closed, so a true close-ratio is unavailable. A signal this easy
   to misread should move the total, but never decide it.

Two deliberate double-counts are worth naming rather than hiding.
Archived status is penalised twice (Activity 0, and Hygiene loses its
5 "not archived" points) because archiving is the maintainer's own
declaration that the project is over — the strongest single fact the
API gives us. Stars and forks are correlated (popular projects get
both), so Community partly counts one underlying thing twice; the caps
(12 + 8) keep that from inflating beyond 20.

## Why a log scale for stars and forks

Star counts span orders of magnitude: a class project has 3, a
framework has 200,000. On a linear scale capped at, say, 1,000 stars,
almost every real repository would score near zero and the factor
would only distinguish giants from each other. A base-10 logarithm
turns *multiplication* into *addition*: every tenfold increase is
worth the same points.

`stars → min(12, 4 × log₁₀(stars + 1))`, `forks → min(8, 4 × log₁₀(forks + 1))`

| Stars | 0 | 9 | 99 | 999 | 9,999 | 99,999 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Points (of 12) | 0 | 4 | 8 | 12 | 12 | 12 |

| Forks | 0 | 9 | 99 | 999 |
| --- | ---: | ---: | ---: | ---: |
| Points (of 8) | 0 | 4 | 8 | 8 |

So the jump from 9 to 99 stars (+4) counts exactly as much as 99 to
999 (+4), and beyond ~1,000 stars / ~100 forks the factor saturates:
extra fame earns nothing. That saturation is the point. Community is
evidence that *somebody* vetted this project, and that evidence is
mostly in by a few hundred stars; the difference between 50,000 and
200,000 stars tells you about marketing, not maintenance. The `+1`
inside the log keeps zero stars at zero points instead of negative
infinity. Forks cap lower (8 vs 12) because forking is a weaker,
noisier endorsement — many forks are one-off experiments or mirrors.

The other factors use step bands instead of smooth curves (e.g.
activity 25/21/16/10/5/1 across recency bands). Steps are less
"accurate" but every point can be explained in one sentence in the UI,
and explainability is a feature of this tool, not a by-product. The
cost is cliff edges, discussed under limitations.

## Worked example (real arithmetic, fictional repo)

A small library: last push **12 days ago**, **340 stars**, **42
forks**, **37 open issues**, README of **3,277 bytes** with a
description, **MIT licence**, not archived, not a fork, **4
contributors**.

| Factor | Calculation | Points |
| --- | --- | ---: |
| Activity | 12 days → band ≤30d | 21 / 25 |
| Community | stars: 4·log₁₀(341) = 10.1 of 12; forks: 4·log₁₀(43) = 6.5 of 8 | 16.7 / 20 |
| Issue load | 37 open → band ≤50 | 12 / 15 |
| Documentation | README 12 + size ≥2 KB 5 + description 3 | 20 / 20 |
| Hygiene | licence 8 + not archived 5 + original 3 + 4 contributors 3 | 19 / 20 |
| **Total** | 21 + 16.7 + 12 + 20 + 19 = 88.7 → rounded | **89 — Excellent** |

Reading it back: this repo loses points only where a small project
honestly should — it is not pushed daily, its community is modest, and
one more contributor would complete hygiene. Nothing in the 89 says
the code is correct; it says the project is *kept*, *documented*, and
*reusable*.

### Two boundary cases that expose the model's bias

**A perfect newborn repo.** Pushed today, 3 stars, 0 forks, 0 issues,
full README + description, MIT, solo author: 25 + 2.4 + 15 + 20 + 17
= **79 (Healthy)**. Even doing everything right, a new project cannot
reach "Excellent" until a community and co-contributors exist. That is
partly fair (unproven is unproven) and partly an age tax — see below.

**A famous, quiet giant.** Last push 200 days ago, 50,000 stars, 5,000
forks, 800 open issues, full docs and hygiene: 5 + 20 + 5 + 20 + 20 =
**70 (Healthy)**. Fame and paperwork carry it to "Healthy" despite
nearly seven silent months. If you are choosing a dependency, the
breakdown — not the total — is where that warning lives. This is why
the UI always shows per-factor points and a "why it matters" line
instead of a lone number.

## Limitations and bias

- **New repositories are taxed.** Community (20) and the contributor
  slice of Hygiene (up to 4) are structurally unavailable at launch,
  capping a flawless new repo near 79 as shown above. Compare new
  repos with each other, not with five-year-old projects.
- **Feature-complete looks abandoned.** A stable utility that needs no
  changes loses Activity points every month. The checks list says
  "may be abandoned *or feature-complete* — verify" for exactly this
  reason; the score alone cannot tell the two apart.
- **Cliff edges.** Day 7 vs day 8 since push is a 4-point swing;
  50 vs 51 open issues is 3 points; a 2,047-byte vs 2,048-byte README
  is 2 points. Nothing real changes at those boundaries. Treat scores
  within ~5 points of each other as tied.
- **README size ≠ README quality.** A padded README scores like a good
  one, and excellent docs hosted on a website (with a one-line README
  pointing there) score poorly. The homepage check in the checks list
  partially compensates, but the factor itself only sees size.
- **Popularity is domain-biased.** Developer tools and frameworks
  collect stars; niche scientific, regional-language, or
  infrastructure projects may be vital and nearly starless. Community
  points measure visibility in GitHub's culture, not usefulness.
- **Solo maintainers are penalised** by the contributor slice even when
  they are responsive and reliable; bus-factor is a real risk, but it
  is a risk about the future, not a defect in the present work.
- **Forks and mirrors inherit confusing signals** — a fork's stars and
  issues partly describe the upstream project, hence the Hygiene
  deduction and the fork check.
- **Contributor count is capped by the API page** (first 100 fetched),
  so "100+" is a floor, not a census. It only affects the ≥5 band,
  which is already saturated by then.
- **The score is gameable (Goodhart's law).** Empty commits refresh
  Activity, bought stars inflate Community, closing issues without
  fixing them improves Issue load, and padding a README improves
  Documentation. The model is a screening aid for honest repos, not
  an audit that survives an adversary.
- **Weights are judgement, not measurement** (see above). A different
  reasonable person would choose 20/20/20/20/20 or weight security
  signals. Sensitivity: because no factor exceeds 25, moving 5 points
  of weight between factors rarely flips a comparison unless the two
  repos are already close — which is precisely the zone where you
  should read the checks instead of the total.

## What the score does NOT mean

- It is **not a code-quality measure.** No source is read, no tests are
  run, no coverage is known. Beautifully maintained repositories can
  contain bad code, and vice versa.
- It is **not a security assessment.** A SECURITY.md check exists, but
  dependency vulnerabilities, branch protection, signed releases and
  supply-chain posture are out of scope — that is what tools like
  OpenSSF Scorecard are for (see [RESEARCH.md](RESEARCH.md)).
- It is **not a probability.** 89 does not mean "89% likely to be
  maintained next year"; the number is not calibrated against outcomes.
- It is **not a licence-compatibility opinion.** Hygiene rewards
  *having* a licence; whether that licence fits your product is your
  legal question.
- It is **not an endorsement or a ranking of worth.** A 55-point niche
  library may be exactly the right dependency, and a 95-point
  framework may be wrong for your problem.

Use the score to *shortlist and compare*, the per-factor explanations
to see *where* points were lost, and the checks list plus the
repository itself to decide.

## How this could be validated (future work)

The honest next step is empirical: assemble repositories whose outcome
is known (later archived vs still active), score them at an earlier
snapshot, and test whether the total — and each factor — actually
separates the two groups better than stars alone. Until that study
exists, the weights remain an argued judgement, and this document is
the argument. Proposals to change weights should update this file,
[API.md](API.md), the in-app formula panel, and the unit tests
together — that rule is in [CONTRIBUTING.md](../CONTRIBUTING.md).
