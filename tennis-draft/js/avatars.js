// Ten built-in WebP avatars. A custom photo is a 160px JPEG data URL,
// stored on the user document. Firebase Storage is not used.

const FILES = [
  "avatar-01-ball.webp",
  "avatar-02-racket.webp",
  "avatar-03-strawberries.webp",
  "avatar-04-grass-court.webp",
  "avatar-05-clay-court.webp",
  "avatar-06-hard-court.webp",
  "avatar-07-shoe.webp",
  "avatar-08-sweatband.webp",
  "avatar-09-ball-can.webp",
  "avatar-10-trophy.webp",
];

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
    const list = (Array.isArray(data) ? data : []).filter((name) => /^avatar-[a-z0-9-]+\.webp$/i.test(name));
    if (list.length) files = list;
  } catch { /* the bundled ten still work */ }
  return avatarFiles();
}

export function avatarId(file) {
  return String(file || "").replace(/\.webp$/i, "");
}

export function avatarUrl(id) {
  const file = files.find((name) => avatarId(name) === id) || files[0];
  return new URL(`../assets/avatars/${file}`, import.meta.url).href;
}

export function randomAvatarId() {
  const list = avatarFiles();
  return avatarId(list[Math.floor(Math.random() * list.length)]);
}

export function avatarMarkup(profile, className = "avatar-img") {
  const avatar = profile && profile.avatar;
  if (avatar && avatar.kind === "upload" && typeof avatar.data === "string" && avatar.data.startsWith("data:image/jpeg")) {
    return `<img class="${className}" alt="" src="${esc(avatar.data)}" />`;
  }
  if (avatar && avatar.kind === "provider" && profile.photoURL) {
    return `<img class="${className}" alt="" src="${esc(profile.photoURL)}" referrerpolicy="no-referrer" />`;
  }
  const id = avatar && avatar.kind === "builtin" ? avatar.id : avatarId(files[0]);
  return `<img class="${className}" alt="" src="${esc(avatarUrl(id))}" />`;
}

export function fileToAvatar(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const side = Math.min(img.width, img.height);
      const sx = (img.width - side) / 2;
      const sy = (img.height - side) / 2;
      const canvas = document.createElement("canvas");
      canvas.width = 160;
      canvas.height = 160;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, sx, sy, side, side, 0, 0, 160, 160);
      let quality = 0.8;
      let data = canvas.toDataURL("image/jpeg", quality);
      while (data.length > 40000 && quality > 0.5) {
        quality -= 0.1;
        data = canvas.toDataURL("image/jpeg", quality);
      }
      URL.revokeObjectURL(url);
      if (data.length > 40000) {
        reject(new Error("That photo is still too large"));
        return;
      }
      resolve({ kind: "upload", data });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read that photo"));
    };
    img.src = url;
  });
}
