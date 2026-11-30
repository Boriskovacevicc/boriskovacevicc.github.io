// Display names. Generated guests look like "Player 48217".
// Chosen names are 3–20 characters: letters, numbers, spaces, underscores
// and full stops. A leetspeak-normalised list blocks profanity and slurs.
// The list is a filter, not a dictionary of allowed speech.

const LEET = {
  "0": "o", "1": "i", "2": "z", "3": "e", "4": "a", "5": "s", "6": "g", "7": "t", "8": "b", "9": "g",
  "@": "a", "$": "s", "!": "i", "+": "t", "(": "c",
};

const RESERVED = new Set([
  "admin", "administrator", "moderator", "mod", "official", "atp", "wta",
  "cursor", "support", "staff", "system", "boki", "bokigames", "root",
  "owner", "helpdesk", "help", "null", "undefined",
]);

// Whole-token checks for short words, substring checks for longer ones.
const BAD = [
  "fuck", "fuk", "shit", "bitch", "cunt", "dick", "cock", "pussy", "asshole",
  "bastard", "slut", "whore", "nigger", "nigga", "faggot", "fag", "retard",
  "rape", "rapist", "nazi", "hitler", "kike", "spic", "chink", "gook",
  "wetback", "tranny", "dyke", "twat", "wank", "bollock", "arsehole",
  "motherfucker", "jackass", "dumbass", "dipshit", "shithead", "cocksucker",
  "porn", "sex", "xxx",
];

export function randomPlayerName() {
  const digits = Math.random() < 0.5 ? 5 : 6;
  const span = 10 ** digits;
  const n = Math.floor(Math.random() * span);
  return `Player ${String(n).padStart(digits, "0")}`;
}

export function isGeneratedName(name) {
  return /^Player \d{5,6}$/.test(String(name || ""));
}

export function nameKey(name) {
  return String(name || "").trim().replace(/\s+/g, " ").toLowerCase();
}

function fold(raw) {
  const mapped = [...String(raw || "").toLowerCase()].map((ch) => LEET[ch] || ch).join("");
  return mapped.replace(/[^a-z]/g, "").replace(/(.)\1{2,}/g, "$1$1");
}

export function nameProblem(name, { allowGenerated = false } = {}) {
  const trimmed = String(name || "").trim().replace(/\s+/g, " ");
  if (trimmed.length < 3 || trimmed.length > 20) return "Use 3 to 20 characters";
  if (!/^[A-Za-z0-9][A-Za-z0-9._ ]*[A-Za-z0-9]$/.test(trimmed) && trimmed.length >= 3) {
    return "Letters, numbers, spaces, underscores and full stops only";
  }
  if (!/^[A-Za-z0-9._ ]+$/.test(trimmed)) return "Letters, numbers, spaces, underscores and full stops only";
  if (/^ | $/.test(trimmed)) return "Don't start or end with a space";
  const key = nameKey(trimmed);
  if (RESERVED.has(key) || RESERVED.has(fold(trimmed))) return "That name is reserved";
  if (!allowGenerated && /^player\s*\d/i.test(trimmed)) return "That name is reserved";
  if (isGeneratedName(trimmed) && !allowGenerated) return "That name is reserved";
  const folded = fold(trimmed);
  const tokens = folded.match(/[a-z]+/g) || [];
  for (const word of BAD) {
    const hit = word.length <= 4
      ? tokens.includes(word) || folded === word
      : folded.includes(word);
    if (hit) return "Choose a different name";
  }
  return "";
}

export function providerName(displayName) {
  const cleaned = String(displayName || "").trim().replace(/\s+/g, " ").replace(/[^A-Za-z0-9._ ]/g, "").replace(/\s+/g, " ").trim().slice(0, 20);
  if (nameProblem(cleaned)) return "";
  return cleaned;
}
