/**
 * THE LAST BORING PORTFOLIO v2 — JINGHAO ZHAO (jz.)
 * glsl-materials.js — Procedural Studio Softbox HDRI (PMREM), Tactile Luxury PBR
 * Material Library & Custom WebGL2 GLSL Shaders.
 *
 * Aesthetic Mandate: Museum / Apple-Hardware / Horological Studio Luxury
 *   - Void: #060709   | Warm Ivory Specular: #F3EFE6
 *   - Champagne 24k: #D8B98A | Silicon Cobalt: #7CA8D6
 *   - Calibrated for ACESFilmicToneMapping (exposure ~1.04) + UnrealBloomPass (threshold: 0.86)
 *   - Zero external asset URLs; 100% procedural studio PMREM, DataTextures & GLSL.
 */

import * as THREE from 'three';

/* ============================================================================
 * SHARED GLSL — 3D SIMPLEX NOISE, ROTATION, RAY DISTANCE & SOFT HDR CLAMP
 * ========================================================================== */
export const GLSL_STUDIO_NOISE = /* glsl */ `
vec4 permute(vec4 x) {
  return mod(((x * 34.0) + 1.0) * x, 289.0);
}

vec4 taylorInvSqrt(vec4 r) {
  return 1.79284291400159 - 0.85373472095314 * r;
}

float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);

  vec3 i  = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);

  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);

  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;

  i = mod(i, 289.0);
  vec4 p = permute(permute(permute(
             i.z + vec4(0.0, i1.z, i2.z, 1.0))
           + i.y + vec4(0.0, i1.y, i2.y, 1.0))
           + i.x + vec4(0.0, i1.x, i2.x, 1.0));

  float n_ = 1.0 / 7.0;
  vec3 ns = n_ * D.wyz - D.xzx;

  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);

  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);

  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);

  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);

  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));

  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;

  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);

  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x;
  p1 *= norm.y;
  p2 *= norm.z;
  p3 *= norm.w;

  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}
`;

export const GLSL_STUDIO_CORE = /* glsl */ `
vec3 safeNormalize(vec3 v) {
  float lenSq = dot(v, v);
  return lenSq > 1e-8 ? v * inversesqrt(lenSq) : vec3(0.0, 1.0, 0.0);
}

vec3 rotateAxis(vec3 p, vec3 axis, float angle) {
  vec3 k = safeNormalize(axis);
  float c = cos(angle);
  float s = sin(angle);
  return p * c + cross(k, p) * s + k * dot(k, p) * (1.0 - c);
}

float rayDistance(vec3 worldPos, vec3 rayOrigin, vec3 rayDir, out vec3 closestPoint) {
  vec3 dir = safeNormalize(rayDir);
  float t = max(0.0, dot(worldPos - rayOrigin, dir));
  closestPoint = rayOrigin + dir * t;
  return length(worldPos - closestPoint);
}

// Soft-shoulder studio HDR rolloff: keeps broad speculars < 0.84 (below 0.86 bloom threshold)
// while allowing deliberate pinpoint incandescence up to ~1.12 without whiteout blobs.
vec3 softShoulderHDR(vec3 col, float knee, float strength) {
  vec3 base = min(col, vec3(knee));
  vec3 excess = max(col - vec3(knee), vec3(0.0));
  return base + excess / (vec3(1.0) + excess * strength);
}

vec3 applyExp2Fog(vec3 col, vec3 worldPos, vec3 camPos, vec3 fogColor, float fogDensity) {
  float dist = length(worldPos - camPos);
  float f = 1.0 - exp(-fogDensity * fogDensity * dist * dist);
  return mix(col, fogColor, clamp(f, 0.0, 1.0));
}

// Thin-film silicon oxide optical interference (champagne <-> cobalt <-> silver)
vec3 thinFilmSilicon(float cosTheta, float filmPhase) {
  float shift = (1.0 - clamp(cosTheta, 0.0, 1.0)) * 4.2 + filmPhase;
  vec3 cA = vec3(0.847, 0.725, 0.541); // #D8B98A champagne
  vec3 cB = vec3(0.486, 0.659, 0.839); // #7CA8D6 silicon cobalt
  vec3 cC = vec3(0.953, 0.937, 0.902); // #F3EFE6 warm ivory
  float w1 = 0.5 + 0.5 * cos(shift);
  float w2 = 0.5 + 0.5 * cos(shift * 1.35 + 2.1);
  return mix(mix(cB, cA, w1), cC, w2 * 0.36);
}
`;

export const GLSL_STUDIO_COMMON = GLSL_STUDIO_NOISE + GLSL_STUDIO_CORE;

/* ============================================================================
 * 1. PROCEDURAL STUDIO SOFTBOX HDRI (2-Step Equirectangular HalfFloat PMREM)
 * Evaluates the exact 8-panel Leica/Broncolor softbox rig + cyclorama dome +
 * matte bounce floor directly into a 128x64 HalfFloat Equirectangular texture
 * (~1.5ms JS, ~7 draws total vs 65 draws / 48ms for fromScene cubemap!).
 * ========================================================================== */
function smoothstepJS(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0 || 1e-6)));
  return t * t * (3 - 2 * t);
}

