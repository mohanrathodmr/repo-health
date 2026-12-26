/**
 * @file RepoHealth core — pure, dependency-free logic.
 * No DOM, no fetch, no storage: the same module runs in the browser
 * and under Node for unit tests (tests/core.test.mjs).
 */

/**
 * Why each factor is in the model at all — shown next to every breakdown
 * row so a score is never just arithmetic. The reasoning behind the
 * weights, and what the score does NOT mean, is in docs/METHOD.md.
 */
export const CATEGORY_WHY = {
  activity:
    "Recent pushes are the cheapest public signal that someone still " +
    "maintains this code. A quiet repo may be finished rather than " +
    "abandoned, so read a low score here as a question, not a verdict.",
  community:
    "Stars and forks show that other people found this project worth " +
    "keeping. Log scaling means going from 9 to 99 stars matters as " +
    "much as 999 to 9,999, so popularity helps but cannot dominate.",
  issues:
    "A growing open-issue pile can mean triage is falling behind — " +
    "but popular projects also attract more reports, and GitHub counts " +
    "open pull requests here too. This is the weakest signal, so it " +
    "carries the smallest weight.",
  docs:
    "A README and a clear description decide whether a newcomer can " +
    "install and use the project without reading its source. Size is " +
    "only a rough proxy for coverage, not a measure of quality.",
  hygiene:
    "A licence decides whether you may legally reuse the code, and " +
    "several contributors mean the project does not depend on one " +
    "person. Archived and fork status change what the other numbers mean.",
};

export const SCORE_CATEGORIES = [
  { key: "activity", label: "Activity", max: 25, why: CATEGORY_WHY.activity },
  { key: "community", label: "Community", max: 20, why: CATEGORY_WHY.community },
  { key: "issues", label: "Issue load", max: 15, why: CATEGORY_WHY.issues },
  { key: "docs", label: "Documentation", max: 20, why: CATEGORY_WHY.docs },
  { key: "hygiene", label: "Hygiene", max: 20, why: CATEGORY_WHY.hygiene },
];

