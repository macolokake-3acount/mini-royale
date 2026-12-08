import { io, type Socket } from 'socket.io-client';

export interface NetPartyMember {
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

export interface NetPartyState {
  code: string;
  hostSocketId: string;
  isPrivate: boolean;
  members: NetPartyMember[];
}

export interface NetMatchPlayer {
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
  baseIdx?: number;
}

export interface NetMatchStartPayload {
  matchId: string;
  mode: string;
  hostId: string;
  seed: number;
  botCount: number;
  isPrivate: boolean;
  privateCode?: string;
  cityStorm?: boolean;
  startedAt: number;
  players: NetMatchPlayer[];
}

export interface NetBuildPiece {
  id: string;
  ownerId: string;
  type: number;
  mat?: number;
  editMask?: number;
  x: number;
  y: number;
  z: number;
  ry: number;
  hp: number;
  maxHp: number;
}

export interface NetLootEntry {
  id: string;
  x: number;
  y: number;
  z: number;
  t: number;
  a: number;
  r: number;
}

export class NetClient {
  socket: Socket;
  socketId = '';
  uid = '';
  verified = false;
  connected = false;
  party: NetPartyState | null = null;
  matchId: string | null = null;
  hostId = '';

  constructor(authInfo: { token?: string; name?: string; mrId?: string }) {
    this.socket = io({
      transports: ['websocket', 'polling'],
      autoConnect: true,
      reconnection: true,
      auth: authInfo,
    });

    this.socket.on('connect', () => {
      this.connected = true;
      this.socketId = this.socket.id || '';
      if (this.matchId) {
        this.socket.emit('match:syncRequest');
      }
    });

    this.socket.on('disconnect', () => {
      this.connected = false;
    });

    this.socket.on('net:hello', (data: { socketId: string; uid: string; verified: boolean; party: NetPartyState }) => {
      this.socketId = data.socketId;
      this.uid = data.uid;
      this.verified = data.verified;
      this.party = data.party;
    });

    this.socket.on('party:state', (p: NetPartyState) => {
      this.party = p;
    });
  }

  refreshIdentity(info: { token?: string; name?: string; mrId?: string; skin?: number }) {
    this.socket.emit('auth:refresh', info);
  }

  createPrivateRoom(info: Partial<NetPartyMember>): Promise<{ ok: boolean; party?: NetPartyState; error?: string }> {
    return new Promise((resolve) => {
      this.socket.emit('party:createPrivate', info, (res: { ok: boolean; party?: NetPartyState; error?: string }) => {
        if (res?.party) this.party = res.party;
        resolve(res || { ok: false, error: 'Sin respuesta del servidor' });
      });
    });
  }

  joinParty(code: string, member: Partial<NetPartyMember>): Promise<{ ok: boolean; party?: NetPartyState; error?: string }> {
    return new Promise((resolve) => {
      this.socket.emit('party:join', { code, member }, (res: { ok: boolean; party?: NetPartyState; error?: string }) => {
        if (res?.party) this.party = res.party;
        resolve(res || { ok: false, error: 'Sin respuesta del servidor' });
      });
    });
  }

  leaveParty() {
    this.socket.emit('party:leave');
  }

  updatePartyMember(patch: Partial<NetPartyMember>) {
    this.socket.emit('party:update', patch);
  }

  inviteOnlineUser(toUid: string, fromName: string, fromMrId: string, roomCode: string) {
    this.socket.emit('party:inviteOnline', { toUid, fromName, fromMrId, roomCode });
  }

  queueMatch(mode: string, targetTotal: number, privateMatch = false, storm = true, botCount?: number, soloWithFriends = false) {
    this.socket.emit('match:queue', { mode, targetTotal, privateMatch, storm, botCount, soloWithFriends });
  }

  cancelQueue() {
    this.socket.emit('match:cancelQueue');
  }

  leaveMatch() {
    this.matchId = null;
    this.socket.emit('match:leave');
  }

  sendPlayerState(st: Record<string, unknown>) {
    if (!this.matchId) return;
    this.socket.emit('player:state', st);
  }

  sendShot(ox: number, oy: number, oz: number, tx: number, ty: number, tz: number, wi: number) {
    if (!this.matchId) return;
    this.socket.emit('player:shot', { ox, oy, oz, tx, ty, tz, wi });
  }

  sendHit(targetId: string, dmg: number, hs: boolean, weaponName: string, px: number, py: number, pz: number) {
    if (!this.matchId) return;
    this.socket.emit('player:hit', { targetId, dmg, hs, weaponName, px, py, pz });
  }

  openChest(chestIdx: number): Promise<{ ok: boolean }> {
    if (!this.matchId) return Promise.resolve({ ok: true });
    return new Promise((resolve) => {
      this.socket.emit('map:openChest', { chestIdx }, (res: { ok: boolean }) => resolve(res || { ok: false }));
    });
  }

  dropLoot(entry: NetLootEntry) {
    if (!this.matchId) return;
    this.socket.emit('map:dropLoot', entry);
  }

  pickupLoot(lootId: string): Promise<{ ok: boolean; item?: NetLootEntry }> {
    if (!this.matchId) return Promise.resolve({ ok: true });
    return new Promise((resolve) => {
      this.socket.emit('map:pickupLoot', { lootId }, (res: { ok: boolean; item?: NetLootEntry }) =>
        resolve(res || { ok: false }),
      );
    });
  }

  destroyTree(treeIdx: number) {
    if (!this.matchId) return;
    this.socket.emit('map:destroyTree', { treeIdx });
  }

  placeBuild(piece: { id: string; type: number; mat?: number; editMask?: number; x: number; y: number; z: number; ry: number }) {
    if (!this.matchId) return;
    this.socket.emit('map:build', piece);
  }

  editBuild(id: string, editMask: number) {
    if (!this.matchId) return;
    this.socket.emit('map:editBuild', { id, editMask });
  }

  repairBuild(id: string) {
    if (!this.matchId) return;
    this.socket.emit('map:repairBuild', { id });
  }

  damageBuild(id: string, dmg: number) {
    if (!this.matchId) return;
    this.socket.emit('map:damageBuild', { id, dmg });
  }

  sendPing(x: number, y: number, z: number, kind: 'enemy' | 'loc', label: string) {
    if (!this.matchId) return;
    this.socket.emit('match:ping', { x, y, z, kind, label });
  }

  sendBotSync(botsPayload: unknown[]) {
    if (!this.matchId || this.hostId !== this.socketId) return;
    this.socket.emit('match:bots', botsPayload);
  }

  sendBotHit(botIdx: number, dmg: number, hs: boolean, weaponName: string, px: number, py: number, pz: number) {
    if (!this.matchId) return;
    this.socket.emit('match:botHit', { botIdx, dmg, hs, weaponName, px, py, pz });
  }

  reportTriadKill(payload: { killerId?: string; killerName?: string; killerBotIdx?: number; victimName?: string; weaponName?: string }) {
    if (!this.matchId) return;
    this.socket.emit('match:triadKillReport', payload);
  }

  dispose() {
    this.socket.disconnect();
  }
}
