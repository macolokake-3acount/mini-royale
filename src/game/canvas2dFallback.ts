export interface Canvas2DLobbyState {
  width: number;
  height: number;
  pr: number;
  now: number;
  tab: string;
  lockCat: string;
  skyTop: string;
  skyMid: string;
  skyHoriz: string;
  skin: { n: string; s: number; p: number; k: number; h?: string };
  emoteId: number;
  emoteT: number;
  partyAvatars: Array<{
    sideX: number;
    skin: { n: string; s: number; p: number; k: number; h?: string };
    emote: number;
    emoteT: number;
  }>;
}

export interface Canvas2DMatchState {
  width: number;
  height: number;
  pr: number;
  now: number;
  T: number;
  mapR: number;
  mapBg: HTMLCanvasElement | null;
  player: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    bus: boolean | number;
    down: boolean | number;
    spec: boolean | number;
    cr: number;
    fl: number;
    gliding: boolean;
    hp: number;
    skinColor: number;
  };
  aiming: boolean;
  buildMode: boolean;
  buildPreview: { type: number; x: number; z: number; ry: number; canAfford: boolean } | null;
  stormR: number;
  flashAlpha: number;
  tintAlpha: number;
  trees: Array<[number, number, number]>;
  rocks: Array<{ x: number; z: number; hx: number; hz: number }>;
  builds: Array<{ t: string; x: number; z: number; dx: number; dz: number; mat?: number; openDoor?: boolean }>;
  chests: Array<{ x: number; z: number; open: number; reward?: { resolved?: boolean } }>;
  loot: Array<{ x: number; z: number; taken: number; t: number; rarity?: number }>;
  vehicles: Array<{ x: number; z: number; yaw: number; k: string; dead?: number }>;
  bots: Array<{ x: number; z: number; yaw: number; dead: number; air: number; team: number; boss?: number; fl?: number }>;
  minis: Array<{ x: number; z: number; dead: number; snow?: number }>;
  snowman: { x: number; z: number; dead: number } | null;
  remotes: Array<{ x: number; z: number; yaw: number; dead: boolean; bus: boolean; ally: boolean }>;
  drops: Array<{ x: number; z: number; taken: number; kind: string }>;
  hammer: { x: number; z: number; taken: number } | null;
  pings: Array<{ x: number; z: number; kind: 'loc' | 'enemy' }>;
  tracers: Array<{ ax: number; az: number; bx: number; bz: number; ttl: number; col: string }>;
  bus: { x: number; z: number; dx: number; dz: number; done: number };
}

function hexCss(n: number): string {
  return '#' + (n >>> 0).toString(16).padStart(6, '0').slice(-6);
}

export function detectWebGLSupport(): boolean {
  try {
    if (typeof window === 'undefined' || typeof document === 'undefined') return false;
    if (!('WebGLRenderingContext' in window)) return false;
    const c = document.createElement('canvas');
    const gl =
      (c.getContext('webgl2', { failIfMajorPerformanceCaveat: false }) as WebGLRenderingContext | null) ||
      (c.getContext('webgl', { failIfMajorPerformanceCaveat: false }) as WebGLRenderingContext | null) ||
      (c.getContext('experimental-webgl') as WebGLRenderingContext | null);
    if (!gl) return false;
    const ver = gl.getParameter(gl.VERSION);
    try {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    } catch {
      // ignore
    }
    return Boolean(ver);
  } catch {
    return false;
  }
}

