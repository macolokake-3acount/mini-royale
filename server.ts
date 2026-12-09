import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { Server as SocketIOServer, type Socket } from 'socket.io';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

// Initialize Firebase Admin ONLY for verifyIdToken (no IAM required)
let firebaseAdminAuth: ReturnType<typeof getAuth> | null = null;
try {
  const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    if (cfg?.projectId && !String(cfg.projectId).startsWith('remixed-')) {
      const app = getApps().length ? getApp() : initializeApp({ projectId: cfg.projectId });
      firebaseAdminAuth = getAuth(app);
    }
  }
} catch (err) {
  console.warn('Firebase Admin token verifier disabled:', err instanceof Error ? err.message : err);
}

interface PartyMember {
  socketId: string;
  uid: string;
  mrId: string;
  name: string;
  skin: number;
  pickaxe: number;
  glider: number;
  ready: boolean;
  emote: number;
  emoteT: number;
  isHost: boolean;
}

interface PartyRoom {
  code: string;
  hostSocketId: string;
  isPrivate: boolean;
  members: Map<string, PartyMember>;
}

interface MatchPlayer {
  id: string;
  uid: string;
  mrId: string;
  name: string;
  skin: number;
  pickaxe: number;
  glider: number;
  teamId: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  crouch: number;
  gl: boolean;
  bus: boolean;
  wet: boolean;
  mob: boolean;
  down: boolean;
  hp: number;
  maxHp: number;
  sh: number;
  dead: boolean;
  wi: number;
  r: number;
  fl: number;
  rl: number;
  emoId: number;
  kills: number;
  baseIdx: number;
}

interface LootEntry {
  id: string;
  x: number;
  y: number;
  z: number;
  t: number;
  a: number;
  r: number;
}

interface BuildPiece {
  id: string;
  ownerId: string;
  type: number;
  mat: number;
  editMask: number;
  x: number;
  y: number;
  z: number;
  ry: number;
  hp: number;
  maxHp: number;
}

interface MatchRoom {
  id: string;
  mode: string;
  isPrivate: boolean;
  privateCode?: string;
  hostId: string;
  startedAt: number;
  botCount: number;
  seed: number;
  players: Map<string, MatchPlayer>;
  openedChests: Set<number>;
  groundLoot: Map<string, LootEntry>;
  pickedInitialLoot: Set<string>;
  destroyedTrees: Set<number>;
  builds: Map<string, BuildPiece>;
  ended: boolean;
  cityStorm?: boolean;
  triadBotKills?: number[];
  triadBotNames?: string[];
  respawnTimers?: Set<NodeJS.Timeout>;
}

const TRIAD_RADIUS = 56;
const TRIAD_BASES_SRV = [0, 1, 2].map((b) => {
  const a = -Math.PI / 2 + b * ((2 * Math.PI) / 3);
  const cx = Math.cos(a) * TRIAD_RADIUS;
  const cz = Math.sin(a) * TRIAD_RADIUS;
  const len = Math.hypot(cx, cz) || 1;
  return { cx, cz, fx: -cx / len, fz: -cz / len };
});

function isInsideTriadBase(x: number, y: number, z: number, baseIdx: number): boolean {
  const base = TRIAD_BASES_SRV[((baseIdx % 3) + 3) % 3];
  const dx = x - base.cx;
  const dz = z - base.cz;
  const rx = -base.fz;
  const rz = base.fx;
  const lx = dx * rx + dz * rz;
  const lz = dx * base.fx + dz * base.fz;
  return Math.abs(lx) <= 6.2 && Math.abs(lz) <= 5.2 && y >= -1 && y <= 5.5;
}

