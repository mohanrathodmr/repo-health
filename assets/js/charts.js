/**
 * @file Hand-rolled SVG charts for RepoHealth — no CDN, no chart library.
 * Dark cinematic palette: electric lime on deep navy, amber/red zones.
 */
import { escapeHtml } from "./utils.js";

/** @type {string[]} Series palette, lime-led. */
const PALETTE = ["#c8f542", "#2dd4bf", "#ffb02e", "#7dd3fc", "#f472b6", "#a3e635", "#fbbf24", "#94a3b8"];
const INK = "#f2f6ee";
const INK_3 = "#7d8da3";
const RULE = "rgba(226,238,255,.12)";
const LIME = "#c8f542";
const AMBER = "#ffb02e";
const RED = "#ff5c47";

/**
 * Premium 270-degree score dial: tick ring, zone arcs (red/amber),
 * animated lime progress arc with end dot, big centre number.
 * @param {number} score Health score, 0-100.
 * @param {number} [size] Rendered width in px.
 * @returns {string} SVG markup.
 */
export function scoreDonut(score, size = 300) {
  const clamped = Math.max(0, Math.min(100, score));
  const cx = 160, cy = 160, r = 128;
  const circumference = 2 * Math.PI * r;
  const arc = circumference * 0.75; // 270 degrees
  const frac = clamped / 100;
  const color = clamped >= 70 ? LIME : clamped >= 40 ? AMBER : RED;
  const angle = ((135 + 270 * frac) * Math.PI) / 180;
  const dotX = (cx + r * Math.cos(angle)).toFixed(1);
  const dotY = (cy + r * Math.sin(angle)).toFixed(1);
  const zone = (from, to, stroke, opacity) =>
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${stroke}" stroke-opacity="${opacity}"
      stroke-width="15" stroke-dasharray="${(arc * (to - from) / 100).toFixed(1)} ${circumference.toFixed(1)}"
      stroke-dashoffset="${(-arc * from / 100).toFixed(1)}"
      transform="rotate(135 ${cx} ${cy})"/>`;
  return `
  <svg class="gauge-svg" width="${size}" height="${size}" viewBox="0 0 320 320" role="img" aria-label="Health score ${score} out of 100">
    <circle cx="${cx}" cy="${cy}" r="147" fill="none" stroke="rgba(226,238,255,.3)" stroke-width="7"
      stroke-dasharray="1.6 10.94" transform="rotate(135 ${cx} ${cy})"/>
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="rgba(226,238,255,.1)" stroke-width="15"
      stroke-linecap="round" stroke-dasharray="${arc.toFixed(1)} ${circumference.toFixed(1)}"
      transform="rotate(135 ${cx} ${cy})"/>
    ${zone(0, 40, RED, 0.32)}
    ${zone(40, 70, AMBER, 0.3)}
    <circle class="gauge-arc" cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${color}" stroke-width="15"
      stroke-linecap="round" stroke-dasharray="${(arc * frac).toFixed(1)} ${circumference.toFixed(1)}"
      transform="rotate(135 ${cx} ${cy})" style="filter:drop-shadow(0 0 10px ${color}66)"/>
    <circle cx="${dotX}" cy="${dotY}" r="8" fill="#05080d" stroke="${color}" stroke-width="4.5"/>
    <text x="${cx}" y="${cy - 52}" text-anchor="middle" font-size="11" letter-spacing="3.5"
      font-family="'JetBrains Mono',monospace" fill="${INK_3}">HEALTH SCORE</text>
    <text x="${cx}" y="${cy + 34}" text-anchor="middle" font-size="92" font-weight="700"
      letter-spacing="-3" fill="${INK}" font-family="'Space Grotesk',sans-serif">${score}</text>
    <text x="${cx}" y="${cy + 66}" text-anchor="middle" font-size="13"
      font-family="'JetBrains Mono',monospace" fill="${INK_3}">/ 100</text>
  </svg>`;
}

/**
 * Horizontal language share bar plus legend rows.
 * @param {Array<{name:string, percent:number}>} shares Language shares.
 * @returns {string} HTML markup.
 */
export function languageBar(shares) {
  if (!shares.length) return `<p class="chart-empty">No language data returned by GitHub.</p>`;
  const segments = shares.slice(0, 8).map((s, i) =>
    `<div class="lang-seg" style="width:${s.percent}%;background:${PALETTE[i % PALETTE.length]}" title="${escapeHtml(s.name)} ${s.percent}%"></div>`
  ).join("");
  const rows = shares.slice(0, 8).map((s, i) => `
    <div class="bar-row">
      <span class="bar-label"><i style="background:${PALETTE[i % PALETTE.length]}"></i>${escapeHtml(s.name)}</span>
      <span class="bar-track"><span class="bar-fill" style="display:block;width:${s.percent}%;background:${PALETTE[i % PALETTE.length]}"></span></span>
      <span class="bar-value">${s.percent}%</span>
    </div>`).join("");
  return `<div class="lang-bar" aria-hidden="true">${segments}</div>${rows}`;
}

/**
 * Generic labelled bars.
 * @param {Array<{label:string, value:number, display:string, max:number, alt?:boolean}>} rows
 * @returns {string} HTML markup.
 */
export function barRows(rows) {
  if (!rows.length) return `<p class="chart-empty">No data yet.</p>`;
  return rows.map((r) => {
    const pct = r.max > 0 ? Math.max(2, Math.round((r.value / r.max) * 100)) : 0;
    return `<div class="bar-row">
      <span class="bar-label" title="${escapeHtml(r.label)}">${escapeHtml(r.label)}</span>
      <span class="bar-track"><span class="bar-fill${r.alt ? " alt" : ""}" style="display:block;width:${pct}%"></span></span>
      <span class="bar-value">${escapeHtml(r.display)}</span>
    </div>`;
  }).join("");
}

/**
 * Multi-series score trend line chart on a dark grid.
 * @param {Array<{label:string, points:Array<{x:number, y:number}>}>} series
 *   Points use epoch-ms x and 0-100 score y.
 * @param {number} [width] SVG viewBox width.
 * @param {number} [height] SVG viewBox height.
 * @returns {string} SVG markup plus legend.
 */
export function trendChart(series, width = 860, height = 280) {
  const allPoints = series.flatMap((s) => s.points);
  if (allPoints.length < 2) {
    return `<p class="chart-empty">Analyze the same repository at least twice (or two different repos) and the score trend will appear here.</p>`;
  }
  const pad = { top: 18, right: 18, bottom: 34, left: 42 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const minX = Math.min(...allPoints.map((p) => p.x));
  const maxX = Math.max(...allPoints.map((p) => p.x));
  const spanX = Math.max(1, maxX - minX);
  const x = (v) => pad.left + ((v - minX) / spanX) * innerW;
  const y = (v) => pad.top + innerH - (v / 100) * innerH;

  const grid = [0, 25, 50, 75, 100].map((v) => `
    <line x1="${pad.left}" y1="${y(v)}" x2="${width - pad.right}" y2="${y(v)}" stroke="${RULE}" stroke-width="1"/>
    <text x="${pad.left - 8}" y="${y(v) + 4}" text-anchor="end" font-size="11" font-family="'JetBrains Mono',monospace" fill="${INK_3}">${v}</text>`).join("");

  const fmtDay = (ms) => new Date(ms).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  const axis = `
    <text x="${pad.left}" y="${height - 10}" font-size="11" font-family="'JetBrains Mono',monospace" fill="${INK_3}">${fmtDay(minX)}</text>
    <text x="${width - pad.right}" y="${height - 10}" text-anchor="end" font-size="11" font-family="'JetBrains Mono',monospace" fill="${INK_3}">${fmtDay(maxX)}</text>`;

  const lines = series.map((s, i) => {
    const color = PALETTE[i % PALETTE.length];
    const sorted = [...s.points].sort((a, b) => a.x - b.x);
    const path = sorted.map((p, j) => `${j === 0 ? "M" : "L"}${x(p.x).toFixed(1)},${y(p.y).toFixed(1)}`).join(" ");
    const dots = sorted.map((p) =>
      `<circle cx="${x(p.x).toFixed(1)}" cy="${y(p.y).toFixed(1)}" r="4.5" fill="#05080d" stroke="${color}" stroke-width="2.5"><title>${escapeHtml(s.label)} — ${p.y}/100 on ${fmtDay(p.x)}</title></circle>`
    ).join("");
    return `<path d="${path}" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>${dots}`;
  }).join("");

  const legend = series.map((s, i) =>
    `<span><i style="background:${PALETTE[i % PALETTE.length]}"></i>${escapeHtml(s.label)}</span>`).join("");

  return `
    <svg class="trend-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Health score trend chart">
      ${grid}${axis}${lines}
    </svg>
    <div class="trend-legend">${legend}</div>`;
}
