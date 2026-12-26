/**
 * @file RepoHealth UI layer — navigation, rendering and event wiring.
 * Pure logic lives in core.js, network in api.js, persistence in store.js,
 * charts in charts.js, helpers in utils.js. Presentation-only effects
 * (reveal, parallax, hero dial) live in the inline script in index.html.
 */
import {
  parseRepoInput, languageShares, summariseChecks, buildMarkdownReport,
  formatNumber, formatCompact, formatBytes, formatDate, daysSince,
} from "./core.js";
import { analyzeRepo, demoAnalysis, getRateLimit, GitHubError } from "./api.js";
import { loadHistory, saveHistory, addToHistory, clearHistory, isValidEntry } from "./store.js";
import { scoreDonut, languageBar, barRows, trendChart } from "./charts.js";
import { $, $$, escapeHtml, debounce, toast, copyText, downloadFile } from "./utils.js";

/* ---------------- State ---------------- */
const state = {
  view: "analyze",
  analysis: null,       // current {repo, score, checks, analyzedAt, demo}
  compare: null,        // {a, b}
  history: loadHistory(),
  checkFilter: "all",
  historyQuery: "",
  trendRepo: "",
};

const VIEW_META = {
  analyze: ["Analyze Repo", "Real data from the public GitHub API"],
  score: ["Health Score", "Transparent 0–100 breakdown, formula included"],
  checks: ["Checks List", "Pass, warn and fail — with explanations"],
  compare: ["Compare 2 Repos", "Same formula, side by side"],
  history: ["History", "Saved analyses and score trends on this device"],
  export: ["Export Report", "Markdown, JSON and print-ready reports"],
};

/* ---------------- Navigation ---------------- */
function navigate(view) {
  if (!VIEW_META[view]) return;
  state.view = view;
  $$(".view").forEach((el) => el.classList.toggle("is-active", el.id === `view-${view}`));
  $$(".nav-item").forEach((el) => {
    const active = el.dataset.nav === view;
    el.classList.toggle("is-active", active);
    if (active) el.setAttribute("aria-current", "page"); else el.removeAttribute("aria-current");
  });
  $("#pageTitle").textContent = VIEW_META[view][0];
  $("#pageSub").textContent = VIEW_META[view][1];
  closeSidebar();
  $("#main").scrollIntoView({ block: "start" });
}

function closeSidebar() {
  $("#sidebar").classList.remove("open");
  $("#sidebarScrim").hidden = true;
  $("#menuBtn").setAttribute("aria-expanded", "false");
}

/* ---------------- Shared render helpers ---------------- */
function needsAnalysisHtml() {
  return `<article class="panel"><div class="empty">
    <p class="eyebrow">Start here</p>
    <h3>Analyze a repository first</h3>
    <p>This screen shows results for the repository you analyze. Enter an <code>owner/repo</code>, or explore with clearly labelled demo data.</p>
    <div class="btn-row" style="justify-content:center">
      <button class="btn btn-primary" type="button" data-nav="analyze">Go to Analyze</button>
      <button class="btn btn-ghost" type="button" data-action="demo">Try demo mode</button>
    </div></div></article>`;
}

function updateBadges() {
  $("#badgeHistory").textContent = state.history.length || "";
  const summary = state.analysis ? summariseChecks(state.analysis.checks) : null;
  $("#badgeChecks").textContent = summary ? `${summary.pass}/${summary.total}` : "";
  const rl = getRateLimit();
  if (rl) {
    $("#rateLimitNote").textContent =
      `GitHub API: ${rl.remaining}/${rl.limit} requests left this hour`;
  }
  $("#demoBanner").hidden = !(state.analysis?.demo || state.compare?.a?.demo);
}

function scoreColorClass(total) {
  return total >= 70 ? "" : total >= 55 ? "mid" : "low";
}

function errorHtml(err) {
  const titles = {
    "not-found": "Repository not found",
    "rate-limit": "GitHub rate limit reached",
    offline: "You appear to be offline",
    invalid: "Check the repository name",
    http: "GitHub API error",
  };
  const title = titles[err.kind] || "Something went wrong";
  return `<strong>${escapeHtml(title)}.</strong> ${escapeHtml(err.message)}
    <div class="btn-row" style="margin-top:11px">
      <button class="btn btn-ghost btn-small" type="button" data-action="demo">Explore with demo data instead</button>
    </div>`;
}

