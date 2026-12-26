/**
 * Unit tests for RepoHealth core scoring logic.
 * Run: node --test tests/   (or: npm test)
 * Uses only Node's built-in test runner — zero dependencies.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseRepoInput, computeScore, gradeFor, buildChecks, summariseChecks,
  languageShares, daysSince, buildMarkdownReport, formatCompact,
  SCORE_CATEGORIES, CATEGORY_WHY,
} from "../assets/js/core.js";

const NOW = new Date("2026-12-26T00:00:00Z").getTime();
const DAY = 86400000;
const daysAgo = (n) => new Date(NOW - n * DAY).toISOString();

function makeRepo(overrides = {}) {
  return {
    fullName: "demo/project", owner: "demo", name: "project",
    htmlUrl: "https://github.com/demo/project",
    description: "A demo project", homepage: "https://example.com",
    stars: 100, forks: 20, watchers: 5, openIssues: 10, sizeKb: 1024,
    defaultBranch: "main", license: "MIT", archived: false, isFork: false,
    topics: ["demo", "test", "sample"], primaryLanguage: "JavaScript",
    createdAt: daysAgo(500), pushedAt: daysAgo(2), updatedAt: daysAgo(1),
    hasReadme: true, readmeSize: 4096, hasSecurityPolicy: true,
    languages: { JavaScript: 8000, CSS: 2000 },
    contributors: [], contributorsCount: 6,
    ...overrides,
  };
}

test("parseRepoInput accepts owner/repo", () => {
  assert.deepEqual(parseRepoInput("facebook/react"),
    { owner: "facebook", repo: "react", fullName: "facebook/react" });
});

test("parseRepoInput accepts full GitHub URLs and strips extras", () => {
  assert.equal(parseRepoInput("https://github.com/vuejs/core").fullName, "vuejs/core");
  assert.equal(parseRepoInput("https://github.com/vuejs/core/tree/main").fullName, "vuejs/core");
  assert.equal(parseRepoInput("github.com/torvalds/linux.git").fullName, "torvalds/linux");
  assert.equal(parseRepoInput("  microsoft / vscode  ").fullName, "microsoft/vscode");
});

test("parseRepoInput rejects invalid input", () => {
  assert.equal(parseRepoInput(""), null);
  assert.equal(parseRepoInput("justoneword"), null);
  assert.equal(parseRepoInput("bad owner/repo"), null);
  assert.equal(parseRepoInput(null), null);
  assert.equal(parseRepoInput("owner/.."), null);
});

test("healthy repo scores high and breakdown sums to total", () => {
  const { total, grade, breakdown } = computeScore(makeRepo(), NOW);
  assert.ok(total >= 80, `expected >=80, got ${total}`);
  assert.equal(grade, gradeFor(total));
  const sum = Math.round(breakdown.reduce((s, b) => s + b.points, 0));
  assert.equal(total, sum);
  assert.equal(breakdown.reduce((s, b) => s + b.max, 0), 100);
});

test("activity scale follows days since last push", () => {
  const activity = (repo) => computeScore(repo, NOW).breakdown.find((b) => b.key === "activity").points;
  assert.equal(activity(makeRepo({ pushedAt: daysAgo(0) })), 25);
  assert.equal(activity(makeRepo({ pushedAt: daysAgo(20) })), 21);
  assert.equal(activity(makeRepo({ pushedAt: daysAgo(60) })), 16);
  assert.equal(activity(makeRepo({ pushedAt: daysAgo(120) })), 10);
  assert.equal(activity(makeRepo({ pushedAt: daysAgo(300) })), 5);
  assert.equal(activity(makeRepo({ pushedAt: daysAgo(900) })), 1);
  assert.equal(activity(makeRepo({ archived: true, pushedAt: daysAgo(0) })), 0);
});

test("community score is log-scaled and capped at 20", () => {
  const community = (stars, forks) =>
    computeScore(makeRepo({ stars, forks }), NOW).breakdown.find((b) => b.key === "community").points;
  assert.equal(community(0, 0), 0);
  assert.ok(community(9, 0) > 3.9 && community(9, 0) <= 4.1); // 4*log10(10)=4
  assert.equal(community(10_000_000, 10_000_000), 20); // caps: 12 + 8
  assert.ok(community(1000, 100) > community(100, 10));
});

test("issue load scale", () => {
  const issues = (openIssues) =>
    computeScore(makeRepo({ openIssues }), NOW).breakdown.find((b) => b.key === "issues").points;
  assert.equal(issues(0), 15);
  assert.equal(issues(50), 12);
  assert.equal(issues(200), 9);
  assert.equal(issues(1000), 5);
  assert.equal(issues(5000), 2);
});

test("documentation points: README presence, size and description", () => {
  const docs = (repo) => computeScore(repo, NOW).breakdown.find((b) => b.key === "docs").points;
  assert.equal(docs(makeRepo()), 20); // 12 + 5 + 3
  assert.equal(docs(makeRepo({ readmeSize: 600 })), 18); // 12 + 3 + 3
  assert.equal(docs(makeRepo({ readmeSize: 100, description: "" })), 13); // 12 + 1 + 0
  assert.equal(docs(makeRepo({ hasReadme: false, readmeSize: 0, description: "" })), 0);
});

test("hygiene points: license, archived, fork, contributors", () => {
  const hygiene = (repo) => computeScore(repo, NOW).breakdown.find((b) => b.key === "hygiene").points;
  assert.equal(hygiene(makeRepo()), 20); // 8 + 5 + 3 + 4
  assert.equal(hygiene(makeRepo({ license: null })), 12);
  assert.equal(hygiene(makeRepo({ archived: true, isFork: true, contributorsCount: 1 })), 9); // 8+0+0+1
  assert.equal(hygiene(makeRepo({ contributorsCount: 2 })), 19);
  assert.equal(hygiene(makeRepo({ contributorsCount: 0 })), 16);
});

test("neglected repo scores low", () => {
  const { total, grade } = computeScore(makeRepo({
    stars: 3, forks: 0, openIssues: 800, license: null, isFork: true,
    description: "", homepage: "", topics: [], pushedAt: daysAgo(700),
    hasReadme: false, readmeSize: 0, hasSecurityPolicy: false, contributorsCount: 1,
  }), NOW);
  assert.ok(total < 40, `expected <40, got ${total}`);
  assert.equal(grade, "At risk");
});

test("grade boundaries", () => {
  assert.equal(gradeFor(100), "Excellent");
  assert.equal(gradeFor(85), "Excellent");
  assert.equal(gradeFor(84), "Healthy");
  assert.equal(gradeFor(70), "Healthy");
  assert.equal(gradeFor(55), "Fair");
  assert.equal(gradeFor(40), "Needs attention");
  assert.equal(gradeFor(39), "At risk");
  assert.equal(gradeFor(0), "At risk");
});

test("checks: healthy repo mostly passes, neglected repo fails key checks", () => {
  const good = summariseChecks(buildChecks(makeRepo(), NOW));
  assert.equal(good.fail, 0);
  assert.ok(good.pass >= 8);

  const badChecks = buildChecks(makeRepo({
    archived: true, license: null, hasReadme: false, readmeSize: 0,
    description: "", openIssues: 900, pushedAt: daysAgo(800),
  }), NOW);
  const byId = Object.fromEntries(badChecks.map((c) => [c.id, c.status]));
  assert.equal(byId.archived, "fail");
  assert.equal(byId.license, "fail");
  assert.equal(byId.readme, "fail");
  assert.equal(byId["issue-load"], "fail");
  const summary = summariseChecks(badChecks);
  assert.equal(summary.pass + summary.warn + summary.fail, summary.total);
});

test("languageShares computes percentages sorted descending", () => {
  const shares = languageShares({ JavaScript: 8000, CSS: 2000, HTML: 0 });
  assert.deepEqual(shares.map((s) => s.name), ["JavaScript", "CSS"]);
  assert.equal(shares[0].percent, 80);
  assert.equal(shares[1].percent, 20);
  assert.deepEqual(languageShares({}), []);
  assert.deepEqual(languageShares(null), []);
});

test("daysSince handles missing and invalid dates", () => {
  assert.equal(daysSince(daysAgo(10), NOW), 10);
  assert.equal(daysSince(null, NOW), Infinity);
  assert.equal(daysSince("not-a-date", NOW), Infinity);
});

test("markdown report contains score, breakdown and checks", () => {
  const repo = makeRepo();
  const analysis = {
    repo, score: computeScore(repo, NOW), checks: buildChecks(repo, NOW),
    analyzedAt: new Date(NOW).toISOString(), demo: false,
  };
  const md = buildMarkdownReport(analysis);
  assert.match(md, /# RepoHealth Report — demo\/project/);
  assert.match(md, new RegExp(`Health score:\\*\\* ${analysis.score.total}/100`));
  assert.match(md, /\| Activity \|/);
  assert.match(md, /## Checks \(\d+ pass/);
  assert.match(md, /JavaScript: 80%/);
  assert.doesNotMatch(md, /DEMO DATA/);

  const demoMd = buildMarkdownReport({ ...analysis, demo: true });
  assert.match(demoMd, /DEMO DATA/);
});

test("formatCompact", () => {
  assert.equal(formatCompact(999), "999");
  assert.equal(formatCompact(1500), "1.5k");
  assert.equal(formatCompact(2_400_000), "2.4M");
});

test("every score category carries a plain-English explanation", () => {
  const { breakdown } = computeScore(makeRepo(), NOW);
  assert.equal(breakdown.length, 5);
  for (const b of breakdown) {
    assert.equal(typeof b.why, "string");
    assert.ok(b.why.length >= 80, `${b.key} explanation too thin`);
    assert.equal(b.why, CATEGORY_WHY[b.key]);
  }
  assert.deepEqual(
    SCORE_CATEGORIES.map((c) => [c.key, c.max]),
    [["activity", 25], ["community", 20], ["issues", 15], ["docs", 20], ["hygiene", 20]],
  );
  const md = buildMarkdownReport({
    repo: makeRepo(), score: computeScore(makeRepo(), NOW),
    checks: buildChecks(makeRepo(), NOW),
    analyzedAt: new Date(NOW).toISOString(), demo: false,
  });
  assert.equal((md.match(/Why it matters/g) || []).length, 5);
});
