const KEY = "tennis-draft-v1";

const EMPTY = () => ({
  v: 1,
  adsRemoved: false,
  screen: "draft",
  resultId: null,
  draft: null,
  history: [],
});

export function loadSave() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return EMPTY();
    const data = JSON.parse(raw);
    if (!data || data.v !== 1) return EMPTY();
    data.history = Array.isArray(data.history) ? data.history.slice(0, 24) : [];
    return data;
  } catch {
    return EMPTY();
  }
}

export function writeSave(data) {
  const copy = {
    v: 1,
    adsRemoved: !!data.adsRemoved,
    screen: data.screen === "result" ? "result" : "draft",
    resultId: data.resultId || null,
    draft: data.draft,
    history: (data.history || []).slice(0, 24),
  };
  localStorage.setItem(KEY, JSON.stringify(copy));
}
