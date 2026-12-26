#!/usr/bin/env python3
"""RepoHealth CLI — GitHub repository health score in your terminal.

Python 3 standard library only (urllib, json, argparse): no pip installs.
Uses the same transparent 0-100 formula as the web app (assets/js/core.js):
Activity 25, Community 20, Issue load 15, Documentation 20, Hygiene 20.

Usage:
    python3 cli/repohealth.py facebook/react
    python3 cli/repohealth.py https://github.com/vuejs/core --json
    python3 cli/repohealth.py --fixture cli/fixtures/healthy.json   # offline

Unauthenticated GitHub API limit: 60 requests/hour per IP.
Each analysis uses up to 5 requests. Set GITHUB_TOKEN to raise the limit
(the token is read from the environment only, never stored or printed).
"""

from __future__ import annotations

import argparse
import json
import math
import os
import re
import sys
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

API_BASE = "https://api.github.com"
USER_AGENT = "RepoHealth-CLI (https://github.com/mohanrathodmr/repo-health)"


class GitHubError(Exception):
    """A user-facing GitHub API failure (not found, rate limit, offline)."""


def parse_repo_input(raw: str) -> tuple[str, str] | None:
    """Parse 'owner/repo' or a GitHub URL into (owner, repo), else None."""
    text = raw.strip()
    text = re.sub(r"^https?://(www\.)?github\.com/", "", text, flags=re.I)
    text = re.sub(r"^github\.com/", "", text, flags=re.I)
    text = re.split(r"[?#]", text)[0]
    text = re.sub(r"\.git$", "", text).rstrip("/")
    parts = [p.strip() for p in text.split("/") if p.strip()]
    if len(parts) < 2:
        return None
    owner, repo = parts[0], parts[1]
    if not re.fullmatch(r"[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?", owner):
        return None
    if not re.fullmatch(r"[A-Za-z0-9._-]+", repo) or repo in {".", ".."}:
        return None
    return owner, repo


def fetch_json(path: str, *, allow_404: bool = False):
    """GET one GitHub API path and return parsed JSON (None on allowed 404)."""
    request = urllib.request.Request(
        API_BASE + path,
        headers={
            "Accept": "application/vnd.github+json",
            "User-Agent": USER_AGENT,
            **({"Authorization": f"Bearer {os.environ['GITHUB_TOKEN']}"}
               if os.environ.get("GITHUB_TOKEN") else {}),
        },
    )
    try:
        with urllib.request.urlopen(request, timeout=20) as response:
            return json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as err:
        if err.code == 404:
            if allow_404:
                return None
            raise GitHubError(
                "Repository not found. Check the owner/repo spelling — "
                "private repositories are not visible without a token."
            ) from err
        if err.code in (403, 429):
            raise GitHubError(
                "GitHub API rate limit reached (60 requests/hour without a "
                "token). Wait a while, or set GITHUB_TOKEN."
            ) from err
        raise GitHubError(f"GitHub API returned HTTP {err.code}. Try again shortly.") from err
    except (urllib.error.URLError, TimeoutError) as err:
        raise GitHubError(
            "Could not reach api.github.com. Check your internet connection, "
            "or run with --fixture for an offline sample."
        ) from err


def normalise(repo_json: dict, contributors, readme, security_file) -> dict:
    """Normalise raw GitHub payloads into the shape the scorer expects."""
    licence = (repo_json.get("license") or {})
    spdx = licence.get("spdx_id")
    return {
        "full_name": repo_json.get("full_name", ""),
        "description": repo_json.get("description") or "",
        "stars": repo_json.get("stargazers_count") or 0,
        "forks": repo_json.get("forks_count") or 0,
        "open_issues": repo_json.get("open_issues_count") or 0,
        "license": spdx if spdx and spdx != "NOASSERTION" else licence.get("name"),
        "archived": bool(repo_json.get("archived")),
        "is_fork": bool(repo_json.get("fork")),
        "pushed_at": repo_json.get("pushed_at"),
        "has_readme": bool(readme),
        "readme_size": (readme or {}).get("size") or 0,
        "has_security_policy": bool(security_file),
        "contributors_count": len(contributors) if isinstance(contributors, list) else 0,
    }