export function create2DThumb(key: string, colorHex = 0x8fc8ff, label = ''): string {
  try {
    const c = document.createElement('canvas');
    c.width = 220;
    c.height = 280;
    const ctx = c.getContext('2d');
    if (!ctx) return '';

    const col = hexCss(colorHex);
    ctx.clearRect(0, 0, 220, 280);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (key.startsWith('b')) {
      ctx.fillStyle = col;
      ctx.strokeStyle = '#17304f';
      ctx.lineWidth = 6;
      const idx = key.slice(1);
      ctx.beginPath();
      if (idx === '0') {
        ctx.roundRect ? ctx.roundRect(44, 64, 132, 152, 10) : ctx.rect(44, 64, 132, 152);
      } else if (idx === '1') {
        ctx.moveTo(35, 155);
        ctx.lineTo(110, 105);
        ctx.lineTo(185, 155);
        ctx.lineTo(110, 205);
        ctx.closePath();
      } else if (idx === '2') {
        ctx.moveTo(42, 200);
        ctx.lineTo(178, 84);
        ctx.lineTo(178, 200);
        ctx.closePath();
      } else {
        ctx.moveTo(110, 68);
        ctx.lineTo(185, 190);
        ctx.lineTo(35, 190);
        ctx.closePath();
      }
      ctx.fill();
      ctx.stroke();
    } else if (key.startsWith('s') || key.startsWith('e')) {
      const cx = 110;
      const cy = 140;
      ctx.fillStyle = col;
      ctx.fillRect(72, 118, 76, 86);
      ctx.fillStyle = '#f2c9a0';
      ctx.fillRect(82, 56, 56, 56);
      ctx.fillStyle = '#1d243b';
      ctx.fillRect(92, 76, 10, 10);
      ctx.fillRect(118, 76, 10, 10);
      ctx.fillStyle = '#253050';
      ctx.fillRect(74, 204, 30, 44);
      ctx.fillRect(116, 204, 30, 44);
      if (key.startsWith('e')) {
        ctx.font = 'bold 34px system-ui, sans-serif';
        ctx.fillStyle = '#ffe066';
        ctx.fillText('♪', cx + 48, cy - 82);
      }
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.beginPath();
      ctx.arc(110, 136, 72, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = col;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 6;
      ctx.fillRect(46, 118, 128, 36);
      ctx.strokeRect(46, 118, 128, 36);
      ctx.fillRect(68, 150, 26, 46);
      ctx.strokeRect(68, 150, 26, 46);
    }

    if (label) {
      ctx.font = '900 22px system-ui, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(label.slice(0, 14), 110, 256);
    }
    return c.toDataURL();
  } catch {
    return '';
  }
}

export class Canvas2DFallback {
  readonly domElement: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private width = 1280;
  private height = 720;
  private pr = 1;
  private lastCam = { x: 0, z: 0, yaw: 0, scale: 9 };

  constructor() {
    this.domElement = document.createElement('canvas');
    this.domElement.id = 'mrCanvas2D';
    this.domElement.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:block;z-index:0;';
    const ctx = this.domElement.getContext('2d');
    if (!ctx) {
      throw new Error('Tu navegador tampoco permite inicializar Canvas 2D.');
    }
    this.ctx = ctx;
  }

  resize(width: number, height: number, pr: number) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.pr = Math.max(0.75, pr || 1);
    this.domElement.width = Math.max(1, Math.round(this.width * this.pr));
    this.domElement.height = Math.max(1, Math.round(this.height * this.pr));
  }

  projectToScreen(wx: number, wy: number, wz: number): { x: number; y: number; visible: boolean } {
    const { x: cx, z: cz, yaw, scale } = this.lastCam;
    const dx = wx - cx;
    const dz = wz - cz;
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    const rx = dx * cos - dz * sin;
    const rz = dx * sin + dz * cos;
    const sx = this.width * 0.5 + rx * scale;
    const sy = this.height * 0.54 + rz * scale - wy * 1.4;
    const visible = sx >= -80 && sx <= this.width + 80 && sy >= -80 && sy <= this.height + 80;
    return { x: sx, y: sy, visible };
  }

  private drawLobbyCharacter(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    sc: number,
    skin: { s: number; p: number; k: number; h?: string },
    emoteId: number,
    emoteT: number,
    showGlider: boolean
  ) {
    ctx.save();
    const hop = emoteId >= 0 ? Math.abs(Math.sin(emoteT * 6.5)) * 12 * sc : 0;
    const wave = emoteId >= 0 ? Math.sin(emoteT * 9.0) * 18 * sc : 0;
    ctx.translate(cx, cy - hop);

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.beginPath();
    ctx.ellipse(0, 86 * sc + hop, 38 * sc, 11 * sc, 0, 0, Math.PI * 2);
    ctx.fill();

    // Glider preview in locker
    if (showGlider) {
      ctx.fillStyle = hexCss(skin.p);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, -110 * sc, 82 * sc, 28 * sc, 0, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Legs
    ctx.fillStyle = hexCss(skin.p);
    ctx.fillRect(-20 * sc, 34 * sc, 16 * sc, 46 * sc);
    ctx.fillRect(4 * sc, 34 * sc, 16 * sc, 46 * sc);

    // Torso
    ctx.fillStyle = hexCss(skin.s);
    ctx.fillRect(-25 * sc, -24 * sc, 50 * sc, 60 * sc);
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    ctx.lineWidth = 2;
    ctx.strokeRect(-25 * sc, -24 * sc, 50 * sc, 60 * sc);

    // Arms
    ctx.fillStyle = hexCss(skin.s);
    ctx.fillRect(-40 * sc, -20 * sc - wave * 0.5, 13 * sc, 46 * sc);
    ctx.fillRect(27 * sc, -20 * sc + wave * 0.5, 13 * sc, 46 * sc);

    // Head
    ctx.fillStyle = hexCss(skin.k);
    ctx.fillRect(-20 * sc, -66 * sc, 40 * sc, 38 * sc);
    ctx.strokeRect(-20 * sc, -66 * sc, 40 * sc, 38 * sc);

    // Eyes
    ctx.fillStyle = '#141728';
    ctx.fillRect(-10 * sc, -52 * sc, 6 * sc, 7 * sc);
    ctx.fillRect(4 * sc, -52 * sc, 6 * sc, 7 * sc);

    // Crown / Hat / Accessory hint
    if (skin.h === 'crown') {
      ctx.fillStyle = '#ffd23f';
      ctx.fillRect(-16 * sc, -78 * sc, 32 * sc, 12 * sc);
    } else if (skin.h === 'cap' || skin.h === 'helmet') {
      ctx.fillStyle = hexCss(skin.p);
      ctx.fillRect(-22 * sc, -76 * sc, 44 * sc, 14 * sc);
    }

    ctx.restore();
  }

  renderLobby(st: Canvas2DLobbyState) {
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(this.pr, 0, 0, this.pr, 0, 0);

    const w = this.width;
    const h = this.height;
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, st.skyTop);
    g.addColorStop(0.58, st.skyMid);
    g.addColorStop(1, st.skyHoriz);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Stylized distant hills
    ctx.fillStyle = 'rgba(20,38,76,0.36)';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.72);
    for (let x = 0; x <= w; x += 60) {
      ctx.lineTo(x, h * 0.67 + Math.sin(x * 0.008 + 1.2) * 28);
    }
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    // Lobby ground & pedestal
    const centerX = st.tab === 'lock' ? w * 0.68 : w * 0.5;
    const baseY = h * 0.66;
    ctx.fillStyle = '#294085';
    ctx.beginPath();
    ctx.ellipse(centerX, baseY + 62, Math.min(w * 0.34, 240), 42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#6fe8ff';
    ctx.lineWidth = 3;
    ctx.stroke();

    if (st.tab === 'play') {
      for (const av of st.partyAvatars) {
        this.drawLobbyCharacter(
          ctx,
          centerX + av.sideX * 92,
          baseY - 12,
          Math.min(w, h) / 760,
          av.skin,
          av.emote,
          Math.max(0, (Date.now() - av.emoteT) / 1000),
          false
        );
      }
    }

    const sc = Math.max(0.75, Math.min(1.25, Math.min(w, h) / 680));
    this.drawLobbyCharacter(
      ctx,
      centerX,
      baseY - 10,
      sc,
      st.skin,
      st.emoteId,
      st.emoteT,
      st.tab === 'lock' && st.lockCat === 'glider'
    );

    ctx.restore();
  }

  renderMatch(st: Canvas2DMatchState) {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const { player } = st;
    const scale = player.bus ? 4.2 : st.aiming ? 12.5 : 8.8;
    this.lastCam = { x: player.x, z: player.z, yaw: player.yaw, scale };

    ctx.save();
    ctx.setTransform(this.pr, 0, 0, this.pr, 0, 0);

    // Ocean backdrop
    ctx.fillStyle = '#184b73';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(w * 0.5, h * 0.54);
    ctx.rotate(player.yaw);
    ctx.scale(scale, scale);
    ctx.translate(-player.x, -player.z);

    // Cached island map
    if (st.mapBg) {
      const worldHalf = st.mapR * 1.08;
      ctx.drawImage(st.mapBg, -worldHalf, -worldHalf, worldHalf * 2, worldHalf * 2);
    } else {
      ctx.fillStyle = '#4e9141';
      ctx.beginPath();
      ctx.arc(0, 0, st.mapR, 0, Math.PI * 2);
      ctx.fill();
    }

    // Rocks
    ctx.fillStyle = '#7e7d78';
    for (const r of st.rocks) {
      if (Math.abs(r.x - player.x) > 120 || Math.abs(r.z - player.z) > 120) continue;
      ctx.beginPath();
      ctx.ellipse(r.x, r.z, r.hx * 1.15, r.hz * 1.15, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player-built structures
    const matCols = ['#c99658', '#8d949e', '#6f87a0'];
    for (const b of st.builds) {
      ctx.save();
      ctx.translate(b.x, b.z);
      ctx.fillStyle = matCols[b.mat || 0] || matCols[0];
      ctx.strokeStyle = b.openDoor ? '#7ef0ff' : '#1f1f1f';
      ctx.lineWidth = 0.25;
      if (b.t === 'w') {
        const hw = b.dx ? 0.25 : 2;
        const hz = b.dx ? 2 : 0.25;
        ctx.fillRect(-hw, -hz, hw * 2, hz * 2);
        ctx.strokeRect(-hw, -hz, hw * 2, hz * 2);
      } else {
        ctx.fillRect(-2, -2, 4, 4);
        ctx.strokeRect(-2, -2, 4, 4);
      }
      ctx.restore();
    }

    // Build preview ghost
    if (st.buildMode && st.buildPreview && !player.bus) {
      const bp = st.buildPreview;
      ctx.save();
      ctx.translate(bp.x, bp.z);
      ctx.rotate(-bp.ry);
      ctx.fillStyle = bp.canAfford ? 'rgba(111,232,255,0.38)' : 'rgba(255,90,90,0.38)';
      ctx.strokeStyle = bp.canAfford ? '#6fe8ff' : '#ff5a5a';
      ctx.lineWidth = 0.25;
      if (bp.type === 0) {
        ctx.fillRect(-2, -0.35, 4, 0.7);
        ctx.strokeRect(-2, -0.35, 4, 0.7);
      } else {
        ctx.fillRect(-2, -2, 4, 4);
        ctx.strokeRect(-2, -2, 4, 4);
      }
      ctx.restore();
    }

    // Trees
    for (const t of st.trees) {
      if (t[2] <= 0) continue;
      if (Math.abs(t[0] - player.x) > 120 || Math.abs(t[1] - player.z) > 120) continue;
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath();
      ctx.arc(t[0] + 0.5, t[1] + 0.5, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2d7a2d';
      ctx.beginPath();
      ctx.arc(t[0], t[1], 2.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#53ad3b';
      ctx.beginPath();
      ctx.arc(t[0] - 0.35, t[1] - 0.35, 1.25, 0, Math.PI * 2);
      ctx.fill();
    }

    // Chests
    for (const c of st.chests) {
      if (Math.abs(c.x - player.x) > 110 || Math.abs(c.z - player.z) > 110) continue;
      if (c.open && c.reward?.resolved) continue;
      ctx.fillStyle = c.open ? '#6de8ff' : '#ffd23f';
      ctx.strokeStyle = '#3b2400';
      ctx.lineWidth = 0.22;
      ctx.fillRect(c.x - 0.7, c.z - 0.5, 1.4, 1.0);
      ctx.strokeRect(c.x - 0.7, c.z - 0.5, 1.4, 1.0);
    }

    // Ground loot
    const rarCols = ['#aeb4bf', '#42d65b', '#45a7ff', '#bd65ff', '#ff9d32', '#55e8e8', '#ffe34a'];
    for (const l of st.loot) {
      if (l.taken) continue;
      if (Math.abs(l.x - player.x) > 95 || Math.abs(l.z - player.z) > 95) continue;
      ctx.fillStyle = l.t < 5 ? rarCols[l.rarity || 0] : l.t === 5 ? '#f5f5f5' : '#40d8ff';
      ctx.beginPath();
      ctx.arc(l.x, l.z, 0.55, 0, Math.PI * 2);
      ctx.fill();
    }

    // Hammer & Supply drops
    if (st.hammer && !st.hammer.taken) {
      ctx.fillStyle = '#6fe8ff';
      ctx.beginPath();
      ctx.arc(st.hammer.x, st.hammer.z, 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const d of st.drops) {
      if (d.taken) continue;
      ctx.fillStyle = d.kind === 's' ? '#3fe0ff' : '#ffd23f';
      ctx.fillRect(d.x - 0.9, d.z - 0.9, 1.8, 1.8);
    }

    // Vehicles
    for (const v of st.vehicles) {
      if (v.dead) continue;
      if (Math.abs(v.x - player.x) > 130 || Math.abs(v.z - player.z) > 130) continue;
      ctx.save();
      ctx.translate(v.x, v.z);
      ctx.rotate(-v.yaw);
      ctx.fillStyle =
        v.k === 'sport'
          ? '#d62828'
          : v.k === 'hyper'
          ? '#f2b705'
          : v.k === 'hover'
          ? '#4b86c4'
          : '#555b66';
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 0.22;
      ctx.fillRect(-1.0, -1.9, 2.0, 3.8);
      ctx.strokeRect(-1.0, -1.9, 2.0, 3.8);
      ctx.restore();
    }

    // Bots, minis, snowman
    for (const b of st.bots) {
      if (b.dead || b.air) continue;
      if (Math.abs(b.x - player.x) > 125 || Math.abs(b.z - player.z) > 125) continue;
      ctx.fillStyle = b.boss ? '#ff3b30' : !b.team ? '#58d68d' : '#ff6b6b';
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 0.22;
      ctx.beginPath();
      ctx.arc(b.x, b.z, b.boss ? 1.5 : 0.72, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    for (const m of st.minis) {
      if (m.dead) continue;
      ctx.fillStyle = m.snow ? '#ffffff' : '#c77d3b';
      ctx.beginPath();
      ctx.arc(m.x, m.z, 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
    if (st.snowman && !st.snowman.dead) {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#ff2a2a';
      ctx.lineWidth = 0.35;
      ctx.beginPath();
      ctx.arc(st.snowman.x, st.snowman.z, 2.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Remote human players
    for (const rp of st.remotes) {
      if (rp.dead || rp.bus) continue;
      ctx.fillStyle = rp.ally ? '#5cff8a' : '#ff4757';
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 0.24;
      ctx.beginPath();
      ctx.arc(rp.x, rp.z, 0.78, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Pings
    for (const p of st.pings) {
      ctx.strokeStyle = p.kind === 'enemy' ? '#ff4d4d' : '#5ce6ff';
      ctx.lineWidth = 0.3;
      ctx.beginPath();
      ctx.arc(p.x, p.z, 1.4, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Tracers
    for (const tr of st.tracers) {
      if (tr.ttl <= 0) continue;
      ctx.strokeStyle = tr.col;
      ctx.lineWidth = 0.22;
      ctx.beginPath();
      ctx.moveTo(tr.ax, tr.az);
      ctx.lineTo(tr.bx, tr.bz);
      ctx.stroke();
    }

    // Battle Bus
    if (!st.bus.done) {
      ctx.save();
      ctx.translate(st.bus.x, st.bus.z);
      ctx.rotate(Math.atan2(st.bus.dx, st.bus.dz));
      ctx.fillStyle = '#2fc4ee';
      ctx.strokeStyle = '#112244';
      ctx.lineWidth = 0.4;
      ctx.fillRect(-3.2, -5.5, 6.4, 11);
      ctx.strokeRect(-3.2, -5.5, 6.4, 11);
      ctx.restore();
    }

    // Player character & aim cone
    if (!player.spec) {
      ctx.save();
      ctx.translate(player.x, player.z);
      ctx.rotate(-player.yaw);

      // Sight cone
      const sightGrad = ctx.createLinearGradient(0, 0, 0, -28);
      sightGrad.addColorStop(0, 'rgba(255,255,255,0.22)');
      sightGrad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sightGrad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-10, -28);
      ctx.lineTo(10, -28);
      ctx.closePath();
      ctx.fill();

      // Glider canopy if gliding
      if (player.gliding) {
        ctx.fillStyle = 'rgba(111,232,255,0.65)';
        ctx.fillRect(-2.1, -0.7, 4.2, 1.4);
      }

      // Player body
      ctx.fillStyle = hexCss(player.skinColor);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 0.28;
      ctx.beginPath();
      ctx.arc(0, 0, player.cr ? 0.72 : 0.88, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Aim / weapon barrel
      ctx.fillStyle = '#111';
      ctx.fillRect(0.28, -1.4, 0.25, 1.1);
      if (player.fl > 0) {
        ctx.fillStyle = '#ffee66';
        ctx.beginPath();
        ctx.arc(0.4, -1.6, 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Storm perimeter
    ctx.strokeStyle = '#c45bff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, st.stormR, 0, Math.PI * 2);
    ctx.stroke();

    // Purple storm overlay outside safe zone
    ctx.fillStyle = 'rgba(110, 20, 190, 0.34)';
    ctx.beginPath();
    ctx.rect(-1200, -1200, 2400, 2400);
    ctx.arc(0, 0, st.stormR, 0, Math.PI * 2, true);
    ctx.fill('evenodd');

    ctx.restore();

    // Subtle Canvas 2D indicator watermark
    ctx.fillStyle = 'rgba(8,14,32,0.72)';
    ctx.fillRect(w - 132, h - 28, 122, 20);
    ctx.fillStyle = '#a7d8ff';
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('MODO CANVAS 2D', w - 71, h - 14);

    ctx.restore();
  }

  dispose() {
    this.domElement.remove();
  }
}
