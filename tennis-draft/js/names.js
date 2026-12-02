// Display names. A new device is "Player" plus six random digits.
// Chosen names are 3–20 characters: letters, numbers, spaces, underscores
// and full stops. Leetspeak is folded before the block list is checked.

const LEET = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "$": "s", "@": "a" };
const MARKS = { "č": "c", "ć": "c", "š": "s", "ž": "z", "đ": "d" };

const RESERVED = new Set([
  "admin", "administrator", "moderator", "mod", "official", "atp", "wta",
  "support", "staff", "system", "root", "owner", "helpdesk", "help",
]);

const EXACT = ["ass", "fag", "rape"];
const BAD = [
  "fuck", "fuk", "shit", "bitch", "cunt", "cock", "pussy", "asshole",
  "bastard", "slut", "whore", "nigger", "nigga", "faggot", "retard",
  "rapist", "nazi", "hitler", "kike", "spic", "chink", "gook",
  "wetback", "tranny", "dyke", "twat", "wank", "bollock", "arsehole",
  "motherfucker", "jackass", "dumbass", "dipshit", "shithead", "cocksucker",
  "dickhead", "dickface",
  "jebem", "jebote", "jebiga", "jebac", "kurac", "kurva", "picka", "govno",
  "sranje", "peder", "djubre", "dubre", "seronja", "kurvin", "govnar",
];
const NAME_MESSAGE = "Please choose a different name";

export function randomPlayerName() {
  const n = Math.floor(Math.random() * 1000000);
  return `Player ${String(n).padStart(6, "0")}`;
}

export function isGeneratedName(name) {
  return /^Player \d{6}$/.test(String(name || ""));
}

export function nameKey(name) {
  return String(name || "").trim().replace(/\s+/g, " ").toLowerCase();
}

function fold(raw) {
  const mapped = [...String(raw || "").toLowerCase()].map((ch) => LEET[ch] || MARKS[ch] || ch).join("");
  return mapped.replace(/[ ._]+/g, "").replace(/(.)\1+/g, "$1");
}

function prepared(folded) {
  return folded
    .replace(/scunthorpe/g, "")
    .replace(/peacock|hancock|cockburn/g, "")
    .replace(/nigeria|nigerian/g, "");
}

function dickAllowed(folded) {
  if (/^(dick|dickie|dickens|dickinson|dickson)$/.test(folded)) return true;
  return /^dick[a-z]+$/.test(folded) && !/^dick(head|face|wad|hole|bag)/.test(folded);
}

const EXACT_NORM = EXACT.map(fold);
const BAD_NORM = BAD.map(fold);

export function offensiveName(name) {
  if (isGeneratedName(name)) return false;
  const folded = fold(name);
  if (!folded) return false;
  const text = prepared(folded);
  if (EXACT_NORM.some((word) => text === word)) return true;
  let scan = text;
  if (dickAllowed(folded)) scan = scan.replace(/^dick/, "");
  else if (scan.includes("dick")) return true;
  return BAD_NORM.some((word) => word && scan.includes(word));
}

export function publicName(name) {
  const shown = String(name || "");
  return offensiveName(shown) ? "Player" : shown;
}

export function nameProblem(name, { allowGenerated = false } = {}) {
  const trimmed = String(name || "").trim().replace(/\s+/g, " ");
  if (trimmed.length < 3 || trimmed.length > 20) return "Use 3 to 20 characters";
  if (!/^[A-Za-z0-9][A-Za-z0-9._ ]*[A-Za-z0-9]$/.test(trimmed)) {
    return "Letters, numbers, spaces, underscores and full stops only";
  }
  const key = nameKey(trimmed);
  if (RESERVED.has(key) || RESERVED.has(fold(trimmed))) return "That name is reserved";
  if (!allowGenerated && /^player\s*\d/i.test(trimmed)) return "That name is reserved";
  if (offensiveName(trimmed)) return NAME_MESSAGE;
  return "";
}

export function providerName(displayName) {
  const cleaned = String(displayName || "")
    .trim()
    .replace(/\s+/g, " ")
    .replace(/[^A-Za-z0-9._ ]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 20);
  if (!cleaned || nameProblem(cleaned)) return "";
  return cleaned;
}