/* ---------------- Analyze view ---------------- */
function renderAnalysis() {
  const a = state.analysis;
  $("#analyzeResult").hidden = !a;
  $("#analyzeEmpty").hidden = Boolean(a);
  $$("[data-needs-analysis]").forEach((el) => { el.innerHTML = a ? "" : needsAnalysisHtml(); });
  $$(".score-content, .checks-content, .export-content").forEach((el) => { el.hidden = !a; });
  updateBadges();
  if (!a) return;

  const { repo, score } = a;
  const days = daysSince(repo.pushedAt);
  const pills = [
    repo.license ? `<span class="meta-pill good">Licence: ${escapeHtml(repo.license)}</span>`
      : `<span class="meta-pill bad">No license</span>`,
    repo.archived ? `<span class="meta-pill bad">Archived</span>` : "",
    repo.isFork ? `<span class="meta-pill warn">Fork</span>` : `<span class="meta-pill">Original</span>`,
    repo.primaryLanguage ? `<span class="meta-pill">${escapeHtml(repo.primaryLanguage)}</span>` : "",
    `<span class="meta-pill">Branch: ${escapeHtml(repo.defaultBranch || "—")}</span>`,
    `<span class="meta-pill">Size: ${formatBytes(repo.sizeKb * 1024)}</span>`,
    ...repo.topics.slice(0, 6).map((t) => `<span class="meta-pill topic-pill">#${escapeHtml(t)}</span>`),
    a.demo ? `<span class="demo-tag">DEMO</span>` : "",
  ].join("");

  $("#repoHero").innerHTML = `
    ${repo.avatarUrl ? `<img class="repo-avatar" src="${escapeHtml(repo.avatarUrl)}" alt="${escapeHtml(repo.owner)} avatar" loading="lazy">`
      : `<div class="repo-avatar" aria-hidden="true" style="display:grid;place-items:center;font-family:var(--display);font-weight:700;font-size:28px;color:var(--lime)">${escapeHtml((repo.owner || "?")[0].toUpperCase())}</div>`}
    <div class="repo-hero-main">
      <h2><a href="${escapeHtml(repo.htmlUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(repo.fullName)}</a></h2>
      <p class="repo-desc">${escapeHtml(repo.description || "No description provided.")}</p>
      <div class="repo-meta">${pills}</div>
    </div>
    <div class="hero-score" role="img" aria-label="Health score ${score.total} out of 100, ${escapeHtml(score.grade)}">
      <strong>${score.total}</strong>
      <span>/ 100 · ${escapeHtml(score.grade)}</span>
    </div>`;

  const stats = [
    ["Stars", formatCompact(repo.stars), `${formatNumber(repo.stars)} total`],
    ["Forks", formatCompact(repo.forks), `${formatNumber(repo.forks)} total`],
    ["Open issues", formatCompact(repo.openIssues), repo.openIssues <= 50 ? "Manageable load" : "Check the backlog"],
    ["Last push", days === 0 ? "Today" : `${days}d ago`, formatDate(repo.pushedAt)],
    ["Contributors", `${repo.contributorsCount}${repo.contributorsCount >= 100 ? "+" : ""}`, "First 100 fetched"],
    ["Watchers", formatCompact(repo.watchers), "Subscribed to releases"],
    ["Created", formatDate(repo.createdAt), "Repository age matters less than activity"],
    ["README", repo.hasReadme ? formatBytes(repo.readmeSize) : "Missing", repo.hasReadme ? "Documentation present" : "Add one to help users"],
  ];
  $("#repoStats").innerHTML = stats.map(([label, value, note]) => `
    <article class="stat"><p class="stat-label">${label}</p>
    <p class="stat-value">${escapeHtml(value)}</p><p class="stat-note">${escapeHtml(note)}</p></article>`).join("");

  $("#languageChart").innerHTML = languageBar(languageShares(repo.languages));
  $("#contributorList").innerHTML = repo.contributors.length
    ? repo.contributors.slice(0, 8).map((c) => `
      <div class="contributor-row">
        ${c.avatarUrl ? `<img src="${escapeHtml(c.avatarUrl)}" alt="" loading="lazy">` : `<span class="repo-avatar" style="width:30px;height:30px;display:grid;place-items:center;font-family:var(--mono);font-size:13px" aria-hidden="true">${escapeHtml((c.login || "?")[0].toUpperCase())}</span>`}
        <span class="c-name">${escapeHtml(c.login)}</span>
        <span class="c-count">${formatNumber(c.contributions)} contributions</span>
      </div>`).join("")
      + (repo.contributorsCount > 8 ? `<p class="field-hint">…and ${repo.contributorsCount - 8} more in the fetched page.</p>` : "")
    : `<p class="chart-empty">No contributor data returned.</p>`;

  renderScore();
  renderChecks();
  renderExport();
}

