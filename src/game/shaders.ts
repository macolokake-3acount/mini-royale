import * as THREE from 'three';

export function detectSoftwareGl(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export const GLN_BASE = `
float h21(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*vn(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return v;}
`;

/**
 * World-space triplanar PBR injector for MeshStandardMaterial.
 * Projects albedo (tw), tangent-space normal map (tn), and optional roughness map (tr)
 * cleanly without UV stretching on scaled boxes or InstancedMesh props.
 */
export function mundoPBR(
  mat: THREE.MeshStandardMaterial,
  texColor: THREE.Texture,
  scale: number,
  texNormal?: THREE.Texture,
  normalStrength = 0.85,
  texRoughness?: THREE.Texture
): THREE.MeshStandardMaterial {
  const prevCompile = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey ? mat.customProgramCacheKey() : '';
  const hasN = !!texNormal;
  const hasR = !!texRoughness;

  mat.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) prevCompile(shader, renderer);
    shader.uniforms.tw = { value: texColor };
    shader.uniforms.te = { value: scale };
    if (hasN) {
      shader.uniforms.tn = { value: texNormal };
      shader.uniforms.tns = { value: normalStrength };
    }
    if (hasR) {
      shader.uniforms.tr = { value: texRoughness };
    }

    shader.vertexShader =
      `varying vec3 vWp;varying vec3 vWn;varying vec3 vVX;varying vec3 vVY;varying vec3 vVZ;\n` +
      shader.vertexShader.replace(
        '#include <fog_vertex>',
        `#include <fog_vertex>
        vec4 wp_ = vec4(transformed, 1.0);
        vec3 wn_ = normal;
        #ifdef USE_INSTANCING
          wp_ = instanceMatrix * wp_;
          wn_ = mat3(instanceMatrix) * wn_;
        #endif
        vWp = (modelMatrix * wp_).xyz;
        vWn = normalize(mat3(modelMatrix) * wn_);
        vVX = normalize(mat3(viewMatrix) * vec3(1.0, 0.0, 0.0));
        vVY = normalize(mat3(viewMatrix) * vec3(0.0, 1.0, 0.0));
        vVZ = normalize(mat3(viewMatrix) * vec3(0.0, 0.0, 1.0));`
      );

    let fragPrefix = `uniform sampler2D tw;uniform float te;varying vec3 vWp;varying vec3 vWn;varying vec3 vVX;varying vec3 vVY;varying vec3 vVZ;\n`;
    if (hasN) fragPrefix += `uniform sampler2D tn;uniform float tns;\n`;
    if (hasR) fragPrefix += `uniform sampler2D tr;\n`;

    let frag = fragPrefix + shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      vec3 an = abs(vWn);
      vec3 tb = pow(an, vec3(4.0));
      tb /= max(tb.x + tb.y + tb.z, 0.0001);
      vec2 uvX = vWp.zy * te;
      vec2 uvY = vWp.xz * te;
      vec2 uvZ = vWp.xy * te;
      vec3 colTri = texture2D(tw, uvX).rgb * tb.x + texture2D(tw, uvY).rgb * tb.y + texture2D(tw, uvZ).rgb * tb.z;
      diffuseColor.rgb *= colTri * 1.08;`
    );

    if (hasR) {
      frag = frag.replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float rTri = texture2D(tr, vWp.zy * te).r * tb.x + texture2D(tr, vWp.xz * te).r * tb.y + texture2D(tr, vWp.xy * te).r * tb.z;
        roughnessFactor = clamp(roughnessFactor * (0.55 + rTri * 0.65), 0.12, 1.0);`
      );
    }

    if (hasN) {
      frag = frag.replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        vec2 nX = texture2D(tn, vWp.zy * te).xy * 2.0 - 1.0;
        vec2 nY = texture2D(tn, vWp.xz * te).xy * 2.0 - 1.0;
        vec2 nZ = texture2D(tn, vWp.xy * te).xy * 2.0 - 1.0;
        vec3 wPerturb = normalize(
          vWn
          + (vec3(0.0, nX.y, nX.x) * tb.x
          +  vec3(nY.x, 0.0, nY.y) * tb.y
          +  vec3(nZ.x, nZ.y, 0.0) * tb.z) * tns
        );
        normal = normalize(wPerturb.x * vVX + wPerturb.y * vVY + wPerturb.z * vVZ);`
      );
    }

    shader.fragmentShader = frag;
  };

  mat.customProgramCacheKey = () => `mundoPBR_${prevKey}_${hasN ? 1 : 0}_${hasR ? 1 : 0}`;
  mat.needsUpdate = true;
  return mat;
}

export function swayPBR(
  mat: THREE.MeshStandardMaterial,
  uT: { value: number },
  amp: number,
  key: string
): THREE.MeshStandardMaterial {
  const prevCompile = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey ? mat.customProgramCacheKey() : '';

  mat.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) prevCompile(shader, renderer);
    shader.uniforms.uT = uT;
    shader.uniforms.uSw = { value: amp };

    shader.vertexShader =
      `uniform float uT;uniform float uSw;\n` +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `vec4 mvPosition = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          mvPosition = instanceMatrix * mvPosition;
        #endif
        vec3 wq = (modelMatrix * mvPosition).xyz;
        float ph = uT * 1.45 + wq.x * 0.13 + wq.z * 0.11;
        float kk = uSw * max(0.0, transformed.y + 2.0);
        mvPosition.x += sin(ph) * kk;
        mvPosition.z += cos(ph * 0.83) * kk * 0.6;
        mvPosition = modelViewMatrix * mvPosition;
        gl_Position = projectionMatrix * mvPosition;`
      );
  };

  mat.customProgramCacheKey = () => `swayPBR_${key}_${prevKey}`;
  mat.needsUpdate = true;
  return mat;
}

export function createTerrainMaterial(opts: {
  TX: Record<string, THREE.Texture>;
  TXN: Record<string, THREE.Texture>;
  TU: {
    uT: { value: number };
    uPl: { value: THREE.Vector3 };
    uRd: { value: THREE.Vector4[] };
    uTn: { value: THREE.Vector3[] };
  };
  SNW: { value: THREE.Vector3 };
  GLN: string;
}): THREE.MeshStandardMaterial {
  const { TX, TXN, TU, SNW, GLN } = opts;
  const tMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.02,
    envMapIntensity: 0.42,
    polygonOffset: true,
    polygonOffsetFactor: 2,
    polygonOffsetUnits: 4,
  });

  tMat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      tg: { value: TX.suelo },
      tgn: { value: TXN.suelo },
      trc: { value: TX.roca },
      trcn: { value: TXN.roca },
      tas: { value: TX.asfalto },
      tasn: { value: TXN.asfalto },
      uT: TU.uT,
      uRd: TU.uRd,
      uTn: TU.uTn,
      uSn: SNW,
    });

    s.vertexShader =
      `varying vec3 vWp;varying vec3 vWn;varying vec3 vVX;varying vec3 vVY;varying vec3 vVZ;\n` +
      s.vertexShader.replace(
        '#include <fog_vertex>',
        `#include <fog_vertex>
        vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vWn = normalize(mat3(modelMatrix) * normal);
        vVX = normalize(mat3(viewMatrix) * vec3(1.0, 0.0, 0.0));
        vVY = normalize(mat3(viewMatrix) * vec3(0.0, 1.0, 0.0));
        vVZ = normalize(mat3(viewMatrix) * vec3(0.0, 0.0, 1.0));`
      );

    s.fragmentShader =
      `uniform sampler2D tg;uniform sampler2D tgn;uniform sampler2D trc;uniform sampler2D trcn;uniform sampler2D tas;uniform sampler2D tasn;
      uniform vec3 uSn;uniform float uT;uniform vec4 uRd[9];uniform vec3 uTn[9];
      varying vec3 vWp;varying vec3 vWn;varying vec3 vVX;varying vec3 vVY;varying vec3 vVZ;\n` +
      GLN +
      `\n` +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          vec2 p = vWp.xz;
          float h = vWp.y;
          float sl = 1.0 - clamp(vWn.y, 0.0, 1.0);

          // Multi-scale soil & grass detail
          float t1 = texture2D(tg, p * 0.14).r;
          float t2 = texture2D(tg, p * 0.032 + 0.37).r;
          float t3 = texture2D(tg, p * 0.58 + 0.19).r;
          float dt = t1 * 0.45 + t2 * 0.35 + t3 * 0.20;

          vec3 c = grassCol(p) * (0.72 + 0.38 * dt);
          // Subtle rich humus patches
          float hum = smoothstep(0.62, 0.85, vn(p * 0.09 + 3.1));
          c = mix(c, vec3(0.24, 0.34, 0.14) * (0.8 + 0.4 * t1), hum * 0.35);

          // Sand (dry & wet near shoreline)
          float wetMask = 1.0 - smoothstep(-0.15, 0.65, h);
          vec3 drySand = vec3(0.92, 0.83, 0.59) * (0.86 + 0.20 * t1);
          vec3 wetSand = drySand * vec3(0.62, 0.58, 0.52);
          vec3 sand = mix(drySand, wetSand, wetMask);

          // Triplanar Rock for cliffs & high peaks
          vec3 rkTri = texture2D(trc, p * 0.09).rgb * 0.5 +
                       texture2D(trc, vec2(vWp.x + vWp.z, vWp.y) * 0.11).rgb * 0.5;
          vec3 rock = vec3(0.48, 0.46, 0.44) * (0.65 + 0.65 * rkTri.r);

          // Dirt trails
          vec3 dirt = vec3(0.58, 0.46, 0.33) * (0.75 + 0.36 * t1);
          float rd = 1e5;
          for(int i = 0; i < 9; i++){
            vec2 a = uRd[i].xy, b = uRd[i].zw, pa = p - a, ba = b - a;
            float k = clamp(dot(pa, ba) / max(dot(ba, ba), 1.0), 0.0, 1.0);
            rd = min(rd, length(pa - ba * k));
          }
          float rw = 2.4 + (vn(p * 0.15) - 0.5) * 1.6;
          float rdMask = (1.0 - smoothstep(rw, rw + 1.3, rd)) * 0.92;
          c = mix(c, dirt, rdMask);

          // Town streets & asphalt
          float tn = 1e5; vec2 loc = vec2(0.0); float half_ = 0.0;
          for(int i = 0; i < 9; i++){
            vec2 q_ = p - uTn[i].xy;
            float e_ = max(abs(q_.x), abs(q_.y)) - uTn[i].z;
            if(e_ < tn){ tn = e_; loc = q_; half_ = uTn[i].z; }
          }
          float stMask = 0.0;
          if(tn < 0.0){
            float S_ = half_ > 50.0 ? 19.0 : 18.0;
            vec2 gq = abs(mod(loc, S_) - S_ * 0.5);
            float st = max(step(S_ * 0.5 - 2.1, gq.x), step(S_ * 0.5 - 2.1, gq.y));
            stMask = st;
            float asp = texture2D(tas, p * 0.18).r;
            vec3 pav = vec3(0.58, 0.59, 0.62) * (0.85 + 0.22 * t1);
            vec3 road = vec3(0.18, 0.19, 0.22) * (0.75 + 0.45 * asp);
            c = mix(pav, road, st);
            float ln = max(
              step(S_ * 0.5 - 0.12, gq.x) * step(0.5, fract(p.y * 0.28)),
              step(S_ * 0.5 - 0.12, gq.y) * step(0.5, fract(p.x * 0.28))
            );
            c = mix(c, vec3(0.95, 0.80, 0.26), ln);
          }

          float rockMask = max(smoothstep(0.36, 0.58, sl), smoothstep(9.0, 11.2, h) * 0.88);
          c = mix(c, rock, rockMask);

          // High peak snow & Christmas snowy zone
          float peakSnow = smoothstep(29.0, 38.0, h + (t2 - 0.5) * 9.0);
          float sn_ = 1.0 - smoothstep(uSn.z * 0.62, uSn.z, length(p - uSn.xy) + (t2 - 0.5) * 14.0);
          float snowMask = clamp(max(peakSnow, sn_ * 0.96), 0.0, 1.0);
          vec3 snowCol = vec3(0.93, 0.96, 1.0) * (0.90 + 0.12 * t1);
          c = mix(c, snowCol, snowMask);

          // Beach sand transition
          float sandMask = 1.0 - smoothstep(0.9, 1.8, h + (t2 - 0.5) * 0.5);
          c = mix(c, sand, sandMask);

          // Shoreline animated seafoam
          float fo = smoothstep(0.24, 0.0, abs(h + 0.12 + 0.07 * sin(uT * 1.7 + p.x * 0.25 + p.y * 0.18)));
          c = mix(c, vec3(0.96, 0.99, 1.0), fo * 0.72);

          diffuseColor.rgb *= c;`
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          float wetR = (1.0 - smoothstep(-0.15, 0.65, vWp.y)) * (1.0 - smoothstep(0.9, 1.8, vWp.y));
          roughnessFactor = mix(0.88, 0.22, wetR);
          roughnessFactor = mix(roughnessFactor, 0.68, stMask * 0.7);
          roughnessFactor = mix(roughnessFactor, 0.45, snowMask * 0.6);`
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          vec2 ng = texture2D(tgn, vWp.xz * 0.22).xy * 2.0 - 1.0;
          vec2 nr = texture2D(trcn, vec2(vWp.x + vWp.z, vWp.y) * 0.11).xy * 2.0 - 1.0;
          vec2 na = texture2D(tasn, vWp.xz * 0.20).xy * 2.0 - 1.0;
          vec2 nMix = mix(ng * 0.55, nr * 1.15, clamp(rockMask, 0.0, 1.0));
          nMix = mix(nMix, na * 0.5, stMask);
          vec3 wN = normalize(vWn + vec3(nMix.x, 0.0, nMix.y));
          normal = normalize(wN.x * vVX + wN.y * vVY + wN.z * vVZ);`
        );
  };
  tMat.customProgramCacheKey = () => 'terrenoPBR_v2';
  return tMat;
}