def days_since(iso_date: str | None, now: datetime | None = None) -> float:
    """Whole days since an ISO timestamp; infinity if missing/invalid."""
    if not iso_date:
        return math.inf
    try:
        then = datetime.fromisoformat(iso_date.replace("Z", "+00:00"))
    except ValueError:
        return math.inf
    now = now or datetime.now(timezone.utc)
    return max(0, math.floor((now - then).total_seconds() / 86400))


def grade_for(total: int) -> str:
    """Map a 0-100 score to its grade label (same bands as the web app)."""
    if total >= 85:
        return "Excellent"
    if total >= 70:
        return "Healthy"
    if total >= 55:
        return "Fair"
    if total >= 40:
        return "Needs attention"
    return "At risk"


def _round1(value: float) -> float:
    return round(value * 10) / 10


def compute_score(repo: dict, now: datetime | None = None) -> dict:
    """Compute the transparent 0-100 health score. Mirrors core.js exactly."""
    breakdown = []

    days = days_since(repo.get("pushed_at"), now)
    if repo.get("archived"):
        activity, detail = 0, "Repository is archived, so activity scores 0."
    else:
        activity = (25 if days <= 7 else 21 if days <= 30 else 16 if days <= 90
                    else 10 if days <= 180 else 5 if days <= 365 else 1)
        detail = (f"Last push {'today' if days == 0 else f'{int(days)} day(s) ago'}. "
                  "Scale: <=7d=25, <=30d=21, <=90d=16, <=180d=10, <=365d=5, older=1.")
    breakdown.append({"key": "activity", "label": "Activity", "max": 25,
                      "points": activity, "detail": detail})

    star_pts = min(12, 4 * math.log10((repo.get("stars") or 0) + 1))
    fork_pts = min(8, 4 * math.log10((repo.get("forks") or 0) + 1))
    breakdown.append({
        "key": "community", "label": "Community", "max": 20,
        "points": _round1(star_pts + fork_pts),
        "detail": (f"{repo.get('stars') or 0:,} stars -> {_round1(star_pts)}/12, "
                   f"{repo.get('forks') or 0:,} forks -> {_round1(fork_pts)}/8 (log scale)."),
    })

    open_issues = repo.get("open_issues") or 0
    issues = (15 if open_issues <= 10 else 12 if open_issues <= 50
              else 9 if open_issues <= 200 else 5 if open_issues <= 1000 else 2)
    breakdown.append({
        "key": "issues", "label": "Issue load", "max": 15, "points": issues,
        "detail": f"{open_issues:,} open issues. Scale: <=10=15, <=50=12, <=200=9, <=1000=5, more=2.",
    })

    docs, parts = 0, []
    if repo.get("has_readme"):
        docs += 12
        parts.append("README present +12")
        size = repo.get("readme_size") or 0
        if size >= 2048:
            docs += 5; parts.append("README >=2 KB +5")
        elif size >= 500:
            docs += 3; parts.append("README >=500 B +3")
        else:
            docs += 1; parts.append("small README +1")
    else:
        parts.append("no README +0")
    if (repo.get("description") or "").strip():
        docs += 3; parts.append("description +3")
    else:
        parts.append("no description +0")
    breakdown.append({"key": "docs", "label": "Documentation", "max": 20,
                      "points": docs, "detail": " · ".join(parts) + "."})

    hygiene, parts = 0, []
    if repo.get("license"):
        hygiene += 8; parts.append(f"license ({repo['license']}) +8")
    else:
        parts.append("no license +0")
    if not repo.get("archived"):
        hygiene += 5; parts.append("not archived +5")
    else:
        parts.append("archived +0")
    if not repo.get("is_fork"):
        hygiene += 3; parts.append("original repo +3")
    else:
        parts.append("fork +0")
    contributors = repo.get("contributors_count") or 0
    if contributors >= 5:
        hygiene += 4; parts.append(f"{contributors}+ contributors +4")
    elif contributors >= 2:
        hygiene += 3; parts.append(f"{contributors} contributors +3")
    elif contributors == 1:
        hygiene += 1; parts.append("1 contributor +1")
    else:
        parts.append("no contributor data +0")
    breakdown.append({"key": "hygiene", "label": "Hygiene", "max": 20,
                      "points": hygiene, "detail": " · ".join(parts) + "."})

    total = max(0, min(100, round(sum(b["points"] for b in breakdown))))
    return {"total": total, "grade": grade_for(total), "breakdown": breakdown}


