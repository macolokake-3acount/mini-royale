import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export interface CloudUserProfile {
  uid: string;
  mrId: string;
  displayName: string;
  level: number;
  xp: number;
  coins: number;
  skin: number;
  pickaxe: number;
  glider: number;
  emote: number;
  ownedSkins: number[];
  ownedPickaxes: number[];
  ownedGliders: number[];
  ownedEmotes: number[];
  bpOwned: boolean;
  bpXp: number;
  bpClaimed: string[];
  missions: Record<string, number>;
  achievements: string[];
  totalKills: number;
  totalWins: number;
  totalMatches: number;
}

export interface PlayerDirectoryCard {
  mrId: string;
  uid: string;
  displayName: string;
  level: number;
  skin: number;
}

export interface FriendRecord {
  mrId: string;
  uid: string;
  displayName: string;
  skin: number;
}

export interface CloudInvite {
  inviteId: string;
  fromUid: string;
  fromMrId: string;
  fromName: string;
  fromSkin: number;
  toUid: string;
  toMrId: string;
  roomCode: string;
  status: 'pending' | 'accepted' | 'declined' | 'expired';
}

function clampName(raw: string): string {
  const s = raw.trim().replace(/[<>]/g, '');
  if (s.length >= 2) return s.slice(0, 18);
  return 'Jugador';
}

function clampNum(v: unknown, min: number, max: number, fallback = 0): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

function sanitizeIntArray(arr: unknown, maxLen: number): number[] {
  if (!Array.isArray(arr)) return [];
  const out: number[] = [];
  for (const item of arr) {
    const n = Number(item);
    if (Number.isFinite(n) && n >= 0 && n <= 1000) out.push(Math.floor(n));
    if (out.length >= maxLen) break;
  }
  return out;
}

function sanitizeStrArray(arr: unknown, maxLen: number): string[] {
  if (!Array.isArray(arr)) return [];
  const out: string[] = [];
  for (const item of arr) {
    if (typeof item === 'string' && item.trim()) out.push(item.trim().slice(0, 64));
    if (out.length >= maxLen) break;
  }
  return out;
}

function sanitizeMissions(obj: unknown): Record<string, number> {
  if (!obj || typeof obj !== 'object') return {};
  const out: Record<string, number> = {};
  let count = 0;
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    if (count >= 32) break;
    const key = String(k).slice(0, 32);
    const num = Number(v);
    if (key && Number.isFinite(num) && num >= 0) {
      out[key] = Math.floor(num);
      count++;
    }
  }
  return out;
}

async function generateUniqueMrId(): Promise<string> {
  for (let i = 0; i < 8; i++) {
    const candidate = `MR-${Math.floor(100000 + Math.random() * 900000)}`;
    try {
      const snap = await getDoc(doc(db, 'playerDirectory', candidate));
      if (!snap.exists()) return candidate;
    } catch {
      return candidate;
    }
  }
  return `MR-${String(Date.now()).slice(-6)}`;
}

export async function signInWithGooglePopup(): Promise<User> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, provider);
  return cred.user;
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
}

export function subscribeAuth(cb: (user: User | null) => void): Unsubscribe {
  return onAuthStateChanged(auth, cb);
}

