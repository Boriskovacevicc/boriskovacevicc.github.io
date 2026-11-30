// Guest profile on first launch, optional Google / Facebook link later.
// Custom photo upload is intentionally absent until Storage is available.

import { avatarMarkup, defaultAvatarId } from "./avatars.js";
import { cloud, AUTH_PROVIDERS, currentUid } from "./cloud.js";
import { isGeneratedName, nameKey, nameProblem, providerName, randomPlayerName } from "./names.js";

const LOCAL_KEY = "tennis-draft-profile-v1";
const WEEK = 7 * 24 * 60 * 60 * 1000;

export { AUTH_PROVIDERS, avatarMarkup };

function readLocal() {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || !data.displayName) return null;
    return data;
  } catch {
    return null;
  }
}

function writeLocal(profile) {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(profile));
  } catch { /* private mode */ }
}

function blank(uid, name, avatarId) {
  return {
    uid,
    displayName: name,
    nameLower: nameKey(name),
    avatar: { kind: "builtin", id: avatarId },
    provider: "anonymous",
    photoURL: null,
    anonymous: true,
    createdAt: new Date().toISOString(),
    nameChangedAt: null,
    games: 0,
    totalScore: 0,
    bestScore: 0,
    bestSlams: 0,
    bestMasters: 0,
    bestRecord: "",
    lastScore: 0,
    recent: [],
    local: true,
  };
}

function localGuest() {
  const existing = readLocal();
  if (existing) return existing;
  const name = randomPlayerName();
  return blank("local", name, defaultAvatarId(name));
}

function fromDoc(uid, data) {
  const created = data.createdAt && data.createdAt.toDate ? data.createdAt.toDate().toISOString() : data.createdAt || null;
  const changed = data.nameChangedAt && data.nameChangedAt.toDate ? data.nameChangedAt.toDate().toISOString() : null;
  const recent = Array.isArray(data.recent) ? data.recent.map((item) => ({
    score: Number(item.score) || 0,
    record: item.record || "",
    slams: Number(item.slams) || 0,
    masters: Number(item.masters) || 0,
    at: item.at && item.at.toDate ? item.at.toDate().toISOString() : item.at || null,
  })) : [];
  return {
    uid,
    displayName: data.displayName || "Player",
    nameLower: data.nameLower || nameKey(data.displayName || ""),
    avatar: data.avatar && data.avatar.kind === "builtin" ? data.avatar : (data.avatar && data.avatar.kind === "provider" ? data.avatar : { kind: "builtin", id: defaultAvatarId(uid) }),
    provider: data.provider || "anonymous",
    photoURL: data.photoURL || null,
    anonymous: data.provider === "anonymous" || data.provider == null,
    createdAt: created,
    nameChangedAt: changed,
    games: Number(data.games) || 0,
    totalScore: Number(data.totalScore) || 0,
    bestScore: Number(data.bestScore) || 0,
    bestSlams: Number(data.bestSlams) || 0,
    bestMasters: Number(data.bestMasters) || 0,
    bestRecord: data.bestRecord || "",
    lastScore: Number(data.lastScore) || 0,
    recent,
    local: false,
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
    tx.set(claim, { uid });
    const user = await tx.get(userRef);
    if (user.exists()) {
      const previous = user.data().nameLower;
      if (previous && previous !== key) {
        const old = await tx.get(fs.doc(db, "usernames", previous));
        if (old.exists() && old.data().uid === uid) tx.delete(fs.doc(db, "usernames", previous));
      }
    }
  });
}

export function cachedProfile() {
  return readLocal();
}

export async function loadMe() {
  const cached = readLocal();
  try {
    const linked = await finishEmailLink().catch((error) => {
      console.error(error);
      return null;
    });
    if (linked && linked.profile) return linked.profile;
    const { db, fs, user } = await cloud();
    if (!user) throw new Error("signed out");
    const ref = fs.doc(db, "users", user.uid);
    const snap = await fs.getDoc(ref);
    if (snap.exists()) {
      const me = fromDoc(user.uid, snap.data());
      me.anonymous = user.isAnonymous;
      if (!user.isAnonymous) me.provider = providerKind(user) || me.provider;
      writeLocal(me);
      return me;
    }
    const created = await createGuest(user.uid);
    writeLocal(created);
    return created;
  } catch {
    return cached || localGuest();
  }
}