function computeStormDetails(match: MatchRoom, elapsed: number): {
  r: number;
  cx: number;
  cz: number;
  nextR: number;
  nextCx: number;
  nextCz: number;
  phase: number;
  isMoving: boolean;
  dps: number;
} {
  if (match.mode === 'triad' || (match.mode === 'city' && match.cityStorm === false)) {
    return { r: 9999, cx: 0, cz: 0, nextR: 9999, nextCx: 0, nextCz: 0, phase: 0, isMoving: false, dps: 0 };
  }
  if (match.mode === 'city') {
    const cx = 110, cz = 180; // Ciudad Lula coordinates
    if (elapsed < 15) {
      return { r: 135, cx, cz, nextR: 65, nextCx: cx, nextCz: cz, phase: 1, isMoving: false, dps: 2 };
    }
    const t = elapsed - 15;
    if (t < 55) {
      const u = t / 55;
      return { r: 135 - u * 70, cx, cz, nextR: 65, nextCx: cx, nextCz: cz, phase: 1, isMoving: false, dps: 2 };
    }
    // Moving zone across city
    const u2 = Math.min(1, (t - 55) / 60);
    const mCx = cx + Math.sin(match.seed || 1) * 22 * u2;
    const mCz = cz + Math.cos(match.seed || 1) * 22 * u2;
    const r = Math.max(12, 65 - u2 * 53);
    return { r, cx: mCx, cz: mCz, nextR: 12, nextCx: mCx, nextCz: mCz, phase: 5, isMoving: true, dps: 8 };
  }

  // Battle Royale deterministic moving phases
  const pr = (k: number) => {
    const x = Math.sin((match.seed || 20260403) * 0.13 + k * 17.17) * 10000;
    return x - Math.floor(x);
  };
  const C0 = { cx: 0, cz: 0, r: 460 };
  const a1 = pr(1) * 6.283, d1 = pr(2) * (460 - 280) * 0.72;
  const C1 = { cx: Math.cos(a1) * d1, cz: Math.sin(a1) * d1, r: 280 };
  const a2 = pr(3) * 6.283, d2 = pr(4) * (280 - 180) * 0.72;
  const C2 = { cx: C1.cx + Math.cos(a2) * d2, cz: C1.cz + Math.sin(a2) * d2, r: 180 };
  const a3 = pr(5) * 6.283, d3 = pr(6) * (180 - 110) * 0.72;
  const C3 = { cx: C2.cx + Math.cos(a3) * d3, cz: C2.cz + Math.sin(a3) * d3, r: 110 };
  const a4 = pr(7) * 6.283, d4 = pr(8) * (110 - 65) * 0.72;
  const C4 = { cx: C3.cx + Math.cos(a4) * d4, cz: C3.cz + Math.sin(a4) * d4, r: 65 };

  // Phase 5: ZONA MÓVIL 1 (generated partially/totally outside C4)
  const a5 = pr(9) * 6.283, d5 = 65 + pr(10) * 25;
  const C5 = { cx: C4.cx + Math.cos(a5) * d5, cz: C4.cz + Math.sin(a5) * d5, r: 38 };

  // Phase 6: ZONA MÓVIL 2 (moves further across storm)
  const a6 = pr(11) * 6.283, d6 = 38 + pr(12) * 22;
  const C6 = { cx: C5.cx + Math.cos(a6) * d6, cz: C5.cz + Math.sin(a6) * d6, r: 20 };

  // Phase 7: Final collapse
  const C7 = { cx: C6.cx + Math.cos(a6 + 1.2) * 16, cz: C6.cz + Math.sin(a6 + 1.2) * 16, r: 0 };

  if (elapsed < 45) {
    return { r: C0.r, cx: C0.cx, cz: C0.cz, nextR: C1.r, nextCx: C1.cx, nextCz: C1.cz, phase: 1, isMoving: false, dps: 1 };
  }
  if (elapsed < 90) {
    const u = (elapsed - 45) / 45;
    return {
      r: C0.r + (C1.r - C0.r) * u,
      cx: C0.cx + (C1.cx - C0.cx) * u,
      cz: C0.cz + (C1.cz - C0.cz) * u,
      nextR: C1.r,
      nextCx: C1.cx,
      nextCz: C1.cz,
      phase: 1,
      isMoving: false,
      dps: 1,
    };
  }
  if (elapsed < 130) {
    return { r: C1.r, cx: C1.cx, cz: C1.cz, nextR: C2.r, nextCx: C2.cx, nextCz: C2.cz, phase: 2, isMoving: false, dps: 2 };
  }
  if (elapsed < 170) {
    const u = (elapsed - 130) / 40;
    return {
      r: C1.r + (C2.r - C1.r) * u,
      cx: C1.cx + (C2.cx - C1.cx) * u,
      cz: C1.cz + (C2.cz - C1.cz) * u,
      nextR: C2.r,
      nextCx: C2.cx,
      nextCz: C2.cz,
      phase: 2,
      isMoving: false,
      dps: 2,
    };
  }
  if (elapsed < 205) {
    return { r: C2.r, cx: C2.cx, cz: C2.cz, nextR: C3.r, nextCx: C3.cx, nextCz: C3.cz, phase: 3, isMoving: false, dps: 2 };
  }
  if (elapsed < 240) {
    const u = (elapsed - 205) / 35;
    return {
      r: C2.r + (C3.r - C2.r) * u,
      cx: C2.cx + (C3.cx - C2.cx) * u,
      cz: C2.cz + (C3.cz - C2.cz) * u,
      nextR: C3.r,
      nextCx: C3.cx,
      nextCz: C3.cz,
      phase: 3,
      isMoving: false,
      dps: 2,
    };
  }
  if (elapsed < 270) {
    return { r: C3.r, cx: C3.cx, cz: C3.cz, nextR: C4.r, nextCx: C4.cx, nextCz: C4.cz, phase: 4, isMoving: false, dps: 4 };
  }
  if (elapsed < 300) {
    const u = (elapsed - 270) / 30;
    return {
      r: C3.r + (C4.r - C3.r) * u,
      cx: C3.cx + (C4.cx - C3.cx) * u,
      cz: C3.cz + (C4.cz - C3.cz) * u,
      nextR: C4.r,
      nextCx: C4.cx,
      nextCz: C4.cz,
      phase: 4,
      isMoving: false,
      dps: 4,
    };
  }
  // Phase 5: Moving zone 1
  if (elapsed < 325) {
    return { r: C4.r, cx: C4.cx, cz: C4.cz, nextR: C5.r, nextCx: C5.cx, nextCz: C5.cz, phase: 5, isMoving: true, dps: 8 };
  }
  if (elapsed < 360) {
    const u = (elapsed - 325) / 35;
    return {
      r: C4.r + (C5.r - C4.r) * u,
      cx: C4.cx + (C5.cx - C4.cx) * u,
      cz: C4.cz + (C5.cz - C4.cz) * u,
      nextR: C5.r,
      nextCx: C5.cx,
      nextCz: C5.cz,
      phase: 5,
      isMoving: true,
      dps: 8,
    };
  }
  // Phase 6: Moving zone 2
  if (elapsed < 380) {
    return { r: C5.r, cx: C5.cx, cz: C5.cz, nextR: C6.r, nextCx: C6.cx, nextCz: C6.cz, phase: 6, isMoving: true, dps: 10 };
  }
  if (elapsed < 410) {
    const u = (elapsed - 380) / 30;
    return {
      r: C5.r + (C6.r - C5.r) * u,
      cx: C5.cx + (C6.cx - C5.cx) * u,
      cz: C5.cz + (C6.cz - C5.cz) * u,
      nextR: C6.r,
      nextCx: C6.cx,
      nextCz: C6.cz,
      phase: 6,
      isMoving: true,
      dps: 10,
    };
  }
  // Phase 7: Final collapse
  const uFinal = Math.min(1, (elapsed - 410) / 35);
  return {
    r: Math.max(0, C6.r + (C7.r - C6.r) * uFinal),
    cx: C6.cx + (C7.cx - C6.cx) * uFinal,
    cz: C6.cz + (C7.cz - C6.cz) * uFinal,
    nextR: 0,
    nextCx: C7.cx,
    nextCz: C7.cz,
    phase: 7,
    isMoving: true,
    dps: 10,
  };
}

function computeStormRadius(match: MatchRoom, elapsed: number): number {
  return computeStormDetails(match, elapsed).r;
}

function finishTriadMatch(io: SocketIOServer, match: MatchRoom, winnerId: string | null, reason: 'kills' | 'time') {
  if (match.ended) return;
  match.ended = true;
  if (match.respawnTimers) {
    for (const t of match.respawnTimers) clearTimeout(t);
    match.respawnTimers.clear();
  }
  const standings: Array<{ id: string; name: string; kills: number; isBot: boolean }> = [];
  for (const p of match.players.values()) {
    standings.push({ id: p.id, name: p.name, kills: p.kills, isBot: false });
  }
  const botKills = match.triadBotKills || [];
  const botNames = match.triadBotNames || [];
  for (let i = 0; i < match.botCount; i++) {
    standings.push({
      id: `bot_${i}`,
      name: botNames[i] || `Bot Tríada ${i + 1}`,
      kills: botKills[i] || 0,
      isBot: true,
    });
  }
  standings.sort((a, b) => b.kills - a.kills);
  const top = standings[0];
  io.to(`match:${match.id}`).emit('match:triadEnd', {
    winnerId: winnerId || (top ? top.id : null),
    winnerName: top ? top.name : 'Ganador',
    reason,
    standings,
  });
}

interface QueueEntry {
  socketId: string;
  partyCode: string;
  mode: string;
  targetTotal: number;
  botCount?: number;
  soloWithFriends?: boolean;
  cityStorm?: boolean;
  members: PartyMember[];
  joinedAt: number;
}

const parties = new Map<string, PartyRoom>();
const socketToParty = new Map<string, string>();
const matches = new Map<string, MatchRoom>();
const socketToMatch = new Map<string, string>();
const onlineUsers = new Map<string, Set<string>>(); // uid -> socketIds
const matchmakingQueues = new Map<string, QueueEntry[]>(); // mode -> entries
const queueTimers = new Map<string, NodeJS.Timeout>();

