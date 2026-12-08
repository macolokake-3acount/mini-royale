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
  mode?: string;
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
  mode3D?: boolean;
  fov?: number;
  skyTop?: string;
  skyMid?: string;
  skyHoriz?: string;
  mapR: number;
  mapBg: HTMLCanvasElement | null;
  heightAt?: (x: number, z: number) => number;
  buildings?: Array<{ x: number; z: number; hx: number; hz: number; top: number; mid?: number }>;
  cities?: Array<[number, number, number, string]>;
  snowZone?: { ok: number; x?: number; z?: number };
  player: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch?: number;
    fp?: boolean;
    bus: boolean | number;
    down: boolean | number;
    spec: boolean | number;
    cr: number;
    fl: number;
    gliding: boolean;
    hp: number;
    skinColor: number;
    pantsColor?: number;
    ph?: number;
    tool?: number;
    kick?: number;
    eb?: number;
    driveKind?: string | null;
  };
  aiming: boolean;
  buildMode: boolean;
  buildPreview: { type: number; x: number; y?: number; z: number; ry: number; canAfford: boolean } | null;
  stormR: number;
  flashAlpha: number;
  tintAlpha: number;
  trees: Array<[number, number, number]>;
  rocks: Array<{ x: number; z: number; hx: number; hz: number }>;
  builds: Array<{ t: string; x: number; y?: number; z: number; dx: number; dz: number; mat?: number; openDoor?: boolean }>;
  chests: Array<{ x: number; y?: number; z: number; open: number; reward?: { resolved?: boolean } }>;
  loot: Array<{ x: number; y?: number; z: number; taken: number; t: number; rarity?: number }>;
  vehicles: Array<{ x: number; y?: number; z: number; yaw: number; k: string; dead?: number }>;
  bots: Array<{
    x: number;
    y?: number;
    z: number;
    yaw: number;
    dead: number;
    air: number;
    team: number;
    boss?: number;
    fl?: number;
    hp?: number;
    sk?: number;
  }>;
  minis: Array<{ x: number; y?: number; z: number; dead: number; snow?: number }>;
  snowman: { x: number; y?: number; z: number; dead: number } | null;
  remotes: Array<{
    x: number;
    y?: number;
    z: number;
    yaw: number;
    dead: boolean;
    bus: boolean;
    ally: boolean;
    gl?: boolean;
    cr?: number;
    fl?: number;
    skinColor?: number;
  }>;
  drops: Array<{ x: number; y?: number; z: number; taken: number; kind: string }>;
  hammer: { x: number; y?: number; z: number; taken: number } | null;
  pings: Array<{ x: number; y?: number; z: number; kind: 'loc' | 'enemy' }>;
  tracers: Array<{ ax: number; ay?: number; az: number; bx: number; by?: number; bz: number; ttl: number; col: string }>;
  bus: { x: number; y?: number; z: number; dx: number; dz: number; done: number };
  triad?: Canvas2DTriadState;
  city?: { active: boolean; cx: number; cz: number; limit: number; stormOn: boolean };
}

export interface Canvas2DTriadState {
  active: boolean;
  bases: Array<{ cx: number; cz: number; fx: number; fz: number; rx: number; rz: number; color: number }>;
  covers: Array<{ x: number; y: number; z: number; hx: number; hy: number; hz: number; col: number }>;
  ramps: Array<{ x: number; y: number; z: number; dx: number; dz: number; len: number; w: number; h: number; col: number }>;
  pads: Array<{ x: number; y: number; z: number }>;
  countdown: number;
}

function hexCss(n: number): string {
  return '#' + (n >>> 0).toString(16).padStart(6, '0').slice(-6);
}

