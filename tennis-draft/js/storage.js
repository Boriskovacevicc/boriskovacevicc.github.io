const KEY = "tennis-draft-v1";

const EMPTY = () => ({
  v: 1,
  adsRemoved: false,
  screen: "draft",
  resultId: null,
  tour: "ATP",
  draft: null,
  drafts: { ATP: null, WTA: null },
  history: [],
});

export function loadSave() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return EMPTY();
    const data = JSON.parse(raw);
    if (!data || data.v !== 1) return EMPTY();
    data.history = Array.isArray(data.history) ? data.history.slice(0, 24) : [];
    data.tour = data.tour === "WTA" ? "WTA" : "ATP";
    data.drafts = data.drafts && typeof data.drafts === "object" ? data.drafts : { ATP: data.draft || null, WTA: null };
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
    tour: data.tour === "WTA" ? "WTA" : "ATP",
    draft: data.draft,
    drafts: {
      ATP: data.drafts && data.drafts.ATP ? data.drafts.ATP : null,
      WTA: data.drafts && data.drafts.WTA ? data.drafts.WTA : null,
    },
    history: (data.history || []).slice(0, 24),
  };
  localStorage.setItem(KEY, JSON.stringify(copy));
}
