import * as THREE from 'three';

export interface PBRTextureBundle {
  TX: Record<string, THREE.Texture>;
  TXN: Record<string, THREE.Texture>;
  TXR: Record<string, THREE.Texture>;
}

const seededRng = (seed: number) => {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
};

function makeHeightToNormal(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const S = heightCanvas.width;
  const ctx = heightCanvas.getContext('2d')!;
  const src = ctx.getImageData(0, 0, S, S).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = S;
  outCanvas.height = S;
  const outCtx = outCanvas.getContext('2d')!;
  const outImg = outCtx.createImageData(S, S);
  const dst = outImg.data;

  const sample = (x: number, y: number) => {
    const wx = ((x % S) + S) % S;
    const wy = ((y % S) + S) % S;
    return src[(wy * S + wx) * 4] / 255;
  };

  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      const idx = (y * S + x) * 4;
      dst[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }

  outCtx.putImageData(outImg, 0, 0);
  const tex = new THREE.CanvasTexture(outCanvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  // Normal map stays in linear (NoColorSpace)
  return tex;
}

function makeCanvas(S: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const x = c.getContext('2d')!;
  return [c, x];
}

function toColorTex(c: HTMLCanvasElement, maxA: number): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxA;
  return t;
}

function toLinearTex(c: HTMLCanvasElement, maxA: number): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = maxA;
  return t;
}

function tile(S: number, px: number, py: number, r: number, fn: (x: number, y: number) => void) {
  for (const dx of [-S, 0, S]) {
    for (const dy of [-S, 0, S]) {
      const X = px + dx;
      const Y = py + dy;
      if (X < -r || X > S + r || Y < -r || Y > S + r) continue;
      fn(X, Y);
    }
  }
}

const gris = (v: number, a = 1) => {
  const c = Math.max(0, Math.min(255, v | 0));
  return `rgba(${c},${c},${c},${a})`;
};

function addNoise(
  ctx: CanvasRenderingContext2D,
  S: number,
  count: number,
  minV: number,
  maxV: number,
  size: number,
  alpha: number,
  rng: () => number
) {
  for (let i = 0; i < count; i++) {
    const v = minV + rng() * (maxV - minV);
    ctx.fillStyle = gris(v, alpha);
    ctx.fillRect(rng() * S, rng() * S, 1 + rng() * size, 1 + rng() * size);
  }
}

function addBlobs(
  ctx: CanvasRenderingContext2D,
  S: number,
  count: number,
  minV: number,
  maxV: number,
  r0: number,
  r1: number,
  alpha: number,
  rng: () => number
) {
  for (let i = 0; i < count; i++) {
    const r = r0 + rng() * (r1 - r0);
    const v = (minV + rng() * (maxV - minV)) | 0;
    tile(S, rng() * S, rng() * S, r, (X, Y) => {
      const g = ctx.createRadialGradient(X, Y, 0, X, Y, r);
      g.addColorStop(0, gris(v, alpha));
      g.addColorStop(1, gris(v, 0));
      ctx.fillStyle = g;
      ctx.fillRect(X - r, Y - r, r * 2, r * 2);
    });
  }
}

