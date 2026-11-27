// Hangar refits and feats, persisted in localStorage. Stars earned in
// sorties are the currency; a refit costs its level's star price.

import { REFITS, FEATS } from './config.js';

const KEY = 'skyline-courier-3d-save-v1';

export function loadSave() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw);
      if (s && typeof s === 'object') return normalize(s);
    }
  } catch (e) {
    // Corrupt save: start fresh rather than crash.
  }
  return normalize({});
}

function normalize(s) {
  const refits = {};
  for (const r of REFITS) refits[r.id] = Math.max(0, Math.min(3, s.refits?.[r.id] || 0));
  const feats = {};
  for (const f of FEATS) feats[f.id] = !!s.feats?.[f.id];
  return {
    stars: s.stars || 0,
    starsSpent: s.starsSpent || 0,
    refits,
    feats,
    completed: s.completed || {},
    best: s.best || {},
    endlessBest: s.endlessBest || 0,
    muted: !!s.muted,
  };
}

export function storeSave(save) {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch (e) {
    // Storage full or blocked: the game still plays, nothing persists.
  }
}

export function starsAvailable(save) {
  return save.stars - save.starsSpent;
}

export function refitCost(refit, level) {
  // level is the level being bought (1, 2 or 3).
  return refit.levels[level - 1];
}

export function buyRefit(save, refitId) {
  const refit = REFITS.find((r) => r.id === refitId);
  if (!refit) return false;
  const cur = save.refits[refitId];
  if (cur >= 3) return false;
  const cost = refitCost(refit, cur + 1);
  if (starsAvailable(save) < cost) return false;
  save.refits[refitId] = cur + 1;
  save.starsSpent += cost;
  storeSave(save);
  return true;
}

export function awardFeat(save, featId) {
  if (save.feats[featId]) return false;
  save.feats[featId] = true;
  storeSave(save);
  return true;
}

export function recordSortie(save, sortieId, stars, score) {
  const prev = save.completed[sortieId] || 0;
  if (stars > prev) {
    save.stars += stars - prev;
    save.completed[sortieId] = stars;
  }
  if (score > (save.best[sortieId] || 0)) save.best[sortieId] = score;
  storeSave(save);
}