async function runAnalysis(rawInput) {
  const parsed = parseRepoInput(rawInput);
  const errorBox = $("#analyzeError");
  errorBox.hidden = true;
  if (!parsed) {
    errorBox.innerHTML = errorHtml(new GitHubError("invalid",
      "Use the format owner/repo, for example facebook/react — or paste a full GitHub URL."));
    errorBox.hidden = false;
    return;
  }
  $("#repoInput").value = parsed.fullName;
  const btn = $("#analyzeBtn");
  btn.disabled = true; btn.textContent = "Analyzing…";
  $("#analyzeLoading").hidden = false;
  try {
    const analysis = await analyzeRepo(parsed.owner, parsed.repo);
    state.analysis = analysis;
    state.history = addToHistory(state.history, analysis);
    renderAnalysis();
    renderHistory();
    toast(`Analyzed ${analysis.repo.fullName} — health score ${analysis.score.total}/100 (${analysis.score.grade}).`);
  } catch (err) {
    errorBox.innerHTML = errorHtml(err);
    errorBox.hidden = false;
    updateBadges();
  } finally {
    btn.disabled = false; btn.textContent = "Analyze";
    $("#analyzeLoading").hidden = true;
  }
}

function runDemo(variant = "a") {
  state.analysis = demoAnalysis(variant);
  $("#analyzeError").hidden = true;
  renderAnalysis();
  toast("Demo mode: showing fictional sample data, clearly labelled.");
}

/* ---------------- Score view ---------------- */
function renderScore() {
  const a = state.analysis;
  if (!a) return;
  $("#scoreDonut").innerHTML = `<div class="donut-wrap">${scoreDonut(a.score.total)}</div>`;
  $("#scoreVerdict").innerHTML = `
    <p class="score-grade">${escapeHtml(a.score.grade)}</p>
    <p class="score-sub">${escapeHtml(a.repo.fullName)}${a.demo ? " (demo data)" : ""} · analyzed ${formatDate(a.analyzedAt)}.
    Grades: 85+ Excellent · 70+ Healthy · 55+ Fair · 40+ Needs attention · below 40 At risk.</p>`;
  $("#scoreBreakdown").innerHTML = a.score.breakdown.map((b) => {
    const pct = Math.round((b.points / b.max) * 100);
    const cls = pct >= 70 ? "" : pct >= 45 ? "mid" : "low";
    return `<div class="breakdown-row">
      <div class="breakdown-head"><strong>${escapeHtml(b.label)}</strong>
      <span>${b.points} <small>/ ${b.max} pts</small></span></div>
      <div class="meter" role="img" aria-label="${escapeHtml(b.label)}: ${b.points} of ${b.max} points">
        <div class="meter-fill ${cls}" style="width:${pct}%"></div></div>
      <p>${escapeHtml(b.detail)}</p>
      ${b.why ? `<p class="breakdown-why"><span>Why it matters:</span> ${escapeHtml(b.why)}</p>` : ""}
    </div>`;
  }).join("");
}

