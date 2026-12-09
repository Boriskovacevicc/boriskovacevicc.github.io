// Anonymous guest on first launch, optional Google or Facebook later.
// A finished season updates this doc in the same transaction as the score.

import { avatarMarkup, randomAvatarId } from "./avatars.js";
import { clearRedirect, cloud, currentUid, FACEBOOK_ENABLED, GOOGLE_ENABLED } from "./cloud.js";
import { hasDuplicatePlayer } from "./engine.js";
import { isGeneratedName, nameKey, nameProblem, providerName, randomPlayerName } from "./names.js";

const LOCAL_KEY = "tennis-draft-profile-v1";
const WEEK = 7 * 24 * 60 * 60 * 1000;
const SCORES = "tennisDraftScores";

export { FACEBOOK_ENABLED, GOOGLE_ENABLED, avatarMarkup };

function readLocal() {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    return data && data.displayName ? data : null;
  } catch {
    return null;
  }
}

function writeLocal(profile) {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(profile));
  } catch { /* private mode */ }
}

function stamp(value) {
  if (!value) return null;
  if (value.toDate) return value.toDate().toISOString();
  return value;
}

function fromDoc(uid, data) {
  const recent = Array.isArray(data.recent) ? data.recent.map((item) => ({
    score: Number(item.score) || 0,
    record: item.record || "",
    slams: Number(item.slams) || 0,
    masters: Number(item.masters) || 0,
    at: stamp(item.at),
    tour: item.tour === "WTA" ? "WTA" : "ATP",
  })) : [];
  const bestSeason = data.bestSeason && typeof data.bestSeason === "object" ? {
    score: Number(data.bestSeason.score) || 0,
    record: data.bestSeason.record || "",
    slams: Number(data.bestSeason.slams) || 0,
    masters: Number(data.bestSeason.masters) || 0,
  } : { score: 0, record: "", slams: 0, masters: 0 };
  return {
    uid,
    displayName: data.displayName || "Player",
    nameLower: data.nameLower || nameKey(data.displayName || ""),
    avatar: data.avatar || { kind: "builtin", id: "avatar-01-ball" },
    provider: data.provider || "anonymous",
    photoURL: data.photoURL || null,
    anonymous: data.provider === "anonymous" || data.provider == null,
    createdAt: stamp(data.createdAt),
    nameChangedAt: stamp(data.nameChangedAt),
    games: Number(data.games) || 0,
    scoreSum: Number(data.scoreSum) || 0,
    best: Number(data.best) || 0,
    lastScore: Number(data.lastScore) || 0,
    bestSeason,
    recent,
    local: false,
  };
}

function emptyStats() {
  return {
    games: 0,
    scoreSum: 0,
    best: 0,
    lastScore: 0,
    bestSeason: { score: 0, record: "", slams: 0, masters: 0 },
    recent: [],
  };
}

async function claimName(fs, db, uid, name) {
  const key = nameKey(name);
  const claim = fs.doc(db, "usernames", key);
  const userRef = fs.doc(db, "users", uid);
  await fs.runTransaction(db, async (tx) => {
    const taken = await tx.get(claim);
    if (taken.exists() && taken.data().uid !== uid) {
      const error = new Error("That name is taken");
      error.code = "taken";
      throw error;
    }
    const user = await tx.get(userRef);
    if (user.exists()) {
      const previous = user.data().nameLower;
      if (previous && previous !== key) {
        const old = await tx.get(fs.doc(db, "usernames", previous));
        if (old.exists() && old.data().uid === uid) tx.delete(fs.doc(db, "usernames", previous));
      }
    }
    tx.set(claim, { uid });
  });
}

export function cachedProfile() {
  return readLocal();
}

export async function loadMe() {
  const cached = readLocal();
  try {
    const { db, fs, auth } = await cloud();
    const user = auth.currentUser;
    if (!user) throw new Error("signed out");
    const uid = user.uid;
    const ref = fs.doc(db, "users", uid);
    const snap = await fs.getDoc(ref);
    if (auth.currentUser?.uid !== uid) return loadMe();
    if (snap.exists()) {
      const me = attachAuth(fromDoc(uid, snap.data()), auth.currentUser);
      writeLocal(me);
      return me;
    }
    const created = attachAuth(await createGuest(uid), auth.currentUser);
    if (auth.currentUser?.uid !== uid) return loadMe();
    writeLocal(created);
    return created;
  } catch {
    return cached || null;
  }
}