def analyze(owner: str, repo: str) -> dict:
    """Fetch the five public endpoints for one repo and score it."""
    base = f"/repos/{owner}/{repo}"
    repo_json = fetch_json(base)
    contributors = _safe(lambda: fetch_json(f"{base}/contributors?per_page=100", allow_404=True), [])
    readme = _safe(lambda: fetch_json(f"{base}/readme", allow_404=True), None)
    security = _safe(lambda: fetch_json(f"{base}/contents/SECURITY.md", allow_404=True), None)
    normalised = normalise(repo_json, contributors, readme, security)
    return {"repo": normalised, "score": compute_score(normalised),
            "analyzed_at": datetime.now(timezone.utc).isoformat()}


def _safe(fn, fallback):
    try:
        return fn()
    except GitHubError:
        return fallback


def analyze_fixture(path: str) -> dict:
    """Score a saved fixture file offline (same shape as normalise output)."""
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    repo = data["repo"] if "repo" in data else data
    return {"repo": repo, "score": compute_score(repo),
            "analyzed_at": datetime.now(timezone.utc).isoformat(), "fixture": path}


def render_text(result: dict) -> str:
    """Render an analysis as a terminal-friendly report."""
    repo, score = result["repo"], result["score"]
    lines = [
        f"RepoHealth — {repo['full_name']}",
        f"Score: {score['total']}/100  ({score['grade']})",
        f"Stars {repo['stars']:,} · Forks {repo['forks']:,} · "
        f"Open issues {repo['open_issues']:,} · "
        f"License {repo['license'] or 'none'} · "
        f"SECURITY.md {'yes' if repo['has_security_policy'] else 'no'}",
        "",
    ]
    for row in score["breakdown"]:
        filled = round(24 * row["points"] / row["max"]) if row["max"] else 0
        bar = "█" * filled + "░" * (24 - filled)
        lines.append(f"{row['label']:<14} {bar} {row['points']:>5} / {row['max']}")
        lines.append(f"{'':<14} {row['detail']}")
    lines += ["", "Transparent heuristic from public metadata — see docs/METHOD.md."]
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="repohealth",
        description="GitHub repository health score (0-100) from the public API. No token needed.",
    )
    parser.add_argument("repo", nargs="?", help="Repository as owner/repo or a GitHub URL")
    parser.add_argument("--json", action="store_true", help="Print the full result as JSON")
    parser.add_argument("--fixture", metavar="FILE",
                        help="Score a saved fixture JSON offline instead of calling GitHub")
    args = parser.parse_args(argv)

    try:
        if args.fixture:
            result = analyze_fixture(args.fixture)
        elif args.repo:
            parsed = parse_repo_input(args.repo)
            if not parsed:
                parser.error("Use the format owner/repo, e.g. facebook/react")
            result = analyze(*parsed)
        else:
            parser.error("Give a repository (owner/repo) or --fixture FILE")
    except GitHubError as err:
        print(f"Error: {err}", file=sys.stderr)
        return 1
    except (OSError, json.JSONDecodeError, KeyError) as err:
        print(f"Error: could not read fixture: {err}", file=sys.stderr)
        return 1

    print(json.dumps(result, indent=2) if args.json else render_text(result))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