export function createWaterMaterial(opts: {
  TX: Record<string, THREE.Texture>;
  TXN: Record<string, THREE.Texture>;
  uT: { value: number };
  GLN: string;
}): THREE.MeshStandardMaterial {
  const { TX, TXN, uT, GLN } = opts;
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.09,
    metalness: 0.14,
    envMapIntensity: 1.55,
    transparent: true,
    opacity: 0.94,
  });

  mat.onBeforeCompile = (s) => {
    s.uniforms.uT = uT;
    s.uniforms.tw = { value: TX.agua };
    s.uniforms.tn = { value: TXN.agua };

    s.vertexShader =
      `uniform float uT;varying vec3 vWp;varying vec3 vVX;varying vec3 vVY;varying vec3 vVZ;\n` +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec4 wp0 = modelMatrix * vec4(transformed, 1.0);
        transformed.y += sin(wp0.x * 0.16 + uT * 1.8) * 0.045 + cos(wp0.z * 0.19 - uT * 1.45) * 0.035;`
      ).replace(
        '#include <fog_vertex>',
        `#include <fog_vertex>
        vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vVX = normalize(mat3(viewMatrix) * vec3(1.0, 0.0, 0.0));
        vVY = normalize(mat3(viewMatrix) * vec3(0.0, 1.0, 0.0));
        vVZ = normalize(mat3(viewMatrix) * vec3(0.0, 0.0, 1.0));`
      );

    s.fragmentShader =
      `uniform float uT;uniform sampler2D tw;uniform sampler2D tn;varying vec3 vWp;varying vec3 vVX;varying vec3 vVY;varying vec3 vVZ;\n` +
      GLN +
      `\n` +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          vec2 wp = vWp.xz;
          float th = Hh(wp);
          float depth = max(0.0, -0.2 - th);
          float shallow = 1.0 - smoothstep(0.0, 3.6, depth);
          float mid = 1.0 - smoothstep(2.0, 10.0, depth);
          vec3 deepCol = vec3(0.025, 0.16, 0.36);
          vec3 midCol = vec3(0.05, 0.38, 0.62);
          vec3 shallowCol = vec3(0.14, 0.68, 0.72);
          vec3 wCol = mix(deepCol, midCol, mid);
          wCol = mix(wCol, shallowCol, shallow);

          // Caustic shimmer in shallow water
          float caus = texture2D(tw, wp * 0.08 + vec2(uT * 0.025, uT * 0.018)).r
                     * texture2D(tw, wp * 0.11 - vec2(uT * 0.019, -uT * 0.022)).r;
          wCol += vec3(0.18, 0.32, 0.34) * caus * shallow * 0.9;

          // Animated shoreline foam
          float wave = sin(depth * 9.0 - uT * 2.8 + vn(wp * 0.25) * 3.0);
          float foamBand = smoothstep(0.65, 0.0, depth) * smoothstep(-0.2, 0.7, wave);
          float edgeFoam = smoothstep(0.22, 0.0, depth);
          float foam = clamp(foamBand * 0.65 + edgeFoam * 0.9, 0.0, 1.0);
          wCol = mix(wCol, vec3(0.94, 0.98, 1.0), foam);

          diffuseColor.rgb = wCol;
          diffuseColor.a = mix(0.84, 0.97, clamp(depth * 0.35 + foam, 0.0, 1.0));`
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          vec2 uv1 = vWp.xz * 0.085 + vec2(uT * 0.032, uT * 0.021);
          vec2 uv2 = vWp.xz * 0.19 - vec2(uT * 0.024, uT * 0.035);
          vec2 n1 = texture2D(tn, uv1).xy * 2.0 - 1.0;
          vec2 n2 = texture2D(tn, uv2).xy * 2.0 - 1.0;
          vec2 nW = (n1 + n2 * 0.75) * 0.42;
          vec3 wN = normalize(vec3(nW.x, 1.0, nW.y));
          normal = normalize(wN.x * vVX + wN.y * vVY + wN.z * vVZ);`
        );
  };

  mat.customProgramCacheKey = () => 'aguaPBR_v2';
  return mat;
}

export function createSkyMaterial(
  SKU: {
    c1: { value: THREE.Color };
    c2: { value: THREE.Color };
    c3: { value: THREE.Color };
    sd: { value: THREE.Vector3 };
    t: { value: number };
  },
  GLN: string
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: SKU,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform vec3 c1,c2,c3,sd;uniform float t;varying vec3 vD;${GLN}
    void main(){
      vec3 d = normalize(vD);
      float y = max(d.y, 0.0);
      vec3 c = y < 0.35 ? mix(c3, c2, y / 0.35) : mix(c2, c1, (y - 0.35) / 0.65);

      // Atmospheric horizon haze glow
      float horiz = pow(1.0 - y, 5.0);
      c = mix(c, c3 * 1.06, horiz * 0.45);

      // Sun disc + Mie scattering aureole
      float lum = clamp(dot(c3, vec3(0.3, 0.5, 0.2)) * 1.25, 0.22, 1.0);
      float s = max(dot(d, sd), 0.0);
      c += vec3(1.0, 0.90, 0.72) * (pow(s, 6.0) * 0.16 + pow(s, 36.0) * 0.28 + pow(s, 950.0) * 2.2) * lum;

      // Multi-layered volumetric-feel clouds with sun silver-lining
      if(d.y > 0.0){
        vec2 uv1 = d.xz / (d.y + 0.14) * 1.35 + vec2(t * 0.0055, t * 0.0018);
        vec2 uv2 = d.xz / (d.y + 0.20) * 2.6 - vec2(t * 0.003, -t * 0.002);
        float n1 = fbm(uv1);
        float n2 = fbm(uv2);
        float cl = smoothstep(0.47, 0.74, n1 * 0.75 + n2 * 0.25) * smoothstep(0.0, 0.20, d.y);
        float shade = smoothstep(0.42, 0.86, fbm(uv1 * 1.7 + 3.0));
        vec3 cloudDark = mix(c2 * 0.85, vec3(0.76, 0.83, 0.94), 0.65);
        vec3 cloudLit = vec3(1.0, 0.98, 0.95) + vec3(0.18, 0.14, 0.08) * pow(s, 4.0);
        vec3 cc = mix(cloudDark, cloudLit, shade) * lum;
        c = mix(c, cc, cl * 0.88);
      }
      gl_FragColor = vec4(c, 1.0);
    }`,
  });
}

