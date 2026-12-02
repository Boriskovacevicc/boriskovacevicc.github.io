// Firestore rules for 6–0 6–0. Run under the emulator:
// npx firebase-tools emulators:exec --only firestore "node tennis-draft/tools/rules-check.mjs"
import { readFileSync } from "node:fs";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, updateDoc, deleteDoc, serverTimestamp } from "firebase/firestore";
import { nameProblem, isGeneratedName, randomPlayerName } from "../js/names.js";

const problems = [];
function check(label, cond) {
  if (!cond) problems.push(label);
}

check("six digits", /^\d{6}$/.test(randomPlayerName().slice(7)));
check("generated shape", isGeneratedName("Player 482917"));
check("blocks impersonation", nameProblem("Player 482917") === "That name is reserved");
check("blocks admin", nameProblem("Admin") === "That name is reserved");
check("blocks leet", nameProblem("sh1t") === "Choose a different name");
check("allows a real name", nameProblem("Ada Lovelace") === "");

if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}

const rules = readFileSync(new URL("../../firestore.rules", import.meta.url), "utf8");
const env = await initializeTestEnvironment({
  projectId: "demo-boki-games",
  firestore: { rules },
});

const names = ["Ann", "Bea", "Cia", "Dot", "Eve", "Fay", "Gia", "Hua", "Ida"];
const build = () => names.map((player, i) => ({
  attr: "SRV",
  player,
  era: i === 8 ? "1990s" : "2010s",
  surface: "Hard",
  rating: 90,
}));

function userDoc(name = "Player 482917") {
  return {
    uid: "alice",
    displayName: name,
    nameLower: name.toLowerCase(),
    avatar: { kind: "builtin", id: "avatar-01-ball" },
    provider: "anonymous",
    photoURL: null,
    createdAt: serverTimestamp(),
    nameChangedAt: null,
    updatedAt: serverTimestamp(),
    games: 0,
    scoreSum: 0,
    best: 0,
    lastScore: 0,
    bestSeason: { score: 0, record: "", slams: 0, masters: 0 },
    recent: [],
  };
}

const alice = env.authenticatedContext("alice");
const bob = env.authenticatedContext("bob");
const db = alice.firestore();

await assertSucceeds(setDoc(doc(db, "usernames", "player 482917"), { uid: "alice" }));
await assertSucceeds(setDoc(doc(db, "users", "alice"), userDoc()));
await assertFails(setDoc(doc(bob.firestore(), "users", "alice"), userDoc()));

await assertSucceeds(setDoc(doc(db, "tennisDraftScores", "atp_alice_1"), {
  tour: "ATP",
  name: "Player 482917",
  score: 80,
  wins: 60,
  losses: 10,
  slams: 2,
  masters: 3,
  record: "60-10",
  build: build(),
  createdAt: serverTimestamp(),
  uid: "alice",
}));
const repeated = build();
repeated[8] = { ...repeated[0], era: "1980s" };
repeated.sort((a, b) => (a.player < b.player ? -1 : a.player > b.player ? 1 : 0));
await assertFails(setDoc(doc(db, "tennisDraftScores", "atp_alice_dup"), {
  tour: "ATP",
  name: "Player 482917",
  score: 80,
  wins: 60,
  losses: 10,
  slams: 2,
  masters: 3,
  record: "60-10",
  build: repeated,
  createdAt: serverTimestamp(),
  uid: "alice",
}));
await assertSucceeds(setDoc(doc(db, "tennisDraftScores", "wta_alice_1"), {
  tour: "WTA",
  name: "Player 482917",
  score: 80,
  wins: 60,
  losses: 10,
  slams: 4,
  masters: 10,
  record: "60-10",
  build: build(),
  createdAt: serverTimestamp(),
  uid: "alice",
}));
await assertFails(setDoc(doc(db, "tennisDraftScores", "wta_alice_over"), {
  tour: "WTA",
  name: "Player 482917",
  score: 80,
  wins: 60,
  losses: 10,
  slams: 4,
  masters: 11,
  record: "60-10",
  build: build(),
  createdAt: serverTimestamp(),
  uid: "alice",
}));
await assertFails(updateDoc(doc(db, "tennisDraftScores", "atp_alice_1"), { score: 100 }));
await assertFails(deleteDoc(doc(db, "tennisDraftScores", "atp_alice_1")));

const season = {
  games: 1,
  scoreSum: 80,
  best: 80,
  lastScore: 80,
  bestSeason: { score: 80, record: "60-10", slams: 2, masters: 3 },
  recent: [{ score: 80, record: "60-10", slams: 2, masters: 3, at: new Date() }],
  updatedAt: serverTimestamp(),
};
await assertSucceeds(updateDoc(doc(db, "users", "alice"), season));
await assertFails(updateDoc(doc(db, "users", "alice"), { ...season, games: 5, scoreSum: 400, best: 80 }));
await assertFails(updateDoc(doc(db, "users", "alice"), {
  games: 2,
  scoreSum: 100,
  best: 80,
  lastScore: 50,
  updatedAt: serverTimestamp(),
}));

await assertSucceeds(setDoc(doc(db, "usernames", "ada lovelace"), { uid: "alice" }));
await assertSucceeds(updateDoc(doc(db, "users", "alice"), {
  displayName: "Ada Lovelace",
  nameLower: "ada lovelace",
  nameChangedAt: serverTimestamp(),
  updatedAt: serverTimestamp(),
}));
await assertFails(updateDoc(doc(db, "users", "alice"), {
  displayName: "Player 111111",
  nameLower: "player 111111",
  nameChangedAt: serverTimestamp(),
  updatedAt: serverTimestamp(),
}));

const jpeg = `data:image/jpeg;base64,${"A".repeat(80)}==`;
await assertSucceeds(updateDoc(doc(db, "users", "alice"), {
  avatar: { kind: "upload", data: jpeg },
  updatedAt: serverTimestamp(),
}));
await assertFails(updateDoc(doc(db, "users", "alice"), {
  avatar: { kind: "upload", data: `data:image/jpeg;base64,${"A".repeat(40001)}` },
  updatedAt: serverTimestamp(),
}));

const seen = await getDoc(doc(bob.firestore(), "users", "alice"));
if (!seen.exists()) throw new Error("another player could not read the profile");

await env.cleanup();
console.log("rules check passed");
