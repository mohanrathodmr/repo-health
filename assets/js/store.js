/** localStorage persistence for analysis history. Browser-only. */
import { uid } from "./utils.js";

const KEY = "repoHealth.history.v1";
const MAX_ENTRIES = 200;

export function loadHistory() {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter(isValidEntry) : [];
  } catch {
    return [];
  }
}

export function saveHistory(history) {
  try {
    localStorage.setItem(KEY, JSON.stringify(history.slice(0, MAX_ENTRIES)));
    return true;
  } catch {
    return false;
  }
}

export function isValidEntry(entry) {
  return Boolean(entry && typeof entry === "object"
    && typeof entry.fullName === "string" && entry.fullName.includes("/")
    && typeof entry.score === "number" && entry.score >= 0 && entry.score <= 100
    && typeof entry.analyzedAt === "string");
}

/** Build a compact history snapshot from a full analysis. Demo data is never saved. */
export function snapshotFromAnalysis(analysis) {
  const { repo, score } = analysis;
  return {
    id: uid(),
    fullName: repo.fullName,
    score: score.total,
    grade: score.grade,
    stars: repo.stars || 0,
    forks: repo.forks || 0,
    openIssues: repo.openIssues || 0,
    contributorsCount: repo.contributorsCount || 0,
    analyzedAt: new Date().toISOString(),
  };
}

export function addToHistory(history, analysis) {
  if (analysis.demo) return history;
  const next = [snapshotFromAnalysis(analysis), ...history];
  saveHistory(next);
  return next;
}

export function clearHistory() {
  try { localStorage.removeItem(KEY); } catch { /* storage unavailable */ }
  return [];
}
