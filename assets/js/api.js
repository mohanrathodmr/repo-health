/**
 * GitHub public REST API client (unauthenticated, no token).
 * Endpoints per analysis (max 5 requests):
 *   GET /repos/{owner}/{repo}
 *   GET /repos/{owner}/{repo}/contributors?per_page=100
 *   GET /repos/{owner}/{repo}/languages
 *   GET /repos/{owner}/{repo}/readme
 *   GET /repos/{owner}/{repo}/contents/SECURITY.md
 * Rate limit: 60 requests/hour per IP unauthenticated.
 */
import { computeScore, buildChecks } from "./core.js";

const API_BASE = "https://api.github.com";

export class GitHubError extends Error {
  constructor(kind, message, extra = {}) {
    super(message);
    this.name = "GitHubError";
    this.kind = kind; // not-found | rate-limit | offline | http | invalid
    Object.assign(this, extra);
  }
}

let lastRateLimit = null;
export function getRateLimit() { return lastRateLimit; }

function captureRateLimit(response) {
  const remaining = response.headers.get("x-ratelimit-remaining");
  const limit = response.headers.get("x-ratelimit-limit");
  const reset = response.headers.get("x-ratelimit-reset");
  if (remaining !== null) {
    lastRateLimit = {
      remaining: Number(remaining),
      limit: Number(limit || 60),
      resetAt: reset ? new Date(Number(reset) * 1000) : null,
    };
  }
}

async function fetchJson(path, { allow404 = false } = {}) {
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      headers: { Accept: "application/vnd.github+json" },
    });
  } catch {
    throw new GitHubError("offline",
      "Could not reach api.github.com. Check your internet connection, or use Demo mode to explore offline.");
  }
  captureRateLimit(response);
  if (response.status === 404) {
    if (allow404) return null;
    throw new GitHubError("not-found",
      "Repository not found. Check the owner/repo spelling — private repositories are not visible without a token.");
  }
  if (response.status === 403 || response.status === 429) {
    const reset = lastRateLimit?.resetAt;
    const when = reset
      ? ` Limit resets around ${reset.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}.`
      : "";
    throw new GitHubError("rate-limit",
      `GitHub API rate limit reached (60 requests/hour without a token).${when} Wait a while, or use Demo mode meanwhile.`,
      { resetAt: reset });
  }
  if (!response.ok) {
    throw new GitHubError("http", `GitHub API returned HTTP ${response.status}. Please try again in a moment.`);
  }
  return response.json();
}

/** Normalise raw GitHub payloads into the shape core.js expects. */
export function normaliseRepo(repoJson, contributors, languages, readme, securityFile) {
  return {
    fullName: repoJson.full_name,
    owner: repoJson.owner?.login || "",
    name: repoJson.name,
    avatarUrl: repoJson.owner?.avatar_url || "",
    htmlUrl: repoJson.html_url,
    description: repoJson.description || "",
    homepage: repoJson.homepage || "",
    stars: repoJson.stargazers_count || 0,
    forks: repoJson.forks_count || 0,
    watchers: repoJson.subscribers_count ?? repoJson.watchers_count ?? 0,
    openIssues: repoJson.open_issues_count || 0,
    sizeKb: repoJson.size || 0,
    defaultBranch: repoJson.default_branch || "",
    license: repoJson.license?.spdx_id && repoJson.license.spdx_id !== "NOASSERTION"
      ? repoJson.license.spdx_id
      : (repoJson.license?.name || null),
    archived: Boolean(repoJson.archived),
    isFork: Boolean(repoJson.fork),
    topics: Array.isArray(repoJson.topics) ? repoJson.topics : [],
    primaryLanguage: repoJson.language || "",
    createdAt: repoJson.created_at,
    pushedAt: repoJson.pushed_at,
    updatedAt: repoJson.updated_at,
    hasReadme: Boolean(readme),
    readmeSize: readme?.size || 0,
    hasSecurityPolicy: Boolean(securityFile),
    languages: languages || {},
    contributors: (Array.isArray(contributors) ? contributors : []).map((c) => ({
      login: c.login, avatarUrl: c.avatar_url, contributions: c.contributions, htmlUrl: c.html_url,
    })),
    contributorsCount: Array.isArray(contributors) ? contributors.length : 0,
  };
}

