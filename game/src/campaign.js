// Career record kept in localStorage: the best grade and score per mission, so the hangar board
// shows what has been flown and how well. Storage that is blocked just means a fresh career.

const KEY = 'saltwind-career-v1';

export function loadCareer() {
  try {
    const raw = window.localStorage.getItem(KEY);
    const data = raw ? JSON.parse(raw) : null;
    if (data && typeof data === 'object' && data.best) return data;
  } catch { /* storage unavailable */ }
  return { best: {}, flights: 0 };
}

export function recordResult(career, missionId, result) {
  career.flights = (career.flights || 0) + 1;
  if (!result.crashed) {
    const prev = career.best[missionId];
    if (!prev || result.total > prev.total) career.best[missionId] = { letter: result.letter, total: result.total };
  }
  try { window.localStorage.setItem(KEY, JSON.stringify(career)); } catch { /* ignore */ }
  return career;
}
