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
export const GLSL_STUDIO_COMMON = /* glsl */ `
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

/* ============================================================================
 * 1. PROCEDURAL STUDIO SOFTBOX HDRI (THREE.PMREMGenerator — Zero Async Shader Churn)
 * ========================================================================== */
function createSoftboxDiffuserTexture() {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const ny = (y / (size - 1)) * 2.0 - 1.0;
    const fy = smoothstepJS(1.0, 0.14, Math.abs(ny));
    const gy = smoothstepJS(0.015, 0.045, Math.abs(((y / size) * 2.5) % 1.0 - 0.5));
    for (let x = 0; x < size; x++) {
      const nx = (x / (size - 1)) * 2.0 - 1.0;
      const fx = smoothstepJS(1.0, 0.14, Math.abs(nx));
      const falloff = Math.pow(fx * fy, 1.25);
      // Subtle Broncolor softbox scrim baffle grid
      const gx = smoothstepJS(0.015, 0.045, Math.abs(((x / size) * 5.0) % 1.0 - 0.5));
      const scrim = 0.85 + 0.15 * (gx * gy);
      const val = Math.max(0, Math.min(255, Math.round(falloff * scrim * 255)));
      const idx = (y * size + x) * 4;
      data[idx] = val;
      data[idx + 1] = val;
      data[idx + 2] = val;
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.LinearSRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function smoothstepJS(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0 || 1e-6)));
  return t * t * (3 - 2 * t);
}

function createSoftboxPanelMesh({ width, height, colorHex, intensity, pos, lookAt, diffuserTex }) {
  const geo = new THREE.PlaneGeometry(width, height, 1, 1);
  const c = new THREE.Color(colorHex);
  c.multiplyScalar(intensity);
  const mat = new THREE.MeshBasicMaterial({
    color: c,
    map: diffuserTex,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.lookAt(lookAt[0], lookAt[1], lookAt[2]);
  return { mesh, geo, mat };
}

export function bakeStudioEnvironment(renderer) {
  const studioScene = new THREE.Scene();
  const geometries = [];
  const diffuserTex = createSoftboxDiffuserTexture();

  // Graduated dark architectural studio cyclorama shell via vertex colors
  const domeGeo = new THREE.SphereGeometry(42, 48, 32);
  const posAttr = domeGeo.attributes.position;
  const domeColors = new Float32Array(posAttr.count * 3);
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vy = posAttr.getY(i);
    const vz = posAttr.getZ(i);
    const len = Math.hypot(vx, vy, vz) || 1;
    const y = vy / len;

    let r, g, b;
    if (y >= 0) {
      const t = Math.pow(y, 0.65);
      r = 0.032 + (0.068 - 0.032) * t;
      g = 0.036 + (0.075 - 0.036) * t;
      b = 0.046 + (0.092 - 0.046) * t;
    } else {
      const t = Math.pow(-y, 0.55);
      r = 0.032 + (0.010 - 0.032) * t;
      g = 0.036 + (0.012 - 0.036) * t;
      b = 0.046 + (0.016 - 0.046) * t;
    }
    const band = Math.exp(-Math.pow((y - 0.04) * 7.5, 2.0));
    domeColors[i * 3] = r + 0.085 * band;
    domeColors[i * 3 + 1] = g + 0.068 * band;
    domeColors[i * 3 + 2] = b + 0.046 * band;
  }
  domeGeo.setAttribute('color', new THREE.BufferAttribute(domeColors, 3));
  const domeMat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    side: THREE.BackSide,
    toneMapped: false,
  });
  studioScene.add(new THREE.Mesh(domeGeo, domeMat));
  geometries.push(domeGeo);

  // Studio Softbox Rig: Warm #FFF1DC overhead softbox, Cool #6C9AD8 rim strips, Champagne horizon strips
  const panels = [
    createSoftboxPanelMesh({
      width: 24,
      height: 15,
      colorHex: 0xfff1dc,
      intensity: 1.35,
      pos: [-5.5, 20.0, 9.0],
      lookAt: [0, 0, 0],
      diffuserTex,
    }),
    createSoftboxPanelMesh({
      width: 18,
      height: 11,
      colorHex: 0xf3efe6,
      intensity: 0.95,
      pos: [11.5, 16.5, 8.0],
      lookAt: [0, 0, 0],
      diffuserTex,
    }),
    createSoftboxPanelMesh({
      width: 26,
      height: 4.4,
      colorHex: 0x6c9ad8,
      intensity: 1.15,
      pos: [18.0, 6.5, -11.0],
      lookAt: [0, 0, 0],
      diffuserTex,
    }),
    createSoftboxPanelMesh({
      width: 22,
      height: 3.8,
      colorHex: 0x6c9ad8,
      intensity: 0.90,
      pos: [-18.5, 5.5, -10.0],
      lookAt: [0, 0, 0],
      diffuserTex,
    }),
    createSoftboxPanelMesh({
      width: 30,
      height: 2.8,
      colorHex: 0xd8b98a,
      intensity: 0.98,
      pos: [0.0, 1.8, -22.0],
      lookAt: [0, 0, 0],
      diffuserTex,
    }),
    createSoftboxPanelMesh({
      width: 24,
      height: 2.4,
      colorHex: 0xd8b98a,
      intensity: 0.74,
      pos: [0.0, -2.2, 21.0],
      lookAt: [0, 0, 0],
      diffuserTex,
    }),
  ];

  for (const p of panels) {
    studioScene.add(p.mesh);
    geometries.push(p.geo);
  }

  // Dark Matte Studio Bounce Floor
  const floorGeo = new THREE.CircleGeometry(28, 48);
  const floorMat = new THREE.MeshBasicMaterial({
    color: 0x090b0f,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.rotation.x = -Math.PI * 0.5;
  floorMesh.position.y = -11.5;
  studioScene.add(floorMesh);
  geometries.push(floorGeo);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const renderTarget = pmrem.fromScene(studioScene, 0.04);
  const envMap = renderTarget.texture;
  sceneSetEnvSafe(studioScene, null);

  for (const g of geometries) {
    g.dispose();
  }
  diffuserTex.dispose();
  pmrem.dispose();

  return { envMap, renderTarget };
}

function sceneSetEnvSafe(s, tex) {
  if (s) s.environment = tex;
}

/* ============================================================================
 * 2. PROCEDURAL MICRO-GRAIN & WAFER LITHOGRAPHY DATA TEXTURES
 * ========================================================================== */
function createProceduralMicroTextures() {
  const size = 256;
  const brushData = new Uint8Array(size * size * 4);
  const waferData = new Uint8Array(size * size * 4);

  // Deterministic integer hash for crisp, repeatable CNC micro-grain
  const hash = (x, y) => {
    let n = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
    n = (n ^ (n >>> 13)) * 1274126177;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  };

  for (let y = 0; y < size; y++) {
    const rowStreak = hash(3, y) * 0.55 + hash(11, y >> 1) * 0.45;
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      // Fine brushed titanium + bead-blasted micro-stipple
      const bead = hash(x, y);
      const streak = 0.62 * rowStreak + 0.38 * bead;
      const bVal = Math.floor(96 + streak * 120);
      brushData[idx] = bVal;
      brushData[idx + 1] = bVal;
      brushData[idx + 2] = bVal;
      brushData[idx + 3] = 255;

      // Sub-micron silicon wafer photolithography die & trace relief
      const gx = x % 32;
      const gy = y % 32;
      const street = gx < 2 || gy < 2 ? 45 : 0;
      const subLine = (gx % 8 === 0 || gy % 8 === 0) ? 28 : 0;
      const logicCell = ((x >> 2) ^ (y >> 2)) % 5 === 0 ? 22 : 0;
      const wVal = Math.min(255, 118 + street + subLine + logicCell + Math.floor(bead * 18));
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

  const darkTitanium = new THREE.MeshStandardMaterial({
    color: 0x1a202a,
    metalness: 0.84,
    roughness: 0.35,
    bumpMap: brushedTex,
    bumpScale: 0.005,
    envMap,
    envMapIntensity: 0.92,
  });

  const slateTitanium = new THREE.MeshStandardMaterial({
    color: 0x2b3444,
    metalness: 0.82,
    roughness: 0.29,
    bumpMap: brushedTex,
    bumpScale: 0.004,
    envMap,
    envMapIntensity: 0.95,
  });

  const beadAluminum = new THREE.MeshStandardMaterial({
    color: 0x8f9aa9,
    metalness: 0.82,
    roughness: 0.36,
    bumpMap: brushedTex,
    bumpScale: 0.007,
    envMap,
    envMapIntensity: 0.82,
  });

  const champagneGold = new THREE.MeshStandardMaterial({
    color: 0xd8b98a,
    metalness: 0.91,
    roughness: 0.22,
    bumpMap: brushedTex,
    bumpScale: 0.0025,
    envMap,
    envMapIntensity: 0.96,
  });

  const brushedBrass = new THREE.MeshStandardMaterial({
    color: 0xb99763,
    metalness: 0.87,
    roughness: 0.31,
    bumpMap: brushedTex,
    bumpScale: 0.0045,
    envMap,
    envMapIntensity: 0.88,
  });

  const copperGold = new THREE.MeshStandardMaterial({
    color: 0xc9855a,
    metalness: 0.89,
    roughness: 0.25,
    envMap,
    envMapIntensity: 0.90,
  });

  const obsidianCeramic = new THREE.MeshPhysicalMaterial({
    color: 0x0c1017,
    metalness: 0.22,
    roughness: 0.18,
    clearcoat: 0.72,
    clearcoatRoughness: 0.15,
    envMap,
    envMapIntensity: 0.82,
  });

  const siliconWafer = new THREE.MeshPhysicalMaterial({
    color: 0x162234,
    metalness: 0.76,
    roughness: 0.19,
    iridescence: 0.92,
    iridescenceIOR: 1.68,
    iridescenceThicknessRange: [180, 520],
    bumpMap: waferTex,
    bumpScale: 0.008,
    envMap,
    envMapIntensity: 0.95,
  });

  const smokedSapphire = new THREE.MeshPhysicalMaterial({
    color: 0x1d2d44,
    metalness: 0.06,
    roughness: 0.10,
    transparent: true,
    opacity: 0.44,
    ior: 1.77,
    reflectivity: 0.86,
    clearcoat: 0.95,
    clearcoatRoughness: 0.08,
    envMap,
    envMapIntensity: 0.98,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const smokedBeryl = new THREE.MeshPhysicalMaterial({
    color: 0x1d3838,
    metalness: 0.06,
    roughness: 0.10,
    transparent: true,
    opacity: 0.42,
    ior: 1.76,
    reflectivity: 0.85,
    clearcoat: 0.95,
    clearcoatRoughness: 0.08,
    envMap,
    envMapIntensity: 0.96,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const clearCrystal = new THREE.MeshPhysicalMaterial({
    color: 0xd4e2f4,
    metalness: 0.04,
    roughness: 0.08,
    transparent: true,
    opacity: 0.28,
    ior: 1.76,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMap,
    envMapIntensity: 0.95,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // Calibrated matte plinth metal so columns/bases never produce bloom hotspots
  const plinthMetal = new THREE.MeshStandardMaterial({
    color: 0x161b24,
    metalness: 0.44,
    roughness: 0.68,
    bumpMap: brushedTex,
    bumpScale: 0.005,
    envMap,
    envMapIntensity: 0.62,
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
    emissiveIntensity: 0.42,
    metalness: 0.65,
    roughness: 0.24,
    envMap,
    envMapIntensity: 0.7,
  });

  const edgeChampagne = new THREE.LineBasicMaterial({
    color: 0xd8b98a,
    transparent: true,
    opacity: 0.32,
  });

  const edgeCobalt = new THREE.LineBasicMaterial({
    color: 0x7ca8d6,
    transparent: true,
    opacity: 0.26,
  });

  const edgeIvoryFaint = new THREE.LineBasicMaterial({
    color: 0xf3efe6,
    transparent: true,
    opacity: 0.18,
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
    plinthMetal,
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
      ${GLSL_STUDIO_COMMON}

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

        // Graceful radial + curl suspension so thousands of shards fill the camera's dive through [0,0,0]
        float impulse = pow(b, 1.18);
        float drift = b * b;
        vec3 seed3 = vec3(aCentroid * 0.34, uTime * 0.20 + aSeed.x * 5.0);
        vec3 curl = vec3(
          snoise(seed3),
          snoise(seed3 + vec3(17.3, 9.1, 3.7)),
          snoise(seed3 + vec3(31.7, 23.4, 11.2))
        ) * (0.95 * drift);

        // Tight 1.15m lens safety clearance around [-0.6, 0.5] so shards rush past all 4 sides of lens
        vec2 flyAxis = aCentroid - vec2(-0.6, 0.5);
        float axisDist = length(flyAxis);
        vec2 axisDir = axisDist > 1e-4 ? flyAxis / axisDist : vec2(1.0, 0.0);
        float tunnelPush = exp(-axisDist * 0.95) * smoothstep(0.08, 0.55, b) * 1.35;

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
      ${GLSL_STUDIO_COMMON}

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
          // Fractured porcelain-silicon laminated bevel edge
          vec3 darkCore = vec3(0.06, 0.075, 0.105);
          vec3 goldSeam = vec3(1.04, 0.80, 0.50);
          col = mix(darkCore, goldSeam, 0.38 + 0.62 * vCrackHeat);
        } else if (isFrontPaper) {
          // Warm #F7F6F2 matte archival porcelain paper front (calibrated < 0.78 linear -> zero bloom blob!)
          vec3 porcelain = vec3(0.76, 0.745, 0.715);
          // Subtle printed editorial deck rules & typographic grey bars so shards echo Slide 1
          float headerRule = smoothstep(0.004, 0.0, abs(vSlideUv.y - 0.84)) * step(0.08, vSlideUv.x) * step(vSlideUv.x, 0.92);
          float titleBand = step(0.66, vSlideUv.y) * step(vSlideUv.y, 0.75) * step(0.09, vSlideUv.x) * step(vSlideUv.x, 0.52);
          float bulletMask = step(0.28, vSlideUv.y) * step(vSlideUv.y, 0.56) * step(0.11, vSlideUv.x) * step(vSlideUv.x, 0.78)
                           * smoothstep(0.32, 0.42, sin(vSlideUv.y * 88.0));
          float ink = clamp(headerRule * 0.35 + titleBand * 0.42 + bulletMask * 0.22, 0.0, 0.55);
          vec3 inkedPaper = mix(porcelain, vec3(0.16, 0.17, 0.20), ink);

          float studioShade = mix(0.92, 0.46 + 0.48 * diffKey + 0.12 * diffRim, smoothstep(0.0, 0.16, uBreak));
          col = inkedPaper * studioShade + vec3(0.85, 0.76, 0.62) * fresnel * 0.14;
        } else {
          // Dark iridescent photolithography silicon wafer back
          float gridA = smoothstep(0.45, 0.495, abs(fract(vSlideUv.x * 52.0) - 0.5));
          float gridB = smoothstep(0.45, 0.495, abs(fract(vSlideUv.y * 34.0) - 0.5));
          float subTrace = smoothstep(0.47, 0.50, abs(fract((vSlideUv.x + vSlideUv.y) * 110.0) - 0.5));
          vec3 waferBase = vec3(0.026, 0.034, 0.050) * (0.55 + 0.75 * diffKey);
          vec3 irid = thinFilmSilicon(ndotv, vSeed.x * 6.28 + vSlideUv.x * 3.1);
          vec3 H = safeNormalize(keyDir + V);
          float spec = pow(max(dot(N, H), 0.0), 64.0) * 0.52;
          col = waferBase
              + irid * (gridA * 0.20 + gridB * 0.20 + subTrace * 0.10 + fresnel * 0.44)
              + irid * spec;
        }

        // Champagne-tungsten incandescent crack seams along shard fracture edges
        vec3 tungstenGlow = mix(vec3(0.85, 0.68, 0.44), vec3(1.16, 0.88, 0.54), vCrackHeat);
        float seamMask = vEdgeFactor * (0.26 + 0.74 * vCrackHeat);
        col = mix(col, tungstenGlow, clamp(seamMask * 0.85, 0.0, 0.92));

        col = softShoulderHDR(col, 0.78, 1.65);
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

        // Subtle anisotropic brushed-graphite floor grain
        float grain = snoise(vec3(x * 8.5, z * 0.45, 0.0)) * 0.5 + 0.5;
        vec3 baseCol = mix(vec3(0.0055, 0.0068, 0.0095), vec3(0.011, 0.013, 0.018), grain);

        // fwidth() anti-aliased architectural surveyor hairlines (whisper-quiet, NEVER neon!)
        float zMajor = hairlineGrid(z, 10.0, 1.25);
        float zMinor = hairlineGrid(z, 2.5, 0.95) * (1.0 - smoothstep(3.5, 9.5, abs(x)));
        float xAxis = hairlineGrid(x, 4.0, 1.05) * (1.0 - smoothstep(5.0, 14.0, abs(x)));
        float centerTick = (1.0 - smoothstep(0.0, max(fwidth(x), 1e-4) * 1.3, abs(x)))
                         * step(0.65, fract(z * 0.5));

        vec3 ruleChampagne = vec3(0.18, 0.155, 0.12);
        vec3 ruleSlate = vec3(0.075, 0.095, 0.125);
        baseCol += ruleSlate * (zMinor * 0.22 + xAxis * 0.24);
        baseCol += ruleChampagne * (zMajor * 0.34 + centerTick * 0.32);

        // Soft studio light pools & grounded occlusion beneath each floating sculpture
        vec3 poolLight = vec3(0.0);
        for (int i = 0; i < 16; i++) {
          vec4 p = uPools[i];
          vec2 d = vec2(x - p.x, z - p.y);
          float r2 = dot(d, d) / max(p.z * p.z, 0.25);
          float softPool = exp(-r2 * 1.35);
          // Subtle inner contact shadow directly beneath the sculpture core
          float contactOcc = 1.0 - 0.42 * exp(-r2 * 8.5);
          vec3 tint = mix(vec3(0.052, 0.068, 0.095), vec3(0.088, 0.074, 0.052), p.w);
          poolLight += tint * softPool * contactOcc;
        }
        baseCol += poolLight;

        baseCol = softShoulderHDR(baseCol, 0.45, 2.5);
        baseCol = applyExp2Fog(baseCol, vWorldPos, cameraPosition, uFogColor, uFogDensity);

        gl_FragColor = vec4(baseCol, mask * 0.94);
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
        // Calm, liquid-metal spherical harmonic standing modes
        float t = uTime * 0.48;
        float h1 = snoise(dir * 2.35 + vec3(t * 0.55, -t * 0.38, t * 0.30));
        float h2 = snoise(dir * 5.10 - vec3(t * 0.42, t * 0.50, -t * 0.35));
        float harmonic = sin(dir.x * 6.0 + t) * cos(dir.y * 6.0 - t * 0.8) * sin(dir.z * 6.0 + t * 0.6);

        float disp = h1 * 0.068 + h2 * 0.022 + harmonic * 0.018;

        // Tactile magnetic cursor ripple (Rosensweig crown dimples)
        vec3 surfWorld = worldCenter + dir * 1.38;
        vec3 rayClosest;
        float dRay = rayDistance(surfWorld, uMouseRayOrigin, uMouseRayDir, rayClosest);
        float magMask = smoothstep(2.65, 0.22, dRay);
        float crown = cos(dRay * 9.5 - uTime * 4.2) * 0.5 + 0.5;
        float spike = pow(crown, 2.2) * magMask * 0.115;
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
      ${GLSL_STUDIO_COMMON}

      uniform float uTime;
      uniform vec3 uFogColor;
      uniform float uFogDensity;

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vLocalDir;
      varying float vRipple;
      varying float vMagPull;

      // Analytic Broncolor 3-panel studio environment reflection (silky & strictly unclipped)
      vec3 sampleAnalyticStudio(vec3 R) {
        // Overhead warm #FFF1DC softbox
        vec3 keyBoxDir = safeNormalize(vec3(-0.32, 0.82, 0.48));
        float keySoft = smoothstep(0.42, 0.94, dot(R, keyBoxDir));

        // Cool #7CA8D6 silicon-cobalt architectural rim strip
        vec3 rimStripDir = safeNormalize(vec3(0.74, 0.28, -0.60));
        float rimSoft = smoothstep(0.48, 0.95, dot(R, rimStripDir));

        // Warm #D8B98A champagne horizon band
        float horizonBand = exp(-pow((R.y - 0.06) * 5.2, 2.0)) * (0.45 + 0.55 * max(0.0, -R.z));

        vec3 base = mix(vec3(0.014, 0.017, 0.024), vec3(0.055, 0.062, 0.078), clamp(R.y * 0.5 + 0.5, 0.0, 1.0));
        base += vec3(0.58, 0.54, 0.48) * pow(keySoft, 1.6);
        base += vec3(0.28, 0.42, 0.62) * pow(rimSoft, 1.8);
        base += vec3(0.38, 0.30, 0.19) * horizonBand;
        return base;
      }

      void main() {
        vec3 N = safeNormalize(vWorldNormal);
        vec3 V = safeNormalize(cameraPosition - vWorldPos);
        vec3 R = reflect(-V, N);
        float ndotv = clamp(dot(N, V), 0.0, 1.0);

        // Dark liquid ferro-titanium base + subtle thin-film silicon iridescence
        vec3 studioRefl = sampleAnalyticStudio(R);
        vec3 irid = thinFilmSilicon(ndotv, vRipple * 14.0 + vLocalDir.y * 2.2);

        // Faint sub-surface silicon wafer reticle visible in trough valleys
        float latGrid = smoothstep(0.47, 0.50, abs(fract(vLocalDir.y * 18.0) - 0.5));
        float lonGrid = smoothstep(0.47, 0.50, abs(fract(atan(vLocalDir.z, vLocalDir.x) * 5.729) - 0.5));
        float waferEtch = (latGrid + lonGrid) * 0.065 * (1.0 - ndotv);

        float fresnel = 0.18 + 0.72 * pow(1.0 - ndotv, 4.2);
        vec3 metalTint = mix(vec3(0.56, 0.60, 0.68), irid, 0.42 + 0.25 * vMagPull);

        // Tight studio key pinpoint highlight
        vec3 keyL = safeNormalize(vec3(-0.32, 0.82, 0.48));
        vec3 H = safeNormalize(keyL + V);
        float specPin = pow(max(dot(N, H), 0.0), 88.0) * 0.48;

        vec3 col = vec3(0.018, 0.022, 0.030) * (0.4 + 0.6 * max(dot(N, keyL), 0.0))
                 + studioRefl * metalTint * (0.52 + 0.68 * fresnel)
                 + vec3(0.95, 0.92, 0.86) * specPin
                 + vec3(0.85, 0.72, 0.52) * (waferEtch + vMagPull * 0.14 * pow(1.0 - ndotv, 2.5));

        // Strict soft-shoulder HDR clamp (guarantees zero whiteout glare under Bloom 0.86!)
        col = softShoulderHDR(col, 0.62, 2.35);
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
      ${GLSL_STUDIO_COMMON}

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
      ${GLSL_STUDIO_COMMON}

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
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.6);

        // Anti-aliased iso-phase topographic silk contours + carrier lattice
        float phaseScaled = vElevation * 16.0;
        float fwP = max(fwidth(phaseScaled), 1e-4);
        float contour = 1.0 - smoothstep(0.0, fwP * 1.35, abs(fract(phaseScaled) - 0.5));

        vec2 gridScaled = vUv * vec2(44.0, 32.0);
        vec2 fwG = max(fwidth(gridScaled), vec2(1e-4));
        vec2 gDist = abs(fract(gridScaled - 0.5) - 0.5);
        float fineMesh = 1.0 - min(
          smoothstep(0.0, fwG.x * 1.1, gDist.x),
          smoothstep(0.0, fwG.y * 1.1, gDist.y)
        );

        vec3 silkDark = vec3(0.025, 0.035, 0.052);
        vec3 champagne = vec3(0.847, 0.725, 0.541);
        vec3 cobalt = vec3(0.486, 0.659, 0.839);

        float crest = clamp(vElevation * 3.2 + 0.5, 0.0, 1.0);
        vec3 accent = mix(cobalt, champagne, crest);

        vec3 col = silkDark
                 + accent * (fineMesh * 0.24 + contour * 0.58 + fresnel * 0.36);

        col = softShoulderHDR(col, 0.72, 2.0);
        col = applyExp2Fog(col, vWorldPos, cameraPosition, uFogColor, uFogDensity);

        float alpha = borderFade * (0.42 + 0.44 * contour + 0.22 * fresnel);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.92));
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
      ${GLSL_STUDIO_COMMON}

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

        vec3 champagne = vec3(0.88, 0.75, 0.55);
        vec3 baseMetal = mix(uTint * 0.42, champagne * 0.48, 1.0 - vSpikeFactor);

        vec3 col = baseMetal * threads * (0.45 + 0.55 * max(dot(N, keyL), 0.0))
                 + mix(uTint, champagne, 0.55) * (satinSpec + fresnel * 0.35)
                 + champagne * frameTick * (0.42 * (1.0 - 0.45 * vSpikeFactor));

        col = softShoulderHDR(col, 0.74, 1.9);
        col = applyExp2Fog(col, vWorldPos, cameraPosition, uFogColor, uFogDensity);

        float rimLine = smoothstep(0.36, 0.48, abs(vUv.y - 0.5));
        float alpha = mask * (0.58 + 0.28 * rimLine + 0.14 * frameTick);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.94));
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
      attribute vec3 aTint;

      uniform float uProgress;

      varying float vArcU;
      varying float vOriginFade;
      varying float vPhase;
      varying float vMinProgress;
      varying vec3 vTint;
      varying vec3 vWorldPos;

      void main() {
        vArcU = aArcU;
        vOriginFade = aOriginFade;
        vPhase = aPhase;
        vMinProgress = aMinProgress;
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
      ${GLSL_STUDIO_COMMON}

      uniform float uTime;
      uniform float uProgress;
      uniform float uTetherFade;
      uniform vec3 uFogColor;
      uniform float uFogDensity;

      varying float vArcU;
      varying float vOriginFade;
      varying float vPhase;
      varying float vMinProgress;
      varying vec3 vTint;
      varying vec3 vWorldPos;

      void main() {
        // Gate tethers that have a minimum narrative progress (e.g. Act 01 milestone risers)
        float progGate = vMinProgress > 0.0
          ? smoothstep(vMinProgress, vMinProgress + 0.016, uProgress)
          : 1.0;
        if (progGate <= 0.002) discard;

        // Distance far-cull so downstream tethers (>33m ahead) never ghost behind foreground headlines
        float camDist = length(vWorldPos - cameraPosition);
        float distMask = 1.0 - smoothstep(25.0, 33.5, camDist);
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
      ${GLSL_STUDIO_COMMON}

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

        float energy = mix(0.25 + 0.65 * irr, 0.28 + 0.78 * detPulse, downstream);
        vec3 col = mix(vec3(0.48, 0.66, 0.86), vColor, 0.35 + 0.65 * downstream) * energy;

        // Subtle bright flash right at the x = 0 precision collimation gate
        float gatePin = exp(-pow((vU - 0.5) * 26.0, 2.0));
        col += vec3(0.96, 0.86, 0.68) * gatePin * 0.45;

        col = softShoulderHDR(col, 0.88, 1.7);
        col = applyExp2Fog(col, vWorldPos, cameraPosition, uFogColor, uFogDensity);

        float endFade = smoothstep(0.0, 0.06, vU) * smoothstep(1.0, 0.94, vU);
        gl_FragColor = vec4(col, endFade * clamp(0.28 + energy * 0.65, 0.0, 0.95));
      }
    `,
  });
}