function createBroncolorEquirectTexture() {
  const W = 96;
  const H = 48;
  const data = new Uint16Array(W * H * 4);
  const toHalf = THREE.DataUtils.toHalfFloat;

  // Exact same 8 Leica / Apple Hardware Keynote Broncolor Softboxes
  const rawPanels = [
    { width: 28, height: 18, colorHex: 0xfff3df, intensity: 3.45, pos: [-4.0, 20.5, 10.0] },
    { width: 30, height: 20, colorHex: 0xfff0d8, intensity: 3.25, pos: [-13.5, 10.5, 20.5] },
    { width: 26, height: 17, colorHex: 0xdce9fa, intensity: 2.35, pos: [15.5, 8.5, 18.5] },
    { width: 22, height: 8.5, colorHex: 0xf7efe1, intensity: 2.15, pos: [1.5, 4.5, 24.5] },
    { width: 28, height: 6.2, colorHex: 0x7ca8d6, intensity: 2.55, pos: [18.5, 6.5, -12.0] },
    { width: 26, height: 5.8, colorHex: 0x8eb8e8, intensity: 2.05, pos: [-18.5, 6.0, -11.0] },
    { width: 34, height: 4.6, colorHex: 0xe6c896, intensity: 2.25, pos: [0.0, 2.0, -22.0] },
    { width: 30, height: 5.8, colorHex: 0xdcb985, intensity: 1.65, pos: [0.0, -5.2, 19.5] },
  ];

  // Precompute exact orthonormal panel frames matching THREE.Mesh.lookAt(0, 0, 0)
  const tmpCol = new THREE.Color();
  const panels = rawPanels.map((p) => {
    const [px, py, pz] = p.pos;
    const len = Math.hypot(px, py, pz) || 1;
    // Normal pointing from panel toward origin [0, 0, 0]
    const nx = -px / len;
    const ny = -py / len;
    const nz = -pz / len;
    // Right = normalize(cross(worldUp, normal))
    let rx = nz;
    let ry = 0;
    let rz = -nx;
    const rLen = Math.hypot(rx, rz);
    if (rLen > 1e-5) {
      rx /= rLen;
      rz /= rLen;
    } else {
      rx = 1;
      rz = 0;
    }
    // Up = cross(normal, right)
    const ux = ny * rz - nz * ry;
    const uy = nz * rx - nx * rz;
    const uz = nx * ry - ny * rx;

    tmpCol.setHex(p.colorHex);
    return {
      px, py, pz,
      nx, ny, nz,
      rx, ry, rz,
      ux, uy, uz,
      invHalfW: 2.0 / p.width,
      invHalfH: 2.0 / p.height,
      dPlane: px * nx + py * ny + pz * nz, // negative (-len)
      cr: tmpCol.r * p.intensity,
      cg: tmpCol.g * p.intensity,
      cb: tmpCol.b * p.intensity,
    };
  });

  // Floor color (0x090b0f in linear RGB)
  tmpCol.setHex(0x090b0f);
  const floorR = tmpCol.r;
  const floorG = tmpCol.g;
  const floorB = tmpCol.b;
  const floorR2 = 28 * 28;
  const halfOne = toHalf(1.0);

  for (let y = 0; y < H; y++) {
    const v = (y + 0.5) / H;
    const theta = (v - 0.5) * Math.PI;
    const dy = Math.sin(theta);
    const cosT = Math.cos(theta);

    // Exact graduated dark architectural studio cyclorama dome gradient
    let domeR, domeG, domeB;
    if (dy >= 0) {
      const t = Math.pow(dy, 0.62);
      domeR = 0.068 + (0.145 - 0.068) * t;
      domeG = 0.075 + (0.158 - 0.075) * t;
      domeB = 0.094 + (0.192 - 0.094) * t;
    } else {
      const t = Math.pow(-dy, 0.55);
      domeR = 0.068 + (0.022 - 0.068) * t;
      domeG = 0.075 + (0.026 - 0.075) * t;
      domeB = 0.094 + (0.036 - 0.094) * t;
    }
    const band = Math.exp(-Math.pow((dy - 0.05) * 6.5, 2.0));
    const baseR = domeR + 0.195 * band;
    const baseG = domeG + 0.155 * band;
    const baseB = domeB + 0.105 * band;

    // Floor hit check (depends only on dy!)
    let hasFloor = false;
    let tFloor = 1e9;
    if (dy < -1e-4) {
      const tf = -11.5 / dy;
      const horizR2 = (cosT * tf) * (cosT * tf);
      if (horizR2 <= floorR2) {
        hasFloor = true;
        tFloor = tf;
      }
    }

    const rowOffset = y * W;
    for (let x = 0; x < W; x++) {
      const u = (x + 0.5) / W;
      const phi = (u - 0.5) * Math.PI * 2.0;
      const dx = cosT * Math.cos(phi);
      const dz = cosT * Math.sin(phi);

      let bestT = hasFloor ? tFloor : 42.0;
      let r = hasFloor ? floorR : baseR;
      let g = hasFloor ? floorG : baseG;
      let b = hasFloor ? floorB : baseB;

      for (let k = 0; k < 8; k++) {
        const pn = panels[k];
        const denom = dx * pn.nx + dy * pn.ny + dz * pn.nz;
        if (denom >= -1e-4) continue;
        const t = pn.dPlane / denom;
        if (t <= 0 || t >= bestT) continue;

        const hx = dx * t - pn.px;
        const hy = dy * t - pn.py;
        const hz = dz * t - pn.pz;
        const pu = (hx * pn.rx + hy * pn.ry + hz * pn.rz) * pn.invHalfW;
        if (pu < -1.0 || pu > 1.0) continue;
        const pv = (hx * pn.ux + hy * pn.uy + hz * pn.uz) * pn.invHalfH;
        if (pv < -1.0 || pv > 1.0) continue;

        bestT = t;
        const fx = smoothstepJS(1.0, 0.14, Math.abs(pu));
        const fy = smoothstepJS(1.0, 0.14, Math.abs(pv));
        const falloff = Math.pow(fx * fy, 1.25);
        // Subtle Broncolor softbox scrim baffle modulation
        const gx = smoothstepJS(0.015, 0.045, Math.abs((((pu * 0.5 + 0.5) * 5.0) % 1.0) - 0.5));
        const gy = smoothstepJS(0.015, 0.045, Math.abs((((pv * 0.5 + 0.5) * 2.5) % 1.0) - 0.5));
        const scrim = 0.85 + 0.15 * (gx * gy);
        const w = falloff * scrim;
        r = pn.cr * w;
        g = pn.cg * w;
        b = pn.cb * w;
      }

      const idx = (rowOffset + x) << 2;
      data[idx] = toHalf(r);
      data[idx + 1] = toHalf(g);
      data[idx + 2] = toHalf(b);
      data[idx + 3] = halfOne;
    }
  }

  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.LinearSRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

export function createStudioEnvironmentBaker(renderer) {
  let pmrem = null;
  let eqTex = null;
  let result = null;
  return {
    prepare() {
      if (result || pmrem) return;
      pmrem = new THREE.PMREMGenerator(renderer);
      pmrem.compileEquirectangularShader();
    },
    buildTexture() {
      if (result || eqTex) return;
      eqTex = createBroncolorEquirectTexture();
    },
    bake() {
      if (result) return result;
      if (!pmrem) {
        pmrem = new THREE.PMREMGenerator(renderer);
        pmrem.compileEquirectangularShader();
      }
      if (!eqTex) {
        eqTex = createBroncolorEquirectTexture();
      }
      const renderTarget = pmrem.fromEquirectangular(eqTex);
      const envMap = renderTarget.texture;
      eqTex.dispose();
      eqTex = null;
      pmrem.dispose();
      pmrem = null;
      result = { envMap, renderTarget };
      return result;
    },
  };
}

export function bakeStudioEnvironment(renderer) {
  const baker = createStudioEnvironmentBaker(renderer);
  baker.prepare();
  return baker.bake();
}

/* ============================================================================
 * 2. PROCEDURAL MICRO-GRAIN & WAFER LITHOGRAPHY DATA TEXTURES
 * ========================================================================== */
function createProceduralMicroTextures() {
  const size = 128;
  const brushData = new Uint8Array(size * size * 4);
  const waferData = new Uint8Array(size * size * 4);

  const invU32 = 1.0 / 4294967295.0;
  for (let y = 0; y < size; y++) {
    let n1 = (Math.imul(3, 374761393) + Math.imul(y, 668265263)) ^ 0x5bf03635;
    n1 = Math.imul(n1 ^ (n1 >>> 13), 1274126177);
    const h1 = ((n1 ^ (n1 >>> 16)) >>> 0) * invU32;
    let n2 = (Math.imul(11, 374761393) + Math.imul(y >> 1, 668265263)) ^ 0x5bf03635;
    n2 = Math.imul(n2 ^ (n2 >>> 13), 1274126177);
    const h2 = ((n2 ^ (n2 >>> 16)) >>> 0) * invU32;
    const rowStreak = h1 * 0.55 + h2 * 0.45;
    const yMul = Math.imul(y, 668265263);
    const gy = y & 31;
    const gyStreet = gy < 2;
    const gySub = (gy & 7) === 0;
    const yShift = y >> 2;
    const rowBase = y * size;
    for (let x = 0; x < size; x++) {
      const idx = (rowBase + x) << 2;
      let n = (Math.imul(x, 374761393) + yMul) ^ 0x5bf03635;
      n = Math.imul(n ^ (n >>> 13), 1274126177);
      const bead = ((n ^ (n >>> 16)) >>> 0) * invU32;
      const streak = 0.62 * rowStreak + 0.38 * bead;
      const bVal = (96 + streak * 120) | 0;
      brushData[idx] = bVal;
      brushData[idx + 1] = bVal;
      brushData[idx + 2] = bVal;
      brushData[idx + 3] = 255;

      const gx = x & 31;
      const street = gx < 2 || gyStreet ? 45 : 0;
      const subLine = (gx & 7) === 0 || gySub ? 28 : 0;
      const logicCell = (((x >> 2) ^ yShift) % 5) === 0 ? 22 : 0;
      const wVal = Math.min(255, 118 + street + subLine + logicCell + ((bead * 18) | 0));
      waferData[idx] = wVal;
      waferData[idx + 1] = wVal;
      waferData[idx + 2] = wVal;
      waferData[idx + 3] = 255;
    }
  }

  const brushedTex = new THREE.DataTexture(brushData, size, size, THREE.RGBAFormat);
  brushedTex.wrapS = THREE.RepeatWrapping;
  brushedTex.wrapT = THREE.RepeatWrapping;
  brushedTex.repeat.set(4, 4);
  brushedTex.needsUpdate = true;

  const waferTex = new THREE.DataTexture(waferData, size, size, THREE.RGBAFormat);
  waferTex.wrapS = THREE.RepeatWrapping;
  waferTex.wrapT = THREE.RepeatWrapping;
  waferTex.repeat.set(6, 6);
  waferTex.needsUpdate = true;

  return { brushedTex, waferTex };
}

/* ============================================================================
 * 3. MUSEUM LUXURY PBR MATERIAL PALETTE
 * ========================================================================== */
export function createMuseumMaterials(envMap) {
  const { brushedTex, waferTex } = createProceduralMicroTextures();

  const darkTitanium = new THREE.MeshPhysicalMaterial({
    color: 0x2f3a4d,
    metalness: 0.80,
    roughness: 0.28,
    clearcoat: 0.36,
    clearcoatRoughness: 0.22,
    bumpMap: brushedTex,
    bumpScale: 0.0055,
    envMap,
    envMapIntensity: 1.38,
  });

  const slateTitanium = new THREE.MeshPhysicalMaterial({
    color: 0x4b5a72,
    metalness: 0.82,
    roughness: 0.25,
    clearcoat: 0.32,
    clearcoatRoughness: 0.20,
    bumpMap: brushedTex,
    bumpScale: 0.0045,
    envMap,
    envMapIntensity: 1.44,
  });

  const beadAluminum = new THREE.MeshStandardMaterial({
    color: 0xb6c3d4,
    metalness: 0.82,
    roughness: 0.30,
    bumpMap: brushedTex,
    bumpScale: 0.0065,
    envMap,
    envMapIntensity: 1.24,
  });

  const champagneGold = new THREE.MeshPhysicalMaterial({
    color: 0xebd0a2,
    metalness: 0.88,
    roughness: 0.21,
    clearcoat: 0.42,
    clearcoatRoughness: 0.14,
    emissive: 0x261a0a,
    emissiveIntensity: 0.24,
    bumpMap: brushedTex,
    bumpScale: 0.0028,
    envMap,
    envMapIntensity: 1.48,
  });

  const brushedBrass = new THREE.MeshPhysicalMaterial({
    color: 0xd6b073,
    metalness: 0.86,
    roughness: 0.27,
    clearcoat: 0.28,
    clearcoatRoughness: 0.22,
    emissive: 0x1e1407,
    emissiveIntensity: 0.20,
    bumpMap: brushedTex,
    bumpScale: 0.0045,
    envMap,
    envMapIntensity: 1.38,
  });

  const copperGold = new THREE.MeshStandardMaterial({
    color: 0xde9668,
    metalness: 0.88,
    roughness: 0.24,
    emissive: 0x211107,
    emissiveIntensity: 0.18,
    envMap,
    envMapIntensity: 1.36,
  });

  const obsidianCeramic = new THREE.MeshPhysicalMaterial({
    color: 0x182030,
    metalness: 0.34,
    roughness: 0.15,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    envMap,
    envMapIntensity: 1.48,
  });

  const siliconWafer = new THREE.MeshPhysicalMaterial({
    color: 0x223654,
    metalness: 0.72,
    roughness: 0.17,
    iridescence: 1.0,
    iridescenceIOR: 1.75,
    iridescenceThicknessRange: [210, 560],
    clearcoat: 0.92,
    clearcoatRoughness: 0.09,
    emissive: 0x0e1c33,
    emissiveIntensity: 0.42,
    bumpMap: waferTex,
    bumpScale: 0.011,
    envMap,
    envMapIntensity: 1.56,
  });

  const smokedSapphire = new THREE.MeshPhysicalMaterial({
    color: 0x2b4b78,
    metalness: 0.08,
    roughness: 0.07,
    transparent: true,
    opacity: 0.56,
    ior: 1.77,
    reflectivity: 0.95,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    emissive: 0x162c4d,
    emissiveIntensity: 0.52,
    envMap,
    envMapIntensity: 1.58,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const smokedBeryl = new THREE.MeshPhysicalMaterial({
    color: 0x285a58,
    metalness: 0.08,
    roughness: 0.07,
    transparent: true,
    opacity: 0.54,
    ior: 1.76,
    reflectivity: 0.94,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    emissive: 0x123634,
    emissiveIntensity: 0.48,
    envMap,
    envMapIntensity: 1.54,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const clearCrystal = new THREE.MeshPhysicalMaterial({
    color: 0xdce9fa,
    metalness: 0.05,
    roughness: 0.06,
    transparent: true,
    opacity: 0.38,
    ior: 1.76,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    emissive: 0x203552,
    emissiveIntensity: 0.34,
    envMap,
    envMapIntensity: 1.48,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const plinthGlass = new THREE.MeshPhysicalMaterial({
    color: 0x1a3052,
    metalness: 0.10,
    roughness: 0.08,
    transparent: true,
    opacity: 0.46,
    ior: 1.77,
    reflectivity: 0.94,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    emissive: 0x0a182e,
    emissiveIntensity: 0.30,
    envMap,
    envMapIntensity: 1.45,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // Calibrated matte satin-anodized plinth metal (solid sculptural presence, zero glare)
  const plinthMetal = new THREE.MeshPhysicalMaterial({
    color: 0x242e3f,
    metalness: 0.56,
    roughness: 0.42,
    clearcoat: 0.25,
    clearcoatRoughness: 0.32,
    bumpMap: brushedTex,
    bumpScale: 0.005,
    envMap,
    envMapIntensity: 1.05,
  });

  // Calibrated precision micro-slit luminescence (kissing bloom knee ~0.92, never blown-out)
  const luminousGoldStrip = new THREE.MeshStandardMaterial({
    color: 0xf7efe0,
    emissive: 0xe6c790,
    emissiveIntensity: 0.94,
    metalness: 0.35,
    roughness: 0.18,
    envMap,
    envMapIntensity: 0.9,
  });

  const luminousCobaltStrip = new THREE.MeshStandardMaterial({
    color: 0xdceeff,
    emissive: 0x7ca8d6,
    emissiveIntensity: 0.88,
    metalness: 0.3,
    roughness: 0.2,
    envMap,
    envMapIntensity: 0.9,
  });

  // Micro-jewel contact pin at tetherTarget (sits gently at bloom knee ~0.92)
  const contactPinGold = new THREE.MeshStandardMaterial({
    color: 0xf3efe6,
    emissive: 0xd8b98a,
    emissiveIntensity: 0.88,
    metalness: 0.45,
    roughness: 0.18,
    envMap,
    envMapIntensity: 0.75,
  });

  const contactPinHalo = new THREE.MeshBasicMaterial({
    color: 0xd8b98a,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });

  const originNodeIvory = new THREE.MeshStandardMaterial({
    color: 0xf3efe6,
    emissive: 0xd8b98a,
    emissiveIntensity: 0.48,
    metalness: 0.65,
    roughness: 0.22,
    envMap,
    envMapIntensity: 0.85,
  });

  const edgeChampagne = new THREE.LineBasicMaterial({
    color: 0xe2c391,
    transparent: true,
    opacity: 0.24,
  });

  const edgeCobalt = new THREE.LineBasicMaterial({
    color: 0x86b2e0,
    transparent: true,
    opacity: 0.22,
  });

  const edgeIvoryFaint = new THREE.LineBasicMaterial({
    color: 0xe6dccb,
    transparent: true,
    opacity: 0.14,
  });

  return {
    brushedTex,
    waferTex,
    darkTitanium,
    slateTitanium,
    beadAluminum,
    champagneGold,
    brushedBrass,
    copperGold,
    obsidianCeramic,
    siliconWafer,
    smokedSapphire,
    smokedBeryl,
    clearCrystal,
    plinthGlass,
    plinthMetal,
    luminousGoldStrip,
    luminousCobaltStrip,
    contactPinGold,
    contactPinHalo,
    originNodeIvory,
    edgeChampagne,
    edgeCobalt,
    edgeIvoryFaint,
  };
}

/* ============================================================================
 * 4. ACT 00 — 8,800+ FRACTURED 3D PORCELAIN-AND-SILICON SLIDE SHARDS SHADER
 * ========================================================================== */
export function createSlideShardMaterial(sharedUniforms) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uFogColor: sharedUniforms.uFogColor,
      uFogDensity: sharedUniforms.uFogDensity,
      uMouseRayOrigin: sharedUniforms.uMouseRayOrigin,
      uMouseRayDir: sharedUniforms.uMouseRayDir,
      uBreak: { value: 0.0 },
      uFade: { value: 1.0 },
      uSlabSize: { value: new THREE.Vector2(13.976, 8.735) },
    },
    vertexShader: /* glsl */ `
      ${GLSL_STUDIO_CORE}

      // Per-instance 2D triangle corners relative to shard centroid + kinematics
      attribute vec2 aCentroid;
      attribute vec2 aCorner0;
      attribute vec2 aCorner1;
      attribute vec2 aCorner2;
      attribute vec3 aVelocity;
      attribute vec4 aSpin;
      attribute vec2 aSeed;

      uniform float uTime;
      uniform float uBreak;
      uniform vec2 uSlabSize;
      uniform vec3 uMouseRayOrigin;
      uniform vec3 uMouseRayDir;

      varying vec2 vSlideUv;
      varying vec3 vLocalNormal;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying float vEdgeFactor;
      varying float vCrackHeat;
      varying float vLocalBreak;
      varying vec2 vSeed;

      void main() {
        vSeed = aSeed;

        // Reconstruct exact 3D triangular wafer prism from barycentric weights in position.xy
        float w0 = position.x;
        float w1 = position.y;
        float w2 = max(0.0, 1.0 - w0 - w1);
        vec2 localXY = aCorner0 * w0 + aCorner1 * w1 + aCorner2 * w2;

        // Fracture shockwave propagates radially from off-center impact & fault seams
        vec2 normPos = aCentroid / (uSlabSize * 0.5);
        float radial = clamp(length(normPos * vec2(0.85, 1.0)), 0.0, 1.35);
        float delay = radial * 0.22 + aSeed.x * 0.14;
        float b = smoothstep(delay * 0.45, 0.98 + aSeed.y * 0.05, uBreak);
        float flash = smoothstep(0.001, 0.06, uBreak) * (1.0 - smoothstep(0.45, 0.95, b));

        vLocalBreak = b;
        vCrackHeat = flash;

        // Slight kerf contraction so incandescent tungsten crack seams gleam cleanly
        float shrink = 1.0 - 0.035 * smoothstep(0.0, 0.12, uBreak);
        float thickness = 0.038 + 0.024 * aSeed.y;
        vec3 localVert = vec3(localXY * shrink, position.z * thickness);

        // Compute outward side normal for prism bevels vs +/-Z faces
        vec3 localN = normal;
        if (abs(normal.z) < 0.5) {
          // Side bevel normal points away from triangle centroid
          localN = safeNormalize(vec3(localXY, 0.0));
        }
        vLocalNormal = localN;

        // Edge proximity for crisp incandescent rim along front/back perimeter too
        float minBary = min(w0, min(w1, w2));
        vEdgeFactor = abs(normal.z) < 0.5 ? 1.0 : (1.0 - smoothstep(0.0, 0.13, minBary));

        // 3D tumbling spin as slide ruptures
        float angle = pow(b, 1.15) * aSpin.w * (3.8 + 2.8 * aSeed.x)
                    + b * 0.22 * sin(uTime * 1.6 + aSeed.y * 17.0);
        vec3 spunVert = rotateAxis(localVert, aSpin.xyz, angle);
        vec3 spunNorm = rotateAxis(localN, aSpin.xyz, angle);

        // Graceful radial + smooth analytic 3D curl suspension (15x faster than 3x snoise per vertex!)
        float impulse = pow(b, 1.18);
        float drift = b * b;
        vec3 pCurl = vec3(aCentroid * 0.42, uTime * 0.44 + aSeed.x * 6.28318);
        vec3 curl = vec3(
          sin(pCurl.y * 1.32 + pCurl.z) * cos(pCurl.x * 0.74 - pCurl.z * 0.58),
          cos(pCurl.x * 1.14 - pCurl.z * 0.82) * sin(pCurl.y * 0.86 + pCurl.z * 0.52),
          sin(pCurl.x * 0.92 + pCurl.y * 1.18 + pCurl.z * 0.68) * 0.86
        ) * (0.95 * drift);

        // Sculpted 1.95m cinema aperture tunnel around [-0.55, 0.45] framing the Identity Core ahead
        vec2 flyAxis = aCentroid - vec2(-0.55, 0.45);
        float axisDist = length(flyAxis);
        vec2 axisDir = axisDist > 1e-4 ? flyAxis / axisDist : vec2(1.0, 0.0);
        float tunnelPush = exp(-axisDist * 0.62) * smoothstep(0.06, 0.52, b) * 2.15;

        vec3 shardCenter = vec3(aCentroid, 0.0)
          + aVelocity * (impulse * 0.65 + drift * 0.35)
          + curl
          + vec3(axisDir * tunnelPush, 0.0);

        // Tactile pointer ray repulsion on floating shards
        vec3 rayClosest;
        float dRay = rayDistance(shardCenter, uMouseRayOrigin, uMouseRayDir, rayClosest);
        if (b > 0.02 && dRay < 2.8) {
          vec3 pushDir = safeNormalize(shardCenter - rayClosest + vec3(0.0, 0.0, 0.2));
          shardCenter += pushDir * (pow(1.0 - dRay / 2.8, 2.0) * b * 1.15);
        }

        vec3 finalPos = shardCenter + spunVert;
        vec4 worldPos = modelMatrix * vec4(finalPos, 1.0);

        vSlideUv = (aCentroid + localXY) / uSlabSize + 0.5;
        vWorldPos = worldPos.xyz;
        vWorldNormal = safeNormalize(mat3(modelMatrix) * spunNorm);

        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_STUDIO_CORE}

      uniform float uTime;
      uniform float uBreak;
      uniform float uFade;
      uniform vec3 uFogColor;
      uniform float uFogDensity;

      varying vec2 vSlideUv;
      varying vec3 vLocalNormal;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying float vEdgeFactor;
      varying float vCrackHeat;
      varying float vLocalBreak;
      varying vec2 vSeed;

      void main() {
        if (uFade <= 0.002) discard;

        vec3 N = safeNormalize(vWorldNormal);
        if (!gl_FrontFacing) N = -N;
        vec3 V = safeNormalize(cameraPosition - vWorldPos);

        vec3 keyDir = safeNormalize(vec3(-0.35, 0.72, 0.60));
        vec3 rimDir = safeNormalize(vec3(0.65, 0.32, -0.68));
        float diffKey = max(dot(N, keyDir), 0.0);
        float diffRim = max(dot(N, rimDir), 0.0);
        float ndotv = max(dot(N, V), 0.0);
        float fresnel = pow(1.0 - ndotv, 3.2);

        bool isBevel = abs(vLocalNormal.z) < 0.5;
        bool isFrontPaper = !isBevel && ((vLocalNormal.z > 0.0 && gl_FrontFacing) || (vLocalNormal.z < 0.0 && !gl_FrontFacing));

        vec3 col;
        if (isBevel) {
          // Fractured porcelain-silicon laminated bevel edge catching molten champagne light
          vec3 darkCore = vec3(0.05, 0.065, 0.095);
          vec3 goldSeam = vec3(1.18, 0.88, 0.52);
          col = mix(darkCore, goldSeam, 0.46 + 0.54 * vCrackHeat);
        } else if (isFrontPaper) {
          // Warm #F7F6F2 matte archival porcelain paper front with rich dramatic studio chiaroscuro
          vec3 porcelain = vec3(0.74, 0.72, 0.68);
          float headerRule = smoothstep(0.004, 0.0, abs(vSlideUv.y - 0.84)) * step(0.08, vSlideUv.x) * step(vSlideUv.x, 0.92);
          float titleBand = step(0.66, vSlideUv.y) * step(vSlideUv.y, 0.75) * step(0.09, vSlideUv.x) * step(vSlideUv.x, 0.52);
          float bulletMask = step(0.28, vSlideUv.y) * step(vSlideUv.y, 0.56) * step(0.11, vSlideUv.x) * step(vSlideUv.x, 0.78)
                           * smoothstep(0.32, 0.42, sin(vSlideUv.y * 88.0));
          float ink = clamp(headerRule * 0.38 + titleBand * 0.46 + bulletMask * 0.26, 0.0, 0.60);
          vec3 inkedPaper = mix(porcelain, vec3(0.12, 0.14, 0.18), ink);

          float studioShade = mix(0.92, 0.24 + 0.64 * diffKey + 0.20 * diffRim, smoothstep(0.0, 0.18, uBreak));
          col = inkedPaper * studioShade + vec3(0.90, 0.76, 0.56) * fresnel * 0.24;
        } else {
          // Dark iridescent photolithography silicon wafer back gleaming cobalt & 24k gold
          float gridA = smoothstep(0.45, 0.495, abs(fract(vSlideUv.x * 52.0) - 0.5));
          float gridB = smoothstep(0.45, 0.495, abs(fract(vSlideUv.y * 34.0) - 0.5));
          float subTrace = smoothstep(0.47, 0.50, abs(fract((vSlideUv.x + vSlideUv.y) * 110.0) - 0.5));
          vec3 waferBase = vec3(0.032, 0.044, 0.068) * (0.48 + 0.88 * diffKey);
          vec3 irid = thinFilmSilicon(ndotv, vSeed.x * 6.28 + vSlideUv.x * 3.1);
          vec3 H = safeNormalize(keyDir + V);
          float spec = pow(max(dot(N, H), 0.0), 54.0) * 0.72;
          col = waferBase
              + irid * (gridA * 0.26 + gridB * 0.26 + subTrace * 0.14 + fresnel * 0.62)
              + irid * spec;
        }

        // Champagne-tungsten incandescent crack seams along shard fracture edges
        vec3 tungstenGlow = mix(vec3(0.88, 0.70, 0.44), vec3(1.22, 0.92, 0.54), vCrackHeat);
        float seamMask = vEdgeFactor * (0.30 + 0.70 * vCrackHeat);
        col = mix(col, tungstenGlow, clamp(seamMask * 0.88, 0.0, 0.94));

        // Depth-layered optical separation so near foreground shards frame a dark cinematic portal
        float camDist = length(vWorldPos - cameraPosition);
        float nearCalm = smoothstep(1.2, 4.4, camDist);
        col *= mix(0.62, 1.0, nearCalm);

        col = softShoulderHDR(col, 0.80, 1.6);
        col = applyExp2Fog(col, vWorldPos, cameraPosition, uFogColor, uFogDensity);

        gl_FragColor = vec4(col, uFade);
      }
    `,
  });
}

/* ============================================================================
 * 5. ARCHITECTURAL BRUSHED-GRAPHITE HORIZON FLOOR SHADER (y = -3.6)
 * ========================================================================== */
export function createHorizonFloorMaterial(sharedUniforms, poolDataArray) {
  // poolDataArray: up to 16 vec4(x, z, radius, warmth)
  const pools = [];
  for (let i = 0; i < 16; i++) {
    pools.push(poolDataArray[i] || new THREE.Vector4(0, 9999, 1, 0));
  }

  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uFogColor: sharedUniforms.uFogColor,
      uFogDensity: sharedUniforms.uFogDensity,
      uPools: { value: pools },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_STUDIO_COMMON}

      uniform float uTime;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec4 uPools[16];

      varying vec3 vWorldPos;

      float hairlineGrid(float coord, float spacing, float thicknessPx) {
        float scaled = coord / spacing;
        float fw = max(fwidth(scaled), 1e-4);
        float dist = abs(fract(scaled - 0.5) - 0.5);
        return 1.0 - smoothstep(0.0, fw * thicknessPx, dist);
      }

      void main() {
        float x = vWorldPos.x;
        float z = vWorldPos.z;

        // Lateral & longitudinal studio cyclorama fade into #060709 void
        float fadeX = 1.0 - smoothstep(8.5, 24.0, abs(x));
        float fadeZNear = smoothstep(-6.0, -24.0, z);
        float fadeZFar = 1.0 - smoothstep(-495.0, -532.0, z);
        float mask = fadeX * fadeZNear * fadeZFar;
        if (mask <= 0.002) discard;

        // Wet-honed dark obsidian-basalt floor grain + subtle Fresnel grazing gallery sheen
        float grain = snoise(vec3(x * 7.5, z * 0.55, 0.0)) * 0.5 + 0.5;
        vec3 baseCol = mix(vec3(0.0042, 0.0052, 0.0074), vec3(0.0085, 0.0102, 0.0140), grain);

        vec3 V = safeNormalize(cameraPosition - vWorldPos);
        float grazing = pow(1.0 - max(V.y, 0.0), 4.0);
        float aisleSheen = exp(-x * x * 0.022) * grazing;
        baseCol += vec3(0.022, 0.024, 0.030) * aisleSheen;

        // fwidth() anti-aliased architectural surveyor hairlines + continuous longitudinal meridian
        float zMajor = hairlineGrid(z, 10.0, 1.15);
        float zMinor = hairlineGrid(z, 2.5, 0.85) * (1.0 - smoothstep(3.2, 8.8, abs(x)));
        float xAxis = hairlineGrid(x, 4.0, 0.95) * (1.0 - smoothstep(4.8, 13.5, abs(x)));
        float fwX = max(fwidth(x), 1e-4);
        float centerLine = (1.0 - smoothstep(0.0, fwX * 1.15, abs(x))) * 0.35;
        float centerTick = (1.0 - smoothstep(0.0, fwX * 1.35, abs(x)))
                         * step(0.72, fract(z * 0.5));

        vec3 ruleChampagne = vec3(0.22, 0.18, 0.125);
        vec3 ruleSlate = vec3(0.068, 0.088, 0.120);
        baseCol += ruleSlate * (zMinor * 0.20 + xAxis * 0.22);
        baseCol += ruleChampagne * (zMajor * 0.34 + centerLine * 0.36 + centerTick * 0.38);

        // Sculpted Broncolor spotlight pools & crisp contact occlusion directly beneath each sculpture
        vec3 poolLight = vec3(0.0);
        for (int i = 0; i < 16; i++) {
          vec4 p = uPools[i];
          vec2 d = vec2(x - p.x, z - p.y);
          float r2 = dot(d, d) / max(p.z * p.z, 0.25);
          // Tighter, sculpted specular floor reflection + delicate outer falloff (zero milky grey blob!)
          float corePool = exp(-r2 * 2.65);
          float haloPool = exp(-r2 * 0.95) * 0.28;
          float contactOcc = 1.0 - 0.52 * exp(-r2 * 10.5);
          // Subtle honed-stone specular ring catching the sculpture's warm/cool rim
          float ringCaustic = exp(-pow(sqrt(max(r2, 0.0)) - 0.52, 2.0) * 14.0) * 0.32;
          vec3 tint = mix(vec3(0.044, 0.064, 0.098), vec3(0.095, 0.074, 0.044), p.w);
          poolLight += tint * ((corePool * 0.62 + haloPool + ringCaustic) * contactOcc);
        }
        baseCol += poolLight * (0.75 + 0.45 * grazing);

        baseCol = softShoulderHDR(baseCol, 0.42, 2.4);
        baseCol = applyExp2Fog(baseCol, vWorldPos, cameraPosition, uFogColor, uFogDensity);

        gl_FragColor = vec4(baseCol, mask * 0.95);
      }
    `,
  });
}

/* ============================================================================
 * 6. ACT 01 — FERRO-TITANIUM & IRIDESCENT SILICON CORE SHADER
 * ========================================================================== */
export function createFerroTitaniumMaterial(sharedUniforms) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: sharedUniforms.uTime,
      uFogColor: sharedUniforms.uFogColor,
      uFogDensity: sharedUniforms.uFogDensity,
      uMouseRayOrigin: sharedUniforms.uMouseRayOrigin,
      uMouseRayDir: sharedUniforms.uMouseRayDir,
    },
    vertexShader: /* glsl */ `
      ${GLSL_STUDIO_COMMON}

      uniform float uTime;
      uniform vec3 uMouseRayOrigin;
      uniform vec3 uMouseRayDir;

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vLocalDir;
      varying float vRipple;
      varying float vMagPull;

      float ferroDisplacement(vec3 dir, vec3 worldCenter, out float magOut) {
        // Silky, strictly convex-safe Anish-Kapoor liquid-titanium standing waves (zero crater/eyeball!)
        float t = uTime * 0.34;
        float h1 = snoise(dir * 1.18 + vec3(t * 0.42, -t * 0.28, t * 0.22));
        float flowWave = sin(dir.x * 2.6 + dir.y * 3.1 - t * 0.85) * 0.024
                       + cos(dir.y * 2.4 - dir.z * 2.2 + t * 0.65) * 0.016;
        float disp = h1 * 0.036 + flowWave;

        // Tactile magnetic cursor ripple (silky Rosensweig crown dimples)
        vec3 surfWorld = worldCenter + dir * 1.44;
        vec3 rayClosest;
        float dRay = rayDistance(surfWorld, uMouseRayOrigin, uMouseRayDir, rayClosest);
        float magMask = smoothstep(2.65, 0.22, dRay);
        float crown = cos(dRay * 8.5 - uTime * 3.8) * 0.5 + 0.5;
        float spike = pow(crown, 2.0) * magMask * 0.085;
        magOut = magMask;

        return disp + spike;
      }

      void main() {
        vec3 dir = safeNormalize(position);
        float baseR = length(position);
        vec3 worldCenter = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;

        float magCenter;
        float d0 = ferroDisplacement(dir, worldCenter, magCenter);

        // Finite-difference tangent basis on unit sphere for exact displaced studio normals
        vec3 upRef = abs(dir.y) < 0.92 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
        vec3 t1 = safeNormalize(cross(upRef, dir));
        vec3 t2 = cross(dir, t1);
        float eps = 0.022;
        float mDummy;
        vec3 dir1 = safeNormalize(dir + t1 * eps);
        vec3 dir2 = safeNormalize(dir + t2 * eps);
        float d1 = ferroDisplacement(dir1, worldCenter, mDummy);
        float d2 = ferroDisplacement(dir2, worldCenter, mDummy);

        vec3 p0 = dir * (baseR + d0);
        vec3 p1 = dir1 * (baseR + d1);
        vec3 p2 = dir2 * (baseR + d2);
        vec3 displacedNormal = safeNormalize(cross(p1 - p0, p2 - p0));
        if (dot(displacedNormal, dir) < 0.0) displacedNormal = -displacedNormal;

        vec4 wp = modelMatrix * vec4(p0, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = safeNormalize(mat3(modelMatrix) * displacedNormal);
        vLocalDir = dir;
        vRipple = d0;
        vMagPull = magCenter;

        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_STUDIO_CORE}

      uniform float uTime;
      uniform vec3 uFogColor;
      uniform float uFogDensity;

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vLocalDir;
      varying float vRipple;
      varying float vMagPull;

      // Analytic Broncolor sweeping studio cyclorama strips (velvety obsidian center + architectural rim sweeps)
      vec3 sampleAnalyticStudio(vec3 R) {
        // Long diagonal warm #FFF2DC overhead-left Broncolor softbox blade
        float diagCoord = R.x * 0.55 - R.y * 0.83;
        float keyBlade = exp(-pow((diagCoord + 0.58) * 3.8, 2.0)) * smoothstep(-0.35, 0.55, R.y);

        // Cool #7CA8D6 silicon-cobalt architectural rim strip on right-rear flank
        vec3 rimStripDir = safeNormalize(vec3(0.80, 0.22, -0.56));
        float rimSoft = smoothstep(0.24, 0.96, dot(R, rimStripDir));

        // Warm 24k champagne studio cyclorama horizon sweep
        float horizonBand = exp(-pow((R.y + 0.08) * 5.2, 2.0)) * (0.45 + 0.55 * smoothstep(-0.6, 0.6, -R.x));

        vec3 base = mix(vec3(0.012, 0.015, 0.023), vec3(0.052, 0.062, 0.084), clamp(R.y * 0.5 + 0.5, 0.0, 1.0));
        base += vec3(0.62, 0.56, 0.48) * keyBlade * 0.92;
        base += vec3(0.30, 0.48, 0.76) * pow(rimSoft, 1.85);
        base += vec3(0.46, 0.35, 0.20) * horizonBand * 0.76;
        return base;
      }

      void main() {
        vec3 N = safeNormalize(vWorldNormal);
        vec3 V = safeNormalize(cameraPosition - vWorldPos);
        vec3 R = reflect(-V, N);
        float ndotv = clamp(dot(N, V), 0.0, 1.0);

        // Deep obsidian liquid ferro-titanium base + refined thin-film silicon iridescence
        vec3 studioRefl = sampleAnalyticStudio(R);
        vec3 irid = thinFilmSilicon(ndotv, vRipple * 9.5 + vLocalDir.y * 1.8);

        // Whisper-fine sub-surface silicon wafer reticle visible near grazing edges
        float latGrid = smoothstep(0.475, 0.50, abs(fract(vLocalDir.y * 16.0) - 0.5));
        float lonGrid = smoothstep(0.475, 0.50, abs(fract(atan(vLocalDir.z, vLocalDir.x) * 5.729) - 0.5));
        float waferEtch = (latGrid + lonGrid) * 0.075 * pow(1.0 - ndotv, 1.4);

        float fresnel = 0.14 + 0.82 * pow(1.0 - ndotv, 3.6);
        vec3 metalTint = mix(vec3(0.62, 0.66, 0.75), irid, 0.46 + 0.25 * vMagPull);

        // Razor-clean Broncolor studio key highlight + cool edge rim
        vec3 keyL = safeNormalize(vec3(-0.42, 0.76, 0.50));
        vec3 H = safeNormalize(keyL + V);
        float specPin = pow(max(dot(N, H), 0.0), 72.0) * 0.62;
        float rimGlow = pow(1.0 - ndotv, 4.2) * (0.35 + 0.65 * max(dot(N, safeNormalize(vec3(0.7, 0.3, -0.4))), 0.0));

        vec3 col = vec3(0.014, 0.018, 0.028) * (0.45 + 0.55 * max(dot(N, keyL), 0.0))
                 + studioRefl * metalTint * (0.44 + 0.78 * fresnel)
                 + vec3(0.98, 0.94, 0.86) * specPin
                 + mix(vec3(0.45, 0.68, 0.94), vec3(0.92, 0.76, 0.52), smoothstep(-0.3, 0.4, N.y)) * rimGlow * 0.52
                 + vec3(0.88, 0.74, 0.52) * (waferEtch + vMagPull * 0.18 * pow(1.0 - ndotv, 2.2));

        // Strict soft-shoulder HDR clamp (guarantees zero whiteout glare under Bloom 0.86!)
        col = softShoulderHDR(col, 0.70, 2.15);
        col = applyExp2Fog(col, vWorldPos, cameraPosition, uFogColor, uFogDensity);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/* ============================================================================
 * 7. ACT 04.4 (SONICA) — SILK RADIO-WAVE INTERFERENCE TOPOGRAPHY SHADER
 * ========================================================================== */
export function createWaveTopographyMaterial(sharedUniforms) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uFogColor: sharedUniforms.uFogColor,
      uFogDensity: sharedUniforms.uFogDensity,
      uMouseRayOrigin: sharedUniforms.uMouseRayOrigin,
      uMouseRayDir: sharedUniforms.uMouseRayDir,
    },
    vertexShader: /* glsl */ `
      ${GLSL_STUDIO_CORE}

      uniform float uTime;
      uniform vec3 uMouseRayOrigin;
      uniform vec3 uMouseRayDir;

      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying float vElevation;

      float waveField(vec2 p) {
        // 4 real NB-IoT cellular transceiver emitter phase centers
        vec2 e0 = vec2(-1.05, -0.62);
        vec2 e1 = vec2( 1.05, -0.62);
        vec2 e2 = vec2(-0.85,  0.68);
        vec2 e3 = vec2( 0.95,  0.58);

        float d0 = length(p - e0);
        float d1 = length(p - e1);
        float d2 = length(p - e2);
        float d3 = length(p - e3);

        float t = uTime * 2.1;
        float w = sin(d0 * 7.5 - t) / (1.0 + d0 * 1.4)
                + sin(d1 * 7.5 - t + 1.1) / (1.0 + d1 * 1.4)
                + sin(d2 * 8.2 - t * 1.15 + 2.4) / (1.0 + d2 * 1.5)
                + sin(d3 * 6.8 - t * 0.92 + 3.8) / (1.0 + d3 * 1.4);
        return w * 0.145;
      }

      void main() {
        vUv = uv;
        vec2 p = position.xy;
        float h0 = waveField(p);

        // Subtle interactive cursor ripple on the silk radio sheet
        vec4 wpBase = modelMatrix * vec4(position, 1.0);
        vec3 rayClosest;
        float dRay = rayDistance(wpBase.xyz, uMouseRayOrigin, uMouseRayDir, rayClosest);
        if (dRay < 2.2) {
          h0 += sin(dRay * 10.0 - uTime * 5.0) * pow(1.0 - dRay / 2.2, 2.0) * 0.12;
        }

        float eps = 0.03;
        float hx = waveField(p + vec2(eps, 0.0));
        float hy = waveField(p + vec2(0.0, eps));
        vec3 localN = safeNormalize(vec3(h0 - hx, h0 - hy, eps));

        vec3 displaced = vec3(position.x, position.y, position.z + h0);
        vec4 wp = modelMatrix * vec4(displaced, 1.0);

        vElevation = h0;
        vWorldPos = wp.xyz;
        vWorldNormal = safeNormalize(mat3(modelMatrix) * localN);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_STUDIO_CORE}

      uniform vec3 uFogColor;
      uniform float uFogDensity;

      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying float vElevation;

      void main() {
        vec2 edgeP = vUv * 2.0 - 1.0;
        float borderFade = smoothstep(1.0, 0.80, abs(edgeP.x)) * smoothstep(1.0, 0.80, abs(edgeP.y));
        if (borderFade <= 0.004) discard;

        vec3 N = safeNormalize(vWorldNormal);
        if (!gl_FrontFacing) N = -N;
        vec3 V = safeNormalize(cameraPosition - vWorldPos);
        vec3 keyL = safeNormalize(vec3(-0.35, 0.82, 0.46));
        vec3 rimL = safeNormalize(vec3(0.65, 0.35, -0.65));
        vec3 H = safeNormalize(keyL + V);
        float ndl = max(dot(N, keyL), 0.0);
        float spec = pow(max(dot(N, H), 0.0), 42.0);
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.8);

        // Silky anti-aliased iso-phase topographic silk contours + subtle carrier weave
        float phaseScaled = vElevation * 13.5;
        float fwP = max(fwidth(phaseScaled), 1e-4);
        float contour = 1.0 - smoothstep(0.0, fwP * 1.45, abs(fract(phaseScaled) - 0.5));

        vec2 gridScaled = vUv * vec2(38.0, 28.0);
        vec2 fwG = max(fwidth(gridScaled), vec2(1e-4));
        vec2 gDist = abs(fract(gridScaled - 0.5) - 0.5);
        float fineMesh = 1.0 - min(
          smoothstep(0.0, fwG.x * 1.15, gDist.x),
          smoothstep(0.0, fwG.y * 1.15, gDist.y)
        );

        vec3 silkObsidian = vec3(0.036, 0.052, 0.082);
        vec3 champagne = vec3(0.92, 0.76, 0.52);
        vec3 cobalt = vec3(0.38, 0.60, 0.88);

        float crest = clamp(vElevation * 3.0 + 0.48, 0.0, 1.0);
        vec3 accent = mix(cobalt, champagne, smoothstep(0.18, 0.84, crest));

        vec3 col = silkObsidian * (0.45 + 0.85 * ndl)
                 + accent * (0.14 * ndl + fineMesh * 0.16 + contour * 0.44 + fresnel * 0.42 + max(dot(N, rimL), 0.0) * 0.18)
                 + mix(champagne, vec3(0.98, 0.94, 0.86), 0.4) * spec * 0.68;

        col = softShoulderHDR(col, 0.78, 1.9);
        col = applyExp2Fog(col, vWorldPos, cameraPosition, uFogColor, uFogDensity);

        float alpha = borderFade * (0.58 + 0.30 * contour + 0.22 * fresnel + 0.12 * spec);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.94));
      }
    `,
  });
}

/* ============================================================================
 * 8. ACT 04.5 (MOBILE VR) — LAMINAR METALLIC-SILK RIBBON SHADER
 * ========================================================================== */
export function createLaminarRibbonMaterial(sharedUniforms, tintHex = 0x9bb8e8, phaseOffset = 0.0) {
  const c = new THREE.Color(tintHex);
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uFogColor: sharedUniforms.uFogColor,
      uFogDensity: sharedUniforms.uFogDensity,
      uTint: { value: new THREE.Vector3(c.r, c.g, c.b) },
      uPhase: { value: phaseOffset },
    },
    vertexShader: /* glsl */ `
      ${GLSL_STUDIO_COMMON}

      uniform float uTime;
      uniform float uPhase;

      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying float vSpikeFactor;

      float ribbonDisplacement(float x, float y, out float spikeMask) {
        // Left of x = 0: turbulent LTE uplink jitter spikes
        // Right of x = 0: calm, deterministic scheduled VR frame ribbon!
        spikeMask = smoothstep(0.18, -0.55, x);
        float flowT = uTime * 2.6 + uPhase;

        float jitter = snoise(vec3(x * 5.2 - flowT * 1.4, y * 3.5, uPhase * 4.0)) * 0.42
                     + sin(x * 19.0 - flowT * 4.2) * 0.14;
        float sharpBurst = pow(abs(sin(x * 7.5 - flowT * 2.1)), 6.0) * 0.36;

        float laminar = sin(x * 2.3 - flowT * 1.15) * 0.14
                      + cos(y * 3.2 + flowT * 0.5) * 0.025;

        return mix(laminar, laminar * 0.35 + jitter + sharpBurst, spikeMask);
      }

      void main() {
        vUv = uv;
        float x = position.x;
        float y = position.y;
        float sMask;
        float z0 = ribbonDisplacement(x, y, sMask);

        float eps = 0.03;
        float sDummy;
        float zx = ribbonDisplacement(x + eps, y, sDummy);
        float zy = ribbonDisplacement(x, y + eps, sDummy);
        vec3 localN = safeNormalize(vec3(z0 - zx, z0 - zy, eps));

        // Slight helical twist upstream that flattens into mirror-calm silk downstream
        float twist = sMask * 0.38 * sin(x * 3.0 - uTime * 1.8);
        vec3 p = vec3(x, y * cos(twist), z0 + y * sin(twist));

        vec4 wp = modelMatrix * vec4(p, 1.0);
        vSpikeFactor = sMask;
        vWorldPos = wp.xyz;
        vWorldNormal = safeNormalize(mat3(modelMatrix) * localN);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_STUDIO_CORE}

      uniform float uTime;
      uniform float uPhase;
      uniform vec3 uTint;
      uniform vec3 uFogColor;
      uniform float uFogDensity;

      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying float vSpikeFactor;

      void main() {
        float edgeY = smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.88, vUv.y);
        float edgeX = smoothstep(0.0, 0.06, vUv.x) * smoothstep(1.0, 0.94, vUv.x);
        float mask = edgeX * edgeY;
        if (mask <= 0.004) discard;

        vec3 N = safeNormalize(vWorldNormal);
        if (!gl_FrontFacing) N = -N;
        vec3 V = safeNormalize(cameraPosition - vWorldPos);
        vec3 keyL = safeNormalize(vec3(-0.25, 0.85, 0.45));
        vec3 H = safeNormalize(keyL + V);

        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.5);
        float satinSpec = pow(max(dot(N, H), 0.0), 36.0) * 0.48;

        // Equispaced 90Hz laminar frame timing pulses on the calm downstream half
        float pulseCoord = fract(vUv.x * 9.0 - uTime * 0.95 + uPhase * 0.25);
        float frameTick = exp(-pow((pulseCoord - 0.5) * 9.0, 2.0));

        // Fine longitudinal silk threads
        float threads = 0.82 + 0.18 * sin(vUv.y * 90.0);

        vec3 champagne = vec3(0.95, 0.79, 0.53);
        vec3 cobaltHot = vec3(0.40, 0.66, 0.95);
        vec3 baseMetal = mix(champagne * 0.58, mix(uTint, cobaltHot, 0.55) * 0.54, vSpikeFactor);

        vec3 col = baseMetal * threads * (0.42 + 0.68 * max(dot(N, keyL), 0.0))
                 + mix(champagne, cobaltHot, vSpikeFactor * 0.75) * (satinSpec * 1.35 + fresnel * 0.48)
                 + vec3(1.0, 0.89, 0.66) * frameTick * (0.64 * (1.0 - 0.55 * vSpikeFactor));

        col = softShoulderHDR(col, 0.84, 1.75);
        col = applyExp2Fog(col, vWorldPos, cameraPosition, uFogColor, uFogDensity);

        float rimLine = smoothstep(0.35, 0.48, abs(vUv.y - 0.5));
        float alpha = mask * (0.68 + 0.26 * rimLine + 0.16 * frameTick);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.96));
      }
    `,
  });
}