export function buildPBRTextures(maxAnisotropy: number): PBRTextureBundle {
  const TX: Record<string, THREE.Texture> = {};
  const TXN: Record<string, THREE.Texture> = {};
  const TXR: Record<string, THREE.Texture> = {};
  const rng = seededRng(20261206);
  const rn = (a: number, b: number) => a + rng() * (b - a);

  // 1. SUELO (Grass + micro soil + clover + stones)
  {
    const S = 512;
    const [c, x] = makeCanvas(S);
    const [hc, hx] = makeCanvas(S);
    x.fillStyle = '#cfcfcf';
    x.fillRect(0, 0, S, S);
    hx.fillStyle = '#7a7a7a';
    hx.fillRect(0, 0, S, S);

    addBlobs(x, S, 70, 175, 245, 24, 92, 0.45, rng);
    addBlobs(hx, S, 60, 90, 165, 20, 80, 0.45, rng);
    addNoise(x, S, 8500, 160, 250, 2.5, 0.45, rng);
    addNoise(hx, S, 7500, 95, 195, 2.5, 0.5, rng);

    x.lineCap = 'round';
    hx.lineCap = 'round';
    for (let i = 0; i < 4200; i++) {
      const a = rn(0, S), b = rn(0, S), h = rn(6, 15), l = rn(-4, 4), v = rn(170, 255);
      const hv = rn(160, 245);
      const lw = rn(1, 2.1);
      tile(S, a, b, 18, (X, Y) => {
        x.strokeStyle = gris(v, 0.78);
        x.lineWidth = lw;
        x.beginPath();
        x.moveTo(X, Y);
        x.quadraticCurveTo(X + l * 0.35, Y - h * 0.55, X + l, Y - h);
        x.stroke();

        hx.strokeStyle = gris(hv, 0.65);
        hx.lineWidth = lw;
        hx.beginPath();
        hx.moveTo(X, Y);
        hx.quadraticCurveTo(X + l * 0.35, Y - h * 0.55, X + l, Y - h);
        hx.stroke();
      });
    }
    TX.suelo = toLinearTex(c, maxAnisotropy);
    TXN.suelo = makeHeightToNormal(hc, 2.4, maxAnisotropy);
  }

  // 2. LADRILLO (Masonry brick with mortar bevels and subtle weathering)
  {
    const S = 512;
    const [c, x] = makeCanvas(S);
    const [hc, hx] = makeCanvas(S);
    const [rc, rx] = makeCanvas(S);

    x.fillStyle = '#9a9a9a';
    x.fillRect(0, 0, S, S);
    hx.fillStyle = '#383838'; // mortar recessed
    hx.fillRect(0, 0, S, S);
    rx.fillStyle = '#f2f2f2'; // mortar very rough
    rx.fillRect(0, 0, S, S);

    addNoise(x, S, 2400, 120, 190, 2.5, 0.45, rng);
    addNoise(hx, S, 2000, 30, 80, 2.5, 0.5, rng);

    const bw = S / 4;
    const bh = S / 8;
    const m = S / 85;
    for (let f = 0; f < 8; f++) {
      for (let i = -1; i < 5; i++) {
        const px = i * bw + (f % 2) * (bw / 2);
        const py = f * bh;
        const v = rn(195, 248);
        const g = x.createLinearGradient(0, py, 0, py + bh);
        g.addColorStop(0, gris(v + 10));
        g.addColorStop(0.65, gris(v));
        g.addColorStop(1, gris(v - 32));
        x.fillStyle = g;
        x.fillRect(px + m, py + m, bw - 2 * m, bh - 2 * m);

        // Height bevel
        const hg = hx.createLinearGradient(0, py + m, 0, py + bh - m);
        hg.addColorStop(0, gris(195));
        hg.addColorStop(0.15, gris(230));
        hg.addColorStop(0.85, gris(225));
        hg.addColorStop(1, gris(175));
        hx.fillStyle = hg;
        hx.fillRect(px + m, py + m, bw - 2 * m, bh - 2 * m);

        // Roughness
        rx.fillStyle = gris(rn(195, 230));
        rx.fillRect(px + m, py + m, bw - 2 * m, bh - 2 * m);

        // Highlight & AO edge
        x.fillStyle = 'rgba(255,255,255,0.28)';
        x.fillRect(px + m, py + m, bw - 2 * m, m * 0.8);
        x.fillStyle = 'rgba(0,0,0,0.22)';
        x.fillRect(px + bw - m * 1.7, py + m, m * 0.8, bh - 2 * m);

        for (let k = 0; k < 42; k++) {
          const sx = px + m + rn(0, bw - 3 * m);
          const sy = py + m + rn(0, bh - 3 * m);
          const sw = rn(1, 3), sh = rn(1, 3);
          x.fillStyle = gris(rn(160, 250), 0.45);
          x.fillRect(sx, sy, sw, sh);
          hx.fillStyle = gris(rn(150, 240), 0.5);
          hx.fillRect(sx, sy, sw, sh);
        }
        if (rng() < 0.25) {
          const ax = px + rn(m * 2, bw - m * 2);
          const ay = py + rn(m * 2, bh - m * 2);
          const ar = rn(2, 5);
          x.fillStyle = 'rgba(0,0,0,0.16)';
          x.beginPath(); x.arc(ax, ay, ar, 0, Math.PI * 2); x.fill();
          hx.fillStyle = 'rgba(40,40,40,0.6)';
          hx.beginPath(); hx.arc(ax, ay, ar, 0, Math.PI * 2); hx.fill();
        }
      }
    }
    TX.ladrillo = toColorTex(c, maxAnisotropy);
    TXN.ladrillo = makeHeightToNormal(hc, 3.6, maxAnisotropy);
    TXR.ladrillo = toLinearTex(rc, maxAnisotropy);
  }

  // 3. TEJA (Overlapping barrel/slate roof tiles)
  {
    const S = 512;
    const [c, x] = makeCanvas(S);
    const [hc, hx] = makeCanvas(S);
    const w = S / 8;
    const h = S / 8;

    x.fillStyle = '#7e7e7e';
    x.fillRect(0, 0, S, S);
    hx.fillStyle = '#505050';
    hx.fillRect(0, 0, S, S);

    for (let f = 0; f < 8; f++) {
      for (let i = -1; i < 9; i++) {
        const px = i * w + (f % 2) * (w / 2);
        const py = f * h;
        const v = rn(195, 245);
        const g = x.createLinearGradient(0, py, 0, py + h);
        g.addColorStop(0, gris(v - 25));
        g.addColorStop(0.35, gris(v + 12));
        g.addColorStop(0.9, gris(v - 18));
        g.addColorStop(1, gris(v - 55));
        x.fillStyle = g;
        x.fillRect(px + 2, py + 2, w - 4, h - 3);

        // Curved tile height profile
        const hg = hx.createLinearGradient(px + 2, 0, px + w - 2, 0);
        hg.addColorStop(0, gris(110));
        hg.addColorStop(0.5, gris(245));
        hg.addColorStop(1, gris(110));
        hx.fillStyle = hg;
        hx.fillRect(px + 2, py + 2, w - 4, h - 3);

        hx.fillStyle = 'rgba(0,0,0,0.45)';
        hx.fillRect(px + 2, py + h - 4, w - 4, 3);

        x.fillStyle = 'rgba(255,255,255,0.25)';
        x.fillRect(px + 4, py + h * 0.28, w - 8, 2);
      }
    }
    addNoise(x, S, 2400, 165, 255, 2, 0.35, rng);
    TX.teja = toColorTex(c, maxAnisotropy);
    TXN.teja = makeHeightToNormal(hc, 3.8, maxAnisotropy);
  }

  // 4. TABLAS (Wood planks with grain, knots, bevels, and iron nail heads)
  {
    const S = 512;
    const [c, x] = makeCanvas(S);
    const [hc, hx] = makeCanvas(S);
    const [rc, rx] = makeCanvas(S);
    const pw = S / 4;

    hx.fillStyle = '#303030';
    hx.fillRect(0, 0, S, S);
    rx.fillStyle = '#c8c8c8';
    rx.fillRect(0, 0, S, S);

    for (let i = 0; i < 4; i++) {
      const px = i * pw;
      const v = rn(205, 244);
      x.fillStyle = gris(v);
      x.fillRect(px, 0, pw, S);

      hx.fillStyle = gris(205);
      hx.fillRect(px + 3, 0, pw - 5, S);

      for (let j = 0; j < 34; j++) {
        const gv = rn(145, 215);
        const al = rn(0.35, 0.8);
        const lw = rn(0.8, 2.5);
        const q = px + rn(6, pw - 6);
        const w = rn(-9, 9);
        x.strokeStyle = gris(gv, al);
        x.lineWidth = lw;
        x.beginPath(); x.moveTo(q, 0); x.bezierCurveTo(q + w, S * 0.3, q - w, S * 0.66, q, S); x.stroke();

        hx.strokeStyle = gris(gv - 30, 0.55);
        hx.lineWidth = lw;
        hx.beginPath(); hx.moveTo(q, 0); hx.bezierCurveTo(q + w, S * 0.3, q - w, S * 0.66, q, S); hx.stroke();
      }

      for (let k = 0; k < 2; k++) {
        if (rng() < 0.72) {
          const kx = px + rn(18, pw - 18), ky = rn(32, S - 32);
          for (let r = 12; r > 2; r -= 3) {
            x.strokeStyle = gris(145 - r * 3, 0.7);
            x.lineWidth = 1.5;
            x.beginPath(); x.ellipse(kx, ky, r * 0.65, r * 1.6, 0, 0, 7); x.stroke();
            hx.strokeStyle = gris(125, 0.65);
            hx.lineWidth = 1.5;
            hx.beginPath(); hx.ellipse(kx, ky, r * 0.65, r * 1.6, 0, 0, 7); hx.stroke();
          }
          x.fillStyle = gris(105, 0.8);
          x.beginPath(); x.ellipse(kx, ky, 2.5, 5, 0, 0, 7); x.fill();
        }
      }

      const g = x.createLinearGradient(px, 0, px + pw, 0);
      g.addColorStop(0, 'rgba(0,0,0,0.3)');
      g.addColorStop(0.07, 'rgba(0,0,0,0)');
      g.addColorStop(0.93, 'rgba(0,0,0,0)');
      g.addColorStop(1, 'rgba(255,255,255,0.2)');
      x.fillStyle = g;
      x.fillRect(px, 0, pw, S);

      // Deep seam
      x.fillStyle = 'rgba(0,0,0,0.7)';
      x.fillRect(px, 0, 3, S);
      hx.fillStyle = '#181818';
      hx.fillRect(px, 0, 4, S);

      // Nail heads
      [S * 0.06, S * 0.94].forEach((ny) => {
        x.fillStyle = '#4a4a4a';
        x.beginPath(); x.arc(px + pw / 2, ny, 5, 0, 7); x.fill();
        x.fillStyle = '#dddddd';
        x.beginPath(); x.arc(px + pw / 2 - 1.5, ny - 1.5, 1.6, 0, 7); x.fill();

        hx.fillStyle = '#ffffff';
        hx.beginPath(); hx.arc(px + pw / 2, ny, 5, 0, 7); hx.fill();
        rx.fillStyle = '#555555';
        rx.beginPath(); rx.arc(px + pw / 2, ny, 5, 0, 7); rx.fill();
      });
    }
    addNoise(x, S, 1800, 150, 255, 2, 0.3, rng);
    TX.tablas = toColorTex(c, maxAnisotropy);
    TXN.tablas = makeHeightToNormal(hc, 3.5, maxAnisotropy);
    TXR.tablas = toLinearTex(rc, maxAnisotropy);
  }

  // 5. CORTEZA (Deeply furrowed tree bark)
  {
    const S = 512;
    const [c, x] = makeCanvas(S);
    const [hc, hx] = makeCanvas(S);
    x.fillStyle = '#b4b4b4';
    x.fillRect(0, 0, S, S);
    hx.fillStyle = '#909090';
    hx.fillRect(0, 0, S, S);

    for (let i = 0; i < 420; i++) {
      const a = rn(0, S), b = rn(0, S), w = rn(5, 16), h = rn(40, 150), v = rn(135, 255);
      const ang = rn(-0.08, 0.08);
      tile(S, a, b, 150, (X, Y) => {
        x.fillStyle = gris(v, 0.85);
        x.beginPath(); x.ellipse(X, Y, w / 2, h / 2, ang, 0, 7); x.fill();
        hx.fillStyle = gris(v, 0.75);
        hx.beginPath(); hx.ellipse(X, Y, w / 2, h / 2, ang, 0, 7); hx.fill();
      });
    }
    for (let i = 0; i < 95; i++) {
      const a = rn(0, S), b = rn(0, S), h = rn(60, 200);
      const dx1 = rn(-6, 6), dx2 = rn(-6, 6), dx3 = rn(-4, 4), lw = rn(2, 4.2);
      tile(S, a, b, 200, (X, Y) => {
        x.strokeStyle = 'rgba(0,0,0,0.34)';
        x.lineWidth = lw;
        x.beginPath();
        x.moveTo(X, Y);
        x.bezierCurveTo(X + dx1, Y + h * 0.33, X + dx2, Y + h * 0.66, X + dx3, Y + h);
        x.stroke();

        hx.strokeStyle = 'rgba(15,15,15,0.85)';
        hx.lineWidth = lw + 1;
        hx.beginPath();
        hx.moveTo(X, Y);
        hx.bezierCurveTo(X + dx1, Y + h * 0.33, X + dx2, Y + h * 0.66, X + dx3, Y + h);
        hx.stroke();
      });
    }
    TX.corteza = toColorTex(c, maxAnisotropy);
    TXN.corteza = makeHeightToNormal(hc, 4.2, maxAnisotropy);
  }

  // 6. HOJAS (Layered leaves with veins)
  {
    const S = 512;
    const [c, x] = makeCanvas(S);
    const [hc, hx] = makeCanvas(S);
    x.fillStyle = '#a4a4a4';
    x.fillRect(0, 0, S, S);
    hx.fillStyle = '#707070';
    hx.fillRect(0, 0, S, S);

    addBlobs(x, S, 45, 115, 175, 28, 70, 0.6, rng);
    addBlobs(hx, S, 45, 60, 140, 28, 70, 0.55, rng);

    for (let i = 0; i < 2400; i++) {
      const a = rn(0, S), b = rn(0, S), v = rn(160, 255), r = rn(6, 15), ro = rn(0, 6.28);
      tile(S, a, b, 20, (X, Y) => {
        x.fillStyle = gris(v, 0.86);
        x.beginPath(); x.ellipse(X, Y, r, r * 0.52, ro, 0, 7); x.fill();
        x.strokeStyle = 'rgba(255,255,255,0.32)';
        x.lineWidth = 1;
        x.beginPath();
        x.moveTo(X - Math.cos(ro) * r * 0.8, Y - Math.sin(ro) * r * 0.8);
        x.lineTo(X + Math.cos(ro) * r * 0.8, Y + Math.sin(ro) * r * 0.8);
        x.stroke();

        hx.fillStyle = gris(v, 0.78);
        hx.beginPath(); hx.ellipse(X, Y, r, r * 0.52, ro, 0, 7); hx.fill();
      });
    }
    TX.hojas = toColorTex(c, maxAnisotropy);
    TXN.hojas = makeHeightToNormal(hc, 2.8, maxAnisotropy);
  }

  // 7. AGUA (Foam pattern + multi-directional normal map for waves)
  {
    const S = 512;
    const [c, x] = makeCanvas(S);
    x.fillStyle = '#cfcfcf';
    x.fillRect(0, 0, S, S);
    addBlobs(x, S, 40, 200, 255, 30, 80, 0.4, rng);
    x.lineCap = 'round';
    for (let i = 0; i < 260; i++) {
      const a = rn(0, S), b = rn(0, S), w = rn(14, 50), al = rn(0.3, 0.95), lw = rn(1.5, 3.5);
      const qy = rn(3, 9);
      tile(S, a, b, 60, (X, Y) => {
        x.strokeStyle = gris(255, al);
        x.lineWidth = lw;
        x.beginPath(); x.moveTo(X, Y); x.quadraticCurveTo(X + w / 2, Y - qy, X + w, Y); x.stroke();
      });
    }
    TX.agua = toColorTex(c, maxAnisotropy);

    // Seamless trigonometric water ripple heightfield -> smooth normal map
    const WS = 256;
    const [wc, wx] = makeCanvas(WS);
    const img = wx.createImageData(WS, WS);
    const d = img.data;
    const waves = [
      { fx: 2, fy: 3, p: 0.2, a: 1.0 },
      { fx: -4, fy: 2, p: 1.4, a: 0.7 },
      { fx: 5, fy: -5, p: 2.7, a: 0.5 },
      { fx: -7, fy: -3, p: 4.1, a: 0.35 },
      { fx: 9, fy: 6, p: 0.9, a: 0.22 },
      { fx: -3, fy: 11, p: 3.3, a: 0.18 },
    ];
    for (let y = 0; y < WS; y++) {
      for (let x_ = 0; x_ < WS; x_++) {
        const u = (x_ / WS) * Math.PI * 2;
        const v = (y / WS) * Math.PI * 2;
        let h = 0;
        for (const wv of waves) {
          h += Math.sin(u * wv.fx + v * wv.fy + wv.p) * wv.a;
        }
        const val = Math.max(0, Math.min(255, Math.round(128 + h * 36)));
        const idx = (y * WS + x_) * 4;
        d[idx] = val;
        d[idx + 1] = val;
        d[idx + 2] = val;
        d[idx + 3] = 255;
      }
    }
    wx.putImageData(img, 0, 0);
    TXN.agua = makeHeightToNormal(wc, 2.2, maxAnisotropy);
  }

  // 8. METAL (Brushed steel panel with bevels & corner rivets)
  {
    const S = 512;
    const [c, x] = makeCanvas(S);
    const [hc, hx] = makeCanvas(S);
    const [rc, rx] = makeCanvas(S);

    x.fillStyle = '#dcdcdc';
    x.fillRect(0, 0, S, S);
    hx.fillStyle = '#b0b0b0';
    hx.fillRect(0, 0, S, S);
    rx.fillStyle = '#606060'; // relatively smooth brushed metal
    rx.fillRect(0, 0, S, S);

    addNoise(x, S, 2200, 185, 255, 3, 0.5, rng);
    for (let i = 0; i < 260; i++) {
      const sy = rn(0, S), sx = rn(0, S), sw = rn(40, 190), gv = rn(175, 255);
      x.fillStyle = gris(gv, 0.45);
      x.fillRect(sx, sy, sw, 1);
      hx.fillStyle = gris(gv - 20, 0.35);
      hx.fillRect(sx, sy, sw, 1);
      rx.fillStyle = gris(rn(70, 130), 0.4);
      rx.fillRect(sx, sy, sw, 1);
    }

    x.strokeStyle = 'rgba(0,0,0,0.4)'; x.lineWidth = 10; x.strokeRect(0, 0, S, S);
    x.strokeStyle = 'rgba(255,255,255,0.75)'; x.lineWidth = 4; x.strokeRect(14, 14, S - 28, S - 28);

    hx.strokeStyle = '#303030'; hx.lineWidth = 10; hx.strokeRect(0, 0, S, S);
    hx.strokeStyle = '#f0f0f0'; hx.lineWidth = 4; hx.strokeRect(14, 14, S - 28, S - 28);

    [[26, 26], [S - 26, 26], [26, S - 26], [S - 26, S - 26]].forEach(([a, b]) => {
      x.fillStyle = '#777777'; x.beginPath(); x.arc(a, b, 8, 0, 7); x.fill();
      x.fillStyle = '#ffffff'; x.beginPath(); x.arc(a - 2, b - 2, 3, 0, 7); x.fill();
      hx.fillStyle = '#ffffff'; hx.beginPath(); hx.arc(a, b, 8, 0, 7); hx.fill();
    });

    TX.metal = toColorTex(c, maxAnisotropy);
    TXN.metal = makeHeightToNormal(hc, 3.0, maxAnisotropy);
    TXR.metal = toLinearTex(rc, maxAnisotropy);
  }

  // 9. VENDA & ESPIRAL
  {
    const S = 512;
    const [c, x] = makeCanvas(S);
    const [hc, hx] = makeCanvas(S);
    x.fillStyle = '#f2f2f2'; x.fillRect(0, 0, S, S);
    hx.fillStyle = '#888888'; hx.fillRect(0, 0, S, S);
    for (let i = 0; i < S; i += 10) {
      x.fillStyle = 'rgba(0,0,0,0.14)'; x.fillRect(i, 0, 3, S); x.fillRect(0, i, S, 3);
      hx.fillStyle = 'rgba(220,220,220,0.6)'; hx.fillRect(i, 0, 3, S); hx.fillRect(0, i, S, 3);
    }
    addNoise(x, S, 2600, 190, 255, 3, 0.5, rng);
    TX.venda = toColorTex(c, maxAnisotropy);
    TXN.venda = makeHeightToNormal(hc, 2.0, maxAnisotropy);

    const [ec, ex] = makeCanvas(S);
    ex.fillStyle = '#efefef'; ex.fillRect(0, 0, S, S);
    const cen = S / 2, k = S / 256;
    ex.strokeStyle = '#777777'; ex.lineWidth = 9 * k;
    ex.beginPath();
    for (let a = 0; a < 22; a += 0.12) {
      const r = (6 + a * 5) * k;
      ex.lineTo(cen + Math.cos(a) * r, cen + Math.sin(a) * r);
    }
    ex.stroke();
    TX.espiral = toColorTex(ec, maxAnisotropy);
  }

  // 10. TELA (Ripstop tactical fabric weave)
  {
    const S = 256;
    const [c, x] = makeCanvas(S);
    const [hc, hx] = makeCanvas(S);
    x.fillStyle = '#efefef'; x.fillRect(0, 0, S, S);
    hx.fillStyle = '#888888'; hx.fillRect(0, 0, S, S);
    for (let i = 0; i < S; i += 4) {
      const v1 = rn(212, 248), v2 = rn(212, 248);
      x.fillStyle = gris(v1, 0.55); x.fillRect(i, 0, 2, S);
      x.fillStyle = gris(v2, 0.45); x.fillRect(0, i, S, 2);
      hx.fillStyle = gris(v1 - 40, 0.5); hx.fillRect(i, 0, 2, S);
      hx.fillStyle = gris(v2 - 40, 0.5); hx.fillRect(0, i, S, 2);
    }
    // Ripstop grid reinforcement lines every 32px
    for (let i = 0; i < S; i += 32) {
      hx.fillStyle = '#e5e5e5';
      hx.fillRect(i, 0, 2, S);
      hx.fillRect(0, i, S, 2);
    }
    addNoise(x, S, 3200, 200, 255, 2, 0.45, rng);
    addBlobs(x, S, 18, 215, 255, 25, 70, 0.25, rng);
    TX.tela = toColorTex(c, maxAnisotropy);
    TXN.tela = makeHeightToNormal(hc, 2.2, maxAnisotropy);
  }

  // 11. ROCA (Fractured cliff granite with cracks and mineral grit)
  {
    const S = 512;
    const [c, x] = makeCanvas(S);
    const [hc, hx] = makeCanvas(S);
    x.fillStyle = '#bdbdbd'; x.fillRect(0, 0, S, S);
    hx.fillStyle = '#909090'; hx.fillRect(0, 0, S, S);

    addBlobs(x, S, 95, 135, 250, 20, 90, 0.55, rng);
    addBlobs(hx, S, 95, 80, 220, 20, 90, 0.6, rng);
    addNoise(x, S, 7000, 145, 255, 4, 0.45, rng);
    addNoise(hx, S, 6500, 90, 230, 3.5, 0.45, rng);

    for (let i = 0; i < 80; i++) {
      const a = rn(0, S), b = rn(0, S), l = rn(30, 115), an = rn(0, 6.28);
      const jx = rn(-9, 9), jy = rn(-9, 9), lw = rn(1.5, 3.2);
      tile(S, a, b, 125, (X, Y) => {
        x.strokeStyle = 'rgba(0,0,0,0.32)';
        x.lineWidth = lw;
        x.beginPath();
        x.moveTo(X, Y);
        x.lineTo(X + Math.cos(an) * l * 0.5 + jx, Y + Math.sin(an) * l * 0.5 + jy);
        x.lineTo(X + Math.cos(an) * l, Y + Math.sin(an) * l);
        x.stroke();

        hx.strokeStyle = 'rgba(15,15,15,0.85)';
        hx.lineWidth = lw + 1;
        hx.beginPath();
        hx.moveTo(X, Y);
        hx.lineTo(X + Math.cos(an) * l * 0.5 + jx, Y + Math.sin(an) * l * 0.5 + jy);
        hx.lineTo(X + Math.cos(an) * l, Y + Math.sin(an) * l);
        hx.stroke();
      });
    }
    TX.roca = toColorTex(c, maxAnisotropy);
    TXN.roca = makeHeightToNormal(hc, 4.0, maxAnisotropy);
  }

  // 12. ASFALTO (NEW! Urban tarmac with mineral aggregate & cracks)
  {
    const S = 512;
    const [c, x] = makeCanvas(S);
    const [hc, hx] = makeCanvas(S);
    x.fillStyle = '#c8c8c8'; x.fillRect(0, 0, S, S);
    hx.fillStyle = '#808080'; hx.fillRect(0, 0, S, S);
    addBlobs(x, S, 45, 165, 225, 30, 95, 0.35, rng);
    addNoise(x, S, 12000, 140, 255, 2.2, 0.55, rng);
    addNoise(hx, S, 12000, 60, 225, 2.2, 0.65, rng);
    for (let i = 0; i < 24; i++) {
      const a = rn(0, S), b = rn(0, S), l = rn(40, 120), an = rn(0, 6.28);
      const jx = rn(-12, 12), jy = rn(-12, 12);
      tile(S, a, b, 130, (X, Y) => {
        x.strokeStyle = 'rgba(20,20,20,0.45)';
        x.lineWidth = 1.6;
        x.beginPath(); x.moveTo(X, Y);
        x.lineTo(X + Math.cos(an) * l * 0.5 + jx, Y + Math.sin(an) * l * 0.5 + jy);
        x.lineTo(X + Math.cos(an) * l, Y + Math.sin(an) * l);
        x.stroke();
        hx.strokeStyle = '#181818';
        hx.lineWidth = 2;
        hx.beginPath(); hx.moveTo(X, Y);
        hx.lineTo(X + Math.cos(an) * l * 0.5 + jx, Y + Math.sin(an) * l * 0.5 + jy);
        hx.lineTo(X + Math.cos(an) * l, Y + Math.sin(an) * l);
        hx.stroke();
      });
    }
    TX.asfalto = toLinearTex(c, maxAnisotropy);
    TXN.asfalto = makeHeightToNormal(hc, 2.8, maxAnisotropy);
  }

  return { TX, TXN, TXR };
}
