// Built-in avatars are image files in ../assets/avatars/.
// Replace the WebP files (keep the names, or edit manifest.json) when the
// final 256px art is ready. Provider photos stay separate.
// A later "upload" kind can be added when Firebase Storage is available.

const FILES = ["01.webp", "02.webp", "03.webp", "04.webp", "05.webp", "06.webp", "07.webp", "08.webp", "09.webp", "10.webp"];

let files = FILES.slice();

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}

export function avatarFiles() {
  return files.slice();
}

export async function refreshAvatarList() {
  try {
    const url = new URL("../assets/avatars/manifest.json", import.meta.url);
    const data = await (await fetch(url)).json();
    const list = (Array.isArray(data) ? data : []).filter((name) => /^[a-z0-9-]+\.webp$/i.test(name));
    if (list.length) files = list;
  } catch { /* the built-in ten still work */ }
  return avatarFiles();
}

export function avatarId(file) {
  return String(file || "").replace(/\.webp$/i, "");
}

export function avatarUrl(id) {
  const file = files.find((name) => avatarId(name) === id) || files[0];
  return new URL(`../assets/avatars/${file}`, import.meta.url).href;
}

export function defaultAvatarId(seed) {
  let h = 0;
  const text = String(seed || "guest");
  for (let i = 0; i < text.length; i++) h = (h * 33 + text.charCodeAt(i)) >>> 0;
  return avatarId(files[h % files.length]);
}

export function avatarMarkup(profile) {
  const avatar = profile && profile.avatar;
  if (avatar && avatar.kind === "provider" && profile.photoURL) {
    return `<img class="avatar-img" alt="" src="${esc(profile.photoURL)}" referrerpolicy="no-referrer" />`;
  }
  const id = avatar && avatar.kind === "builtin" ? avatar.id : defaultAvatarId(profile && (profile.uid || profile.displayName));
  return `<img class="avatar-img" alt="" src="${esc(avatarUrl(id))}" />`;
}