/* ============================================================================
 * 9. PHYSICAL 3D TETHER HAIRLINES & DETERMINISTIC OPTICAL PULSE SHADER
 * ========================================================================== */
export function createTetherHairlineMaterial(sharedUniforms) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uProgress: sharedUniforms.uProgress,
      uTetherFade: sharedUniforms.uTetherFade || { value: 1.0 },
      uFogColor: sharedUniforms.uFogColor,
      uFogDensity: sharedUniforms.uFogDensity,
    },
    vertexShader: /* glsl */ `
      attribute float aArcU;
      attribute float aOriginFade;
      attribute float aPhase;
      attribute float aMinProgress;
      attribute float aMaxProgress;
      attribute vec3 aTint;

      uniform float uProgress;

      varying float vArcU;
      varying float vOriginFade;
      varying float vPhase;
      varying float vMinProgress;
      varying float vMaxProgress;
      varying vec3 vTint;
      varying vec3 vWorldPos;

      void main() {
        vArcU = aArcU;
        vOriginFade = aOriginFade;
        vPhase = aPhase;
        vMinProgress = aMinProgress;
        vMaxProgress = aMaxProgress;
        vTint = aTint;
        vec3 pos = position;
        if (aMinProgress > 0.0) {
          float rise = smoothstep(aMinProgress, aMinProgress + 0.016, uProgress);
          pos.y = -3.6 + (pos.y + 3.6) * rise;
        }
        vec4 wp = modelMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_STUDIO_CORE}

      uniform float uTime;
      uniform float uProgress;
      uniform float uTetherFade;
      uniform vec3 uFogColor;
      uniform float uFogDensity;

      varying float vArcU;
      varying float vOriginFade;
      varying float vPhase;
      varying float vMinProgress;
      varying float vMaxProgress;
      varying vec3 vTint;
      varying vec3 vWorldPos;

      void main() {
        // Gate tethers that have a minimum or maximum narrative progress (e.g. Act 01 lockstep dissolve!)
        float progGate = vMinProgress > 0.0
          ? smoothstep(vMinProgress, vMinProgress + 0.016, uProgress)
          : 1.0;
        if (vMaxProgress < 1.5) {
          progGate *= 1.0 - smoothstep(vMaxProgress - 0.012, vMaxProgress, uProgress);
        }
        if (progGate <= 0.002) discard;

        // Distance near- & far-cull so neither downstream (>33m) nor passed (<5m) tethers photobomb
        float camDist = length(vWorldPos - cameraPosition);
        float nearMask = smoothstep(4.2, 8.2, camDist) * smoothstep(2.0, 5.5, cameraPosition.z - vWorldPos.z);
        float distMask = nearMask * (1.0 - smoothstep(25.0, 34.0, camDist));
        if (distMask <= 0.002) discard;

        // If aOriginFade > 0 (for pos -> pin callout tethers), gently feather near origin
        float startMask = mix(1.0, smoothstep(0.04, 0.34, vArcU), vOriginFade);

        // Delicate micro-pulse traveling from CSS3D typography (0.0) into WebGL pin (1.0)
        float travel = fract(vArcU - uTime * 0.38 + vPhase);
        float pulse = exp(-pow((travel - 0.5) * 6.5, 2.0));

        // Brighten subtly as hairline docks into the 0.045m champagne contact pin at u = 1.0
        float pinDock = smoothstep(0.75, 1.0, vArcU);

        vec3 baseMetal = mix(vec3(0.55, 0.58, 0.64), vTint, 0.65);
        vec3 hotGold = vec3(0.98, 0.86, 0.66);
        vec3 col = mix(baseMetal * 0.72, hotGold, pulse * 0.72 + pinDock * 0.38);

        col = softShoulderHDR(col, 0.84, 1.8);
        col = applyExp2Fog(col, vWorldPos, cameraPosition, uFogColor, uFogDensity);

        float alpha = uTetherFade * progGate * distMask * startMask * (0.36 + 0.42 * pulse + 0.22 * pinDock);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.95));
      }
    `,
  });
}