/* ---------------- Checks view ---------------- */
function renderChecks() {
  const a = state.analysis;
  if (!a) return;
  const summary = summariseChecks(a.checks);
  $("#checksSummary").innerHTML = `
    <article class="stat pass"><p class="stat-label">Pass</p><p class="stat-value">${summary.pass}</p><p class="stat-note">Healthy signals</p></article>
    <article class="stat warn"><p class="stat-label">Warn</p><p class="stat-value">${summary.warn}</p><p class="stat-note">Worth improving</p></article>
    <article class="stat fail"><p class="stat-label">Fail</p><p class="stat-value">${summary.fail}</p><p class="stat-note">Fix these first</p></article>`;

  const visible = a.checks.filter((c) => state.checkFilter === "all" || c.status === state.checkFilter);
  const groups = [...new Set(visible.map((c) => c.category))];
  const icon = { pass: "✓", warn: "!", fail: "✕" };
  $("#checksList").innerHTML = visible.length ? groups.map((group) => `
    <h3 class="check-group-title">${escapeHtml(group)}</h3>
    ${visible.filter((c) => c.category === group).map((c) => `
      <article class="check-card ${c.status}">
        <span class="check-icon" aria-hidden="true">${icon[c.status]}</span>
        <div class="check-main">
          <h3>${escapeHtml(c.title)} <span class="status-pill ${c.status}">${c.status}</span></h3>
          <p>${escapeHtml(c.detail)}</p>
        </div>
      </article>`).join("")}`).join("")
    : `<article class="panel"><div class="empty"><h3>No ${escapeHtml(state.checkFilter)} checks</h3>
       <p>Nothing in this category for ${escapeHtml(a.repo.fullName)} — that is good news if you filtered for problems.</p></div></article>`;
}

/* ---------------- Compare view ---------------- */
function compareCard(analysis, isWinner, tie, side) {
  const { repo, score } = analysis;
  return `<article class="panel compare-card side-${side} ${isWinner ? "winner" : ""}">
    <span class="side-tag">Repository ${side.toUpperCase()}</span>
    ${isWinner ? `<span class="winner-tag">${tie ? "Tied" : "Higher score"}</span>` : ""}
    <h3>${escapeHtml(repo.fullName)}${analysis.demo ? ' <span class="demo-tag">DEMO</span>' : ""}</h3>
    <p class="muted" style="margin:0 0 12px">${escapeHtml(repo.description || "No description.")}</p>
    <div class="donut-wrap">${scoreDonut(score.total, 210)}</div>
    <p class="score-grade">${escapeHtml(score.grade)}</p>
    <p class="score-sub">Stars ${formatCompact(repo.stars)} · Forks ${formatCompact(repo.forks)} · Open issues ${formatCompact(repo.openIssues)}</p>
  </article>`;
}