async function createGuest(uid) {
  const { db, fs } = await cloud();
  for (let attempt = 0; attempt < 8; attempt++) {
    const name = randomPlayerName();
    try {
      await claimName(fs, db, uid, name);
      const avatar = { kind: "builtin", id: defaultAvatarId(uid) };
      const doc = {
        uid,
        displayName: name,
        nameLower: nameKey(name),
        avatar,
        provider: "anonymous",
        photoURL: null,
        createdAt: fs.serverTimestamp(),
        nameChangedAt: null,
        games: 0,
        totalScore: 0,
        bestScore: 0,
        bestSlams: 0,
        bestMasters: 0,
        bestRecord: "",
        lastScore: 0,
        recent: [],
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
    if (nameCooldown(profile)) throw new Error("You can change your name again in a week");
  }
  if (profile.local || profile.uid === "local") {
    const me = {
      ...profile,
      displayName: nextName,
      nameLower: nameKey(nextName),
      avatar: avatar || profile.avatar,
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
    avatar: avatar || profile.avatar,
  };
  if (renaming) patch.nameChangedAt = fs.serverTimestamp();
  await fs.updateDoc(fs.doc(db, "users", profile.uid), patch);
  const me = {
    ...profile,
    ...patch,
    nameChangedAt: renaming ? new Date().toISOString() : profile.nameChangedAt,
    local: false,
  };
  writeLocal(me);
  return me;
}

export async function recordSeasonStats(profile, entry) {
  if (!profile || profile.local || profile.uid === "local") return profile;
  const score = Math.round(Number(entry.score));
  const { db, fs } = await cloud();
  const ref = fs.doc(db, "users", profile.uid);
  let next = profile;
  await fs.runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return;
    const data = snap.data();
    const games = (Number(data.games) || 0) + 1;
    const totalScore = (Number(data.totalScore) || 0) + score;
    const previousBest = Number(data.bestScore) || 0;
    const bestScore = Math.max(previousBest, score);
    const improved = score >= previousBest;
    const item = {
      score,
      record: String(entry.record || "").slice(0, 12),
      slams: Math.round(Number(entry.slams) || 0),
      masters: Math.round(Number(entry.masters) || 0),
      at: fs.Timestamp.now(),
    };
    const recent = [item, ...(Array.isArray(data.recent) ? data.recent : [])].slice(0, 8);
    const patch = {
      games,
      totalScore,
      bestScore,
      lastScore: score,
      recent,
      bestRecord: improved ? item.record : (data.bestRecord || ""),
      bestSlams: improved ? item.slams : (Number(data.bestSlams) || 0),
      bestMasters: improved ? item.masters : (Number(data.bestMasters) || 0),
    };
    tx.update(ref, patch);
    next = fromDoc(profile.uid, { ...data, ...patch, recent });
  });
  next.anonymous = profile.anonymous;
  writeLocal(next);
  return next;
}

const EMAIL_KEY = "tennis-draft-email-for-link";
let emailLinkHref = "";

export function emailLinkNeedsAddress() {
  return emailLinkHref;
}

function providerKind(user) {
  const ids = (user.providerData || []).map((item) => item.providerId);
  if (ids.includes("facebook.com")) return "facebook";
  if (ids.includes("google.com")) return "google";
  if (ids.includes("password")) return "email";
  return "anonymous";
}

function continueUrl() {
  const url = new URL(window.location.href);
  url.search = "";
  url.hash = "";
  return url.href;
}

function clearEmailParams() {
  const url = new URL(window.location.href);
  for (const key of ["apiKey", "oobCode", "mode", "lang"]) url.searchParams.delete(key);
  const next = `${url.pathname}${url.search}${url.hash}`;
  window.history.replaceState({}, "", next);
}

export async function sendEmailLink(address) {
  const email = String(address || "").trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid email");
  const { auth, sdk } = await cloud();
  const authSdk = await import(`${sdk}/firebase-auth.js`);
  await authSdk.sendSignInLinkToEmail(auth, email, { url: continueUrl(), handleCodeInApp: true });
  try { localStorage.setItem(EMAIL_KEY, email); } catch { /* the return visit can ask again */ }
}

export async function finishEmailLink(address) {
  const { auth, sdk, fs, db } = await cloud();
  const authSdk = await import(`${sdk}/firebase-auth.js`);
  const href = emailLinkHref || window.location.href;
  if (!authSdk.isSignInWithEmailLink(auth, href)) return null;
  const email = String(address || "").trim() || (typeof localStorage !== "undefined" ? localStorage.getItem(EMAIL_KEY) : "") || "";
  if (!email) {
    emailLinkHref = href;
    return { needEmail: true };
  }
  const cred = authSdk.EmailAuthProvider.credentialWithLink(email, href);
  let signed = auth.currentUser;
  let switched = false;
  try {
    if (signed && signed.isAnonymous) {
      const linked = await authSdk.linkWithCredential(signed, cred);
      signed = linked.user;
    } else {
      const result = await authSdk.signInWithCredential(auth, cred);
      signed = result.user;
      switched = true;
    }
  } catch (error) {
    const code = error && error.code;
    if (code === "auth/credential-already-in-use" || code === "auth/email-already-in-use") {
      const result = await authSdk.signInWithCredential(auth, cred);
      signed = result.user;
      switched = true;
    } else {
      throw error;
    }
  }
  emailLinkHref = "";
  try { localStorage.removeItem(EMAIL_KEY); } catch { /* ignore */ }
  clearEmailParams();
  const me = await adoptProvider(fs, db, signed);
  writeLocal(me);
  return { needEmail: false, switched, profile: me };
}

export async function linkSignIn(kind) {
  if (kind === "facebook" && !AUTH_PROVIDERS.facebook) throw new Error("Facebook sign-in is not switched on yet");
  const { auth, user, fs, db, sdk } = await cloud();
  const authSdk = await import(`${sdk}/firebase-auth.js`);
  const provider = kind === "facebook" ? new authSdk.FacebookAuthProvider() : new authSdk.GoogleAuthProvider();
  let signed = user;
  let switched = false;
  try {
    if (user && user.isAnonymous) {
      const linked = await authSdk.linkWithPopup(user, provider);
      signed = linked.user;
    } else {
      const result = await authSdk.signInWithPopup(auth, provider);
      signed = result.user;
    }
  } catch (error) {
    const code = error && error.code;
    if (code === "auth/credential-already-in-use" || code === "auth/email-already-in-use") {
      const cred = authSdk.GoogleAuthProvider.credentialFromError(error)
        || authSdk.FacebookAuthProvider.credentialFromError(error);
      if (!cred) throw error;
      const result = await authSdk.signInWithCredential(auth, cred);
      signed = result.user;
      switched = true;
    } else if (code === "auth/popup-blocked" && user) {
      await authSdk.linkWithRedirect(user, provider);
      return { redirect: true, switched: false, profile: null };
    } else {
      throw error;
    }
  }
  const me = await adoptProvider(fs, db, signed);
  writeLocal(me);
  return { redirect: false, switched, profile: me };
}

async function adoptProvider(fs, db, user) {
  const ref = fs.doc(db, "users", user.uid);
  const snap = await fs.getDoc(ref);
  const existing = snap.exists() ? fromDoc(user.uid, snap.data()) : null;
  const suggested = providerName(user.displayName);
  let displayName = existing ? existing.displayName : (suggested || randomPlayerName());
  let renamed = false;
  if (existing && isGeneratedName(existing.displayName) && suggested) {
    displayName = suggested;
    renamed = true;
  }
  if (!existing && suggested) displayName = suggested;
  const avatar = user.photoURL
    ? { kind: "provider", id: "provider" }
    : (existing && existing.avatar && existing.avatar.kind === "builtin" ? existing.avatar : null) || { kind: "builtin", id: defaultAvatarId(user.uid) };
  if (!snap.exists()) {
    if (nameProblem(displayName, { allowGenerated: isGeneratedName(displayName) })) {
      displayName = randomPlayerName();
    }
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
      games: 0,
      totalScore: 0,
      bestScore: 0,
      bestSlams: 0,
      bestMasters: 0,
      bestRecord: "",
      lastScore: 0,
      recent: [],
    });
  } else if (renamed || avatar.kind === "provider") {
    if (renamed) {
      const problem = nameProblem(displayName);
      if (!problem) {
        try {
          await claimName(fs, db, user.uid, displayName);
        } catch {
          displayName = existing.displayName;
          renamed = false;
        }
      } else {
        displayName = existing.displayName;
        renamed = false;
      }
    }
    await fs.updateDoc(ref, {
      displayName,
      nameLower: nameKey(displayName),
      avatar,
      provider: providerKind(user),
      photoURL: user.photoURL || null,
      ...(renamed ? { nameChangedAt: fs.serverTimestamp() } : {}),
    });
  } else {
    await fs.updateDoc(ref, {
      provider: providerKind(user),
      photoURL: user.photoURL || null,
    });
  }
  const fresh = await fs.getDoc(ref);
  const me = fromDoc(user.uid, fresh.data());
  me.anonymous = false;
  return me;
}

export function signedInUid() {
  return currentUid();
}
