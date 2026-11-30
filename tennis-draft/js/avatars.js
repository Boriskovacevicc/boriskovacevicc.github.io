// Original tennis marks for guests. Not tournament logos.
// kind "upload" can be added later, when Firebase Storage is on the Blaze plan.

const INK = ["#1b3d34", "#3a2c24", "#1d2e4e", "#3c2434", "#24382a", "#2a2c44", "#3a3424", "#16382f"];

export const AVATAR_IDS = ["ball", "racket", "court", "visor", "shoe", "hop", "serve", "towel", "initials"];

function wrap(body) {
  return `<svg class="avatar-svg" viewBox="0 0 64 64" aria-hidden="true">${body}</svg>`;
}

const MARKS = {
  ball: wrap(`<circle cx="32" cy="32" r="30" fill="#dff25a"/><path d="M18 14c6 8 6 28 0 36M46 14c-6 8-6 28 0 36" fill="none" stroke="#1c2e12" stroke-width="3" stroke-linecap="round"/>`),
  racket: wrap(`<rect width="64" height="64" rx="18" fill="#1d4e3a"/><ellipse cx="28" cy="26" rx="14" ry="16" fill="none" stroke="#f4f7f2" stroke-width="3"/><path d="M28 42l10 14" stroke="#f4f7f2" stroke-width="3" stroke-linecap="round"/><path d="M16 20h24M16 26h24M16 32h24M22 12v28M28 12v28M34 12v28" stroke="#dff25a" stroke-width="1.2"/>`),
  court: wrap(`<rect width="64" height="64" rx="18" fill="#2f6b45"/><rect x="10" y="14" width="44" height="36" rx="3" fill="none" stroke="#f4f7f2" stroke-width="2"/><path d="M32 14v36M10 32h44" stroke="#f4f7f2" stroke-width="2"/><rect x="22" y="24" width="20" height="16" fill="none" stroke="#dff25a" stroke-width="2"/>`),
  visor: wrap(`<rect width="64" height="64" rx="18" fill="#143024"/><path d="M14 34c6-14 30-14 36 0" fill="none" stroke="#f4f7f2" stroke-width="3" stroke-linecap="round"/><path d="M16 34h32l-4 8H20z" fill="#dff25a"/><circle cx="32" cy="24" r="3" fill="#f4f7f2"/>`),
  shoe: wrap(`<rect width="64" height="64" rx="18" fill="#3a2c24"/><path d="M12 40c8-2 14-10 22-10 8 0 10 6 18 6v8H12z" fill="#f4f7f2"/><path d="M34 30c2 4 2 8 0 10" stroke="#e07a45" stroke-width="2" fill="none"/>`),
  hop: wrap(`<rect width="64" height="64" rx="18" fill="#1d2e4e"/><circle cx="32" cy="22" r="8" fill="#f4f7f2"/><path d="M24 34c0 10 4 18 8 18s8-8 8-18" fill="none" stroke="#dff25a" stroke-width="3" stroke-linecap="round"/><path d="M18 46h10M36 46h10" stroke="#f4f7f2" stroke-width="3" stroke-linecap="round"/>`),
  serve: wrap(`<rect width="64" height="64" rx="18" fill="#3c2434"/><path d="M20 46c8-18 16-18 24 0" fill="none" stroke="#f4f7f2" stroke-width="3" stroke-linecap="round"/><circle cx="40" cy="16" r="6" fill="#dff25a"/><path d="M18 28l10 6" stroke="#f4f7f2" stroke-width="3" stroke-linecap="round"/>`),
  towel: wrap(`<rect width="64" height="64" rx="18" fill="#16382f"/><path d="M22 14h20v28c0 6-4 8-10 8s-10-2-10-8z" fill="#f4f7f2"/><path d="M22 20h20" stroke="#3dba6e" stroke-width="3"/>`),
};

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}

export function initialsOf(name) {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function inkOf(name) {
  let h = 0;
  const text = String(name || "");
  for (let i = 0; i < text.length; i++) h = (h * 33 + text.charCodeAt(i)) >>> 0;
  return INK[h % INK.length];
}

export function initialsMarkup(name) {
  return wrap(`<rect width="64" height="64" rx="18" fill="${inkOf(name)}"/><text x="32" y="40" text-anchor="middle" font-family="Outfit, sans-serif" font-size="22" font-weight="800" fill="#f4f7f2">${esc(initialsOf(name))}</text>`);
}

export function defaultAvatarId(seed) {
  const pool = AVATAR_IDS.filter((id) => id !== "initials");
  let h = 0;
  const text = String(seed || "guest");
  for (let i = 0; i < text.length; i++) h = (h * 33 + text.charCodeAt(i)) >>> 0;
  return pool[h % pool.length];
}

export function avatarMarkup(profile) {
  const avatar = profile && profile.avatar;
  if (avatar && avatar.kind === "provider" && profile.photoURL) {
    return `<img class="avatar-img" alt="" src="${esc(profile.photoURL)}" referrerpolicy="no-referrer" />`;
  }
  if (avatar && avatar.kind === "initials") return initialsMarkup(profile.displayName);
  const id = avatar && MARKS[avatar.id] ? avatar.id : "ball";
  return MARKS[id];
}