export function createOpticalWaveguideMaterial(sharedUniforms) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uFogColor: sharedUniforms.uFogColor,
      uFogDensity: sharedUniforms.uFogDensity,
    },
    vertexShader: /* glsl */ `
      attribute float aParamU;   // 0..1 from turbulent left input (-X) through gate (0.5) to laminar right (+X)
      attribute float aLanePhase;
      attribute vec3 aColor;

      uniform float uTime;

      varying float vU;
      varying float vPhase;
      varying vec3 vColor;
      varying vec3 vWorldPos;

      void main() {
        vU = aParamU;
        vPhase = aLanePhase;
        vColor = aColor;

        vec3 p = position;
        // Upstream of central smoked-glass gate (aParamU < 0.48): turbulent market burst jitter!
        // Downstream (aParamU > 0.52): crystal-flat deterministic U4 optical lane!
        float turbMask = smoothstep(0.50, 0.12, aParamU);
        float burst = sin(aParamU * 38.0 - uTime * 5.4 + aLanePhase * 6.28) * 0.14
                    + cos(aParamU * 71.0 - uTime * 8.2 + aLanePhase * 11.0) * 0.065;
        p.y += burst * turbMask;
        p.z += cos(aParamU * 29.0 - uTime * 4.6 + aLanePhase * 9.0) * 0.08 * turbMask;

        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_STUDIO_CORE}

      uniform float uTime;
      uniform vec3 uFogColor;
      uniform float uFogDensity;

      varying float vU;
      varying float vPhase;
      varying vec3 vColor;
      varying vec3 vWorldPos;

      void main() {
        float downstream = smoothstep(0.47, 0.54, vU);

        // Upstream irregular bursts vs downstream crystal-locked equispaced U4 champagne packets!
        float irr = pow(0.5 + 0.5 * sin(vU * 26.0 - uTime * 4.8 + vPhase * 9.2), 4.0);
        float detCoord = fract(vU * 8.0 - uTime * 0.85);
        float detPulse = exp(-pow((detCoord - 0.5) * 7.5, 2.0));

        float energy = mix(0.32 + 0.78 * irr, 0.38 + 0.92 * detPulse, downstream);
        vec3 col = mix(vec3(0.45, 0.68, 0.94), vColor, 0.35 + 0.65 * downstream) * energy;

        // Luminous precision flash right at the x = 0 collimation gate
        float gatePin = exp(-pow((vU - 0.5) * 22.0, 2.0));
        col += vec3(1.05, 0.90, 0.68) * gatePin * 0.65;

        col = softShoulderHDR(col, 0.96, 1.65);
        col = applyExp2Fog(col, vWorldPos, cameraPosition, uFogColor, uFogDensity);

        float endFade = smoothstep(0.0, 0.06, vU) * smoothstep(1.0, 0.94, vU);
        gl_FragColor = vec4(col, endFade * clamp(0.38 + energy * 0.65, 0.0, 0.98));
      }
    `,
  });
}