async function createGuest(uid) {
  const { db, fs } = await cloud();
  for (let attempt = 0; attempt < 8; attempt++) {
    const name = randomPlayerName();
    try {
      await claimName(fs, db, uid, name);
      const doc = {
        uid,
        displayName: name,
        nameLower: nameKey(name),
        avatar: { kind: "builtin", id: randomAvatarId() },
        provider: "anonymous",
        photoURL: null,
        createdAt: fs.serverTimestamp(),
        nameChangedAt: null,
        updatedAt: fs.serverTimestamp(),
        ...emptyStats(),
      };
      await fs.setDoc(fs.doc(db, "users", uid), doc);
      return fromDoc(uid, { ...doc, createdAt: new Date().toISOString() });
    } catch (error) {
      if (error && error.code === "taken") continue;
      throw error;
    }
  }
  throw new Error("Could not reserve a guest name");
}

export async function tourSplit(uid) {
  const blank = () => ({ games: 0, scoreSum: 0, best: 0 });
  const out = { ATP: blank(), WTA: blank() };
  try {
    const { db, fs } = await cloud();
    const snap = await fs.getDocs(fs.query(
      fs.collection(db, "tennisDraftScores"),
      fs.where("uid", "==", uid),
      fs.limit(80),
    ));
    for (const docSnap of snap.docs) {
      const data = docSnap.data();
      const bucket = data.tour === "WTA" ? out.WTA : out.ATP;
      const score = Number(data.score) || 0;
      bucket.games += 1;
      bucket.scoreSum += score;
      if (score > bucket.best) bucket.best = score;
    }
  } catch { /* combined totals still show */ }
  return out;
}

export async function loadProfile(uid) {
  const { db, fs } = await cloud();
  const snap = await fs.getDoc(fs.doc(db, "users", uid));
  if (!snap.exists()) return null;
  return fromDoc(uid, snap.data());
}

export function nameCooldown(profile) {
  if (!profile || !profile.nameChangedAt) return 0;
  const left = new Date(profile.nameChangedAt).getTime() + WEEK - Date.now();
  return left > 0 ? left : 0;
}

export async function saveProfile(profile, { displayName, avatar } = {}) {
  const nextName = displayName != null ? String(displayName).trim().replace(/\s+/g, " ") : profile.displayName;
  const renaming = nextName !== profile.displayName;
  if (renaming) {
    const problem = nameProblem(nextName);
    if (problem) throw new Error(problem);
    if (nameCooldown(profile)) {
      const days = Math.max(1, Math.ceil(nameCooldown(profile) / 86400000));
      throw new Error(`You can change your name again in ${days} day${days === 1 ? "" : "s"}`);
    }
  }
  const nextAvatar = avatar || profile.avatar;
  if (profile.local || !profile.uid) {
    const me = {
      ...profile,
      displayName: nextName,
      nameLower: nameKey(nextName),
      avatar: nextAvatar,
      nameChangedAt: renaming ? new Date().toISOString() : profile.nameChangedAt,
    };
    writeLocal(me);
    return me;
  }
  const { db, fs } = await cloud();
  if (renaming) await claimName(fs, db, profile.uid, nextName);
  const patch = {
    displayName: nextName,
    nameLower: nameKey(nextName),
    avatar: nextAvatar,
    updatedAt: fs.serverTimestamp(),
  };
  if (renaming) patch.nameChangedAt = fs.serverTimestamp();
  await fs.updateDoc(fs.doc(db, "users", profile.uid), patch);
  const me = {
    ...profile,
    ...patch,
    nameChangedAt: renaming ? new Date().toISOString() : profile.nameChangedAt,
    local: false,
  };
  delete me.updatedAt;
  writeLocal(me);
  return me;
}

function isTestName(name) {
  return String(name || "").toLowerCase().includes("test");
}