export function createStormMaterial(uT: { value: number }, GLN: string, outer = false): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uT },
    transparent: true,
    depthWrite: false,
    side: outer ? THREE.BackSide : THREE.DoubleSide,
    fog: false,
    vertexShader: `varying vec2 vUv;varying vec3 vWp;void main(){vUv=uv;vWp=(modelMatrix*vec4(position,1.0)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader: `uniform float uT;varying vec2 vUv;varying vec3 vWp;${GLN}
    void main(){
      vec2 p = vec2(vUv.x * 24.0 + uT * 0.14, vUv.y * 5.0 + uT * 0.35);
      float n = fbm(p);
      float streak = smoothstep(0.55, 0.92, fbm(vec2(vUv.x * 42.0 - uT * 0.2, vUv.y * 12.0 + uT * 1.4)));
      float bot = smoothstep(0.0, 0.14, vUv.y) * (1.0 - smoothstep(0.82, 1.0, vUv.y));
      vec3 col = mix(vec3(0.36, 0.08, 0.72), vec3(0.78, 0.35, 1.0), n);
      col += vec3(0.85, 0.65, 1.0) * streak * 0.65;
      float alpha = (${outer ? '0.24' : '0.36'} + n * 0.16 + streak * 0.14) * bot;
      gl_FragColor = vec4(col, alpha);
    }`,
  });
}

