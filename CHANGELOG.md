# Changelog

All notable changes to RepoHealth are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- `docs/METHOD.md`: transparent weighted health model — why activity 25,
  community 20, issue load 15, documentation 20, hygiene 20; log-scale
  rationale; worked example; limitations/bias (incl. new repositories);
  what the score does not mean.
- `docs/RESEARCH.md`: problem framing, honest comparison with OpenSSF
  Scorecard, GitHub Insights and dependency services, and the
  explainable no-token browser niche.
- Per-factor "why it matters" explanation on every score breakdown row
  (and in Markdown exports), sourced from `CATEGORY_WHY` in
  `assets/js/core.js`; 17th unit test guards it.

## [1.0.0] — 2026-12-26

### Added
- Analyze any public GitHub repository via the public REST API (no token):
  repository, contributors, languages, README and SECURITY.md endpoints.
- Transparent 0–100 health score across five categories (activity,
  community, issue load, documentation, hygiene) with the exact formula
  shown in-app and in `docs/API.md`.
- Pass/warn/fail checks list grouped by activity, documentation,
  security & legal, and community, each with an explanation.
- Side-by-side comparison of two repositories with category charts.
- Local analysis history with score-trend chart, search, re-analyze,
  delete, and JSON import/export.
- Markdown, JSON and print/PDF report export.
- Clearly labelled demo mode (single repo and comparison) for offline or
  rate-limited exploration.
- Graceful handling of 404, rate-limit (with reset time) and offline errors,
  plus a live remaining-requests indicator.
- PWA manifest and service worker (app shell cached; API always live).
- Modular ES-module architecture, 16 unit tests for the scoring core,
  and GitHub Actions CI.