export async function publishSeason(profile, entry) {
  if (!profile || profile.local || !profile.uid) throw new Error("No profile yet");
  if (hasDuplicatePlayer((entry.build || []).map((slot) => ({ name: slot.player || slot.name })))) {
    throw new Error("Each player can be drafted once");
  }
  const score = Math.round(Number(entry.score));
  const { db, fs } = await cloud();
  const userRef = fs.doc(db, "users", profile.uid);
  const scoreId = `atp_${profile.uid}_${String(entry.resultId || Date.now()).replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40)}`;
  const scoreRef = fs.doc(db, SCORES, scoreId);
  let next = profile;
  await fs.runTransaction(db, async (tx) => {
    const existing = await tx.get(scoreRef);
    const userSnap = await tx.get(userRef);
    if (existing.exists() || !userSnap.exists()) return;
    const data = userSnap.data();
    const games = (Number(data.games) || 0) + 1;
    const scoreSum = (Number(data.scoreSum) || 0) + score;
    const previousBest = Number(data.best) || 0;
    const best = Math.max(previousBest, score);
    const season = {
      score,
      record: String(entry.record || "").slice(0, 12),
      slams: Math.round(Number(entry.slams) || 0),
      masters: Math.round(Number(entry.masters) || 0),
    };
    const item = { ...season, tour: entry.tour === "WTA" ? "WTA" : "ATP", at: fs.Timestamp.now() };
    const recent = [item, ...(Array.isArray(data.recent) ? data.recent : [])].slice(0, 8);
    const bestSeason = score >= previousBest ? season : (data.bestSeason || season);
    tx.update(userRef, {
      games,
      scoreSum,
      best,
      lastScore: score,
      bestSeason,
      recent,
      updatedAt: fs.serverTimestamp(),
    });
    tx.set(scoreRef, {
      tour: entry.tour === "WTA" ? "WTA" : "ATP",
      name: String(profile.displayName || "").trim().replace(/\s+/g, " ").slice(0, 20),
      score,
      wins: Math.round(Number(entry.wins) || 0),
      losses: Math.round(Number(entry.losses) || 0),
      slams: season.slams,
      masters: season.masters,
      record: season.record,
      build: (entry.build || []).slice(0, 9).map((slot) => ({
        attr: String(slot.attr || "").slice(0, 12),
        player: String(slot.player || slot.name || "").slice(0, 40),
        era: String(slot.era || "").slice(0, 20),
        surface: slot.surface,
        rating: Math.round(Number(slot.rating) || 0),
      })).sort((a, b) => (a.player < b.player ? -1 : a.player > b.player ? 1 : 0)),
      createdAt: fs.serverTimestamp(),
      uid: profile.uid,
    });
    next = fromDoc(profile.uid, { ...data, games, scoreSum, best, lastScore: score, bestSeason, recent });
  });
  next.anonymous = profile.anonymous;
  next.provider = profile.provider;
  writeLocal(next);
  return { profile: next, testName: isTestName(profile.displayName) };
}

function providerIds(user) {
  return (user && user.providerData || []).map((item) => item.providerId);
}

function providerKind(user) {
  const ids = providerIds(user);
  if (ids.includes("google.com")) return "google";
  if (ids.includes("facebook.com")) return "facebook";
  return "anonymous";
}

function attachAuth(profile, user) {
  profile.linked = providerIds(user);
  profile.anonymous = !profile.linked.length || !!user.isAnonymous;
  if (!user.isAnonymous) profile.provider = providerKind(user);
  if (!profile.photoURL && user.photoURL) profile.photoURL = user.photoURL;
  return profile;
}

function providerFor(kind) {
  return kind === "facebook" ? "facebook.com" : "google.com";
}

function makeProvider(authSdk, kind) {
  return kind === "facebook" ? new authSdk.FacebookAuthProvider() : new authSdk.GoogleAuthProvider();
}

function credentialFrom(authSdk, error) {
  return authSdk.GoogleAuthProvider.credentialFromError(error)
    || authSdk.FacebookAuthProvider.credentialFromError(error)
    || (error && error.credential)
    || null;
}

function popupBlocked(error) {
  const code = error && error.code;
  return code === "auth/popup-blocked" || code === "auth/operation-not-supported-in-this-environment";
}

async function switchFromError(auth, authSdk, error) {
  const code = error && error.code;
  if (code !== "auth/credential-already-in-use" && code !== "auth/account-exists-with-different-credential") return null;
  const cred = credentialFrom(authSdk, error);
  if (!cred) return null;
  if (auth.currentUser && auth.currentUser.isAnonymous) {
    try { await authSdk.signOut(auth); } catch { /* the credential sign-in still replaces the guest */ }
  }
  const result = await authSdk.signInWithCredential(auth, cred);
  return result.user;
}

async function profileFor(fs, db, user) {
  const me = attachAuth(await adoptProvider(fs, db, user), user);
  writeLocal(me);
  return me;
}

export async function finishRedirect() {
  const ready = await cloud();
  const { auth, fs, db, sdk, redirectResult, redirectError } = ready;
  if (!redirectResult && !redirectError) return null;
  clearRedirect();
  const authSdk = await import(`${sdk}/firebase-auth.js`);
  let signed = null;
  let switched = false;
  if (redirectError) {
    signed = await switchFromError(auth, authSdk, redirectError);
    if (!signed) return null;
    switched = true;
  } else if (redirectResult && redirectResult.user && !redirectResult.user.isAnonymous) {
    signed = auth.currentUser || redirectResult.user;
  }
  if (!signed) return null;
  const me = await profileFor(fs, db, signed);
  return { redirect: false, switched, profile: me };
}