function renderCompare() {
  const cmp = state.compare;
  $("#compareResult").hidden = !cmp;
  $("#compareEmpty").hidden = Boolean(cmp);
  updateBadges();
  if (!cmp) return;
  const { a, b } = cmp;
  const tie = a.score.total === b.score.total;
  const aWins = a.score.total > b.score.total;

  const rows = [
    ["Health score", a.score.total, b.score.total, (v) => `${v}/100`, true],
    ...a.score.breakdown.map((cat, i) => [
      cat.label, cat.points, b.score.breakdown[i].points, (v) => `${v}/${cat.max}`, true,
    ]),
    ["Stars", a.repo.stars, b.repo.stars, formatNumber, true],
    ["Forks", a.repo.forks, b.repo.forks, formatNumber, true],
    ["Open issues", a.repo.openIssues, b.repo.openIssues, formatNumber, false],
    ["Contributors (fetched)", a.repo.contributorsCount, b.repo.contributorsCount, formatNumber, true],
    ["Days since last push", daysSince(a.repo.pushedAt), daysSince(b.repo.pushedAt), (v) => `${v}d`, false],
    ["License", a.repo.license || "None", b.repo.license || "None", (v) => v, null],
    ["README size", a.repo.readmeSize, b.repo.readmeSize, formatBytes, true],
  ];

  $("#compareResult").innerHTML = `
    <div class="compare-slider" id="compareSlider">
      ${compareCard(a, aWins || tie, tie, "a")}
      ${compareCard(b, !aWins || tie, tie, "b")}
      <div class="compare-divider" aria-hidden="true"></div>
      <div class="compare-handle" id="compareHandle" role="slider" tabindex="0"
        aria-label="Divider between the two repository reports"
        aria-valuemin="0" aria-valuemax="100" aria-valuenow="50"
        aria-valuetext="Half of each report showing">&#8596;</div>
    </div>
    <label class="sr-only" for="compareRange">Reveal repository B over repository A</label>
    <input class="compare-range" id="compareRange" type="range" min="4" max="96" value="50" step="1">
    <p class="compare-hint">DRAG THE DIVIDER — REPO A LEFT, REPO B RIGHT</p>
    <article class="panel">
      <div class="panel-head"><div><h2>Head to head</h2>
      <p>${tie ? "Dead even on total score — the category rows show where each repo is stronger."
        : `<strong>${escapeHtml((aWins ? a : b).repo.fullName)}</strong> leads by ${Math.abs(a.score.total - b.score.total)} points. The highlighted cell marks the better value in each row.`}</p></div></div>
      <div class="compare-table-wrap"><table class="compare-table">
        <thead><tr><th scope="col">Metric</th><th scope="col">${escapeHtml(a.repo.fullName)}</th><th scope="col">${escapeHtml(b.repo.fullName)}</th></tr></thead>
        <tbody>${rows.map(([label, va, vb, fmt, higherBetter]) => {
          let classA = "", classB = "";
          if (higherBetter !== null && va !== vb) {
            const aBetter = higherBetter ? va > vb : va < vb;
            classA = aBetter ? "better" : ""; classB = aBetter ? "" : "better";
          }
          return `<tr><td>${escapeHtml(label)}</td>
            <td class="${classA}">${escapeHtml(fmt(va))}</td>
            <td class="${classB}">${escapeHtml(fmt(vb))}</td></tr>`;
        }).join("")}</tbody>
      </table></div>
      <div style="margin-top:18px">
        <h3 style="font-size:15px;margin-bottom:10px">Category scores</h3>
        ${barRows(a.score.breakdown.flatMap((cat, i) => ([
          { label: `${cat.label} · A`, value: cat.points, max: cat.max, display: `${cat.points}/${cat.max}` },
          { label: `${cat.label} · B`, value: b.score.breakdown[i].points, max: cat.max, display: `${b.score.breakdown[i].points}/${cat.max}`, alt: true },
        ])))}
      </div>
    </article>`;
  wireCompareSlider();
}

/* Drag divider between the two repository reports (pointer, range, keys). */
function wireCompareSlider() {
  const slider = $("#compareSlider");
  const handle = $("#compareHandle");
  const range = $("#compareRange");
  if (!slider || !handle || !range) return;
  const setSplit = (pct) => {
    const clamped = Math.max(4, Math.min(96, pct));
    slider.style.setProperty("--split", `${clamped}%`);
    range.value = String(Math.round(clamped));
    handle.setAttribute("aria-valuenow", String(Math.round(clamped)));
    handle.setAttribute("aria-valuetext",
      `${Math.round(clamped)} percent of repository A showing`);
  };
  const splitFromEvent = (event) => {
    const rect = slider.getBoundingClientRect();
    return ((event.clientX - rect.left) / rect.width) * 100;
  };
  let dragging = false;
  slider.addEventListener("pointerdown", (event) => {
    dragging = true;
    slider.setPointerCapture(event.pointerId);
    setSplit(splitFromEvent(event));
  });
  slider.addEventListener("pointermove", (event) => {
    if (dragging) setSplit(splitFromEvent(event));
  });
  const stop = () => { dragging = false; };
  slider.addEventListener("pointerup", stop);
  slider.addEventListener("pointercancel", stop);
  range.addEventListener("input", () => setSplit(Number(range.value)));
  handle.addEventListener("keydown", (event) => {
    const now = Number(range.value);
    if (event.key === "ArrowLeft") { event.preventDefault(); setSplit(now - 4); }
    if (event.key === "ArrowRight") { event.preventDefault(); setSplit(now + 4); }
    if (event.key === "Home") { event.preventDefault(); setSplit(4); }
    if (event.key === "End") { event.preventDefault(); setSplit(96); }
  });
}