const _shadeCache = new Map<string, string>();
function shadeHex(n: number, mul: number, fogR = 194, fogG = 227, fogB = 251, fogAmt = 0): string {
  const mQ = Math.round(mul * 32);
  const fQ = fogAmt > 0.005 ? Math.round(fogAmt * 24) : 0;
  const key = fQ === 0 ? `${n & 0xffffff}_${mQ}_0` : `${n & 0xffffff}_${mQ}_${fQ}_${fogR}_${fogG}_${fogB}`;
  const cached = _shadeCache.get(key);
  if (cached) return cached;
  if (_shadeCache.size > 1400) _shadeCache.clear();
  const mulVal = mQ / 32;
  const fogVal = fQ / 24;
  let r = Math.min(255, Math.max(0, ((n >> 16) & 255) * mulVal));
  let g = Math.min(255, Math.max(0, ((n >> 8) & 255) * mulVal));
  let b = Math.min(255, Math.max(0, (n & 255) * mulVal));
  if (fogVal > 0) {
    const inv = 1 - fogVal;
    r = r * inv + fogR * fogVal;
    g = g * inv + fogG * fogVal;
    b = b * inv + fogB * fogVal;
  }
  const res = `rgb(${r | 0},${g | 0},${b | 0})`;
  _shadeCache.set(key, res);
  return res;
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

interface DrawItem3D {
  depth: number;
  kind: number; // 0=building, 1=tree, 2=rock, 3=build, 4=chest, 5=loot, 6=veh, 7=bot, 8=mini, 9=snowman, 10=remote, 11=drop, 12=hammer, 13=ping, 14=player, 15=bus, 16=buildPreview
  idx: number;
}

interface TerrainQuad {
  depth: number;
  ax: number; ay: number; az: number;
  bx: number; by: number; bz: number;
  cx: number; cy: number; cz: number;
  dx: number; dy: number; dz: number;
  col: string;
}

const ZN = 0.4;
const RAR_COLS = ['#aeb4bf', '#42d65b', '#45a7ff', '#bd65ff', '#ff9d32', '#55e8e8', '#ffe34a'];
const MAT_COLS = [0xc99658, 0x8d949e, 0x6f87a0];

export class Canvas2DFallback {
  readonly domElement: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private width = 1280;
  private height = 720;
  private pr = 1;
  private is3D = true;
  private lastCam = { x: 0, z: 0, yaw: 0, scale: 9 };
  private cam3 = {
    x: 0,
    y: 4,
    z: 6,
    rx: 1,
    ry: 0,
    rz: 0,
    ux: 0,
    uy: 1,
    uz: 0,
    fx: 0,
    fy: 0,
    fz: -1,
    focal: 600,
  };

  // Pre-allocated scratch buffers to keep GC zero during 3D loop
  private _inX = new Float64Array(12);
  private _inY = new Float64Array(12);
  private _inZ = new Float64Array(12);
  private _outX = new Float64Array(12);
  private _outY = new Float64Array(12);
  private _outZ = new Float64Array(12);
  private _projX = new Float64Array(12);
  private _projY = new Float64Array(12);
  private _tGridX = new Float32Array(225);
  private _tGridY = new Float32Array(225);
  private _tGridZ = new Float32Array(225);
  private _tGridH = new Float32Array(225);
  private _tQuadsPool: TerrainQuad[] = Array.from({ length: 225 }, () => ({
    depth: 0,
    ax: 0, ay: 0, az: 0,
    bx: 0, by: 0, bz: 0,
    cx: 0, cy: 0, cz: 0,
    dx: 0, dy: 0, dz: 0,
    col: '#000',
  }));
  private _tQuads: TerrainQuad[] = [];
  private _items: DrawItem3D[] = [];
  private _skyGrad: CanvasGradient | null = null;
  private _skyKey = '';
  private _seaGrad: CanvasGradient | null = null;
  private _seaKey = '';
  private _fogR = 194;
  private _fogG = 227;
  private _fogB = 251;
  private _fogFar = 112;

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
    if (this.is3D) {
      const c = this.cam3;
      const dx = wx - c.x;
      const dy = wy - c.y;
      const dz = wz - c.z;
      const cz = dx * c.fx + dy * c.fy + dz * c.fz;
      if (cz <= 0.35) return { x: -9999, y: -9999, visible: false };
      const cx = dx * c.rx + dy * c.ry + dz * c.rz;
      const cy = dx * c.ux + dy * c.uy + dz * c.uz;
      const sx = this.width * 0.5 + (cx / cz) * c.focal;
      const sy = this.height * 0.5 - (cy / cz) * c.focal;
      const visible = sx >= -120 && sx <= this.width + 120 && sy >= -120 && sy <= this.height + 120;
      return { x: sx, y: sy, visible };
    }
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

  private toCam(wx: number, wy: number, wz: number): [number, number, number] {
    const c = this.cam3;
    const dx = wx - c.x;
    const dy = wy - c.y;
    const dz = wz - c.z;
    return [
      dx * c.rx + dy * c.ry + dz * c.rz,
      dx * c.ux + dy * c.uy + dz * c.uz,
      dx * c.fx + dy * c.fy + dz * c.fz,
    ];
  }

  private drawCamPoly(n: number, fill: string, stroke?: string, lineWidth = 1) {
    let allBehind = true;
    let allFront = true;
    for (let i = 0; i < n; i++) {
      if (this._inZ[i] >= ZN) allBehind = false;
      else allFront = false;
    }
    if (allBehind) return;

    let count = n;
    if (!allFront) {
      let outN = 0;
      for (let i = 0; i < n; i++) {
        const p = (i + n - 1) % n;
        const ax = this._inX[p];
        const ay = this._inY[p];
        const az = this._inZ[p];
        const bx = this._inX[i];
        const by = this._inY[i];
        const bz = this._inZ[i];
        const inA = az >= ZN;
        const inB = bz >= ZN;
        if (inA !== inB) {
          const t = (ZN - az) / (bz - az || 1e-6);
          this._outX[outN] = ax + (bx - ax) * t;
          this._outY[outN] = ay + (by - ay) * t;
          this._outZ[outN] = ZN;
          outN++;
        }
        if (inB) {
          this._outX[outN] = bx;
          this._outY[outN] = by;
          this._outZ[outN] = bz;
          outN++;
        }
      }
      if (outN < 3) return;
      for (let i = 0; i < outN; i++) {
        this._inX[i] = this._outX[i];
        this._inY[i] = this._outY[i];
        this._inZ[i] = this._outZ[i];
      }
      count = outN;
    }

    const hw = this.width * 0.5;
    const hh = this.height * 0.5;
    const f = this.cam3.focal;
    const ctx = this.ctx;
    let minX = 1e9;
    let maxX = -1e9;
    let minY = 1e9;
    let maxY = -1e9;

    for (let i = 0; i < count; i++) {
      const z = this._inZ[i];
      const sx = hw + (this._inX[i] / z) * f;
      const sy = hh - (this._inY[i] / z) * f;
      this._projX[i] = sx;
      this._projY[i] = sy;
      if (sx < minX) minX = sx;
      if (sx > maxX) maxX = sx;
      if (sy < minY) minY = sy;
      if (sy > maxY) maxY = sy;
    }
    if (maxX < -30 || minX > this.width + 30 || maxY < -30 || minY > this.height + 30) return;

    ctx.beginPath();
    ctx.moveTo(this._projX[0], this._projY[0]);
    for (let i = 1; i < count; i++) {
      ctx.lineTo(this._projX[i], this._projY[i]);
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    }
  }

  private drawQuadW(
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    dx: number, dy: number, dz: number,
    fill: string,
    stroke?: string,
    lw = 1
  ) {
    const p0 = this.toCam(ax, ay, az);
    const p1 = this.toCam(bx, by, bz);
    const p2 = this.toCam(cx, cy, cz);
    const p3 = this.toCam(dx, dy, dz);
    this._inX[0] = p0[0]; this._inY[0] = p0[1]; this._inZ[0] = p0[2];
    this._inX[1] = p1[0]; this._inY[1] = p1[1]; this._inZ[1] = p1[2];
    this._inX[2] = p2[0]; this._inY[2] = p2[1]; this._inZ[2] = p2[2];
    this._inX[3] = p3[0]; this._inY[3] = p3[1]; this._inZ[3] = p3[2];
    this.drawCamPoly(4, fill, stroke, lw);
  }

  private drawTriW(
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    fill: string,
    stroke?: string
  ) {
    const p0 = this.toCam(ax, ay, az);
    const p1 = this.toCam(bx, by, bz);
    const p2 = this.toCam(cx, cy, cz);
    this._inX[0] = p0[0]; this._inY[0] = p0[1]; this._inZ[0] = p0[2];
    this._inX[1] = p1[0]; this._inY[1] = p1[1]; this._inZ[1] = p1[2];
    this._inX[2] = p2[0]; this._inY[2] = p2[1]; this._inZ[2] = p2[2];
    this.drawCamPoly(3, fill, stroke, 1);
  }

  private drawLineW(
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    stroke: string,
    lw: number
  ) {
    const p0 = this.toCam(ax, ay, az);
    const p1 = this.toCam(bx, by, bz);
    let x0 = p0[0], y0 = p0[1], z0 = p0[2];
    let x1 = p1[0], y1 = p1[1], z1 = p1[2];
    if (z0 < ZN && z1 < ZN) return;
    if (z0 < ZN) {
      const t = (ZN - z0) / (z1 - z0 || 1e-6);
      x0 += (x1 - x0) * t;
      y0 += (y1 - y0) * t;
      z0 = ZN;
    } else if (z1 < ZN) {
      const t = (ZN - z1) / (z0 - z1 || 1e-6);
      x1 += (x0 - x1) * t;
      y1 += (y0 - y1) * t;
      z1 = ZN;
    }
    const hw = this.width * 0.5;
    const hh = this.height * 0.5;
    const f = this.cam3.focal;
    this.ctx.strokeStyle = stroke;
    this.ctx.lineWidth = lw;
    this.ctx.beginPath();
    this.ctx.moveTo(hw + (x0 / z0) * f, hh - (y0 / z0) * f);
    this.ctx.lineTo(hw + (x1 / z1) * f, hh - (y1 / z1) * f);
    this.ctx.stroke();
  }

  private drawBox3D(
    x: number,
    y: number,
    z: number,
    hx: number,
    hy: number,
    hz: number,
    yaw: number,
    colHex: number,
    stroke?: string,
    alpha = 1
  ) {
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const rx = cy * hx;
    const rz = -sy * hx;
    const fx = sy * hz;
    const fz = cy * hz;
    const y0 = y - hy;
    const y1 = y + hy;

    const dxCam = this.cam3.x - x;
    const dyCam = this.cam3.y - y;
    const dzCam = this.cam3.z - z;
    const camDist = Math.hypot(dxCam, dyCam, dzCam);
    const fogAmt = Math.max(0, Math.min(0.65, (camDist - 42) / Math.max(20, this._fogFar - 42)));

    if (alpha < 1) {
      this.ctx.save();
      this.ctx.globalAlpha = alpha;
    }

    // Sides facing camera
    const sideDotR = dxCam * cy + dzCam * -sy;
    if (sideDotR > hx) {
      this.drawQuadW(
        x + rx - fx, y0, z + rz - fz,
        x + rx + fx, y0, z + rz + fz,
        x + rx + fx, y1, z + rz + fz,
        x + rx - fx, y1, z + rz - fz,
        shadeHex(colHex, 0.78, this._fogR, this._fogG, this._fogB, fogAmt),
        stroke
      );
    } else if (sideDotR < -hx) {
      this.drawQuadW(
        x - rx + fx, y0, z - rz + fz,
        x - rx - fx, y0, z - rz - fz,
        x - rx - fx, y1, z - rz - fz,
        x - rx + fx, y1, z - rz + fz,
        shadeHex(colHex, 0.7, this._fogR, this._fogG, this._fogB, fogAmt),
        stroke
      );
    }

    const sideDotF = dxCam * sy + dzCam * cy;
    if (sideDotF > hz) {
      this.drawQuadW(
        x - rx + fx, y0, z - rz + fz,
        x + rx + fx, y0, z + rz + fz,
        x + rx + fx, y1, z + rz + fz,
        x - rx + fx, y1, z - rz + fz,
        shadeHex(colHex, 0.92, this._fogR, this._fogG, this._fogB, fogAmt),
        stroke
      );
    } else if (sideDotF < -hz) {
      this.drawQuadW(
        x + rx - fx, y0, z + rz - fz,
        x - rx - fx, y0, z - rz - fz,
        x - rx - fx, y1, z - rz - fz,
        x + rx - fx, y1, z + rz - fz,
        shadeHex(colHex, 0.85, this._fogR, this._fogG, this._fogB, fogAmt),
        stroke
      );
    }

    // Top or bottom face
    if (dyCam > hy) {
      this.drawQuadW(
        x - rx - fx, y1, z - rz - fz,
        x + rx - fx, y1, z + rz - fz,
        x + rx + fx, y1, z + rz + fz,
        x - rx + fx, y1, z - rz + fz,
        shadeHex(colHex, 1.07, this._fogR, this._fogG, this._fogB, fogAmt),
        stroke
      );
    } else if (dyCam < -hy) {
      this.drawQuadW(
        x - rx - fx, y0, z - rz - fz,
        x + rx - fx, y0, z + rz - fz,
        x + rx + fx, y0, z + rz + fz,
        x - rx + fx, y0, z - rz + fz,
        shadeHex(colHex, 0.55, this._fogR, this._fogG, this._fogB, fogAmt),
        stroke
      );
    }

    if (alpha < 1) {
      this.ctx.restore();
    }
  }

  private drawGroundShadow(wx: number, wy: number, wz: number, radW: number) {
    const p = this.toCam(wx, wy + 0.04, wz);
    if (p[2] < 0.6 || p[2] > 60) return;
    const sx = this.width * 0.5 + (p[0] / p[2]) * this.cam3.focal;
    const sy = this.height * 0.5 - (p[1] / p[2]) * this.cam3.focal;
    const r = (radW / p[2]) * this.cam3.focal;
    if (r < 2 || sx < -r || sx > this.width + r || sy < -r || sy > this.height + r) return;
    this.ctx.fillStyle = 'rgba(0,0,0,0.24)';
    this.ctx.beginPath();
    this.ctx.ellipse(sx, sy, r, r * 0.42, 0, 0, Math.PI * 2);
    this.ctx.fill();
  }

  private drawChar3D(
    x: number,
    y: number,
    z: number,
    yaw: number,
    skinHex: number,
    pantsHex: number,
    cr: number,
    gliding: boolean,
    fl: number,
    walkPhase: number,
    isBoss = false,
    isDown = false
  ) {
    const sc = isBoss ? 1.55 : 1;
    const hScale = cr ? 0.72 : 1;
    const stride = Math.sin(walkPhase) * 0.22;
    const ctx = this.ctx;

    this.drawGroundShadow(x, y, z, 0.65 * sc);

    if (isDown) {
      this.drawBox3D(x, y + 0.35, z, 0.45 * sc, 0.3 * sc, 0.75 * sc, yaw, skinHex, 'rgba(0,0,0,0.35)');
      return;
    }

    // Glider canopy
    if (gliding) {
      this.drawBox3D(x, y + 2.8 * sc, z, 1.85, 0.14, 0.85, yaw, 0x3fe0ff, '#ffffff');
      this.drawBox3D(x, y + 2.86 * sc, z, 0.75, 0.08, 0.9, yaw, 0xffd23f);
      this.drawLineW(x, y + 1.5, z, x - 1.3, y + 2.75, z, 'rgba(255,255,255,0.65)', 1.5);
      this.drawLineW(x, y + 1.5, z, x + 1.3, y + 2.75, z, 'rgba(255,255,255,0.65)', 1.5);
    }

    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const legH = 0.38 * hScale * sc;
    this.drawBox3D(x - cy * 0.16 * sc + sy * stride, y + legH, z + sy * 0.16 * sc + cy * stride, 0.13 * sc, legH, 0.14 * sc, yaw, pantsHex);
    this.drawBox3D(x + cy * 0.16 * sc - sy * stride, y + legH, z - sy * 0.16 * sc - cy * stride, 0.13 * sc, legH, 0.14 * sc, yaw, pantsHex);

    // Torso & Tactical Backpack
    const torsoY = y + (0.76 + 0.36) * hScale * sc;
    this.drawBox3D(x, torsoY, z, 0.32 * sc, 0.38 * hScale * sc, 0.19 * sc, yaw, skinHex, 'rgba(0,0,0,0.28)');
    this.drawBox3D(x + sy * 0.24 * sc, torsoY + 0.04 * sc, z + cy * 0.24 * sc, 0.2 * sc, 0.24 * hScale * sc, 0.1 * sc, yaw, 0x26314c, 'rgba(0,0,0,0.2)');

    // Arms
    this.drawBox3D(x - cy * 0.41 * sc - sy * stride * 0.7, torsoY + 0.02, z + sy * 0.41 * sc - cy * stride * 0.7, 0.09 * sc, 0.31 * hScale * sc, 0.1 * sc, yaw, skinHex);
    this.drawBox3D(x + cy * 0.41 * sc + sy * stride * 0.7, torsoY + 0.02, z - sy * 0.41 * sc + cy * stride * 0.7, 0.09 * sc, 0.31 * hScale * sc, 0.1 * sc, yaw, skinHex);

    // Head + Visor/Eyes
    const headY = y + (1.52 + 0.25) * hScale * sc;
    this.drawBox3D(x, headY, z, 0.24 * sc, 0.24 * sc, 0.24 * sc, yaw, 0xf2c9a0, 'rgba(0,0,0,0.22)');
    this.drawBox3D(x - sy * 0.22 * sc, headY + 0.02 * sc, z - cy * 0.22 * sc, 0.16 * sc, 0.06 * sc, 0.05 * sc, yaw, 0x1a2238);
    if (isBoss) {
      this.drawBox3D(x, headY + 0.32 * sc, z, 0.2 * sc, 0.12 * sc, 0.2 * sc, yaw, 0xffd23f);
    }

    // Weapon silhouette forward
    const gx = x - sy * 0.55 * sc + cy * 0.28 * sc;
    const gy = y + 1.18 * hScale * sc;
    const gz = z - cy * 0.55 * sc - sy * 0.28 * sc;
    this.drawBox3D(gx, gy, gz, 0.075 * sc, 0.085 * sc, 0.36 * sc, yaw, 0x2a2e38, '#0c1018');
    this.drawBox3D(gx - sy * 0.12 * sc, gy - 0.08 * sc, gz - cy * 0.12 * sc, 0.05 * sc, 0.1 * sc, 0.12 * sc, yaw, 0x1a1e26);

    // Muzzle flash
    if (fl > 0) {
      const mx = x - sy * 1.05 * sc + cy * 0.28 * sc;
      const mz = z - cy * 1.05 * sc - sy * 0.28 * sc;
      const p = this.toCam(mx, gy, mz);
      if (p[2] > 0.4) {
        const sx = this.width * 0.5 + (p[0] / p[2]) * this.cam3.focal;
        const syS = this.height * 0.5 - (p[1] / p[2]) * this.cam3.focal;
        const rad = Math.max(5, Math.min(30, (0.48 / p[2]) * this.cam3.focal));
        ctx.fillStyle = 'rgba(255,140,30,0.55)';
        ctx.beginPath();
        ctx.arc(sx, syS, rad * 1.9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff8b8';
        ctx.beginPath();
        ctx.arc(sx, syS, rad, 0, Math.PI * 2);
        ctx.fill();
      }
    }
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

    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.beginPath();
    ctx.ellipse(0, 86 * sc + hop, 38 * sc, 11 * sc, 0, 0, Math.PI * 2);
    ctx.fill();

    if (showGlider) {
      ctx.fillStyle = hexCss(skin.p);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, -110 * sc, 82 * sc, 28 * sc, 0, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.fillStyle = hexCss(skin.p);
    ctx.fillRect(-20 * sc, 34 * sc, 16 * sc, 46 * sc);
    ctx.fillRect(4 * sc, 34 * sc, 16 * sc, 46 * sc);

    ctx.fillStyle = hexCss(skin.s);
    ctx.fillRect(-25 * sc, -24 * sc, 50 * sc, 60 * sc);
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    ctx.lineWidth = 2;
    ctx.strokeRect(-25 * sc, -24 * sc, 50 * sc, 60 * sc);

    ctx.fillStyle = hexCss(skin.s);
    ctx.fillRect(-40 * sc, -20 * sc - wave * 0.5, 13 * sc, 46 * sc);
    ctx.fillRect(27 * sc, -20 * sc + wave * 0.5, 13 * sc, 46 * sc);

    ctx.fillStyle = hexCss(skin.k);
    ctx.fillRect(-20 * sc, -66 * sc, 40 * sc, 38 * sc);
    ctx.strokeRect(-20 * sc, -66 * sc, 40 * sc, 38 * sc);

    ctx.fillStyle = '#141728';
    ctx.fillRect(-10 * sc, -52 * sc, 6 * sc, 7 * sc);
    ctx.fillRect(4 * sc, -52 * sc, 6 * sc, 7 * sc);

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
    const isTriad = st.mode === 'triad';
    const isCity = st.mode === 'city';

    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, isTriad ? '#1d4ed8' : st.skyTop);
    g.addColorStop(0.55, isTriad ? '#38bdf8' : st.skyMid);
    g.addColorStop(1, isTriad ? '#bae6fd' : st.skyHoriz);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    if (isTriad) {
      // Sun
      ctx.fillStyle = 'rgba(255, 245, 180, 0.92)';
      ctx.beginPath();
      ctx.arc(w * 0.78, h * 0.18, Math.min(34, w * 0.045), 0, Math.PI * 2);
      ctx.fill();

      // Overhead green grass circular arena
      const grassG = ctx.createLinearGradient(0, h * 0.36, 0, h);
      grassG.addColorStop(0, '#3ab025');
      grassG.addColorStop(0.5, '#47bf2c');
      grassG.addColorStop(1, '#39a122');
      ctx.fillStyle = grassG;
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.67, w * 0.46, h * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#67e8f9';
      ctx.lineWidth = 3.5;
      ctx.stroke();

      // 3 enclosed house bases around the green grass circle (no jump pads, no middle boxes)
      const drawLobbyHouse = (bx: number, by: number, bw: number, bh: number, col: string, trim: string) => {
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(bx - bw * 0.52, by - bh * 0.25, bw * 1.04, bh * 0.38);
        ctx.fillStyle = col;
        ctx.fillRect(bx - bw * 0.5, by, bw, bh);
        ctx.strokeStyle = trim;
        ctx.lineWidth = 2;
        ctx.strokeRect(bx - bw * 0.5, by, bw, bh);
        // Doorway opening facing center
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(bx - bw * 0.16, by + bh * 0.28, bw * 0.32, bh * 0.72);
      };
      drawLobbyHouse(w * 0.22, h * 0.55, w * 0.095, h * 0.075, '#f59e0b', '#fde047');
      drawLobbyHouse(w * 0.5, h * 0.44, w * 0.09, h * 0.07, '#06b6d4', '#67e8f9');
      drawLobbyHouse(w * 0.78, h * 0.55, w * 0.095, h * 0.075, '#ef4444', '#fca5a5');
    } else if (isCity) {
      // Sun + open green countryside surrounding Ciudad Lula
      ctx.fillStyle = 'rgba(255, 245, 185, 0.9)';
      ctx.beginPath();
      ctx.arc(w * 0.8, h * 0.16, Math.min(30, w * 0.04), 0, Math.PI * 2);
      ctx.fill();

      const fieldG = ctx.createLinearGradient(0, h * 0.44, 0, h);
      fieldG.addColorStop(0, '#4bb938');
      fieldG.addColorStop(0.55, '#3b9c2b');
      fieldG.addColorStop(1, '#2b7a1f');
      ctx.fillStyle = fieldG;
      ctx.fillRect(0, h * 0.48, w, h * 0.52);

      // Paved Ciudad Lula plaza & roads in the center with green meadow borders on both sides
      ctx.fillStyle = '#4f5866';
      ctx.beginPath();
      ctx.moveTo(w * 0.16, h * 0.54);
      ctx.lineTo(w * 0.84, h * 0.54);
      ctx.lineTo(w * 0.96, h);
      ctx.lineTo(w * 0.04, h);
      ctx.closePath();
      ctx.fill();

      // Cyan invisible boundary glow around the city zone
      ctx.strokeStyle = 'rgba(92, 225, 255, 0.65)';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(w * 0.14, h * 0.48, w * 0.72, h * 0.5);

      // Ciudad Lula houses & towers behind pedestal
      const blds = [
        { x: 0.19, bw: 0.075, bh: 0.14, c: '#c87f55', r: '#7a3b28' },
        { x: 0.28, bw: 0.085, bh: 0.21, c: '#5c78a6', r: '#28364f' },
        { x: 0.38, bw: 0.075, bh: 0.16, c: '#b89460', r: '#694a28' },
        { x: 0.54, bw: 0.08, bh: 0.24, c: '#6e5c94', r: '#372a52' },
        { x: 0.64, bw: 0.085, bh: 0.17, c: '#9e6258', r: '#592922' },
        { x: 0.74, bw: 0.075, bh: 0.15, c: '#5b8a78', r: '#254a3c' },
      ];
      for (const b of blds) {
        const bx = w * b.x;
        const bw = w * b.bw;
        const bh = h * b.bh;
        const by = h * 0.56 - bh;
        ctx.fillStyle = b.c;
        ctx.fillRect(bx, by, bw, bh);
        ctx.fillStyle = b.r;
        ctx.fillRect(bx - 3, by - 6, bw + 6, 8);
        ctx.fillStyle = 'rgba(255, 236, 160, 0.58)';
        for (let wy = by + 10; wy < h * 0.54; wy += 15) {
          ctx.fillRect(bx + 7, wy, Math.max(5, bw * 0.22), 7);
          ctx.fillRect(bx + bw * 0.54, wy, Math.max(5, bw * 0.22), 7);
        }
      }
      // Central Ciudad Lula fountain
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.ellipse(w * 0.49, h * 0.58, w * 0.055, h * 0.022, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 3;
      ctx.stroke();
    } else {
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
    }

    const centerX = st.tab === 'lock' ? w * 0.68 : w * 0.5;
    const baseY = h * 0.66;
    ctx.fillStyle = isTriad ? '#203254' : '#294085';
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
    if (st.mode3D !== false) {
      this.is3D = true;
      this.renderMatch3D(st);
    } else {
      this.is3D = false;
      this.renderMatch2D(st);
    }
  }

  private renderMatch3D(st: Canvas2DMatchState) {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const { player } = st;
    const heightAt = st.heightAt || (() => 0);

    const yaw = player.yaw;
    const pitch = player.pitch ?? 0.05;
    const sy = Math.sin(yaw);
    const cy = Math.cos(yaw);
    const sp = Math.sin(pitch);
    const cp = Math.cos(pitch);

    const fx = -sy * cp;
    const fy = sp;
    const fz = -cy * cp;
    const rx = cy;
    const ry = 0;
    const rz = -sy;
    const ux = sy * sp;
    const uy = cp;
    const uz = cy * sp;

    const camDist = player.bus ? 11 : player.fp ? -0.25 : player.driveKind ? (player.driveKind === 'hover' ? 5.8 : 6.4) : st.aiming ? 2.4 : 4.2;
    const hx = player.x + cy * (player.fp ? 0 : 0.9);
    const hy = player.y + (player.fp ? 1.62 : 1.74 - 0.35 * player.cr);
    const hz = player.z - sy * (player.fp ? 0 : 0.9);
    let camX = hx - fx * camDist;
    let camY = hy - fy * camDist;
    let camZ = hz - fz * camDist;
    camY = Math.max(camY, heightAt(camX, camZ) + 0.65);

    const fov = st.fov || (st.aiming ? 46 : 70);
    const focal = (h * 0.5) / Math.tan(((fov * Math.PI) / 180) * 0.5);

    this.cam3 = { x: camX, y: camY, z: camZ, rx, ry, rz, ux, uy, uz, fx, fy, fz, focal };

    const isTriad = Boolean(st.triad?.active);
    const isCity = Boolean(st.city?.active);
    const stormCx = isCity ? st.city!.cx : 0;
    const stormCz = isCity ? st.city!.cz : 0;
    const stormEnabled = !isTriad && st.stormR < 4000 && (!isCity || Boolean(st.city?.stormOn));

    this._fogR = isTriad ? 186 : 194;
    this._fogG = isTriad ? 230 : 227;
    this._fogB = isTriad ? 253 : 251;
    this._fogFar = isTriad ? 145 : 112;

    ctx.save();
    ctx.setTransform(this.pr, 0, 0, this.pr, 0, 0);

    // 1. Sky + horizon + ocean/grass backdrop (cached gradients)
    const horizY = Math.max(-h * 0.6, Math.min(h * 1.6, h * 0.5 + (sp / Math.max(0.25, cp)) * focal));
    const hQ = Math.round(Math.max(40, horizY) / 4) * 4;
    const skyTop = isTriad ? '#1d4ed8' : st.skyTop || '#1650c4';
    const skyMid = isTriad ? '#38bdf8' : st.skyMid || '#3d98ee';
    const skyHoriz = isTriad ? '#bae6fd' : st.skyHoriz || '#c2e3fb';
    const sKey = `${w}_${hQ}_${skyTop}_${skyMid}_${skyHoriz}`;
    if (!this._skyGrad || this._skyKey !== sKey) {
      this._skyKey = sKey;
      const g = ctx.createLinearGradient(0, 0, 0, hQ);
      g.addColorStop(0, skyTop);
      g.addColorStop(0.55, skyMid);
      g.addColorStop(1, skyHoriz);
      this._skyGrad = g;
    }
    ctx.fillStyle = this._skyGrad;
    ctx.fillRect(0, 0, w, h);

    if (horizY < h) {
      const seaY0 = Math.round(Math.max(0, horizY) / 4) * 4;
      const seaKey = `${h}_${seaY0}_${isTriad ? 1 : 0}`;
      if (!this._seaGrad || this._seaKey !== seaKey) {
        this._seaKey = seaKey;
        const sg = ctx.createLinearGradient(0, seaY0, 0, h);
        sg.addColorStop(0, isTriad ? '#318e24' : '#2a7bb3');
        sg.addColorStop(1, isTriad ? '#1f5e16' : '#14446b');
        this._seaGrad = sg;
      }
      ctx.fillStyle = this._seaGrad;
      ctx.fillRect(0, Math.max(0, horizY), w, h - Math.max(0, horizY));
    }

    // Sun disc
    const sunDot = fx * 0.45 + fy * 0.85 + fz * 0.26;
    if (sunDot > 0.1) {
      const sunCx = rx * 0.45 + ry * 0.85 + rz * 0.26;
      const sunCy = ux * 0.45 + uy * 0.85 + uz * 0.26;
      const sx = w * 0.5 + (sunCx / sunDot) * focal;
      const syS = h * 0.5 - (sunCy / sunDot) * focal;
      ctx.fillStyle = 'rgba(255,245,195,0.88)';
      ctx.beginPath();
      ctx.arc(sx, syS, 28, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Local 3D Terrain Grid
    const STEP = isTriad ? 13 : player.bus ? 26 : 16;
    const GRID = 13; // 13x13 vertices => 12x12 = 144 quads max for fast 60 FPS
    const HALF = 6;
    const gx0 = Math.floor(camX / STEP) * STEP;
    const gz0 = Math.floor(camZ / STEP) * STEP;
    const snowX = st.snowZone?.ok ? (st.snowZone.x ?? 1e5) : 1e5;
    const snowZ = st.snowZone?.ok ? (st.snowZone.z ?? 1e5) : 1e5;
    const cities = st.cities || [];

    for (let iz = 0; iz < GRID; iz++) {
      const wz = gz0 + (iz - HALF) * STEP;
      for (let ix = 0; ix < GRID; ix++) {
        const wx = gx0 + (ix - HALF) * STEP;
        const k = iz * GRID + ix;
        const wy = isTriad ? 0 : Math.max(-0.35, heightAt(wx, wz));
        this._tGridX[k] = wx;
        this._tGridY[k] = wy;
        this._tGridZ[k] = wz;
        this._tGridH[k] = wy;
      }
    }

    const quads = this._tQuads;
    quads.length = 0;
    let qIdx = 0;
    for (let iz = 0; iz < GRID - 1; iz++) {
      for (let ix = 0; ix < GRID - 1; ix++) {
        const k0 = iz * GRID + ix;
        const k1 = k0 + 1;
        const k2 = k0 + GRID + 1;
        const k3 = k0 + GRID;
        const ax = this._tGridX[k0], ay = this._tGridY[k0], az = this._tGridZ[k0];
        const bx = this._tGridX[k1], by = this._tGridY[k1], bz = this._tGridZ[k1];
        const cx_ = this._tGridX[k2], cy_ = this._tGridY[k2], cz_ = this._tGridZ[k2];
        const dx_ = this._tGridX[k3], dy_ = this._tGridY[k3], dz_ = this._tGridZ[k3];
        const mx = (ax + cx_) * 0.5;
        const mz = (az + cz_) * 0.5;
        const dCamZ = (mx - camX) * fx + ((ay + cy_) * 0.5 - camY) * fy + (mz - camZ) * fz;
        if (dCamZ < -STEP * 1.4) continue;

        if (isTriad) {
          if (Math.hypot(mx, mz) > 77) continue;
          const check = ((Math.floor(mx / STEP) + Math.floor(mz / STEP)) & 1) === 1;
          const tileHex = check ? 0x48be2d : 0x3eb025;
          const fogAmt = Math.max(0, Math.min(0.22, (dCamZ - 65) / 90));
          const q = this._tQuadsPool[qIdx++];
          q.depth = dCamZ;
          q.ax = ax; q.ay = ay; q.az = az;
          q.bx = bx; q.by = by; q.bz = bz;
          q.cx = cx_; q.cy = cy_; q.cz = cz_;
          q.dx = dx_; q.dy = dy_; q.dz = dz_;
          q.col = shadeHex(tileHex, 1, 186, 230, 253, fogAmt);
          quads.push(q);
          continue;
        }

        if (isCity && (Math.abs(mx - stormCx) > st.city!.limit + 14 || Math.abs(mz - stormCz) > st.city!.limit + 14)) {
          continue;
        }

        const avgH = (this._tGridH[k0] + this._tGridH[k1] + this._tGridH[k2] + this._tGridH[k3]) * 0.25;
        if (avgH <= -0.34 && Math.hypot(mx, mz) > st.mapR + 10) continue;

        let baseHex = 0x5aa83c;
        if (avgH < -0.22) baseHex = 0x2273a6;
        else if (avgH < 1.35) baseHex = 0xe3cf8e;
        else if (!isCity && Math.hypot(mx - snowX, mz - snowZ) < 92) baseHex = 0xeaf4fc;
        else if (cities.some(([cX, cZ, cR]) => Math.abs(mx - cX) <= cR && Math.abs(mz - cZ) <= cR)) baseHex = 0x9aa0aa;
        else if (avgH > 26) baseHex = 0xeaf2f8;
        else if (avgH > 13.5) baseHex = 0x8f8b80;
        else if (((Math.floor(mx / STEP) + Math.floor(mz / STEP)) & 1) === 1) baseHex = 0x529c36;

        const slopeShade = 1 + Math.max(-0.22, Math.min(0.22, (ay - cy_) * 0.036));
        const fogAmt = Math.max(0, Math.min(0.62, (dCamZ - 48) / 68));
        const outStorm = stormEnabled && Math.hypot(mx - stormCx, mz - stormCz) > st.stormR;
        const q = this._tQuadsPool[qIdx++];
        q.depth = dCamZ;
        q.ax = ax; q.ay = ay; q.az = az;
        q.bx = bx; q.by = by; q.bz = bz;
        q.cx = cx_; q.cy = cy_; q.cz = cz_;
        q.dx = dx_; q.dy = dy_; q.dz = dz_;
        q.col = shadeHex(outStorm ? 0x6b3fa0 : baseHex, slopeShade, this._fogR, this._fogG, this._fogB, fogAmt);
        quads.push(q);
      }
    }
    quads.sort((a, b) => b.depth - a.depth);
    for (let i = 0; i < quads.length; i++) {
      const q = quads[i];
      this.drawQuadW(q.ax, q.ay, q.az, q.bx, q.by, q.bz, q.cx, q.cy, q.cz, q.dx, q.dy, q.dz, q.col);
    }

    if (isCity && st.city) {
      const lim = st.city.limit;
      const nearX = Math.min(Math.abs(camX - (stormCx - lim)), Math.abs(camX - (stormCx + lim)));
      const nearZ = Math.min(Math.abs(camZ - (stormCz - lim)), Math.abs(camZ - (stormCz + lim)));
      if (Math.min(nearX, nearZ) < 42) {
        const y0 = 0, y1 = 14;
        const x0 = stormCx - lim, x1 = stormCx + lim, z0 = stormCz - lim, z1 = stormCz + lim;
        this.drawQuadW(x0, y0, z0, x1, y0, z0, x1, y1, z0, x0, y1, z0, 'rgba(56,189,248,0.12)', 'rgba(125,211,252,0.35)', 1);
        this.drawQuadW(x1, y0, z0, x1, y0, z1, x1, y1, z1, x1, y1, z0, 'rgba(56,189,248,0.12)', 'rgba(125,211,252,0.35)', 1);
        this.drawQuadW(x1, y0, z1, x0, y0, z1, x0, y1, z1, x1, y1, z1, 'rgba(56,189,248,0.12)', 'rgba(125,211,252,0.35)', 1);
        this.drawQuadW(x0, y0, z1, x0, y0, z0, x0, y1, z0, x0, y1, z1, 'rgba(56,189,248,0.12)', 'rgba(125,211,252,0.35)', 1);
      }
    }

    // 3. Collect all 3D world objects & sort back-to-front
    const items = this._items;
    items.length = 0;
    const maxDist = player.bus ? 210 : 105;

    const addObj = (kind: number, idx: number, ox: number, oy: number, oz: number, radius = 4) => {
      if (isCity && (Math.abs(ox - stormCx) > st.city!.limit + 12 || Math.abs(oz - stormCz) > st.city!.limit + 12)) return;
      const dx = ox - camX;
      const dy = oy - camY;
      const dz = oz - camZ;
      const cz = dx * fx + dy * fy + dz * fz;
      if (cz < -radius || cz > maxDist) return;
      const cx = dx * rx + dy * ry + dz * rz;
      if (Math.abs(cx) > Math.max(8, cz) * (w / Math.max(1, h)) * 0.85 + radius * 2.2) return;
      items.push({ depth: cz, kind, idx });
    };

    const buildings = isTriad ? [] : (st.buildings || []);
    for (let i = 0; i < buildings.length; i++) {
      const b = buildings[i];
      addObj(0, i, b.x, (b.top + heightAt(b.x, b.z)) * 0.5, b.z, Math.max(b.hx, b.hz) + 4);
    }
    if (!isTriad) {
      for (let i = 0; i < st.trees.length; i++) {
        const t = st.trees[i];
        if (t[2] <= 0) continue;
        addObj(1, i, t[0], heightAt(t[0], t[1]) + 2, t[1], 3);
      }
      for (let i = 0; i < st.rocks.length; i++) {
        const r = st.rocks[i];
        addObj(2, i, r.x, heightAt(r.x, r.z) + 1, r.z, Math.max(r.hx, r.hz) + 2);
      }
      for (let i = 0; i < st.chests.length; i++) {
        const c = st.chests[i];
        if (c.open && c.reward?.resolved) continue;
        addObj(4, i, c.x, c.y ?? heightAt(c.x, c.z), c.z, 2);
      }
      for (let i = 0; i < st.loot.length; i++) {
        const l = st.loot[i];
        if (l.taken) continue;
        addObj(5, i, l.x, l.y ?? heightAt(l.x, l.z), l.z, 2);
      }
      for (let i = 0; i < st.vehicles.length; i++) {
        const v = st.vehicles[i];
        if (v.dead) continue;
        addObj(6, i, v.x, v.y ?? heightAt(v.x, v.z), v.z, 4);
      }
      if (!isCity) {
        for (let i = 0; i < st.minis.length; i++) {
          const m = st.minis[i];
          if (m.dead) continue;
          addObj(8, i, m.x, m.y ?? heightAt(m.x, m.z), m.z, 1.5);
        }
        if (st.snowman && !st.snowman.dead) {
          addObj(9, 0, st.snowman.x, st.snowman.y ?? heightAt(st.snowman.x, st.snowman.z), st.snowman.z, 4);
        }
        for (let i = 0; i < st.drops.length; i++) {
          const d = st.drops[i];
          if (d.taken) continue;
          addObj(11, i, d.x, d.y ?? heightAt(d.x, d.z), d.z, 4);
        }
        if (st.hammer && !st.hammer.taken) {
          addObj(12, 0, st.hammer.x, st.hammer.y ?? heightAt(st.hammer.x, st.hammer.z), st.hammer.z, 3);
        }
        if (!st.bus.done) {
          addObj(15, 0, st.bus.x, st.bus.y ?? 135, st.bus.z, 12);
        }
      }
    } else if (st.triad) {
      for (let i = 0; i < st.triad.bases.length; i++) {
        const b = st.triad.bases[i];
        addObj(20, i, b.cx, 2.3, b.cz, 12);
      }
    }

    for (let i = 0; i < st.builds.length; i++) {
      const b = st.builds[i];
      addObj(3, i, b.x, b.y ?? heightAt(b.x, b.z), b.z, 4);
    }
    for (let i = 0; i < st.bots.length; i++) {
      const b = st.bots[i];
      if (b.dead || b.air === 2) continue;
      addObj(7, i, b.x, b.y ?? heightAt(b.x, b.z), b.z, 2);
    }
    for (let i = 0; i < st.remotes.length; i++) {
      const rp = st.remotes[i];
      if (rp.dead || rp.bus) continue;
      addObj(10, i, rp.x, rp.y ?? heightAt(rp.x, rp.z), rp.z, 2);
    }
    for (let i = 0; i < st.pings.length; i++) {
      const p = st.pings[i];
      addObj(13, i, p.x, p.y ?? heightAt(p.x, p.z), p.z, 3);
    }
    if (!player.fp && !player.bus && !player.spec && !player.driveKind) {
      addObj(14, 0, player.x, player.y + 1, player.z, 2);
    }
    if (st.buildMode && st.buildPreview && !player.bus) {
      const bp = st.buildPreview;
      addObj(16, 0, bp.x, bp.y ?? heightAt(bp.x, bp.z), bp.z, 4);
    }

    items.sort((a, b) => b.depth - a.depth);

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      switch (it.kind) {
        case 0: {
          const b = buildings[it.idx];
          const base = Math.max(0, heightAt(b.x, b.z));
          const ht = Math.max(4, b.top - base);
          const inside =
            Math.abs(camX - b.x) < b.hx + 0.5 &&
            Math.abs(camZ - b.z) < b.hz + 0.5 &&
            camY < b.top + 0.5;
          const wallCol = b.mid ? 0x6a7285 : 0xd4ae8c;
          this.drawBox3D(b.x, base + ht * 0.5, b.z, b.hx, ht * 0.5, b.hz, 0, wallCol, 'rgba(0,0,0,0.2)', inside ? 0.25 : 1);
          if (!b.mid && !inside) {
            const rTop = b.top + 2.4;
            const x0 = b.x - b.hx * 1.09, x1 = b.x + b.hx * 1.09;
            const z0 = b.z - b.hz * 1.09, z1 = b.z + b.hz * 1.09;
            this.drawTriW(x0, b.top, z0, x1, b.top, z0, b.x, rTop, b.z, '#9c4334', 'rgba(0,0,0,0.22)');
            this.drawTriW(x1, b.top, z0, x1, b.top, z1, b.x, rTop, b.z, '#b55442', 'rgba(0,0,0,0.22)');
            this.drawTriW(x1, b.top, z1, x0, b.top, z1, b.x, rTop, b.z, '#c75e4a', 'rgba(0,0,0,0.22)');
            this.drawTriW(x0, b.top, z1, x0, b.top, z0, b.x, rTop, b.z, '#8a392c', 'rgba(0,0,0,0.22)');
            this.drawBox3D(b.x + b.hx * 0.4, b.top + 1.4, b.z - b.hz * 0.2, 0.35, 0.9, 0.35, 0, 0x6b3a34);
          }
          break;
        }
        case 1: {
          const t = st.trees[it.idx];
          const ty = heightAt(t[0], t[1]);
          if (it.depth < 28) this.drawGroundShadow(t[0], ty, t[1], 1.65);
          this.drawBox3D(t[0], ty + 1.45, t[1], 0.35, 1.45, 0.35, 0, 0x6b4423);
          this.drawBox3D(t[0], ty + 3.7, t[1], 1.8, 1.3, 1.8, 0.2, 0x2a8631, it.depth < 34 ? 'rgba(0,0,0,0.16)' : undefined);
          this.drawBox3D(t[0], ty + 5.15, t[1], 1.2, 0.95, 1.2, 0.5, 0x4db543);
          break;
        }
        case 2: {
          const r = st.rocks[it.idx];
          const ry_ = heightAt(r.x, r.z);
          this.drawBox3D(r.x, ry_ + r.hx * 0.45, r.z, r.hx, r.hx * 0.5, r.hz, 0.35, 0x7e7d78, 'rgba(0,0,0,0.22)');
          break;
        }
        case 3: {
          const b = st.builds[it.idx];
          const by = b.y ?? heightAt(b.x, b.z);
          const col = MAT_COLS[b.mat || 0] || MAT_COLS[0];
          const alpha = b.openDoor ? 0.5 : 1;
          if (b.t === 'w') {
            this.drawBox3D(b.x, by + 1.5, b.z, b.dx ? 0.2 : 2, 1.5, b.dx ? 2 : 0.2, 0, col, '#231d16', alpha);
          } else if (b.t === 'r') {
            const ry_ = Math.atan2(b.dx, b.dz);
            this.drawQuadW(
              b.x - 2, by, b.z - 2,
              b.x + 2, by, b.z - 2,
              b.x + 2, by + 3, b.z + 2,
              b.x - 2, by + 3, b.z + 2,
              shadeHex(col, 0.95 + 0.05 * Math.cos(ry_)),
              '#231d16'
            );
          } else if (b.t === 'c') {
            this.drawTriW(b.x - 2, by, b.z - 2, b.x + 2, by, b.z - 2, b.x, by + 2.2, b.z, shadeHex(col, 0.95), '#231d16');
            this.drawTriW(b.x + 2, by, b.z - 2, b.x + 2, by, b.z + 2, b.x, by + 2.2, b.z, shadeHex(col, 0.85), '#231d16');
            this.drawTriW(b.x + 2, by, b.z + 2, b.x - 2, by, b.z + 2, b.x, by + 2.2, b.z, shadeHex(col, 1.0), '#231d16');
            this.drawTriW(b.x - 2, by, b.z + 2, b.x - 2, by, b.z - 2, b.x, by + 2.2, b.z, shadeHex(col, 0.78), '#231d16');
          } else {
            this.drawBox3D(b.x, by + 0.15, b.z, 2, 0.16, 2, 0, col, '#231d16');
          }
          break;
        }
        case 4: {
          const c = st.chests[it.idx];
          const cy_ = c.y ?? heightAt(c.x, c.z);
          if (it.depth < 26) this.drawGroundShadow(c.x, cy_, c.z, 0.85);
          this.drawBox3D(c.x, cy_ + 0.45, c.z, 0.7, 0.45, 0.5, 0, c.open ? 0x6de8ff : 0xffc830, '#4a2b00');
          if (!c.open) {
            this.drawLineW(c.x, cy_ + 0.9, c.z, c.x, cy_ + 7.5, c.z, 'rgba(255,220,75,0.45)', 3);
          }
          break;
        }
        case 5: {
          const l = st.loot[it.idx];
          const gy = l.y ?? heightAt(l.x, l.z);
          const ly = gy + 0.75 + Math.sin(st.T * 3 + l.x) * 0.14;
          if (it.depth < 24) this.drawGroundShadow(l.x, gy, l.z, 0.55);
          const colHex = l.t < 5 ? parseInt((RAR_COLS[l.rarity || 0] || '#aeb4bf').slice(1), 16) : l.t === 5 ? 0xf5f5f5 : 0x40d8ff;
          this.drawBox3D(l.x, ly, l.z, 0.42, 0.24, 0.24, st.T * 1.5, colHex, '#111');
          this.drawLineW(l.x, ly - 0.6, l.z, l.x, ly + 4.5, l.z, hexCss(colHex) + '55', 2);
          break;
        }
        case 6: {
          const v = st.vehicles[it.idx];
          const vy = v.y ?? heightAt(v.x, v.z);
          const vCol = v.k === 'sport' ? 0xd62828 : v.k === 'hyper' ? 0xf2b705 : v.k === 'hover' ? 0x4b86c4 : 0x555b66;
          if (it.depth < 28) this.drawGroundShadow(v.x, vy, v.z, 2.0);
          const cy = Math.cos(v.yaw), sy = Math.sin(v.yaw);
          for (const sx of [-1.02, 1.02]) {
            for (const sz of [-1.25, 1.25]) {
              this.drawBox3D(v.x + cy * sx + sy * sz, vy + 0.34, v.z - sy * sx + cy * sz, 0.16, 0.34, 0.34, v.yaw, 0x161922);
            }
          }
          this.drawBox3D(v.x, vy + 0.85, v.z, 1.05, 0.45, 1.92, v.yaw, vCol, '#111');
          this.drawBox3D(v.x, vy + 1.48, v.z - sy * 0.1, 0.86, 0.36, 1.0, v.yaw, 0x89cff0, '#111');
          this.drawBox3D(v.x + sy * 1.75, vy + 1.4, v.z + cy * 1.75, 0.96, 0.08, 0.2, v.yaw, vCol, '#111');
          break;
        }
        case 7: {
          const b = st.bots[it.idx];
          const by = b.y ?? heightAt(b.x, b.z);
          const skinHex = b.boss ? 0xff2a2a : !b.team ? 0x3ddc84 : 0xe84855;
          this.drawChar3D(b.x, by, b.z, b.yaw, skinHex, 0x252c44, 0, b.air === 1, b.fl || 0, st.T * 5, Boolean(b.boss));
          break;
        }
        case 8: {
          const m = st.minis[it.idx];
          const my = m.y ?? heightAt(m.x, m.z);
          this.drawBox3D(m.x, my + 0.55, m.z, 0.35, 0.55, 0.35, st.T * 2, m.snow ? 0xffffff : 0xc77d3b, '#111');
          break;
        }
        case 9: {
          const sn = st.snowman!;
          const sny = sn.y ?? heightAt(sn.x, sn.z);
          this.drawBox3D(sn.x, sny + 1.8, sn.z, 1.8, 1.8, 1.8, 0, 0xf6fbff, '#b8cde0');
          this.drawBox3D(sn.x, sny + 4.4, sn.z, 1.25, 1.25, 1.25, 0, 0xffffff, '#b8cde0');
          this.drawBox3D(sn.x, sny + 6.3, sn.z, 0.9, 0.9, 0.9, 0, 0xffffff, '#b8cde0');
          break;
        }
        case 10: {
          const rp = st.remotes[it.idx];
          const ryp = rp.y ?? heightAt(rp.x, rp.z);
          this.drawChar3D(
            rp.x,
            ryp,
            rp.z,
            rp.yaw,
            rp.skinColor ?? (rp.ally ? 0x5cff8a : 0xff4757),
            0x202944,
            rp.cr || 0,
            Boolean(rp.gl),
            rp.fl || 0,
            st.T * 5
          );
          break;
        }
        case 11: {
          const d = st.drops[it.idx];
          const dy = d.y ?? heightAt(d.x, d.z);
          const dc = d.kind === 's' ? 0x3fe0ff : 0xffd23f;
          this.drawBox3D(d.x, dy + 0.65, d.z, 0.8, 0.65, 0.8, 0, dc, '#222');
          this.drawLineW(d.x, dy + 1.3, d.z, d.x, dy + 40, d.z, hexCss(dc) + '88', 4);
          break;
        }
        case 12: {
          const hm = st.hammer!;
          const hy_ = hm.y ?? heightAt(hm.x, hm.z);
          this.drawBox3D(hm.x, hy_ + 1.4, hm.z, 0.6, 0.45, 0.8, st.T * 2, 0x7cd0ff, '#fff');
          this.drawLineW(hm.x, hy_ + 1.4, hm.z, hm.x, hy_ + 36, hm.z, 'rgba(124,208,255,0.65)', 5);
          break;
        }
        case 13: {
          const p = st.pings[it.idx];
          const py = p.y ?? heightAt(p.x, p.z);
          this.drawLineW(p.x, py, p.z, p.x, py + 26, p.z, p.kind === 'enemy' ? 'rgba(255,77,77,0.75)' : 'rgba(92,230,255,0.75)', 4);
          break;
        }
        case 14: {
          this.drawChar3D(
            player.x,
            player.y + (player.eb || 0),
            player.z,
            player.yaw,
            player.skinColor,
            player.pantsColor ?? 0x253050,
            player.cr,
            player.gliding,
            player.fl,
            player.ph || 0,
            false,
            Boolean(player.down)
          );
          break;
        }
        case 15: {
          const by = st.bus.y ?? 135;
          const byaw = Math.atan2(st.bus.dx, st.bus.dz);
          this.drawBox3D(st.bus.x, by, st.bus.z, 2.2, 1.8, 5.2, byaw, 0x2fc4ee, '#10244a');
          this.drawBox3D(st.bus.x, by + 6.5, st.bus.z, 3.6, 3.2, 3.6, byaw, 0xffd23f, '#443000');
          break;
        }
        case 16: {
          const bp = st.buildPreview!;
          const by = bp.y ?? heightAt(bp.x, bp.z);
          const col = bp.canAfford ? 0x6fe8ff : 0xff5a5a;
          if (bp.type === 0) {
            this.drawBox3D(bp.x, by + 1.5, bp.z, 2, 1.5, 0.25, bp.ry, col, '#ffffff', 0.45);
          } else {
            this.drawBox3D(bp.x, by + 0.3, bp.z, 2, 0.2, 2, bp.ry, col, '#ffffff', 0.45);
          }
          break;
        }
        case 17: {
          const c = st.triad!.covers[it.idx];
          this.drawBox3D(c.x, c.y, c.z, c.hx, c.hy, c.hz, 0, c.col, '#64d8ff');
          break;
        }
        case 18: {
          const r = st.triad!.ramps[it.idx];
          const rx = -r.dz * r.w;
          const rz = r.dx * r.w;
          const ax = r.x - r.dx * r.len * 0.5, az = r.z - r.dz * r.len * 0.5;
          const bx = r.x + r.dx * r.len * 0.5, bz = r.z + r.dz * r.len * 0.5;
          this.drawQuadW(
            ax - rx, r.y, az - rz,
            ax + rx, r.y, az + rz,
            bx + rx, r.y + r.h, bz + rz,
            bx - rx, r.y + r.h, bz - rz,
            shadeHex(r.col, 1.05),
            '#6fe8ff',
            1.4
          );
          break;
        }
        case 19: {
          const p = st.triad!.pads[it.idx];
          this.drawBox3D(p.x, p.y + 0.14, p.z, 1.8, 0.14, 1.8, st.T * 0.8, 0x3ef2ff, '#ffffff');
          this.drawLineW(p.x, p.y + 0.2, p.z, p.x, p.y + 4.5, p.z, 'rgba(62,242,255,0.55)', 3);
          break;
        }
        case 20: {
          const b = st.triad!.bases[it.idx];
          const yaw = Math.atan2(b.fx, b.fz);
          // Interior light floor
          this.drawBox3D(b.cx, 0.04, b.cz, 5.2, 0.04, 5.2, yaw, 0xe2e8f0);
          // Solid Back wall, Left wall, Right wall, Front doorway piers + header
          this.drawBox3D(b.cx - b.fx * 5.2, 2.2, b.cz - b.fz * 5.2, 5.4, 2.2, 0.25, yaw, b.color, '#1e293b');
          this.drawBox3D(b.cx - b.rx * 5.2, 2.2, b.cz - b.rz * 5.2, 0.25, 2.2, 5.4, yaw, b.color, '#1e293b');
          this.drawBox3D(b.cx + b.rx * 5.2, 2.2, b.cz + b.rz * 5.2, 0.25, 2.2, 5.4, yaw, b.color, '#1e293b');
          this.drawBox3D(b.cx + b.fx * 5.2 - b.rx * 3.55, 2.2, b.cz + b.fz * 5.2 - b.rz * 3.55, 1.85, 2.2, 0.25, yaw, b.color, '#1e293b');
          this.drawBox3D(b.cx + b.fx * 5.2 + b.rx * 3.55, 2.2, b.cz + b.fz * 5.2 + b.rz * 3.55, 1.85, 2.2, 0.25, yaw, b.color, '#1e293b');
          this.drawBox3D(b.cx + b.fx * 5.2, 3.9, b.cz + b.fz * 5.2, 1.85, 0.5, 0.25, yaw, b.color, '#1e293b');
          // White interior ceiling + dark roof
          this.drawBox3D(b.cx, 4.45, b.cz, 5.45, 0.14, 5.45, yaw, 0x1e293b, '#94a3b8');
          // Back-wall Terminal + glowing weapon frames
          this.drawBox3D(b.cx - b.fx * 4.5, 0.85, b.cz - b.fz * 4.5, 0.5, 0.85, 0.35, yaw, 0x334155, '#38bdf8');
          for (const side of [-2.4, 2.4]) {
            this.drawBox3D(b.cx - b.fx * 4.85 + b.rx * side, 1.9, b.cz - b.fz * 4.85 + b.rz * side, 0.65, 0.48, 0.1, yaw, 0xfbbf24, '#ffffff');
          }
          // Temporary doorway barrier during countdown only
          if (st.triad!.countdown > 0) {
            this.drawBox3D(b.cx + b.fx * 5.2, 1.7, b.cz + b.fz * 5.2, 1.8, 1.7, 0.12, yaw, 0xff4a5a, '#ffffff', 0.42);
          }
          break;
        }
      }
    }

    // 4. Nearby Storm Cylinder Curtains
    if (stormEnabled) {
      const distFromCenter = Math.hypot(camX - stormCx, camZ - stormCz);
      if (Math.abs(distFromCenter - st.stormR) < 130 || distFromCenter > st.stormR) {
        const angCenter = Math.atan2(camZ - stormCz, camX - stormCx);
        const segs = 16;
        const stepA = (Math.PI * 2) / 36;
        for (let i = -segs / 2; i < segs / 2; i++) {
          const a0 = angCenter + i * stepA;
          const a1 = a0 + stepA;
          const x0 = stormCx + Math.cos(a0) * st.stormR;
          const z0 = stormCz + Math.sin(a0) * st.stormR;
          const x1 = stormCx + Math.cos(a1) * st.stormR;
          const z1 = stormCz + Math.sin(a1) * st.stormR;
          this.drawQuadW(x0, -2, z0, x1, -2, z1, x1, 95, z1, x0, 95, z0, 'rgba(155,60,255,0.22)', 'rgba(210,122,255,0.35)', 1);
        }
      }
    }

    // 5. 3D Bullet Tracers (glow core + outer trail)
    for (let i = 0; i < st.tracers.length; i++) {
      const tr = st.tracers[i];
      if (tr.ttl <= 0) continue;
      this.drawLineW(tr.ax, tr.ay ?? 2, tr.az, tr.bx, tr.by ?? 2, tr.bz, tr.col, 3.6);
      this.drawLineW(tr.ax, tr.ay ?? 2, tr.az, tr.bx, tr.by ?? 2, tr.bz, '#ffffff', 1.4);
    }

    // 6. First-person weapon overlay if FP active
    if (player.fp && !player.bus && !player.spec && !st.buildMode) {
      const kick = (player.kick || 0) * 18;
      ctx.save();
      ctx.translate(w * 0.72 + kick * 0.4, h * 0.84 + kick);
      ctx.rotate(-0.14);
      ctx.fillStyle = player.tool === 0 ? '#8c6239' : '#2c3240';
      ctx.strokeStyle = '#0c111d';
      ctx.lineWidth = 3;
      ctx.fillRect(-16, -24, 34, 122);
      ctx.strokeRect(-16, -24, 34, 122);
      ctx.fillStyle = '#4e586e';
      ctx.fillRect(-10, -48, 22, 26);
      ctx.strokeRect(-10, -48, 22, 26);
      if (player.fl > 0) {
        ctx.fillStyle = 'rgba(255,155,40,0.6)';
        ctx.beginPath();
        ctx.arc(1, -56, 32, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff9b0';
        ctx.beginPath();
        ctx.arc(1, -56, 19, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Watermark badge
    ctx.fillStyle = 'rgba(8,14,32,0.72)';
    ctx.fillRect(w - 138, h - 28, 128, 20);
    ctx.fillStyle = '#ffe14a';
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('3D SIN WEBGL', w - 74, h - 14);

    ctx.restore();
  }

  private renderMatch2D(st: Canvas2DMatchState) {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const { player } = st;
    const scale = player.bus ? 4.2 : st.aiming ? 12.5 : 8.8;
    this.lastCam = { x: player.x, z: player.z, yaw: player.yaw, scale };

    ctx.save();
    ctx.setTransform(this.pr, 0, 0, this.pr, 0, 0);

    const isTriad = Boolean(st.triad?.active);
    const isCity = Boolean(st.city?.active);
    const stormCx = isCity ? st.city!.cx : 0;
    const stormCz = isCity ? st.city!.cz : 0;
    const stormEnabled = !isTriad && st.stormR < 4000 && (!isCity || Boolean(st.city?.stormOn));

    // Ocean / Arena backdrop
    ctx.fillStyle = isTriad ? '#2a8f22' : '#184b73';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(w * 0.5, h * 0.54);
    ctx.rotate(player.yaw);
    ctx.scale(scale, scale);
    ctx.translate(-player.x, -player.z);

    if (isTriad && st.triad) {
      ctx.fillStyle = '#46b82d';
      ctx.strokeStyle = '#45c8ff';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(0, 0, 75, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      for (const b of st.triad.bases) {
        ctx.save();
        ctx.translate(b.cx, b.cz);
        ctx.rotate(Math.atan2(b.fx, b.fz));
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(-5.4, -5.4, 10.8, 10.8);
        ctx.strokeStyle = hexCss(b.color);
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(-1.8, 5.4);
        ctx.lineTo(-5.4, 5.4);
        ctx.lineTo(-5.4, -5.4);
        ctx.lineTo(5.4, -5.4);
        ctx.lineTo(5.4, 5.4);
        ctx.lineTo(1.8, 5.4);
        ctx.stroke();
        if (st.triad.countdown > 0) {
          ctx.strokeStyle = '#ff4a5a';
          ctx.lineWidth = 0.6;
          ctx.beginPath();
          ctx.moveTo(-1.8, 5.4);
          ctx.lineTo(1.8, 5.4);
          ctx.stroke();
        }
        ctx.restore();
      }
    } else {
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
    for (const l of st.loot) {
      if (l.taken) continue;
      if (Math.abs(l.x - player.x) > 95 || Math.abs(l.z - player.z) > 95) continue;
      ctx.fillStyle = l.t < 5 ? RAR_COLS[l.rarity || 0] : l.t === 5 ? '#f5f5f5' : '#40d8ff';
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

      if (player.gliding) {
        ctx.fillStyle = 'rgba(111,232,255,0.65)';
        ctx.fillRect(-2.1, -0.7, 4.2, 1.4);
      }

      ctx.fillStyle = hexCss(player.skinColor);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 0.28;
      ctx.beginPath();
      ctx.arc(0, 0, player.cr ? 0.72 : 0.88, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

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

    // City perimeter boundary walls
    if (isCity && st.city) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(stormCx - st.city.limit, stormCz - st.city.limit, st.city.limit * 2, st.city.limit * 2);
    }

    // Storm perimeter
    if (stormEnabled) {
      ctx.strokeStyle = '#c45bff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(stormCx, stormCz, st.stormR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = 'rgba(110, 20, 190, 0.34)';
      ctx.beginPath();
      ctx.rect(-1200, -1200, 2400, 2400);
      ctx.arc(stormCx, stormCz, st.stormR, 0, Math.PI * 2, true);
      ctx.fill('evenodd');
    }

    ctx.restore();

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
