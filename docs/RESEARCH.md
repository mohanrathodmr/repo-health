# Research notes — the problem, existing tools, and where RepoHealth fits

This document records why RepoHealth exists, what already existed
before it, and — honestly — where those tools are better. It is a
design rationale, not a claim of invention: scoring repositories from
public signals is an established idea. RepoHealth's contribution is a
specific combination (explainable weighted model + zero-setup browser
tool + comparison/history) aimed at a specific user. The model itself
is defended in [METHOD.md](METHOD.md).

## The problem

Choosing an open-source dependency, a library to learn from, or a
project to contribute to is a recurring decision for students and
developers, and the raw material for it is scattered. A GitHub repo
page shows stars, forks, issues, licence and last-commit date, but as
separate numbers with no shared scale. Comparing two candidates means
holding ten numbers in your head across two tabs, and a beginner has
no intuition for whether "340 stars, 37 open issues, pushed 12 days
ago" is good, normal, or a warning.

Three concrete moments motivated this project:

1. **Adopting a library** for a college or portfolio project, where
   picking an abandoned package costs days later.
2. **Choosing where to contribute** (hackathons, open-source programs,
   a first PR), where an unmaintained repo means the PR is never read.
3. **Auditing your own repo** before putting it on a résumé or
   LinkedIn, where missing licence/README/description are cheap to fix
   once someone points at them.

In all three, the user needs a *fast, explainable* judgement they can
act on and learn from — not an enterprise risk report. And in the
student context specifically, the tool must work with no installation,
no account, and no API token, because every setup step is a place a
beginner stops.

## What already exists (and where it is better)

| Tool | What it does well | Why it does not fully cover the moments above |
| --- | --- | --- |
| **GitHub Insights & community profile** (built into GitHub) | Authoritative first-party data: contributors, traffic (owner-only), community checklist (README, licence, code of conduct…). | Shows raw numbers and a checklist, but no combined, comparable score across two repos, and no history/trend for a repo you do not own. You still do the weighing yourself. |
| **OpenSSF Scorecard** ([scorecard.dev](https://scorecard.dev/)) | The serious tool for *security posture*: checks such as branch protection, pinned dependencies, token permissions, dangerous workflows, maintained status. Backed by the OpenSSF, widely used in supply-chain programmes. | Security is only one slice of "should I adopt/learn/contribute". It is primarily a CLI / GitHub Action workflow rather than a zero-setup page a student opens, and its checks assume you can act on CI configuration — overkill, and partly invisible, for evaluating someone else's small library. |
| **Dependency-graph services** (e.g. deps.dev, Libraries.io) | Map package ecosystems: versions, dependents, licences across registries. Excellent for "what depends on this and is it current". | Package-centric rather than repository-centric: a project without a published package (most student/contribution targets) is thin or absent, and the output is data to interpret, not an explained verdict. |
| **Commercial risk/advisor products** (e.g. Snyk Advisor, Socket) | Deep vulnerability and supply-chain analysis, popularity/maintenance scores, organisation dashboards. | Built and priced for companies managing dependency risk; account-based, and their scoring is a product feature rather than a published formula you can read, test, and argue with. |

Honest summary: for security, use Scorecard; for ecosystem data, use
deps.dev/Libraries.io; for company supply-chain risk, use the
commercial tools. RepoHealth does not replace any of them and says so
in [METHOD.md](METHOD.md#what-the-score-does-not-mean).

## The gap RepoHealth aims at

Between "raw numbers on the repo page" and "professional security /
supply-chain tooling" there is a small, real gap: **a beginner opens
one page, types `owner/repo`, and gets an explained judgement plus a
side-by-side comparison, with nothing to install and no token to
create.** The design choices follow from that gap:

- **Explainable over precise.** The exact formula is printed in the
  app, every breakdown row carries the arithmetic *and* a "why it
  matters" line, and the weights are argued in METHOD.md — including
  the admission that they are judgement, not a fitted model. A score
  a student cannot interrogate teaches them nothing.
- **Browser-only, no token, no backend.** Five unauthenticated GitHub
  REST calls per analysis; history lives in `localStorage`. The cost
  is real and stated in the app: GitHub's 60 requests/hour/IP limit,
  public repos only. The benefit is that the tool works for anyone
  with a link, and there is no server holding user data.
- **Comparison and history, not just a snapshot.** Adoption decisions
  are relative ("which of these two?") and maintenance is a trend
  ("is it slowing down?"), so compare view and local score history
  are core, not extras.
- **Checks list alongside the score.** A single number hides *what to
  fix*; the pass/warn/fail checks (licence, SECURITY.md, topics,
  homepage…) turn the same data into actions for maintainers auditing
  their own repo.
- **Demo mode with labelled fictional data**, so the tool can be
  explored offline or while rate-limited without faking a real result.

## Design principles that came out of this research

1. Never present a number without its breakdown and reasoning.
2. Never claim more than public metadata can support; name the
   stronger tool for the deeper question.
3. Zero setup beats more features: no token, no account, no build
   step, zero runtime dependencies.
4. Small and new projects must be able to score respectably by doing
   controllable things well (docs, licence), so the tool does not
   merely re-rank fame — hence log-scaled community points with caps.
5. Everything the score does is unit-tested and documented in the
   repo, so a disagreement with the weights can become a pull request
   instead of an argument about a black box.

## Open research questions / future work

- **Validation:** does the score actually predict later archiving or
  abandonment better than stars alone? (Study design sketched in
  METHOD.md.) Until tested, predictive claims are explicitly not made.
- **Better issue signal:** with a token or the GraphQL API, closed-issue
  counts and median response time would replace the crude open-count
  proxy — at the cost of the no-token principle. Worth measuring
  whether the improvement justifies an optional-token mode.
- **Release cadence:** tags/releases are a stronger maintenance signal
  than pushes for libraries; adding them costs another API call from
  the 60/hour budget, so the trade-off needs data, not vibes.
- **Fairness across project types:** documentation sites, datasets,
  and monorepos have different "healthy" shapes. Category-aware
  weighting is tempting but risks unexplainable complexity.
- **User study:** do beginners make better adoption choices with the
  breakdown than with the total alone? The UI bets yes; that bet is
  testable.

## References

- OpenSSF Scorecard — <https://scorecard.dev/> and
  <https://github.com/ossf/scorecard>
- GitHub REST API documentation — <https://docs.github.com/en/rest>
  (rate limits, `open_issues_count` including pull requests, and the
  endpoints listed in [API.md](API.md))
- deps.dev — <https://deps.dev/> · Libraries.io —
  <https://libraries.io/>
- RepoHealth method and limitations — [METHOD.md](METHOD.md)