async function runCompare(rawA, rawB) {
  const parsedA = parseRepoInput(rawA);
  const parsedB = parseRepoInput(rawB);
  const errorBox = $("#compareError");
  errorBox.hidden = true;
  if (!parsedA || !parsedB) {
    errorBox.innerHTML = errorHtml(new GitHubError("invalid",
      "Both repositories need the owner/repo format, for example facebook/react and vuejs/core."));
    errorBox.hidden = false;
    return;
  }
  if (parsedA.fullName.toLowerCase() === parsedB.fullName.toLowerCase()) {
    errorBox.innerHTML = errorHtml(new GitHubError("invalid",
      "Those are the same repository. Pick two different repos to compare."));
    errorBox.hidden = false;
    return;
  }
  const btn = $("#compareBtn");
  btn.disabled = true; btn.textContent = "Comparing…";
  $("#compareLoading").hidden = false;
  try {
    const [a, b] = await Promise.all([
      analyzeRepo(parsedA.owner, parsedA.repo),
      analyzeRepo(parsedB.owner, parsedB.repo),
    ]);
    state.compare = { a, b };
    state.history = addToHistory(state.history, a);
    state.history = addToHistory(state.history, b);
    renderCompare();
    renderHistory();
    toast(`Compared ${a.repo.fullName} (${a.score.total}) vs ${b.repo.fullName} (${b.score.total}).`);
  } catch (err) {
    errorBox.innerHTML = errorHtml(err);
    errorBox.hidden = false;
    updateBadges();
  } finally {
    btn.disabled = false; btn.textContent = "Compare";
    $("#compareLoading").hidden = true;
  }
}

/* ---------------- History view ---------------- */
function renderHistory() {
  updateBadges();
  const query = state.historyQuery.trim().toLowerCase();
  const visible = state.history.filter((h) => !query || h.fullName.toLowerCase().includes(query));

  // Trend chart series
  const byRepo = new Map();
  for (const h of state.history) {
    if (state.trendRepo && h.fullName !== state.trendRepo) continue;
    if (!byRepo.has(h.fullName)) byRepo.set(h.fullName, []);
    byRepo.get(h.fullName).push({ x: new Date(h.analyzedAt).getTime(), y: h.score });
  }
  const series = [...byRepo.entries()].slice(0, 6)
    .map(([label, points]) => ({ label, points }));
  $("#trendChart").innerHTML = trendChart(series);

  const select = $("#trendRepoSelect");
  const repos = [...new Set(state.history.map((h) => h.fullName))];
  const current = state.trendRepo;
  select.innerHTML = `<option value="">All repositories</option>` +
    repos.map((r) => `<option value="${escapeHtml(r)}" ${r === current ? "selected" : ""}>${escapeHtml(r)}</option>`).join("");

  $("#historyEmpty").hidden = visible.length > 0;
  $("#historyBody").innerHTML = visible.map((h) => `
    <tr>
      <td><strong>${escapeHtml(h.fullName)}</strong></td>
      <td class="score-cell">${h.score}/100</td>
      <td>${escapeHtml(h.grade)}</td>
      <td>${formatNumber(h.stars)}</td>
      <td>${formatNumber(h.forks)}</td>
      <td>${formatNumber(h.openIssues)}</td>
      <td>${formatDate(h.analyzedAt)}</td>
      <td><div class="row-actions">
        <button class="mini-btn" type="button" data-action="reanalyze" data-repo="${escapeHtml(h.fullName)}" title="Re-analyze" aria-label="Re-analyze ${escapeHtml(h.fullName)}">↻</button>
        <button class="mini-btn danger" type="button" data-action="delete-history" data-id="${escapeHtml(h.id)}" title="Delete entry" aria-label="Delete history entry for ${escapeHtml(h.fullName)}">✕</button>
      </div></td>
    </tr>`).join("");

  $("#dataSummary").textContent = state.history.length
    ? `${state.history.length} saved ${state.history.length === 1 ? "analysis" : "analyses"} across ${repos.length} ${repos.length === 1 ? "repository" : "repositories"}, stored only in this browser.`
    : "No saved analyses yet. Demo data is never saved to history.";
}