/** Parse "owner/repo", a GitHub URL, or "owner / repo" into {owner, repo} or null. */
export function parseRepoInput(raw) {
  if (typeof raw !== "string") return null;
  let text = raw.trim();
  if (!text) return null;
  text = text.replace(/^https?:\/\/(www\.)?github\.com\//i, "");
  text = text.replace(/^github\.com\//i, "");
  text = text.split(/[?#]/)[0].replace(/\.git$/i, "").replace(/\/+$/, "");
  const parts = text.split("/").map((p) => p.trim()).filter(Boolean);
  if (parts.length < 2) return null;
  const [owner, repo] = parts;
  const valid = /^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?$/;
  const validRepo = /^[A-Za-z0-9._-]+$/;
  if (!valid.test(owner) || !validRepo.test(repo) || repo === "." || repo === "..") return null;
  return { owner, repo, fullName: `${owner}/${repo}` };
}

export function daysSince(isoDate, now = Date.now()) {
  if (!isoDate) return Infinity;
  const then = new Date(isoDate).getTime();
  if (Number.isNaN(then)) return Infinity;
  return Math.max(0, Math.floor((now - then) / 86400000));
}

const round1 = (n) => Math.round(n * 10) / 10;
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

/**
 * Compute the transparent 0–100 health score.
 * @param {object} repo  Normalised repo data (see api.js normaliseRepo / demo data).
 * @param {number} [now] Epoch ms, injectable for tests.
 * @returns {{total:number, grade:string, breakdown:Array}}
 */
export function computeScore(repo, now = Date.now()) {
  const breakdown = [];

  // Activity — 25
  const days = daysSince(repo.pushedAt, now);
  let activity;
  if (repo.archived) activity = 0;
  else if (days <= 7) activity = 25;
  else if (days <= 30) activity = 21;
  else if (days <= 90) activity = 16;
  else if (days <= 180) activity = 10;
  else if (days <= 365) activity = 5;
  else activity = 1;
  breakdown.push({
    key: "activity", label: "Activity", max: 25, points: activity, why: CATEGORY_WHY.activity,
    detail: repo.archived
      ? "Repository is archived, so activity scores 0."
      : `Last push ${days === 0 ? "today" : `${days} day${days === 1 ? "" : "s"} ago`}. ` +
        "Scale: ≤7d=25, ≤30d=21, ≤90d=16, ≤180d=10, ≤365d=5, older=1.",
  });

  // Community — 20 (log scale)
  const starPts = Math.min(12, 4 * Math.log10((repo.stars || 0) + 1));
  const forkPts = Math.min(8, 4 * Math.log10((repo.forks || 0) + 1));
  const community = round1(starPts + forkPts);
  breakdown.push({
    key: "community", label: "Community", max: 20, points: community, why: CATEGORY_WHY.community,
    detail: `${formatNumber(repo.stars || 0)} stars → ${round1(starPts)}/12, ` +
      `${formatNumber(repo.forks || 0)} forks → ${round1(forkPts)}/8. ` +
      "Log scale: min(12, 4·log₁₀(stars+1)) + min(8, 4·log₁₀(forks+1)).",
  });

  // Issue load — 15
  const open = repo.openIssues || 0;
  let issues;
  if (open <= 10) issues = 15;
  else if (open <= 50) issues = 12;
  else if (open <= 200) issues = 9;
  else if (open <= 1000) issues = 5;
  else issues = 2;
  breakdown.push({
    key: "issues", label: "Issue load", max: 15, points: issues, why: CATEGORY_WHY.issues,
    detail: `${formatNumber(open)} open issues. Scale: ≤10=15, ≤50=12, ≤200=9, ≤1000=5, more=2. ` +
      "A maintenance-burden proxy; closed-issue counts are not exposed by these endpoints.",
  });

  // Documentation — 20
  let docs = 0;
  const docParts = [];
  if (repo.hasReadme) {
    docs += 12; docParts.push("README present +12");
    if ((repo.readmeSize || 0) >= 2048) { docs += 5; docParts.push("README ≥2 KB +5"); }
    else if ((repo.readmeSize || 0) >= 500) { docs += 3; docParts.push("README ≥500 B +3"); }
    else { docs += 1; docParts.push("small README +1"); }
  } else docParts.push("no README +0");
  if (repo.description && repo.description.trim()) { docs += 3; docParts.push("description +3"); }
  else docParts.push("no description +0");
  breakdown.push({
    key: "docs", label: "Documentation", max: 20, points: docs, why: CATEGORY_WHY.docs,
    detail: docParts.join(" · ") + ".",
  });

  // Hygiene — 20
  let hygiene = 0;
  const hygParts = [];
  if (repo.license) { hygiene += 8; hygParts.push(`license (${repo.license}) +8`); }
  else hygParts.push("no license +0");
  if (!repo.archived) { hygiene += 5; hygParts.push("not archived +5"); }
  else hygParts.push("archived +0");
  if (!repo.isFork) { hygiene += 3; hygParts.push("original repo +3"); }
  else hygParts.push("fork +0");
  const contributors = repo.contributorsCount || 0;
  if (contributors >= 5) { hygiene += 4; hygParts.push(`${contributors}+ contributors +4`); }
  else if (contributors >= 2) { hygiene += 3; hygParts.push(`${contributors} contributors +3`); }
  else if (contributors === 1) { hygiene += 1; hygParts.push("1 contributor +1"); }
  else hygParts.push("no contributor data +0");
  breakdown.push({
    key: "hygiene", label: "Hygiene", max: 20, points: hygiene, why: CATEGORY_WHY.hygiene,
    detail: hygParts.join(" · ") + ".",
  });

  const total = clamp(Math.round(breakdown.reduce((sum, b) => sum + b.points, 0)), 0, 100);
  return { total, grade: gradeFor(total), breakdown };
}

export function gradeFor(total) {
  if (total >= 85) return "Excellent";
  if (total >= 70) return "Healthy";
  if (total >= 55) return "Fair";
  if (total >= 40) return "Needs attention";
  return "At risk";
}

/**
 * Pass / warn / fail checks grouped by category.
 * Each check: {id, category, status, title, detail}
 */
export function buildChecks(repo, now = Date.now()) {
  const checks = [];
  const add = (id, category, status, title, detail) => checks.push({ id, category, status, title, detail });
  const days = daysSince(repo.pushedAt, now);

  // Activity
  if (repo.archived) add("archived", "Activity", "fail", "Repository is archived",
    "Archived repositories are read-only. No fixes or features will land here.");
  else if (days <= 30) add("recent-push", "Activity", "pass", "Recently active",
    `Last push ${days === 0 ? "today" : `${days} day(s) ago`} — the project is being maintained.`);
  else if (days <= 180) add("recent-push", "Activity", "warn", "Slowing down",
    `Last push was ${days} days ago. Check recent issues and releases before depending on it.`);
  else add("recent-push", "Activity", "fail", "Possibly unmaintained",
    `No pushes in ${days} days. The project may be abandoned or feature-complete — verify before adopting.`);

  const open = repo.openIssues || 0;
  if (open <= 50) add("issue-load", "Activity", "pass", "Manageable open-issue load",
    `${formatNumber(open)} open issues — a level a small maintainer team can triage.`);
  else if (open <= 500) add("issue-load", "Activity", "warn", "Growing issue backlog",
    `${formatNumber(open)} open issues. Look at how many are bugs versus feature requests.`);
  else add("issue-load", "Activity", "fail", "Large issue backlog",
    `${formatNumber(open)} open issues suggests triage is falling behind. Check maintainer response times.`);

  // Documentation
  if (repo.hasReadme && (repo.readmeSize || 0) >= 2048)
    add("readme", "Documentation", "pass", "Substantial README",
      `README is about ${formatBytes(repo.readmeSize)} — likely covers setup and usage.`);
  else if (repo.hasReadme)
    add("readme", "Documentation", "warn", "README is thin",
      `README exists but is only about ${formatBytes(repo.readmeSize || 0)}. Setup and usage docs may be missing.`);
  else add("readme", "Documentation", "fail", "No README found",
    "Without a README, new users cannot tell what this project does or how to run it.");

  if (repo.description && repo.description.trim())
    add("description", "Documentation", "pass", "Repository description set",
      "The one-line description helps people judge relevance from search results.");
  else add("description", "Documentation", "warn", "No repository description",
    "Add a one-line description so the project is understandable in search and lists.");

  if (repo.homepage)
    add("homepage", "Documentation", "pass", "Homepage / docs link set",
      `Linked site: ${repo.homepage}`);
  else add("homepage", "Documentation", "warn", "No homepage link",
    "If documentation or a live demo exists, linking it from the repo helps adoption.");

  if ((repo.topics || []).length >= 3)
    add("topics", "Documentation", "pass", "Topics set for discovery",
      `${repo.topics.length} topics: ${repo.topics.slice(0, 6).join(", ")}.`);
  else add("topics", "Documentation", "warn", "Few or no topics",
    "Topics make the repository discoverable in GitHub search. Aim for at least three.");

  // Security & legal
  if (repo.license) add("license", "Security & legal", "pass", `Licensed (${repo.license})`,
    "A clear license tells users exactly how they may use, modify and redistribute the code.");
  else add("license", "Security & legal", "fail", "No license detected",
    "Without a license, default copyright applies — others legally cannot reuse the code.");

  if (repo.hasSecurityPolicy)
    add("security-policy", "Security & legal", "pass", "SECURITY.md present",
      "A security policy tells researchers how to report vulnerabilities responsibly.");
  else add("security-policy", "Security & legal", "warn", "No SECURITY.md found",
    "Add a SECURITY.md with a private reporting route for vulnerabilities.");

  if (repo.isFork) add("fork", "Security & legal", "warn", "This is a fork",
    "Health signals partly reflect the upstream project. Check whether this fork is actively maintained itself.");
  else add("fork", "Security & legal", "pass", "Original repository",
    "Not a fork — stars, issues and activity belong to this project.");

  // Community
  const contributors = repo.contributorsCount || 0;
  if (contributors >= 5) add("contributors", "Community", "pass", "Multiple contributors",
    `${contributors}${contributors >= 100 ? "+" : ""} contributors in the first page fetched — not a single point of failure.`);
  else if (contributors >= 2) add("contributors", "Community", "warn", "Small contributor base",
    `${contributors} contributors. Bus-factor risk is moderate.`);
  else add("contributors", "Community", "warn", "Single contributor",
    "One contributor means maintenance depends on a single person.");

  if ((repo.stars || 0) >= 100) add("stars", "Community", "pass", "Established community interest",
    `${formatNumber(repo.stars)} stars and ${formatNumber(repo.forks || 0)} forks.`);
  else if ((repo.stars || 0) >= 10) add("stars", "Community", "warn", "Growing community",
    `${formatNumber(repo.stars)} stars so far — early but visible.`);
  else add("stars", "Community", "warn", "Little community signal yet",
    `${formatNumber(repo.stars || 0)} stars. Judge by activity and docs rather than popularity.`);

  return checks;
}

export function summariseChecks(checks) {
  return {
    pass: checks.filter((c) => c.status === "pass").length,
    warn: checks.filter((c) => c.status === "warn").length,
    fail: checks.filter((c) => c.status === "fail").length,
    total: checks.length,
  };
}

/** Language byte map -> sorted [{name, bytes, percent}] (percent of total, 1dp). */
export function languageShares(languages) {
  const entries = Object.entries(languages || {}).filter(([, v]) => v > 0);
  const total = entries.reduce((sum, [, v]) => sum + v, 0);
  if (!total) return [];
  return entries
    .map(([name, bytes]) => ({ name, bytes, percent: round1((bytes / total) * 100) }))
    .sort((a, b) => b.bytes - a.bytes);
}

export function formatNumber(n) {
  if (n === null || n === undefined || Number.isNaN(Number(n))) return "—";
  return Number(n).toLocaleString("en-IN");
}

export function formatCompact(n) {
  const num = Number(n) || 0;
  if (num >= 1e6) return `${round1(num / 1e6)}M`;
  if (num >= 1e3) return `${round1(num / 1e3)}k`;
  return String(num);
}

export function formatBytes(bytes) {
  const b = Number(bytes) || 0;
  if (b >= 1024 * 1024) return `${round1(b / (1024 * 1024))} MB`;
  if (b >= 1024) return `${round1(b / 1024)} KB`;
  return `${b} B`;
}

export function formatDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

/** Markdown report for one analysis: {repo, score, checks, analyzedAt, demo}. */
export function buildMarkdownReport(analysis) {
  const { repo, score, checks, analyzedAt, demo } = analysis;
  const summary = summariseChecks(checks);
  const lines = [];
  lines.push(`# RepoHealth Report — ${repo.fullName}${demo ? " (DEMO DATA)" : ""}`);
  lines.push("");
  if (demo) lines.push("> ⚠️ Demo mode: fictional sample data, not fetched from GitHub.", "");
  lines.push(`- **Repository:** ${repo.htmlUrl || `https://github.com/${repo.fullName}`}`);
  if (repo.description) lines.push(`- **Description:** ${repo.description}`);
  lines.push(`- **Health score:** ${score.total}/100 (${score.grade})`);
  lines.push(`- **Analyzed:** ${formatDate(analyzedAt)}`);
  lines.push(`- **Stars:** ${formatNumber(repo.stars)} · **Forks:** ${formatNumber(repo.forks)} · **Open issues:** ${formatNumber(repo.openIssues)} · **Contributors:** ${repo.contributorsCount}${repo.contributorsCount >= 100 ? "+" : ""}`);
  lines.push(`- **License:** ${repo.license || "None detected"} · **Archived:** ${repo.archived ? "Yes" : "No"} · **Fork:** ${repo.isFork ? "Yes" : "No"}`);
  lines.push(`- **Last push:** ${formatDate(repo.pushedAt)} · **Created:** ${formatDate(repo.createdAt)} · **Default branch:** ${repo.defaultBranch || "—"}`);
  lines.push("");
  lines.push("## Score breakdown");
  lines.push("");
  lines.push("| Category | Points | Max |");
  lines.push("| --- | ---: | ---: |");
  for (const b of score.breakdown) lines.push(`| ${b.label} | ${b.points} | ${b.max} |`);
  lines.push("");
  for (const b of score.breakdown) {
    lines.push(`- **${b.label}:** ${b.detail}`);
    if (b.why) lines.push(`  _Why it matters:_ ${b.why}`);
  }
  lines.push("");
  lines.push(`## Checks (${summary.pass} pass · ${summary.warn} warn · ${summary.fail} fail)`);
  lines.push("");
  const icon = { pass: "✅", warn: "⚠️", fail: "❌" };
  for (const c of checks) lines.push(`- ${icon[c.status]} **${c.title}** (${c.category}) — ${c.detail}`);
  const langs = languageShares(repo.languages);
  if (langs.length) {
    lines.push("", "## Languages", "");
    for (const l of langs.slice(0, 10)) lines.push(`- ${l.name}: ${l.percent}%`);
  }
  lines.push("", "---", "Generated by [RepoHealth](https://github.com/mohanrathodmr/repo-health) — transparent, rule-based scoring from public GitHub API data. A guide, not a quality guarantee.");
  return lines.join("\n");
}