/**
 * Fetch + score one repository.
 * The main repo call runs first (fail fast on 404/rate-limit);
 * the four enrichment calls then run in parallel and degrade gracefully.
 */
export async function analyzeRepo(owner, repo) {
  const base = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
  const repoJson = await fetchJson(base);
  const [contributors, languages, readme, securityFile] = await Promise.all([
    fetchJson(`${base}/contributors?per_page=100`, { allow404: true }).catch(() => []),
    fetchJson(`${base}/languages`, { allow404: true }).catch(() => ({})),
    fetchJson(`${base}/readme`, { allow404: true }).catch(() => null),
    fetchJson(`${base}/contents/SECURITY.md`, { allow404: true }).catch(() => null),
  ]);
  const normalised = normaliseRepo(repoJson, contributors, languages, readme, securityFile);
  return {
    repo: normalised,
    score: computeScore(normalised),
    checks: buildChecks(normalised),
    analyzedAt: new Date().toISOString(),
    demo: false,
  };
}

/** Fictional sample data for Demo mode — clearly labelled everywhere it appears. */
export function demoAnalysis(variant = "a") {
  const now = Date.now();
  const day = 86400000;
  const repo = variant === "a" ? {
    fullName: "demo/healthy-project", owner: "demo", name: "healthy-project",
    avatarUrl: "", htmlUrl: "https://github.com/demo/healthy-project",
    description: "DEMO sample: a fictional, well-maintained open-source project.",
    homepage: "https://example.com", stars: 4820, forks: 612, watchers: 148,
    openIssues: 37, sizeKb: 18432, defaultBranch: "main", license: "MIT",
    archived: false, isFork: false, topics: ["demo", "sample", "open-source", "javascript"],
    primaryLanguage: "JavaScript",
    createdAt: new Date(now - 900 * day).toISOString(),
    pushedAt: new Date(now - 2 * day).toISOString(),
    updatedAt: new Date(now - 1 * day).toISOString(),
    hasReadme: true, readmeSize: 9216, hasSecurityPolicy: true,
    languages: { JavaScript: 412000, CSS: 96000, HTML: 54000, Shell: 8000 },
    contributors: [
      { login: "demo-maintainer", avatarUrl: "", contributions: 842, htmlUrl: "#" },
      { login: "demo-contributor", avatarUrl: "", contributions: 231, htmlUrl: "#" },
      { login: "demo-helper", avatarUrl: "", contributions: 96, htmlUrl: "#" },
      { login: "demo-reviewer", avatarUrl: "", contributions: 54, htmlUrl: "#" },
      { login: "demo-tester", avatarUrl: "", contributions: 31, htmlUrl: "#" },
      { login: "demo-docs", avatarUrl: "", contributions: 18, htmlUrl: "#" },
    ],
    contributorsCount: 6,
  } : {
    fullName: "demo/neglected-project", owner: "demo", name: "neglected-project",
    avatarUrl: "", htmlUrl: "https://github.com/demo/neglected-project",
    description: "", homepage: "", stars: 14, forks: 2, watchers: 1,
    openIssues: 143, sizeKb: 640, defaultBranch: "master", license: null,
    archived: false, isFork: true, topics: [],
    primaryLanguage: "Python",
    createdAt: new Date(now - 1500 * day).toISOString(),
    pushedAt: new Date(now - 420 * day).toISOString(),
    updatedAt: new Date(now - 400 * day).toISOString(),
    hasReadme: true, readmeSize: 240, hasSecurityPolicy: false,
    languages: { Python: 38000, HTML: 4000 },
    contributors: [{ login: "demo-solo", avatarUrl: "", contributions: 57, htmlUrl: "#" }],
    contributorsCount: 1,
  };
  return {
    repo,
    score: computeScore(repo),
    checks: buildChecks(repo),
    analyzedAt: new Date().toISOString(),
    demo: true,
  };
}