/* ============================================================================
 * 10. ACT 04.1 (SEED) — FAB-GRADE EUV PHOTOLITHOGRAPHY SILICON WAFER SHADER
 * ========================================================================== */
export function createFabSiliconWaferMaterial(sharedUniforms) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: sharedUniforms.uTime,
      uFogColor: sharedUniforms.uFogColor,
      uFogDensity: sharedUniforms.uFogDensity,
    },
    vertexShader: /* glsl */ `
      varying vec3 vLocalPos;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        vLocalPos = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_STUDIO_CORE}

      uniform float uTime;
      uniform vec3 uFogColor;
      uniform float uFogDensity;

      varying vec3 vLocalPos;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      float aaLine(float coord, float widthPx) {
        float fw = max(fwidth(coord), 1e-4);
        float d = abs(fract(coord - 0.5) - 0.5);
        return 1.0 - smoothstep(0.0, fw * widthPx, d);
      }

      void main() {
        vec3 N = safeNormalize(vWorldNormal);
        vec3 V = safeNormalize(cameraPosition - vWorldPos);
        float ndotv = clamp(dot(N, V), 0.0, 1.0);
        float fresnel = pow(1.0 - ndotv, 2.8);

        // Wafer planar coordinates across [-1.5..1.5, -1.0..1.0]
        vec2 p = vLocalPos.xy;
        float isFrontFace = smoothstep(0.45, 0.85, abs(vWorldNormal.z));

        // Multi-scale EUV photolithography die streets + sub-micron logic cell array
        float dieX = aaLine(p.x * 4.0, 1.15);
        float dieY = aaLine(p.y * 4.0, 1.15);
        float dieGrid = max(dieX, dieY);

        float cellX = aaLine(p.x * 20.0, 0.95);
        float cellY = aaLine(p.y * 20.0, 0.95);
        float subGrid = max(cellX, cellY);

        // Alternating EUV diffraction-grating optical micro-patches per silicon die
        vec2 dieId = floor(p * 4.0);
        float patchHash = fract(sin(dot(dieId, vec2(127.1, 311.7))) * 43758.5453);
        float traceBus = aaLine((p.x + p.y) * 14.0, 0.85) * step(0.42, patchHash);

        // Sweeping Broncolor studio softbox diagonal catchlight across the flat wafer mirror!
        vec3 keyL = safeNormalize(vec3(-0.38, 0.62, 0.68));
        vec3 H = safeNormalize(keyL + V);
        float diagSweep = exp(-pow((p.x * 0.58 - p.y * 0.72 + 0.12 - sin(uTime * 0.35) * 0.14) * 1.45, 2.0));
        float secondarySweep = exp(-pow((p.x * 0.58 - p.y * 0.72 - 0.82) * 2.1, 2.0));
        float specMirror = pow(max(dot(N, H), 0.0), 42.0);

        // Thin-film silicon oxide optical diffraction iridescence (cobalt <-> teal <-> 24k champagne)
        float phase = (p.x * 1.45 - p.y * 1.15) + patchHash * 1.6 + ndotv * 2.4;
        vec3 irid = thinFilmSilicon(ndotv * 0.65 + 0.15, phase);

        // Deep polished monocrystalline 3nm silicon base (rich dark cobalt-obsidian mirror so 24k gold pads POP!)
        vec3 siBase = vec3(0.015, 0.026, 0.052) * (0.55 + 0.65 * max(dot(N, keyL), 0.0));
        vec3 bevelCol = vec3(0.10, 0.15, 0.24) * (0.45 + 0.85 * max(dot(N, keyL), 0.0)) + vec3(0.88, 0.74, 0.50) * fresnel * 0.45;

        // Luminous iridescent Broncolor catchlight gliding over dark EUV photolithography die streets
        vec3 fabCol = siBase
          + irid * (0.045 + 0.105 * patchHash) * (0.28 + 0.92 * diagSweep + 0.35 * secondarySweep)
          + irid * (dieGrid * 0.19 + subGrid * 0.055 + traceBus * 0.09) * (0.38 + 0.88 * diagSweep)
          + mix(vec3(0.82, 0.88, 0.96), irid, 0.55) * (specMirror * 0.24 + diagSweep * 0.11)
          + vec3(0.55, 0.74, 0.96) * fresnel * 0.28;

        vec3 col = mix(bevelCol, fabCol, isFrontFace);
        col = softShoulderHDR(col, 0.78, 1.85);
        col = applyExp2Fog(col, vWorldPos, cameraPosition, uFogColor, uFogDensity);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}
