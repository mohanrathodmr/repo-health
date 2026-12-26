# Security Policy

## Supported versions

| Version | Supported |
| --- | --- |
| 1.x | ✅ |

## Reporting a vulnerability

Please report security issues privately to the maintainer, Mohan Rathod,
through GitHub (profile: https://github.com/mohanrathodmr) rather than
opening a public issue. Include steps to reproduce and the potential impact.
You can expect an initial response within a few days.

## Security notes for this project

- RepoHealth is a static site. It has **no backend, no accounts and no
  tokens**. It only calls the public GitHub REST API
  (`https://api.github.com`) without authentication.
- Analysis history is stored only in your browser's `localStorage`.
- Repository metadata returned by GitHub is HTML-escaped before rendering.
- Never paste a GitHub personal access token into this app — it does not
  need one, and no field accepts one.