export async function linkSignIn(kind) {
  if (kind === "google" && !GOOGLE_ENABLED) throw new Error("Google sign-in is not switched on");
  if (kind === "facebook" && !FACEBOOK_ENABLED) throw new Error("Facebook sign-in is not switched on yet");
  const { auth, user, fs, db, sdk } = await cloud();
  const authSdk = await import(`${sdk}/firebase-auth.js`);
  const provider = makeProvider(authSdk, kind);
  let signed = user;
  let switched = false;
  try {
    if (user) {
      const linked = await authSdk.linkWithPopup(user, provider);
      signed = linked.user;
    } else {
      const result = await authSdk.signInWithPopup(auth, provider);
      signed = result.user;
    }
  } catch (error) {
    const code = error && error.code;
    const existing = await switchFromError(auth, authSdk, error);
    if (existing) {
      signed = existing;
      switched = true;
    } else if (popupBlocked(error) && user) {
      await authSdk.linkWithRedirect(user, provider);
      return { redirect: true, switched: false, profile: null };
    } else if (code === "auth/provider-already-linked") {
      signed = auth.currentUser || user;
    } else {
      throw error;
    }
  }
  const me = await profileFor(fs, db, auth.currentUser || signed);
  return { redirect: false, switched, profile: me };
}

export async function signInAccount(kind) {
  if (kind === "google" && !GOOGLE_ENABLED) throw new Error("Google sign-in is not switched on");
  if (kind === "facebook" && !FACEBOOK_ENABLED) throw new Error("Facebook sign-in is not switched on yet");
  const { auth, fs, db, sdk } = await cloud();
  const authSdk = await import(`${sdk}/firebase-auth.js`);
  const provider = makeProvider(authSdk, kind);
  let signed;
  try {
    const result = await authSdk.signInWithPopup(auth, provider);
    signed = result.user;
  } catch (error) {
    const existing = await switchFromError(auth, authSdk, error);
    if (existing) signed = existing;
    else if (popupBlocked(error)) {
      await authSdk.signInWithRedirect(auth, provider);
      return { redirect: true, switched: false, profile: null };
    } else {
      throw error;
    }
  }
  const me = await profileFor(fs, db, auth.currentUser || signed);
  return { redirect: false, switched: true, profile: me };
}

export async function unlinkSignIn(kind) {
  const { auth, user, db, fs, sdk } = await cloud();
  const authSdk = await import(`${sdk}/firebase-auth.js`);
  if (!user) throw new Error("Not signed in");
  if (providerIds(user).length < 2) throw new Error("Link another sign-in before disconnecting this one");
  const next = await authSdk.unlink(user, providerFor(kind));
  const fresh = next.user || auth.currentUser;
  const snap = await fs.getDoc(fs.doc(db, "users", fresh.uid));
  const base = snap.exists() ? fromDoc(fresh.uid, snap.data()) : (cachedProfile() || { displayName: "Player" });
  const me = attachAuth(base, fresh);
  writeLocal(me);
  return me;
}

async function adoptProvider(fs, db, user) {
  const ref = fs.doc(db, "users", user.uid);
  const snap = await fs.getDoc(ref);
  const existing = snap.exists() ? fromDoc(user.uid, snap.data()) : null;
  const suggested = providerName(user.displayName);
  let displayName = existing ? existing.displayName : "";
  let renamed = false;
  if (!existing) {
    displayName = suggested || randomPlayerName();
  } else if (isGeneratedName(existing.displayName) && suggested && !nameCooldown(existing)) {
    displayName = suggested;
    renamed = true;
  }
  const avatar = user.photoURL
    ? { kind: "provider" }
    : (existing && existing.avatar ? existing.avatar : { kind: "builtin", id: randomAvatarId() });
  if (!snap.exists()) {
    if (nameProblem(displayName, { allowGenerated: isGeneratedName(displayName) })) displayName = randomPlayerName();
    await claimName(fs, db, user.uid, displayName);
    await fs.setDoc(ref, {
      uid: user.uid,
      displayName,
      nameLower: nameKey(displayName),
      avatar,
      provider: providerKind(user),
      photoURL: user.photoURL || null,
      createdAt: fs.serverTimestamp(),
      nameChangedAt: null,
      updatedAt: fs.serverTimestamp(),
      ...emptyStats(),
    });
  } else {
    if (renamed) {
      try {
        await claimName(fs, db, user.uid, displayName);
      } catch {
        displayName = existing.displayName;
        renamed = false;
      }
    }
    const patch = {
      provider: providerKind(user),
      photoURL: user.photoURL || null,
      updatedAt: fs.serverTimestamp(),
    };
    if (user.photoURL && (!existing.avatar || existing.avatar.kind !== "upload")) patch.avatar = { kind: "provider" };
    if (renamed) {
      patch.displayName = displayName;
      patch.nameLower = nameKey(displayName);
      patch.nameChangedAt = fs.serverTimestamp();
    }
    await fs.updateDoc(ref, patch);
  }
  const fresh = await fs.getDoc(ref);
  const me = fromDoc(user.uid, fresh.data());
  me.anonymous = user.isAnonymous;
  return me;
}

export function signedInUid() {
  return currentUid();
}