function cleanName(raw: unknown): string {
  const s = typeof raw === 'string' ? raw.trim().replace(/[<>]/g, '') : '';
  return (s || 'Jugador').slice(0, 18);
}

function cleanMrId(raw: unknown): string {
  const s = typeof raw === 'string' ? raw.trim().toUpperCase() : '';
  return /^MR-[0-9]{6}$/.test(s) ? s : 'MR-000000';
}

function genCode(prefix = 'MR-'): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = prefix;
  for (let i = 0; i < 5; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

function clampNum(v: unknown, min: number, max: number, fallback = 0): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function getPartyPayload(party: PartyRoom) {
  return {
    code: party.code,
    hostSocketId: party.hostSocketId,
    isPrivate: party.isPrivate,
    members: Array.from(party.members.values()),
  };
}

function ensureSoloParty(socket: Socket, memberInfo?: Partial<PartyMember>): PartyRoom {
  const existingCode = socketToParty.get(socket.id);
  if (existingCode && parties.has(existingCode)) {
    return parties.get(existingCode)!;
  }
  let code = genCode('MR-');
  while (parties.has(code)) code = genCode('MR-');
  const member: PartyMember = {
    socketId: socket.id,
    uid: String(socket.data.uid || socket.id),
    mrId: cleanMrId(memberInfo?.mrId ?? socket.data.mrId),
    name: cleanName(memberInfo?.name ?? socket.data.name),
    skin: clampNum(memberInfo?.skin, 0, 100, 0),
    pickaxe: clampNum(memberInfo?.pickaxe, 0, 100, 0),
    glider: clampNum(memberInfo?.glider, 0, 100, 0),
    ready: true,
    emote: -1,
    emoteT: 0,
    isHost: true,
  };
  const room: PartyRoom = {
    code,
    hostSocketId: socket.id,
    isPrivate: false,
    members: new Map([[socket.id, member]]),
  };
  parties.set(code, room);
  socketToParty.set(socket.id, code);
  socket.join(`party:${code}`);
  return room;
}

function leaveParty(socket: Socket, io: SocketIOServer) {
  const code = socketToParty.get(socket.id);
  if (!code) return;
  socketToParty.delete(socket.id);
  socket.leave(`party:${code}`);
  const party = parties.get(code);
  if (!party) return;
  party.members.delete(socket.id);
  if (party.members.size === 0) {
    parties.delete(code);
    return;
  }
  if (party.hostSocketId === socket.id) {
    const nextHost = party.members.values().next().value;
    if (nextHost) {
      party.hostSocketId = nextHost.socketId;
      nextHost.isHost = true;
    }
  }
  io.to(`party:${code}`).emit('party:state', getPartyPayload(party));
}

function removeFromQueues(socketId: string) {
  for (const [mode, list] of matchmakingQueues.entries()) {
    const idx = list.findIndex((q) => q.socketId === socketId || q.members.some((m) => m.socketId === socketId));
    if (idx !== -1) {
      list.splice(idx, 1);
      if (list.length === 0) {
        const timer = queueTimers.get(mode);
        if (timer) {
          clearTimeout(timer);
          queueTimers.delete(mode);
        }
      }
    }
  }
}

function launchMatchFromEntries(io: SocketIOServer, mode: string, entries: QueueEntry[], isPrivate = false, privateCode?: string) {
  if (!entries.length) return;
  const matchId = 'match_' + crypto.randomUUID().slice(0, 10);
  const seed = Math.floor(Math.random() * 999999) + 1;
  const isTriad = mode === 'triad';
  const isCity = mode === 'city';
  const cityStorm = entries[0]?.cityStorm !== false;
  const soloWithFriends = Boolean(entries[0]?.soloWithFriends) && (isTriad || isCity);
  const rawBotCount = entries[0]?.botCount !== undefined ? clampNum(entries[0].botCount, 10, 30, 30) : undefined;
  const partyHumans = entries.reduce((acc, e) => acc + e.members.length, 0);
  const targetTotal = isTriad
    ? (soloWithFriends ? Math.max(1, partyHumans) : 3)
    : soloWithFriends
      ? Math.max(1, partyHumans)
      : rawBotCount !== undefined
        ? rawBotCount + Math.max(1, partyHumans)
        : clampNum(entries[0]?.targetTotal, 1, 61, 31);
  const players = new Map<string, MatchPlayer>();
  let teamCounter = 1;
  let hostId = '';
  let triadIdx = 0;

  for (const entry of entries) {
    const teamId = mode === 'duo' ? teamCounter++ : 0;
    for (const m of entry.members) {
      if (isTriad && players.size >= 3) break;
      const sock = io.sockets.sockets.get(m.socketId);
      if (!sock) continue;
      removeFromQueues(m.socketId);
      leaveMatch(sock, io);
      if (!hostId) hostId = sock.id;
      const pTeam = mode === 'duo' ? teamId : teamCounter++;
      const baseIdx = isTriad ? triadIdx++ % 3 : 0;
      const spawnBase = TRIAD_BASES_SRV[baseIdx];
      const cityX = 10 + (Math.random() - 0.5) * 90;
      const cityZ = -10 + (Math.random() - 0.5) * 90;
      const mp: MatchPlayer = {
        id: sock.id,
        uid: m.uid,
        mrId: m.mrId,
        name: m.name,
        skin: m.skin,
        pickaxe: m.pickaxe,
        glider: m.glider,
        teamId: pTeam,
        x: isTriad ? spawnBase.cx : isCity ? cityX : 0,
        y: isTriad ? 0 : isCity ? 18 : 85,
        z: isTriad ? spawnBase.cz : isCity ? cityZ : 0,
        vx: 0,
        vy: 0,
        vz: 0,
        yaw: isTriad ? Math.atan2(-spawnBase.fx, -spawnBase.fz) : 0,
        pitch: 0,
        crouch: 0,
        gl: false,
        bus: !isTriad && !isCity,
        wet: false,
        mob: false,
        down: false,
        hp: 100,
        maxHp: 100,
        sh: 0,
        dead: false,
        wi: -1,
        r: 0,
        fl: 0,
        rl: 0,
        emoId: -1,
        kills: 0,
        baseIdx,
      };
      players.set(sock.id, mp);
      socketToMatch.set(sock.id, matchId);
      sock.join(`match:${matchId}`);
    }
  }

  if (players.size === 0) return;

  const botCount = soloWithFriends
    ? 0
    : isTriad
      ? Math.max(0, 3 - players.size)
      : rawBotCount !== undefined
        ? rawBotCount
        : Math.max(0, targetTotal - players.size);
  const match: MatchRoom = {
    id: matchId,
    mode,
    isPrivate,
    privateCode,
    hostId,
    startedAt: Date.now(),
    botCount,
    seed,
    players,
    openedChests: new Set(),
    groundLoot: new Map(),
    pickedInitialLoot: new Set(),
    destroyedTrees: new Set(),
    builds: new Map(),
    ended: false,
    cityStorm,
    triadBotKills: isTriad ? Array(botCount).fill(0) : undefined,
    triadBotNames: isTriad ? Array(botCount).fill('') : undefined,
    respawnTimers: (isTriad || isCity) ? new Set() : undefined,
  };
  matches.set(matchId, match);

  io.to(`match:${matchId}`).emit('match:start', {
    matchId,
    mode,
    hostId,
    seed,
    botCount,
    isPrivate,
    privateCode,
    cityStorm,
    startedAt: match.startedAt,
    players: Array.from(players.values()),
  });
}

function flushQueue(io: SocketIOServer, mode: string) {
  const timer = queueTimers.get(mode);
  if (timer) {
    clearTimeout(timer);
    queueTimers.delete(mode);
  }
  const list = matchmakingQueues.get(mode);
  if (!list || list.length === 0) return;
  let batch: QueueEntry[] = [];
  if (mode === 'triad') {
    let totalHumans = 0;
    while (list.length > 0 && totalHumans < 3) {
      if (totalHumans + list[0].members.length > 3 && batch.length > 0) break;
      const item = list.shift()!;
      batch.push(item);
      totalHumans += item.members.length;
    }
  } else {
    batch = list.splice(0, 31);
  }
  launchMatchFromEntries(io, mode, batch, false);
}

function leaveMatch(socket: Socket, io: SocketIOServer) {
  const matchId = socketToMatch.get(socket.id);
  if (!matchId) return;
  socketToMatch.delete(socket.id);
  socket.leave(`match:${matchId}`);
  const match = matches.get(matchId);
  if (!match) return;
  const mp = match.players.get(socket.id);
  if (mp && !mp.dead) {
    mp.dead = true;
    mp.hp = 0;
  }
  match.players.delete(socket.id);
  if (match.players.size === 0) {
    if (match.respawnTimers) {
      for (const t of match.respawnTimers) clearTimeout(t);
      match.respawnTimers.clear();
    }
    matches.delete(matchId);
    return;
  }
  if (match.hostId === socket.id) {
    const nextHost = match.players.keys().next().value;
    if (nextHost) {
      match.hostId = nextHost;
      io.to(`match:${matchId}`).emit('match:hostChanged', { hostId: nextHost });
    }
  }
  io.to(`match:${matchId}`).emit('match:playerLeft', { id: socket.id });
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      onlinePlayers: onlineUsers.size,
      activeParties: parties.size,
      activeMatches: matches.size,
    });
  });

  const httpServer = http.createServer(app);
  const io = new SocketIOServer(httpServer, {
    cors: { origin: true, credentials: true },
    pingInterval: 10000,
    pingTimeout: 20000,
  });

  // Authenticate socket connection (verifying Firebase token if present)
  io.use(async (socket, next) => {
    const token = typeof socket.handshake.auth?.token === 'string' ? socket.handshake.auth.token : '';
    const clientName = cleanName(socket.handshake.auth?.name);
    const clientMrId = cleanMrId(socket.handshake.auth?.mrId);
    if (token && firebaseAdminAuth) {
      try {
        const decoded = await firebaseAdminAuth.verifyIdToken(token);
        socket.data.uid = decoded.uid;
        socket.data.verified = true;
        socket.data.name = clientName;
        socket.data.mrId = clientMrId;
        return next();
      } catch {
        // Fallback to guest session if token expired or invalid
      }
    }
    socket.data.uid = `guest_${crypto.randomUUID().slice(0, 8)}`;
    socket.data.verified = false;
    socket.data.name = clientName;
    socket.data.mrId = clientMrId;
    return next();
  });

  io.on('connection', (socket) => {
    const uid = String(socket.data.uid);
    if (!onlineUsers.has(uid)) onlineUsers.set(uid, new Set());
    onlineUsers.get(uid)!.add(socket.id);

    const party = ensureSoloParty(socket);
    socket.emit('net:hello', {
      socketId: socket.id,
      uid,
      verified: Boolean(socket.data.verified),
      party: getPartyPayload(party),
    });

    // Update authenticated identity if user logs in after socket connect
    socket.on('auth:refresh', async (payload: { token?: string; name?: string; mrId?: string; skin?: number }) => {
      if (payload?.token && firebaseAdminAuth) {
        try {
          const decoded = await firebaseAdminAuth.verifyIdToken(payload.token);
          const oldUid = String(socket.data.uid);
          onlineUsers.get(oldUid)?.delete(socket.id);
          socket.data.uid = decoded.uid;
          socket.data.verified = true;
          if (!onlineUsers.has(decoded.uid)) onlineUsers.set(decoded.uid, new Set());
          onlineUsers.get(decoded.uid)!.add(socket.id);
        } catch {
          // ignore invalid refresh
        }
      }
      if (payload?.name) socket.data.name = cleanName(payload.name);
      if (payload?.mrId) socket.data.mrId = cleanMrId(payload.mrId);
      const code = socketToParty.get(socket.id);
      const p = code ? parties.get(code) : null;
      const m = p?.members.get(socket.id);
      if (p && m) {
        m.uid = String(socket.data.uid);
        if (payload?.name) m.name = cleanName(payload.name);
        if (payload?.mrId) m.mrId = cleanMrId(payload.mrId);
        if (payload?.skin !== undefined) m.skin = clampNum(payload.skin, 0, 100, m.skin);
        io.to(`party:${p.code}`).emit('party:state', getPartyPayload(p));
      }
    });

    // Party & private room management
    socket.on('party:createPrivate', (info: Partial<PartyMember> = {}, ack?: (res: unknown) => void) => {
      leaveParty(socket, io);
      let code = genCode('MR-');
      while (parties.has(code)) code = genCode('MR-');
      const member: PartyMember = {
        socketId: socket.id,
        uid: String(socket.data.uid),
        mrId: cleanMrId(info.mrId ?? socket.data.mrId),
        name: cleanName(info.name ?? socket.data.name),
        skin: clampNum(info.skin, 0, 100, 0),
        pickaxe: clampNum(info.pickaxe, 0, 100, 0),
        glider: clampNum(info.glider, 0, 100, 0),
        ready: true,
        emote: -1,
        emoteT: 0,
        isHost: true,
      };
      const room: PartyRoom = {
        code,
        hostSocketId: socket.id,
        isPrivate: true,
        members: new Map([[socket.id, member]]),
      };
      parties.set(code, room);
      socketToParty.set(socket.id, code);
      socket.join(`party:${code}`);
      const payload = getPartyPayload(room);
      io.to(`party:${code}`).emit('party:state', payload);
      if (typeof ack === 'function') ack({ ok: true, party: payload });
    });

    socket.on('party:join', (data: { code?: string; member?: Partial<PartyMember> }, ack?: (res: unknown) => void) => {
      const targetCode = typeof data?.code === 'string' ? data.code.trim().toUpperCase() : '';
      if (!/^MR-[A-Z0-9]{4,10}$/.test(targetCode)) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Código de sala inválido' });
        return;
      }
      const currentCode = socketToParty.get(socket.id);
      if (currentCode === targetCode && parties.has(targetCode)) {
        if (typeof ack === 'function') ack({ ok: true, party: getPartyPayload(parties.get(targetCode)!) });
        return;
      }
      let targetParty = parties.get(targetCode);
      if (targetParty && targetParty.members.size >= 3) {
        if (typeof ack === 'function') ack({ ok: false, error: 'La sala está llena (máx. 3 jugadores)' });
        return;
      }
      leaveParty(socket, io);
      if (!targetParty) {
        targetParty = {
          code: targetCode,
          hostSocketId: socket.id,
          isPrivate: true,
          members: new Map(),
        };
        parties.set(targetCode, targetParty);
      }
      const member: PartyMember = {
        socketId: socket.id,
        uid: String(socket.data.uid),
        mrId: cleanMrId(data?.member?.mrId ?? socket.data.mrId),
        name: cleanName(data?.member?.name ?? socket.data.name),
        skin: clampNum(data?.member?.skin, 0, 100, 0),
        pickaxe: clampNum(data?.member?.pickaxe, 0, 100, 0),
        glider: clampNum(data?.member?.glider, 0, 100, 0),
        ready: true,
        emote: -1,
        emoteT: 0,
        isHost: targetParty.hostSocketId === socket.id,
      };
      targetParty.members.set(socket.id, member);
      socketToParty.set(socket.id, targetCode);
      socket.join(`party:${targetCode}`);
      const payload = getPartyPayload(targetParty);
      io.to(`party:${targetCode}`).emit('party:state', payload);
      if (typeof ack === 'function') ack({ ok: true, party: payload });
    });

    socket.on('party:leave', () => {
      leaveParty(socket, io);
      const solo = ensureSoloParty(socket);
      socket.emit('party:state', getPartyPayload(solo));
    });

    socket.on('party:update', (patch: Partial<PartyMember>) => {
      const code = socketToParty.get(socket.id);
      const p = code ? parties.get(code) : null;
      const m = p?.members.get(socket.id);
      if (!p || !m) return;
      if (patch.name !== undefined) m.name = cleanName(patch.name);
      if (patch.mrId !== undefined) m.mrId = cleanMrId(patch.mrId);
      if (patch.skin !== undefined) m.skin = clampNum(patch.skin, 0, 100, m.skin);
      if (patch.pickaxe !== undefined) m.pickaxe = clampNum(patch.pickaxe, 0, 100, m.pickaxe);
      if (patch.glider !== undefined) m.glider = clampNum(patch.glider, 0, 100, m.glider);
      if (patch.ready !== undefined) m.ready = Boolean(patch.ready);
      if (patch.emote !== undefined) {
        m.emote = clampNum(patch.emote, -1, 20, -1);
        m.emoteT = m.emote >= 0 ? Date.now() : 0;
      }
      io.to(`party:${p.code}`).emit('party:state', getPartyPayload(p));
    });

    socket.on('party:inviteOnline', (data: { toUid?: string; fromName?: string; fromMrId?: string; roomCode?: string }) => {
      const toUid = typeof data?.toUid === 'string' ? data.toUid : '';
      const targetSockets = onlineUsers.get(toUid);
      if (!targetSockets || targetSockets.size === 0) return;
      const code = socketToParty.get(socket.id) || data.roomCode || 'MR-00000';
      for (const sid of targetSockets) {
        io.to(sid).emit('party:invited', {
          fromUid: String(socket.data.uid),
          fromName: cleanName(data?.fromName ?? socket.data.name),
          fromMrId: cleanMrId(data?.fromMrId ?? socket.data.mrId),
          roomCode: code,
        });
      }
    });

    // Matchmaking & Launching
    socket.on(
      'match:queue',
      (data: { mode?: string; targetTotal?: number; privateMatch?: boolean; storm?: boolean; botCount?: number; soloWithFriends?: boolean }) => {
        const mode = data?.mode === 'duo' ? 'duo' : data?.mode === 'triad' ? 'triad' : data?.mode === 'city' ? 'city' : 'solo';
        const soloWithFriends = Boolean(data?.soloWithFriends) && (mode === 'triad' || mode === 'city');
        const requestedBots = data?.botCount !== undefined ? clampNum(data.botCount, 10, 30, 30) : undefined;
        const cityStorm = data?.storm !== false;
        const partyCode = socketToParty.get(socket.id);
        const p = partyCode ? parties.get(partyCode) : ensureSoloParty(socket);
        if (!p) return;

        const members = Array.from(p.members.values());
        const targetTotal =
          mode === 'triad'
            ? (soloWithFriends ? members.length : 3)
            : soloWithFriends
              ? members.length
              : requestedBots !== undefined
                ? requestedBots + members.length
                : clampNum(data?.targetTotal, 1, 61, 31);
        const entry: QueueEntry = {
          socketId: socket.id,
          partyCode: p.code,
          mode,
          targetTotal,
          botCount: soloWithFriends ? 0 : requestedBots,
          soloWithFriends,
          cityStorm,
          members,
          joinedAt: Date.now(),
        };

        // Private party match launches immediately with party members
        if (data?.privateMatch || p.isPrivate || soloWithFriends) {
          launchMatchFromEntries(io, mode, [entry], Boolean(p.isPrivate || data?.privateMatch || soloWithFriends), p.code);
          return;
        }

      removeFromQueues(socket.id);
      if (!matchmakingQueues.has(mode)) matchmakingQueues.set(mode, []);
      const qList = matchmakingQueues.get(mode)!;
      qList.push(entry);

      const waitingHumans = qList.reduce((acc, item) => acc + item.members.length, 0);
      for (const item of qList) {
        for (const m of item.members) {
          io.to(m.socketId).emit('match:queued', { mode, waitingHumans });
        }
      }

      if (waitingHumans >= targetTotal) {
        flushQueue(io, mode);
        return;
      }

      if (!queueTimers.has(mode)) {
        const timer = setTimeout(() => flushQueue(io, mode), 2900);
        queueTimers.set(mode, timer);
      }
    });

    socket.on('match:cancelQueue', () => {
      removeFromQueues(socket.id);
      socket.emit('match:queueCancelled');
    });

    socket.on('match:leave', () => {
      leaveMatch(socket, io);
    });

    // In-match player state delta
    socket.on('player:state', (st: Record<string, unknown>) => {
      const matchId = socketToMatch.get(socket.id);
      const match = matchId ? matches.get(matchId) : null;
      const mp = match?.players.get(socket.id);
      if (!match || !mp) return;
      if (mp.dead) {
        if (st.respawn === true && (match.mode === 'triad' || match.mode === 'city')) {
          mp.dead = false;
          mp.hp = clampNum(st.hp, 1, mp.maxHp, mp.maxHp);
          mp.sh = clampNum(st.sh, 0, 100, match.mode === 'city' ? 50 : 0);
        } else {
          return;
        }
      }

      mp.x = clampNum(st.x, -700, 700, mp.x);
      mp.y = clampNum(st.y, -20, 400, mp.y);
      mp.z = clampNum(st.z, -700, 700, mp.z);
      mp.vx = clampNum(st.vx, -120, 120, mp.vx);
      mp.vy = clampNum(st.vy, -120, 120, mp.vy);
      mp.vz = clampNum(st.vz, -120, 120, mp.vz);
      mp.yaw = clampNum(st.yaw, -100, 100, mp.yaw);
      mp.pitch = clampNum(st.pitch, -2, 2, mp.pitch);
      mp.crouch = clampNum(st.crouch, 0, 1, 0);
      mp.gl = Boolean(st.gl);
      mp.bus = Boolean(st.bus);
      mp.wet = Boolean(st.wet);
      mp.mob = Boolean(st.mob);
      mp.down = Boolean(st.down);
      mp.wi = clampNum(st.wi, -1, 25, mp.wi);
      mp.r = clampNum(st.r, 0, 5, mp.r);
      mp.fl = clampNum(st.fl, 0, 1, 0);
      mp.rl = clampNum(st.rl, 0, 5, 0);
      mp.emoId = clampNum(st.emoId, -1, 20, -1);
      // Sync player maxHp (e.g. mythic weapon bonus) and self-heal / storm damage safely
      if (st.maxHp !== undefined) mp.maxHp = clampNum(st.maxHp, 100, 150, mp.maxHp);
      if (st.selfHealHp !== undefined) {
        const nextHp = clampNum(st.selfHealHp, 0, mp.maxHp, mp.hp);
        if (nextHp <= mp.hp + 35) mp.hp = nextHp;
      }
      if (st.selfSh !== undefined) {
        const nextSh = clampNum(st.selfSh, 0, 100, mp.sh);
        if (nextSh <= mp.sh + 35) mp.sh = nextSh;
      }
      if (st.selfDmg !== undefined && match.mode !== 'triad') {
        const d = clampNum(st.selfDmg, 0, 100, 0);
        if (d > 0) {
          mp.hp = Math.max(0, mp.hp - d);
          if (mp.hp <= 0) {
            mp.dead = true;
            io.to(`match:${matchId}`).emit('match:elim', {
              victimId: mp.id,
              victimName: mp.name,
              attackerId: null,
              attackerName: 'La tormenta / caída',
              weaponName: 'Peligro del mapa',
              aliveHumans: Array.from(match.players.values()).filter((p) => !p.dead).length,
            });
          }
        }
      }
    });

    // Low-latency shot tracer relay
    socket.on('player:shot', (data: { ox: number; oy: number; oz: number; tx: number; ty: number; tz: number; wi?: number }) => {
      const matchId = socketToMatch.get(socket.id);
      if (!matchId) return;
      socket.to(`match:${matchId}`).emit('match:shot', {
        id: socket.id,
        ox: clampNum(data.ox, -700, 700, 0),
        oy: clampNum(data.oy, -20, 400, 0),
        oz: clampNum(data.oz, -700, 700, 0),
        tx: clampNum(data.tx, -700, 700, 0),
        ty: clampNum(data.ty, -20, 400, 0),
        tz: clampNum(data.tz, -700, 700, 0),
        wi: clampNum(data.wi, 0, 25, 0),
      });
    });

    // Server-authoritative PvP damage & eliminations
    socket.on(
      'player:hit',
      (data: {
        targetId?: string;
        dmg?: number;
        hs?: boolean;
        weaponName?: string;
        px?: number;
        py?: number;
        pz?: number;
      }) => {
        const matchId = socketToMatch.get(socket.id);
        const match = matchId ? matches.get(matchId) : null;
        if (!match || match.ended) return;
        const attacker = match.players.get(socket.id);
        const victim = typeof data.targetId === 'string' ? match.players.get(data.targetId) : null;
        if (!attacker || !victim || attacker.dead || victim.dead) return;
        if (attacker.teamId === victim.teamId && attacker.teamId > 0) return; // no friendly fire

        const elapsed = (Date.now() - match.startedAt) / 1000;
        if (match.mode === 'triad') {
          if (elapsed < 5) return; // 5s base lock countdown
          if (isInsideTriadBase(victim.x, victim.y, victim.z, victim.baseIdx)) return; // One-way safe base barrier
        }

        const dmg = clampNum(data.dmg, 1, 220, 0);
        if (dmg <= 0) return;

        const hadShield = victim.sh > 0;
        let rem = dmg;
        if (victim.sh > 0) {
          const absorbed = Math.min(victim.sh, rem);
          victim.sh -= absorbed;
          rem -= absorbed;
        }
        victim.hp = Math.max(0, victim.hp - rem);
        const killed = victim.hp <= 0;
        if (killed) {
          victim.dead = true;
          attacker.kills += 1;
          if (match.mode === 'triad') {
            attacker.hp = attacker.maxHp;
            attacker.sh = 100;
          }
        }

        io.to(`match:${matchId}`).emit('match:damaged', {
          attackerId: attacker.id,
          attackerName: attacker.name,
          victimId: victim.id,
          victimName: victim.name,
          dmg,
          hs: Boolean(data.hs),
          hadShield,
          shieldBroken: hadShield && victim.sh <= 0,
          hp: victim.hp,
          sh: victim.sh,
          killed,
          attackerHp: attacker.hp,
          attackerSh: attacker.sh,
          attackerKills: attacker.kills,
          weaponName: typeof data.weaponName === 'string' ? data.weaponName.slice(0, 32) : 'Arma',
          px: clampNum(data.px, -700, 700, victim.x),
          py: clampNum(data.py, -20, 400, victim.y + 1.3),
          pz: clampNum(data.pz, -700, 700, victim.z),
        });

        if (killed) {
          io.to(`match:${matchId}`).emit('match:elim', {
            victimId: victim.id,
            victimName: victim.name,
            attackerId: attacker.id,
            attackerName: attacker.name,
            attackerKills: attacker.kills,
            weaponName: typeof data.weaponName === 'string' ? data.weaponName.slice(0, 32) : 'Arma',
            aliveHumans: Array.from(match.players.values()).filter((p) => !p.dead).length,
          });
          if (match.mode === 'triad') {
            if (attacker.kills >= 20) {
              finishTriadMatch(io, match, attacker.id, 'kills');
            } else {
              const respawnTimer = setTimeout(() => {
                match.respawnTimers?.delete(respawnTimer);
                if (match.ended || !match.players.has(victim.id)) return;
                const b = TRIAD_BASES_SRV[((victim.baseIdx % 3) + 3) % 3];
                victim.dead = false;
                victim.hp = victim.maxHp;
                victim.sh = 0;
                victim.x = b.cx;
                victim.y = 0;
                victim.z = b.cz;
                victim.vx = 0;
                victim.vy = 0;
                victim.vz = 0;
                io.to(`match:${matchId}`).emit('match:respawned', {
                  playerId: victim.id,
                  x: b.cx,
                  y: 0,
                  z: b.cz,
                  hp: victim.hp,
                  sh: 0,
                  baseIdx: victim.baseIdx,
                });
              }, 2000);
              match.respawnTimers?.add(respawnTimer);
            }
          } else if (match.mode === 'city') {
            const respawnTimer = setTimeout(() => {
              match.respawnTimers?.delete(respawnTimer);
              if (match.ended || !match.players.has(victim.id)) return;
              const rx = 10 + (Math.random() - 0.5) * 24;
              const rz = -10 + (Math.random() - 0.5) * 24;
              victim.dead = false;
              victim.hp = victim.maxHp;
              victim.sh = 50;
              victim.x = rx;
              victim.y = 2.8;
              victim.z = rz;
              victim.vx = 0;
              victim.vy = 0;
              victim.vz = 0;
              io.to(`match:${matchId}`).emit('match:respawned', {
                playerId: victim.id,
                x: rx,
                y: 2.8,
                z: rz,
                hp: victim.hp,
                sh: 50,
                baseIdx: 0,
              });
            }, 1500);
            match.respawnTimers?.add(respawnTimer);
          }
        }
      },
    );

    // Shared map mutations (chests, loot, trees, builds)
    socket.on('map:openChest', (data: { chestIdx?: number }, ack?: (res: unknown) => void) => {
      const matchId = socketToMatch.get(socket.id);
      const match = matchId ? matches.get(matchId) : null;
      const idx = clampNum(data?.chestIdx, 0, 5000, -1);
      if (!match || idx < 0) return;
      if (match.openedChests.has(idx)) {
        if (typeof ack === 'function') ack({ ok: false });
        return;
      }
      match.openedChests.add(idx);
      socket.to(`match:${matchId}`).emit('map:chestOpened', { chestIdx: idx, by: socket.id });
      if (typeof ack === 'function') ack({ ok: true });
    });

    socket.on('map:dropLoot', (data: Partial<LootEntry>) => {
      const matchId = socketToMatch.get(socket.id);
      const match = matchId ? matches.get(matchId) : null;
      if (!match) return;
      const id = typeof data.id === 'string' && data.id.length <= 64 ? data.id : `l_${crypto.randomUUID().slice(0, 8)}`;
      if (match.groundLoot.has(id)) return;
      const entry: LootEntry = {
        id,
        x: clampNum(data.x, -700, 700, 0),
        y: clampNum(data.y, -20, 400, 0),
        z: clampNum(data.z, -700, 700, 0),
        t: clampNum(data.t, 0, 30, 0),
        a: clampNum(data.a, 1, 200, 1),
        r: clampNum(data.r, 0, 5, 0),
      };
      match.groundLoot.set(id, entry);
      io.to(`match:${matchId}`).emit('map:lootAdded', entry);
    });

    socket.on('map:pickupLoot', (data: { lootId?: string }, ack?: (res: unknown) => void) => {
      const matchId = socketToMatch.get(socket.id);
      const match = matchId ? matches.get(matchId) : null;
      const lootId = typeof data?.lootId === 'string' ? data.lootId : '';
      if (!match || !lootId) {
        if (typeof ack === 'function') ack({ ok: false });
        return;
      }
      if (lootId.startsWith('init_')) {
        if (match.pickedInitialLoot.has(lootId)) {
          if (typeof ack === 'function') ack({ ok: false });
          return;
        }
        match.pickedInitialLoot.add(lootId);
        io.to(`match:${matchId}`).emit('map:lootPicked', { lootId, by: socket.id });
        if (typeof ack === 'function') ack({ ok: true });
        return;
      }
      const item = match.groundLoot.get(lootId);
      if (!item) {
        if (typeof ack === 'function') ack({ ok: false });
        return;
      }
      match.groundLoot.delete(lootId);
      io.to(`match:${matchId}`).emit('map:lootPicked', { lootId, by: socket.id });
      if (typeof ack === 'function') ack({ ok: true, item });
    });

    socket.on('map:destroyTree', (data: { treeIdx?: number }) => {
      const matchId = socketToMatch.get(socket.id);
      const match = matchId ? matches.get(matchId) : null;
      const idx = clampNum(data?.treeIdx, 0, 5000, -1);
      if (!match || idx < 0 || match.destroyedTrees.has(idx)) return;
      match.destroyedTrees.add(idx);
      io.to(`match:${matchId}`).emit('map:treeDestroyed', { treeIdx: idx });
    });

    socket.on('map:build', (data: { id?: string; type?: number; mat?: number; editMask?: number; x?: number; y?: number; z?: number; ry?: number }) => {
      const matchId = socketToMatch.get(socket.id);
      const match = matchId ? matches.get(matchId) : null;
      if (!match) return;
      const id = typeof data?.id === 'string' && data.id.length <= 64 ? data.id : `b_${crypto.randomUUID().slice(0, 8)}`;
      if (match.builds.has(id)) return;
      const mat = clampNum(data?.mat, 0, 2, 0);
      const maxHp = mat === 2 ? 500 : mat === 1 ? 300 : 150;
      const piece: BuildPiece = {
        id,
        ownerId: socket.id,
        type: clampNum(data?.type, 0, 3, 0),
        mat,
        editMask: clampNum(data?.editMask, 0, 511, 511),
        x: clampNum(data?.x, -700, 700, 0),
        y: clampNum(data?.y, -20, 400, 0),
        z: clampNum(data?.z, -700, 700, 0),
        ry: clampNum(data?.ry, -10, 10, 0),
        hp: maxHp,
        maxHp,
      };
      match.builds.set(id, piece);
      io.to(`match:${matchId}`).emit('map:built', piece);
    });

    socket.on('map:editBuild', (data: { id?: string; editMask?: number }) => {
      const matchId = socketToMatch.get(socket.id);
      const match = matchId ? matches.get(matchId) : null;
      const id = typeof data?.id === 'string' ? data.id : '';
      const piece = match?.builds.get(id);
      if (!match || !piece) return;
      piece.editMask = clampNum(data?.editMask, 1, 511, 511);
      io.to(`match:${matchId}`).emit('map:buildEdited', { id, editMask: piece.editMask });
    });

    socket.on('map:repairBuild', (data: { id?: string }) => {
      const matchId = socketToMatch.get(socket.id);
      const match = matchId ? matches.get(matchId) : null;
      const id = typeof data?.id === 'string' ? data.id : '';
      const piece = match?.builds.get(id);
      if (!match || !piece) return;
      piece.hp = piece.maxHp;
      io.to(`match:${matchId}`).emit('map:buildRepaired', { id, hp: piece.hp });
    });

    socket.on('map:damageBuild', (data: { id?: string; dmg?: number }) => {
      const matchId = socketToMatch.get(socket.id);
      const match = matchId ? matches.get(matchId) : null;
      const id = typeof data?.id === 'string' ? data.id : '';
      const piece = match?.builds.get(id);
      if (!match || !piece) return;
      piece.hp -= clampNum(data?.dmg, 1, 200, 25);
      if (piece.hp <= 0) {
        match.builds.delete(id);
        io.to(`match:${matchId}`).emit('map:buildDestroyed', { id });
      }
    });

    socket.on('match:ping', (data: { x?: number; y?: number; z?: number; kind?: string; label?: string }) => {
      const matchId = socketToMatch.get(socket.id);
      const match = matchId ? matches.get(matchId) : null;
      const mp = match?.players.get(socket.id);
      if (!match || !mp) return;
      const kind = data?.kind === 'enemy' ? 'enemy' : 'loc';
      const label = typeof data?.label === 'string' ? data.label.slice(0, 32) : kind === 'enemy' ? 'Enemigo' : 'Ubicación';
      io.to(`match:${matchId}`).emit('match:pinged', {
        id: `ping_${socket.id}`,
        senderId: socket.id,
        senderName: mp.name,
        teamId: mp.teamId,
        x: clampNum(data?.x, -700, 700, mp.x),
        y: clampNum(data?.y, -20, 400, mp.y),
        z: clampNum(data?.z, -700, 700, mp.z),
        kind,
        label,
      });
    });

    // Host-relayed bot state sync for mixed human+bot matches
    socket.on('match:bots', (botsPayload: unknown) => {
      const matchId = socketToMatch.get(socket.id);
      const match = matchId ? matches.get(matchId) : null;
      if (!match || match.hostId !== socket.id || !Array.isArray(botsPayload)) return;
      socket.to(`match:${matchId}`).emit('match:botsSync', botsPayload.slice(0, 64));
    });

    socket.on('match:botHit', (data: { botIdx: number; dmg: number; hs?: boolean; weaponName?: string; px?: number; py?: number; pz?: number }) => {
      const matchId = socketToMatch.get(socket.id);
      const match = matchId ? matches.get(matchId) : null;
      if (!match) return;
      io.to(`match:${matchId}`).emit('match:botDamaged', {
        attackerId: socket.id,
        botIdx: clampNum(data.botIdx, 0, 100, -1),
        dmg: clampNum(data.dmg, 1, 300, 0),
        hs: Boolean(data.hs),
        weaponName: typeof data.weaponName === 'string' ? data.weaponName.slice(0, 32) : 'Arma',
        px: clampNum(data.px, -700, 700, 0),
        py: clampNum(data.py, -20, 400, 0),
        pz: clampNum(data.pz, -700, 700, 0),
      });
    });

    // Arena Tríada kill / siphon tracking (human killing bot or bot killing bot/human)
    socket.on(
      'match:triadKillReport',
      (data: { killerId?: string; killerName?: string; killerBotIdx?: number; victimName?: string; weaponName?: string }) => {
        const matchId = socketToMatch.get(socket.id);
        const match = matchId ? matches.get(matchId) : null;
        if (!match || match.mode !== 'triad' || match.ended) return;

        if (typeof data.killerId === 'string' && match.players.has(data.killerId)) {
          const killer = match.players.get(data.killerId)!;
          killer.kills += 1;
          killer.hp = killer.maxHp;
          killer.sh = 100;
          if (killer.kills >= 20) finishTriadMatch(io, match, killer.id, 'kills');
        } else if (typeof data.killerBotIdx === 'number' && match.hostId === socket.id && match.triadBotKills) {
          const bIdx = clampNum(data.killerBotIdx, 0, 5, -1);
          if (bIdx >= 0 && bIdx < match.triadBotKills.length) {
            match.triadBotKills[bIdx] += 1;
            if (match.triadBotNames && typeof data.killerName === 'string') {
              match.triadBotNames[bIdx] = cleanName(data.killerName);
            }
            if (match.triadBotKills[bIdx] >= 20) {
              finishTriadMatch(io, match, `bot_${bIdx}`, 'kills');
            }
          }
        }
      },
    );

    // Sync state on reconnect or initial join
    socket.on('match:syncRequest', () => {
      const matchId = socketToMatch.get(socket.id);
      const match = matchId ? matches.get(matchId) : null;
      if (!match) return;
      const elapsed = (Date.now() - match.startedAt) / 1000;
      const stormRadius = computeStormRadius(match, elapsed);
      socket.emit('match:fullSync', {
        matchId: match.id,
        hostId: match.hostId,
        startedAt: match.startedAt,
        elapsed,
        stormRadius,
        triadCountdown: match.mode === 'triad' ? Math.max(0, 5 - elapsed) : 0,
        triadRemaining: match.mode === 'triad' ? Math.max(0, 480 - elapsed) : 0,
        openedChests: Array.from(match.openedChests),
        groundLoot: Array.from(match.groundLoot.values()),
        pickedInitialLoot: Array.from(match.pickedInitialLoot),
        destroyedTrees: Array.from(match.destroyedTrees),
        builds: Array.from(match.builds.values()),
        players: Array.from(match.players.values()),
      });
    });

    socket.on('disconnect', () => {
      const uSet = onlineUsers.get(uid);
      if (uSet) {
        uSet.delete(socket.id);
        if (uSet.size === 0) onlineUsers.delete(uid);
      }
      removeFromQueues(socket.id);
      leaveParty(socket, io);
      leaveMatch(socket, io);
    });
  });

  // 20 Hz world state & authoritative storm / triad timer broadcast
  setInterval(() => {
    const now = Date.now();
    for (const [matchId, match] of matches.entries()) {
      if (match.players.size === 0) continue;
      const elapsed = (now - match.startedAt) / 1000;
      const st = computeStormDetails(match, elapsed);
      if (isTriad && !match.ended && elapsed >= 480) {
        finishTriadMatch(io, match, null, 'time');
      }
      io.to(`match:${matchId}`).emit('match:state', {
        t: elapsed,
        stormRadius: st.r,
        stormCx: st.cx,
        stormCz: st.cz,
        nextR: st.nextR,
        nextCx: st.nextCx,
        nextCz: st.nextCz,
        stormPhase: st.phase,
        stormDps: st.dps,
        stormMoving: st.isMoving,
        triadCountdown: isTriad ? Math.max(0, 5 - elapsed) : 0,
        triadRemaining: isTriad ? Math.max(0, 480 - elapsed) : 0,
        players: Array.from(match.players.values()),
      });
    }
  }, 50);

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Mini Royale server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Mini Royale server:', err);
  process.exit(1);
});