/* ---------------- Export view ---------------- */
function renderExport() {
  const a = state.analysis;
  if (!a) return;
  $("#exportSub").textContent =
    `Report for ${a.repo.fullName}${a.demo ? " (demo data)" : ""} — score ${a.score.total}/100 (${a.score.grade}).`;
  $("#reportPreview").textContent = buildMarkdownReport(a);
}

function reportFilename(ext) {
  const name = (state.analysis?.repo.fullName || "repo").replace("/", "-");
  return `repohealth-${name}.${ext}`;
}

/* ---------------- Confirm dialog ---------------- */
let confirmCallback = null;
function askConfirm(title, text, okLabel, callback) {
  $("#confirmTitle").textContent = title;
  $("#confirmText").textContent = text;
  $("#confirmOkBtn").textContent = okLabel;
  confirmCallback = callback;
  $("#confirmBackdrop").hidden = false;
  $("#confirmCancelBtn").focus();
}
function closeConfirm() {
  $("#confirmBackdrop").hidden = true;
  confirmCallback = null;
}

/* ---------------- Events ---------------- */
function init() {
  // Navigation (sidebar + any [data-nav] button)
  document.addEventListener("click", (event) => {
    const navEl = event.target.closest("[data-nav]");
    if (navEl) { event.preventDefault(); navigate(navEl.dataset.nav); return; }

    const actionEl = event.target.closest("[data-action]");
    if (!actionEl) return;
    const { action } = actionEl.dataset;
    if (action === "demo") { runDemo("a"); navigate("analyze"); }
    if (action === "reanalyze") {
      $("#repoInput").value = actionEl.dataset.repo;
      navigate("analyze");
      runAnalysis(actionEl.dataset.repo);
    }
    if (action === "delete-history") {
      state.history = state.history.filter((h) => h.id !== actionEl.dataset.id);
      saveHistory(state.history);
      renderHistory();
      toast("History entry deleted.");
    }
  });

  $("#menuBtn").addEventListener("click", () => {
    const open = $("#sidebar").classList.toggle("open");
    $("#sidebarScrim").hidden = !open;
    $("#menuBtn").setAttribute("aria-expanded", String(open));
  });
  $("#sidebarScrim").addEventListener("click", closeSidebar);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") { closeSidebar(); closeConfirm(); }
    if (event.key === "/" && !/input|textarea|select/i.test(document.activeElement?.tagName || "")) {
      event.preventDefault();
      navigate("analyze");
      $("#repoInput").focus();
    }
  });

  // Analyze
  $("#analyzeForm").addEventListener("submit", (event) => {
    event.preventDefault();
    runAnalysis($("#repoInput").value);
  });
  // Debounced live parse hint while typing
  const hintParse = debounce((value) => {
    const parsed = parseRepoInput(value);
    $("#analyzeBtn").textContent = parsed ? `Analyze ${parsed.repo}` : "Analyze";
  }, 220);
  $("#repoInput").addEventListener("input", (event) => hintParse(event.target.value));
  $$(".example-repo").forEach((chip) => chip.addEventListener("click", () => {
    $("#repoInput").value = chip.dataset.repo;
    runAnalysis(chip.dataset.repo);
  }));
  $("#demoBtn").addEventListener("click", () => runDemo("a"));
  $("#demoBtnTop").addEventListener("click", () => { runDemo("a"); navigate("analyze"); });
  $("#exitDemoBtn").addEventListener("click", () => {
    state.analysis = null;
    state.compare = null;
    renderAnalysis();
    renderCompare();
    toast("Demo data cleared. Analyze a real repository when ready.");
  });

  // Checks filter
  $("#checkFilters").addEventListener("click", (event) => {
    const chip = event.target.closest("[data-check-filter]");
    if (!chip) return;
    state.checkFilter = chip.dataset.checkFilter;
    $$("#checkFilters .chip").forEach((c) => {
      const active = c === chip;
      c.classList.toggle("is-active", active);
      c.setAttribute("aria-pressed", String(active));
    });
    renderChecks();
  });

  // Compare
  $("#compareForm").addEventListener("submit", (event) => {
    event.preventDefault();
    runCompare($("#compareA").value, $("#compareB").value);
  });
  $("#compareDemoBtn").addEventListener("click", () => {
    state.compare = { a: demoAnalysis("a"), b: demoAnalysis("b") };
    $("#compareError").hidden = true;
    renderCompare();
    toast("Demo compare: two fictional repositories, clearly labelled.");
  });

  // History: debounced search + trend filter
  const searchHistory = debounce((value) => {
    state.historyQuery = value;
    renderHistory();
  }, 220);
  $("#historySearch").addEventListener("input", (event) => searchHistory(event.target.value));
  $("#trendRepoSelect").addEventListener("change", (event) => {
    state.trendRepo = event.target.value;
    renderHistory();
  });
  const confirmClearHistory = () => {
    if (!state.history.length) { toast("History is already empty."); return; }
    askConfirm("Clear all history?",
      `${state.history.length} saved analyses will be deleted from this device. This cannot be undone.`,
      "Delete history", () => {
        state.history = clearHistory();
        state.trendRepo = "";
        renderHistory();
        toast("History cleared.");
      });
  };
  $("#clearHistoryBtn").addEventListener("click", confirmClearHistory);
  $("#resetBtn").addEventListener("click", confirmClearHistory);

  // Export
  $("#exportMdBtn").addEventListener("click", () => {
    if (!state.analysis) return;
    downloadFile(reportFilename("md"), buildMarkdownReport(state.analysis), "text/markdown");
    toast("Markdown report downloaded.");
  });
  $("#exportJsonBtn").addEventListener("click", () => {
    if (!state.analysis) return;
    downloadFile(reportFilename("json"), JSON.stringify(state.analysis, null, 2), "application/json");
    toast("JSON report downloaded.");
  });
  $("#copyMdBtn").addEventListener("click", () => {
    if (state.analysis) copyText(buildMarkdownReport(state.analysis), "Markdown report copied.");
  });
  $("#printBtn").addEventListener("click", () => window.print());
  $("#exportHistoryBtn").addEventListener("click", () => {
    downloadFile("repohealth-history.json",
      JSON.stringify({ app: "repo-health", version: 1, history: state.history }, null, 2),
      "application/json");
    toast("History backup downloaded.");
  });
  $("#importHistoryBtn").addEventListener("click", () => $("#importHistoryFile").click());
  $("#importHistoryFile").addEventListener("change", async (event) => {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const entries = Array.isArray(parsed) ? parsed : parsed.history;
      if (!Array.isArray(entries)) throw new Error("bad shape");
      const valid = entries.filter(isValidEntry);
      if (!valid.length) throw new Error("no valid entries");
      const known = new Set(state.history.map((h) => h.id));
      const merged = [...valid.filter((h) => !known.has(h.id)), ...state.history]
        .sort((x, y) => new Date(y.analyzedAt) - new Date(x.analyzedAt));
      state.history = merged;
      saveHistory(merged);
      renderHistory();
      toast(`Imported ${valid.length} history ${valid.length === 1 ? "entry" : "entries"}.`);
    } catch {
      toast("That file is not a valid RepoHealth history backup.", true);
    }
  });

  // Confirm dialog
  $("#confirmCancelBtn").addEventListener("click", closeConfirm);
  $("#confirmOkBtn").addEventListener("click", () => {
    const cb = confirmCallback;
    closeConfirm();
    cb?.();
  });
  $("#confirmBackdrop").addEventListener("click", (event) => {
    if (event.target.id === "confirmBackdrop") closeConfirm();
  });

  // PWA service worker (progressive enhancement; ignored where unsupported)
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    navigator.serviceWorker.register("sw.js").catch(() => { /* offline support is optional */ });
  }

  renderAnalysis();
  renderCompare();
  renderHistory();
  updateBadges();
}

init();