export async function loadOrCreateCloudProfile(
  user: User,
  localSeed: Partial<CloudUserProfile>,
): Promise<CloudUserProfile> {
  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const d = snap.data();
      const profile: CloudUserProfile = {
        uid: user.uid,
        mrId: String(d.mrId || 'MR-000000'),
        displayName: clampName(String(d.displayName || user.displayName || 'Jugador')),
        level: clampNum(d.level, 1, 9999, 1),
        xp: clampNum(d.xp, 0, 100000000, 0),
        coins: clampNum(d.coins, 0, 10000000, 80),
        skin: clampNum(d.skin, 0, 100, 0),
        pickaxe: clampNum(d.pickaxe, 0, 100, 0),
        glider: clampNum(d.glider, 0, 100, 0),
        emote: clampNum(d.emote, 0, 100, 0),
        ownedSkins: sanitizeIntArray(d.ownedSkins, 64),
        ownedPickaxes: sanitizeIntArray(d.ownedPickaxes, 32),
        ownedGliders: sanitizeIntArray(d.ownedGliders, 32),
        ownedEmotes: sanitizeIntArray(d.ownedEmotes, 32),
        bpOwned: Boolean(d.bpOwned),
        bpXp: clampNum(d.bpXp, 0, 10000000, 0),
        bpClaimed: sanitizeStrArray(d.bpClaimed, 64),
        missions: sanitizeMissions(d.missions),
        achievements: sanitizeStrArray(d.achievements, 32),
        totalKills: clampNum(d.totalKills, 0, 1000000, 0),
        totalWins: clampNum(d.totalWins, 0, 1000000, 0),
        totalMatches: clampNum(d.totalMatches, 0, 1000000, 0),
      };
      // Ensure directory entry exists & stays fresh
      const dirRef = doc(db, 'playerDirectory', profile.mrId);
      const dirSnap = await getDoc(dirRef);
      if (!dirSnap.exists()) {
        await setDoc(dirRef, {
          mrId: profile.mrId,
          uid: user.uid,
          displayName: profile.displayName,
          level: profile.level,
          skin: profile.skin,
          updatedAt: serverTimestamp(),
        });
      }
      return profile;
    }

    const mrId = await generateUniqueMrId();
    const displayName = clampName(localSeed.displayName || user.displayName || 'Jugador');
    const profile: CloudUserProfile = {
      uid: user.uid,
      mrId,
      displayName,
      level: clampNum(localSeed.level, 1, 9999, 1),
      xp: clampNum(localSeed.xp, 0, 100000000, 0),
      coins: clampNum(localSeed.coins, 0, 10000000, 80),
      skin: clampNum(localSeed.skin, 0, 100, 0),
      pickaxe: clampNum(localSeed.pickaxe, 0, 100, 0),
      glider: clampNum(localSeed.glider, 0, 100, 0),
      emote: clampNum(localSeed.emote, 0, 100, 0),
      ownedSkins: sanitizeIntArray(localSeed.ownedSkins?.length ? localSeed.ownedSkins : [0], 64),
      ownedPickaxes: sanitizeIntArray(localSeed.ownedPickaxes?.length ? localSeed.ownedPickaxes : [0], 32),
      ownedGliders: sanitizeIntArray(localSeed.ownedGliders?.length ? localSeed.ownedGliders : [0], 32),
      ownedEmotes: sanitizeIntArray(localSeed.ownedEmotes?.length ? localSeed.ownedEmotes : [0], 32),
      bpOwned: Boolean(localSeed.bpOwned),
      bpXp: clampNum(localSeed.bpXp, 0, 10000000, 0),
      bpClaimed: sanitizeStrArray(localSeed.bpClaimed || [], 64),
      missions: sanitizeMissions(localSeed.missions || {}),
      achievements: sanitizeStrArray(localSeed.achievements || [], 32),
      totalKills: clampNum(localSeed.totalKills, 0, 1000000, 0),
      totalWins: clampNum(localSeed.totalWins, 0, 1000000, 0),
      totalMatches: clampNum(localSeed.totalMatches, 0, 1000000, 0),
    };

    const dirRef = doc(db, 'playerDirectory', mrId);
    await setDoc(dirRef, {
      mrId,
      uid: user.uid,
      displayName: profile.displayName,
      level: profile.level,
      skin: profile.skin,
      updatedAt: serverTimestamp(),
    });

    await setDoc(userRef, {
      ...profile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return profile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;
let pendingProfile: CloudUserProfile | null = null;

export async function saveCloudProfileImmediate(profile: CloudUserProfile): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== profile.uid) return;
  const path = `users/${profile.uid}`;
  try {
    const payload = {
      displayName: clampName(profile.displayName),
      level: clampNum(profile.level, 1, 9999, 1),
      xp: clampNum(profile.xp, 0, 100000000, 0),
      coins: clampNum(profile.coins, 0, 10000000, 80),
      skin: clampNum(profile.skin, 0, 100, 0),
      pickaxe: clampNum(profile.pickaxe, 0, 100, 0),
      glider: clampNum(profile.glider, 0, 100, 0),
      emote: clampNum(profile.emote, 0, 100, 0),
      ownedSkins: sanitizeIntArray(profile.ownedSkins, 64),
      ownedPickaxes: sanitizeIntArray(profile.ownedPickaxes, 32),
      ownedGliders: sanitizeIntArray(profile.ownedGliders, 32),
      ownedEmotes: sanitizeIntArray(profile.ownedEmotes, 32),
      bpOwned: Boolean(profile.bpOwned),
      bpXp: clampNum(profile.bpXp, 0, 10000000, 0),
      bpClaimed: sanitizeStrArray(profile.bpClaimed, 64),
      missions: sanitizeMissions(profile.missions),
      achievements: sanitizeStrArray(profile.achievements, 32),
      totalKills: clampNum(profile.totalKills, 0, 1000000, 0),
      totalWins: clampNum(profile.totalWins, 0, 1000000, 0),
      totalMatches: clampNum(profile.totalMatches, 0, 1000000, 0),
      updatedAt: serverTimestamp(),
    };
    await updateDoc(doc(db, 'users', profile.uid), payload);
    await updateDoc(doc(db, 'playerDirectory', profile.mrId), {
      displayName: payload.displayName,
      level: payload.level,
      skin: payload.skin,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function scheduleCloudSave(profile: CloudUserProfile) {
  pendingProfile = { ...profile };
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const target = pendingProfile;
    pendingProfile = null;
    if (target) void saveCloudProfileImmediate(target);
  }, 1200);
}

export async function searchPlayerDirectory(mrIdRaw: string): Promise<PlayerDirectoryCard | null> {
  const mrId = mrIdRaw.trim().toUpperCase();
  if (!/^MR-[0-9]{6}$/.test(mrId)) return null;
  const path = `playerDirectory/${mrId}`;
  try {
    const snap = await getDoc(doc(db, 'playerDirectory', mrId));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      mrId: String(d.mrId),
      uid: String(d.uid),
      displayName: String(d.displayName || 'Jugador'),
      level: Number(d.level || 1),
      skin: Number(d.skin || 0),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function addCloudFriend(uid: string, card: PlayerDirectoryCard): Promise<void> {
  const path = `users/${uid}/friends/${card.mrId}`;
  const ref = doc(db, 'users', uid, 'friends', card.mrId);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) return;
    await setDoc(ref, {
      mrId: card.mrId,
      uid: card.uid,
      displayName: clampName(card.displayName),
      skin: clampNum(card.skin, 0, 100, 0),
      addedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeCloudFriend(uid: string, friendMrId: string): Promise<void> {
  const path = `users/${uid}/friends/${friendMrId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'friends', friendMrId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listCloudFriends(uid: string): Promise<FriendRecord[]> {
  const path = `users/${uid}/friends`;
  try {
    const q = query(collection(db, 'users', uid, 'friends'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        mrId: String(data.mrId),
        uid: String(data.uid),
        displayName: String(data.displayName || 'Amigo'),
        skin: Number(data.skin || 0),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function sendCloudPartyInvite(
  from: CloudUserProfile,
  toCard: PlayerDirectoryCard,
  roomCode: string,
): Promise<string> {
  const inviteId = `inv_${from.uid.slice(0, 8)}_${Date.now()}`;
  const path = `friendInvites/${inviteId}`;
  try {
    await setDoc(doc(db, 'friendInvites', inviteId), {
      inviteId,
      fromUid: from.uid,
      fromMrId: from.mrId,
      fromName: clampName(from.displayName),
      fromSkin: clampNum(from.skin, 0, 100, 0),
      toUid: toCard.uid,
      toMrId: toCard.mrId,
      roomCode,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return inviteId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeIncomingInvites(
  uid: string,
  onInvites: (invites: CloudInvite[]) => void,
): Unsubscribe {
  const path = 'friendInvites';
  const q = query(collection(db, path), where('toUid', '==', uid), limit(25));
  return onSnapshot(
    q,
    (snap) => {
      const list: CloudInvite[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        if (d.status === 'pending') {
          list.push({
            inviteId: String(d.inviteId || docSnap.id),
            fromUid: String(d.fromUid),
            fromMrId: String(d.fromMrId),
            fromName: String(d.fromName || 'Jugador'),
            fromSkin: Number(d.fromSkin || 0),
            toUid: String(d.toUid),
            toMrId: String(d.toMrId),
            roomCode: String(d.roomCode),
            status: 'pending',
          });
        }
      });
      onInvites(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export async function respondToCloudInvite(
  inviteId: string,
  status: 'accepted' | 'declined',
): Promise<void> {
  const path = `friendInvites/${inviteId}`;
  try {
    await updateDoc(doc(db, 'friendInvites', inviteId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
