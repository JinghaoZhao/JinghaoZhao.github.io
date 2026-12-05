/**
 * THE LAST BORING PORTFOLIO v2 — JINGHAO ZHAO (jz.)
 * Scale Explosion & Quiet Planetary Horizon (`src/scale-horizon.js`)
 *
 * 100% Procedural WebGL2 / GLSL Architecture — Zero External Assets:
 *  1. Gallery Atmospheric Studio Dust (1,800 instanced micro-facets, z = -15 .. -575)
 *     leaving a clear centerline reading corridor around CSS3D typography & sculptures.
 *  2. 32,768-Facet GPU Scale-Explosion (`InstancedBufferGeometry` 3D octahedral blades):
 *     - Stage A (0.76 -> 0.835): Harmonic geodesic shells, vernier rings & streaming
 *       filaments at [0, 14, -590] driven by analytical divergence-free 3D Simplex Curl
 *       Noise + tactile 3D Mouse-Ray Vortex & Repulsion Forcefield, with open corridors
 *       around all four CSS3D scale markers (`10⁰ m` .. `10⁷ m`).
 *     - Stage B (0.835 -> 0.925): Smooth 4-order-of-magnitude orbital unfolding onto
 *       the colossal planetary sphere ([0, -1040, -4200], R = 1180) laced with 6 ultra-fine
 *       great-circle orbital backbone rings & 12 meridian arcs.
 *     - Stage C (0.925 -> 1.00, Act 08 The Quiet Horizon): Physical obsidian planetary
 *       occluder sphere (`depthWrite: true`) + analytical ray-sphere Rayleigh &
 *       champagne-gold orbital sunrise rim shader, settling all 32,768 shards onto the
 *       exact camera grazing horizon arc (`dot(N, V) == 0`) with HDR luminance strictly
 *       <= 1.18 so the sky behind "What should we build next?" at [0, 365.2, -3215]
 *       remains pure velvety `#060709`.
 */

import * as THREE from 'three';
import { SPATIAL_ANCHORS } from './choreography.js';

const DUST_COUNT = 1800;
const OCCLUDER_OFFSET = 4.0; // R_occ = 1176.0 vs nominal 1180.0 eliminates 24-bit depth z-fighting at 1.4km
const ATMO_THICKNESS = 54.0; // R_atmo = 1230.0 vanishes 2.2 deg below quietHorizon text at [0, 365.2, -3215]

/**
 * Deterministic Mulberry32 PRNG so every particle, filament, and shell is reproducible.
 */
function createPRNG(seed = 0x5ca1e202) {
  let state = seed >>> 0;
  return function rand() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function smoothstepJS(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function safeFinite(v, fallback = 0) {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function copySafeVec3(target, src, fx, fy, fz) {
  if (!src) {
    target.set(fx, fy, fz);
    return;
  }
  if (Array.isArray(src)) {
    target.set(
      safeFinite(src[0], fx),
      safeFinite(src[1], fy),
      safeFinite(src[2], fz)
    );
  } else {
    target.set(
      safeFinite(src.x, fx),
      safeFinite(src.y, fy),
      safeFinite(src.z, fz)
    );
  }
}

/**
 * Vertical centerline of the sculptural gallery corridor from z = -15 to z = -575
 * (follows Acts 01-04 gallery at y ~ 1.6, climbs Act 05 Research Helix to y ~ 10.2,
 * and meets Act 06 Orrery / Act 07 entry at y ~ 14.0).
 */
function galleryCorridorY(z) {
  if (z >= -355.0) {
    return 1.45 + 0.65 * smoothstepJS(-40.0, -355.0, z);
  }
  if (z >= -465.0) {
    return 2.1 + 8.7 * smoothstepJS(-355.0, -465.0, z);
  }
  return 10.8 + 3.2 * smoothstepJS(-465.0, -575.0, z);
}

/* ============================================================================
 * 1. GALLERY ATMOSPHERIC STUDIO DUST (1,800 INSTANCED MICRO-MOTES, z = -15..-575)
 * ============================================================================ */

function buildGalleryDust() {
  const rand = createPRNG(0x9a11e771);

  // Crisp 6-segment hexagonal studio bokeh disc (7 vertices, 6 triangles)
  const baseGeo = new THREE.InstancedBufferGeometry();
  const verts = [0, 0, 0];
  const uvs = [0, 0];
  const indices = [];
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const cx = Math.cos(ang);
    const sy = Math.sin(ang);
    verts.push(cx, sy, 0);
    uvs.push(cx, sy);
    indices.push(0, i + 1, ((i + 1) % 6) + 1);
  }
  baseGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  baseGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  baseGeo.setIndex(indices);

  const origins = new Float32Array(DUST_COUNT * 3);
  const seeds = new Float32Array(DUST_COUNT * 4);
  const floorY = SPATIAL_ANCHORS.floorY ?? -3.6;

  for (let i = 0; i < DUST_COUNT; i++) {
    // Stratify smoothly from z = -15 to z = -575
    const u = (i + rand() * 0.85) / DUST_COUNT;
    const z = -15.0 - u * 560.0;
    const yBase = galleryCorridorY(z);

    // Peripheral elliptical annulus: leaves a clear centerline reading corridor!
    const theta = rand() * Math.PI * 2.0;
    const ringRadius = 2.65 + Math.pow(rand(), 0.72) * 11.2;
    const x = Math.cos(theta) * ringRadius * 1.18;
    let y = yBase + Math.sin(theta) * ringRadius * 0.62 + (rand() - 0.42) * 1.8;

    if (z > -532.0) {
      y = Math.max(floorY + 0.28, y);
    }

    origins[i * 3 + 0] = x;
    origins[i * 3 + 1] = y;
    origins[i * 3 + 2] = z;

    seeds[i * 4 + 0] = rand(); // phase
    seeds[i * 4 + 1] = 0.011 + Math.pow(rand(), 1.6) * 0.026; // world radius (1.1cm .. 3.7cm)
    seeds[i * 4 + 2] = rand(); // warm ivory / champagne / silver tint mix
    seeds[i * 4 + 3] = 0.45 + rand() * 0.95; // drift speed
  }

  baseGeo.setAttribute('aOrigin', new THREE.InstancedBufferAttribute(origins, 3));
  baseGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
  baseGeo.instanceCount = DUST_COUNT;

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uVelocity: { value: 0 },
      uCameraPos: { value: new THREE.Vector3(0, 0, 12) },
      uMouseRayOrigin: { value: new THREE.Vector3(0, 0, 12) },
      uMouseRayDir: { value: new THREE.Vector3(0, 0, -1) },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aOrigin;
      attribute vec4 aSeed;

      uniform float uTime;
      uniform float uProgress;
      uniform float uVelocity;
      uniform vec3 uCameraPos;
      uniform vec3 uMouseRayOrigin;
      uniform vec3 uMouseRayDir;

      varying vec2 vDiskUv;
      varying float vAlpha;
      varying float vTint;

      void main() {
        float phase = aSeed.x * 6.2831853;
        float speed = aSeed.w;
        float t = uTime * (0.22 * speed) + phase;

        // Gentle divergence-free orbital studio convection drift
        vec3 drift = vec3(
          sin(t + aOrigin.z * 0.045) * 0.42 + cos(t * 0.63 + aOrigin.y * 0.3) * 0.18,
          cos(t * 0.81 + aOrigin.x * 0.21) * 0.34 + sin(t * 0.47 - aOrigin.z * 0.03) * 0.16,
          sin(t * 0.59 + aOrigin.x * 0.17) * 0.38
        );

        vec3 worldCenter = aOrigin + drift;

        // Subtle tactile cursor-ray breeze when sweeping through the studio gallery
        vec3 toMote = worldCenter - uMouseRayOrigin;
        float rayT = max(0.0, dot(toMote, uMouseRayDir));
        vec3 closest = uMouseRayOrigin + uMouseRayDir * rayT;
        vec3 radial = worldCenter - closest;
        float rDist = length(radial);
        float influence = exp(-rDist * rDist * 0.14) * smoothstep(65.0, 4.0, rayT);
        vec3 swirlDir = cross(uMouseRayDir, radial);
        float swirlLen = length(swirlDir);
        if (swirlLen > 0.0001) {
          worldCenter += (radial / max(rDist, 0.001) * 0.45 + (swirlDir / swirlLen) * 0.55) * influence;
        }

        // Camera-space depth & clear centerline reading corridor
        vec4 mvCenter = viewMatrix * vec4(worldCenter, 1.0);
        float depth = -mvCenter.z;
        float camDist = length(worldCenter - uCameraPos);

        // Keep reading corridor directly in front of camera lens clean for CSS3D typography
        float viewRadial = length(mvCenter.xy);
        float readingCorridor = smoothstep(1.15, 2.85, viewRadial + max(0.0, depth - 24.0) * 0.08);
        float nearFade = smoothstep(1.8, 5.2, depth);
        float farFade = exp(-max(0.0, camDist - 8.0) * 0.038) * smoothstep(92.0, 38.0, camDist);

        // Hide completely during Act 00 Slide 1 and fade out smoothly entering Stage B
        float actGate = smoothstep(0.032, 0.075, uProgress) * (1.0 - smoothstep(0.80, 0.865, uProgress));

        // Subtle shimmer as studio softbox catches tumbling micro-facet
        float twinkle = 0.62 + 0.38 * sin(uTime * (1.1 + speed * 0.9) + phase * 3.7);
        vAlpha = actGate * readingCorridor * nearFade * farFade * twinkle;
        vTint = aSeed.z;
        vDiskUv = uv;

        // Billboard in view space with slight perspective size clamp so close motes stay delicate
        float radius = aSeed.y * (1.0 + clamp(abs(uVelocity) * 1.4, 0.0, 0.45));
        mvCenter.xy += position.xy * radius;

        if (vAlpha < 0.004 || depth <= 0.4) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        } else {
          gl_Position = projectionMatrix * mvCenter;
        }
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vDiskUv;
      varying float vAlpha;
      varying float vTint;

      void main() {
        float r2 = dot(vDiskUv, vDiskUv);
        if (r2 > 1.0) discard;

        float r = sqrt(r2);
        // Silky optical Airy-disk profile: tiny bright core + soft studio halo
        float core = exp(-r2 * 5.5);
        float halo = pow(max(0.0, 1.0 - r), 2.2) * 0.42;
        float mask = core * 0.72 + halo;

        // Warm ivory (#F4EFE6), brushed champagne (#E6CFA8), cool studio silver (#BCCCE0)
        vec3 ivory = vec3(0.905, 0.863, 0.791);
        vec3 champagne = vec3(0.791, 0.624, 0.392);
        vec3 silver = vec3(0.520, 0.615, 0.755);

        vec3 col = vTint < 0.55
          ? mix(ivory, champagne, vTint / 0.55)
          : mix(champagne, silver, (vTint - 0.55) / 0.45);

        // Keep strictly below UnrealBloomPass 0.86 threshold so dust never blooms into blobs
        col = min(col * (0.48 + 0.24 * core), vec3(0.64));
        float alpha = clamp(vAlpha * mask * 0.58, 0.0, 0.65);
        if (alpha < 0.003) discard;

        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.NormalBlending,
  });

  const mesh = new THREE.Mesh(baseGeo, material);
  mesh.name = 'gallery-atmospheric-dust';
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return { mesh, material };
}

/* ============================================================================
 * 2. 32,768-FACET GPU SCALE-EXPLOSION & GRAZING HORIZON SHARDS
 * ============================================================================ */

/**
 * Push a static Stage-A coordinate gently outside a 3D corridor sphere if needed.
 */
function clearSphereStatic(p, cx, cy, cz, radius) {
  const dx = p[0] - cx;
  const dy = p[1] - cy;
  const dz = p[2] - cz;
  const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (d < radius) {
    const inv = d > 1e-4 ? 1.0 / d : 0.0;
    const nx = d > 1e-4 ? dx * inv : 1.0;
    const ny = d > 1e-4 ? dy * inv : 0.0;
    const nz = d > 1e-4 ? dz * inv : 0.0;
    const push = radius + (radius - d) * 0.25;
    p[0] = cx + nx * push;
    p[1] = cy + ny * push;
    p[2] = cz + nz * push;
  }
}

function buildScaleExplosionShards() {
  const cfg = SPATIAL_ANCHORS.scaleExplosion;
  const shardCount = cfg.shardCount || 32768;
  const [mcx, mcy, mcz] = cfg.microCenter;
  const [pcx, pcy, pcz] = cfg.planetCenter;
  const planetRadius = cfg.planetRadius; // 1180.0
  const markers = cfg.scaleMarkers || [];
  const rand = createPRNG(0x32768ace);

  // Sleek 8-face 3D machined octahedral diamond blade (6 vertices, 8 triangles)
  // Forward axis along +Z (length 1.0), width along X (0.24), thickness along Y (0.16)
  const bladeVerts = new Float32Array([
     0.00,  0.00,  0.54, // 0: front tip
     0.00,  0.00, -0.46, // 1: rear tail
     0.13,  0.00,  0.04, // 2: +X wing
    -0.13,  0.00,  0.04, // 3: -X wing
     0.00,  0.085, 0.04, // 4: +Y ridge
     0.00, -0.085, 0.04, // 5: -Y keel
  ]);
  const bladeNorms = new Float32Array([
     0.0,  0.0,  1.0,
     0.0,  0.0, -1.0,
     1.0,  0.0,  0.12,
    -1.0,  0.0,  0.12,
     0.0,  1.0,  0.12,
     0.0, -1.0,  0.12,
  ]);
  const bladeIndices = [
    0, 2, 4,
    0, 4, 3,
    0, 3, 5,
    0, 5, 2,
    1, 4, 2,
    1, 3, 4,
    1, 5, 3,
    1, 2, 5,
  ];

  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(bladeVerts, 3));
  geo.setAttribute('aLocalNormal', new THREE.BufferAttribute(bladeNorms, 3));
  geo.setIndex(bladeIndices);

  const aMicroPos = new Float32Array(shardCount * 3);
  const aPlanetParam = new Float32Array(shardCount * 4);
  const aSeed = new Float32Array(shardCount * 4);

  const shellRadii = [4.8, 7.6, 11.4, 16.2, 22.5, 31.0, 43.0];
  const vernierRadii = [8.5, 13.8, 20.5, 29.0, 39.5];
  const goldenAngle = Math.PI * (3.0 - Math.sqrt(5.0));

  const pTmp = [0, 0, 0];

  for (let i = 0; i < shardCount; i++) {
    const u = i / shardCount;
    let family = 0;

    if (u < 0.40) {
      // Family 0 (40%): 7 concentric harmonic Fibonacci geodesic shells around [0, 14, -590]
      family = 0;
      const localIdx = i;
      const localCount = Math.floor(shardCount * 0.40);
      const shellIdx = localIdx % shellRadii.length;
      const subIdx = Math.floor(localIdx / shellRadii.length);
      const subCount = Math.max(1, Math.floor(localCount / shellRadii.length));

      const yNorm = 1.0 - (2.0 * (subIdx + 0.5)) / subCount;
      const rSlice = Math.sqrt(Math.max(0.0, 1.0 - yNorm * yNorm));
      const az = subIdx * goldenAngle + shellIdx * 0.62;
      const rad = shellRadii[shellIdx] * (0.965 + 0.07 * rand());

      let lx = Math.cos(az) * rSlice * rad;
      let ly = yNorm * rad * 0.92;
      let lz = Math.sin(az) * rSlice * rad;

      // Keep a clean central camera fly-through bore along z = -576..-606
      const rXY = Math.hypot(lx, ly);
      if (rXY < 2.65 && Math.abs(lz) < 18.0) {
        const pushScale = 2.65 / Math.max(rXY, 0.001);
        lx *= pushScale;
        ly *= pushScale;
      }

      pTmp[0] = mcx + lx;
      pTmp[1] = mcy + ly;
      pTmp[2] = mcz + lz;
    } else if (u < 0.75) {
      // Family 1 (35%): 24 architectural longitudinal & double-helical filaments (-556 .. -735)
      family = 1;
      const filIdx = i % 24;
      const s = rand(); // along filament 0..1
      const z = -556.0 - Math.pow(s, 1.12) * 182.0;
      // Gently curve upward along the Stage A -> B camera trajectory ([0, 14, -590] -> [0, 38, -705])
      const spineY = 14.0 + 24.0 * smoothstepJS(-590.0, -715.0, z);
      const twist = (filIdx / 24.0) * Math.PI * 2.0 + (z + 590.0) * (filIdx % 2 === 0 ? 0.028 : -0.022);
      const tubeR = 3.6 + (filIdx % 6) * 4.8 + (rand() - 0.5) * 1.15;

      pTmp[0] = Math.cos(twist) * tubeR + (rand() - 0.5) * 0.65;
      pTmp[1] = spineY + Math.sin(twist) * tubeR * 0.78 + (rand() - 0.5) * 0.65;
      pTmp[2] = z;
    } else if (u < 0.90) {
      // Family 2 (15%): 5 precision watchmaker vernier & meridian rings around [0, 14, -590]
      family = 2;
      const ringIdx = i % vernierRadii.length;
      const rad = vernierRadii[ringIdx] + (rand() - 0.5) * 0.55;
      const ang = rand() * Math.PI * 2.0;
      const tiltX = (ringIdx - 2.0) * 0.42;
      const tiltZ = ((ringIdx * 2) % 5 - 2.0) * 0.34;

      const rx = Math.cos(ang) * rad;
      const ry = (rand() - 0.5) * 0.38;
      const rz = Math.sin(ang) * rad;

      const cy1 = ry * Math.cos(tiltX) - rz * Math.sin(tiltX);
      const cz1 = ry * Math.sin(tiltX) + rz * Math.cos(tiltX);
      const cx2 = rx * Math.cos(tiltZ) - cy1 * Math.sin(tiltZ);
      const cy2 = rx * Math.sin(tiltZ) + cy1 * Math.cos(tiltZ);

      pTmp[0] = mcx + cx2;
      pTmp[1] = mcy + cy2;
      pTmp[2] = mcz + cz1;
    } else {
      // Family 3 (10%): Multi-scale logarithmic corridor bridge streamers (-592 .. -960)
      family = 3;
      const s = Math.pow(rand(), 1.35);
      const z = -592.0 - s * 368.0;
      const spineY = 14.0 + 72.0 * smoothstepJS(-590.0, -960.0, z);
      const spread = 6.5 + s * 68.0;
      const ang = rand() * Math.PI * 2.0;
      const rRing = spread * (0.38 + 0.62 * Math.sqrt(rand()));

      pTmp[0] = Math.cos(ang) * rRing * 1.25;
      pTmp[1] = spineY + Math.sin(ang) * rRing * 0.82;
      pTmp[2] = z;
    }

    // Statically keep generous Stage-A corridor open around m0 (`10^0 m`) and m2 (`10^2 m`)
    if (markers[0]) {
      clearSphereStatic(pTmp, markers[0].pos[0], markers[0].pos[1], markers[0].pos[2], 7.8);
    }
    if (markers[1]) {
      clearSphereStatic(pTmp, markers[1].pos[0], markers[1].pos[1], markers[1].pos[2], 36.0);
    }

    aMicroPos[i * 3 + 0] = pTmp[0];
    aMicroPos[i * 3 + 1] = pTmp[1];
    aMicroPos[i * 3 + 2] = pTmp[2];

    // Stage C target azimuth along the grazing horizon arc:
    // Smoothly concentrated across [-1.18, +1.18] rad (±67.6 deg covers >21:9 ultrawide!)
    const sSigned = (rand() * 2.0 - 1.0);
    const phiHor = sSigned * (0.68 + 0.50 * sSigned * sSigned);

    // Stage B planetary surface distribution (6 great-circle inclination bands + 12 meridians + geodesic nodes)
    let stageBTheta = 0.0;
    let stageBPhi = 0.0;
    const mode = rand();
    if (mode < 0.44) {
      // 6 Great-circle orbital backbone bands across sunlit forward hemisphere
      const band = i % 6;
      stageBPhi = (rand() * 2.0 - 1.0) * 1.32;
      const tilt = (band - 2.5) * 0.135;
      stageBTheta = clamp(0.46 + tilt * Math.cos(stageBPhi * 1.65) + 0.16 * Math.sin(stageBPhi + band), 0.12, 0.84);
    } else if (mode < 0.72) {
      // 12 Meridian arcs radiating across the planetary cap
      const mer = i % 12;
      stageBPhi = -1.20 + (mer / 11.0) * 2.40 + (rand() - 0.5) * 0.025;
      stageBTheta = 0.10 + rand() * 0.74;
    } else {
      // Harmonic Fibonacci cap nodes
      stageBPhi = phiHor * 1.06;
      stageBTheta = 0.16 + Math.sqrt(rand()) * 0.68;
    }

    // Stage C horizon settling band:
    // 58% lock onto the sunlit grazing crest (0..3px below dot(N,V)==0),
    // 42% stratify into 3 delicate orbital whisper-bands across the upper terminator (NEVER >0 into sky!)
    const rBand = rand();
    let horizonBand;
    if (rBand < 0.58) {
      horizonBand = Math.pow(rBand / 0.58, 1.35) * 0.16;
    } else {
      const sub = (rBand - 0.58) / 0.42;
      const stratum = (i % 3) * 0.24;
      horizonBand = clamp(0.18 + stratum + sub * 0.34, 0.16, 1.0);
    }

    aPlanetParam[i * 4 + 0] = phiHor;
    aPlanetParam[i * 4 + 1] = stageBTheta;
    aPlanetParam[i * 4 + 2] = stageBPhi;
    aPlanetParam[i * 4 + 3] = horizonBand;

    aSeed[i * 4 + 0] = rand(); // stagger / animation phase
    aSeed[i * 4 + 1] = rand(); // palette selector (champagne / ivory / silicon-cobalt)
    aSeed[i * 4 + 2] = 0.70 + rand() * 0.68; // blade size multiplier
    aSeed[i * 4 + 3] = family / 3.0;
  }

  geo.setAttribute('aMicroPos', new THREE.InstancedBufferAttribute(aMicroPos, 3));
  geo.setAttribute('aPlanetParam', new THREE.InstancedBufferAttribute(aPlanetParam, 4));
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(aSeed, 4));
  geo.instanceCount = shardCount;

  const m0 = markers[0]?.pos || [-3.6, 14.8, -594.0];
  const m1 = markers[1]?.pos || [14.0, 28.0, -680.0];
  const m2 = markers[2]?.pos || [-68.0, 115.0, -1280.0];
  const m3 = markers[3]?.pos || [185.0, 275.0, -2420.0];

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uVelocity: { value: 0 },
      uCameraPos: { value: new THREE.Vector3(0, 0, 12) },
      uMouseRayOrigin: { value: new THREE.Vector3(0, 0, 12) },
      uMouseRayDir: { value: new THREE.Vector3(0, 0, -1) },
      uMicroCenter: { value: new THREE.Vector3(mcx, mcy, mcz) },
      uPlanetCenter: { value: new THREE.Vector3(pcx, pcy, pcz) },
      uPlanetRadius: { value: planetRadius - OCCLUDER_OFFSET },
      uMarker0: { value: new THREE.Vector4(m0[0], m0[1], m0[2], 8.8) },
      uMarker1: { value: new THREE.Vector4(m1[0], m1[1], m1[2], 46.0) },
      uMarker2: { value: new THREE.Vector4(m2[0], m2[1], m2[2], 185.0) },
      uMarker3: { value: new THREE.Vector4(m3[0], m3[1], m3[2], 380.0) },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aLocalNormal;
      attribute vec3 aMicroPos;
      attribute vec4 aPlanetParam;
      attribute vec4 aSeed;

      uniform float uTime;
      uniform float uProgress;
      uniform float uVelocity;
      uniform vec3 uCameraPos;
      uniform vec3 uMouseRayOrigin;
      uniform vec3 uMouseRayDir;
      uniform vec3 uMicroCenter;
      uniform vec3 uPlanetCenter;
      uniform float uPlanetRadius;
      uniform vec4 uMarker0;
      uniform vec4 uMarker1;
      uniform vec4 uMarker2;
      uniform vec4 uMarker3;

      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying vec3 vBaseColor;
      varying float vForceGlow;
      varying float vSettle;
      varying float vHorizonCrown;
      varying float vTextQuiet;

      // Ashima 3D Simplex Noise with analytical gradient (vec4(grad.xyz, value))
      vec4 permute(vec4 x) { return mod(((x * 34.0) + 1.0) * x, 289.0); }
      vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

      vec4 snoiseGrad(vec3 v) {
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

        float n_ = 0.142857142857;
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
        vec4 m2 = m * m;
        vec4 m3 = m2 * m;
        vec4 m4 = m2 * m2;

        vec4 pdotx = vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3));
        vec4 temp = m3 * pdotx;
        vec3 grad = -8.0 * (temp.x * x0 + temp.y * x1 + temp.z * x2 + temp.w * x3)
                  + m4.x * p0 + m4.y * p1 + m4.z * p2 + m4.w * p3;
        return 105.0 * vec4(grad, dot(m4, pdotx));
      }

      // Exact divergence-free 3D Curl Noise (del x Psi) from 3 analytical Simplex potentials
      vec3 curlNoise3D(vec3 p) {
        vec4 gx = snoiseGrad(p);
        vec4 gy = snoiseGrad(p + vec3(31.416, -47.853, 12.793));
        vec4 gz = snoiseGrad(p + vec3(-93.172, 19.634, 58.419));
        return vec3(gz.y - gy.z, gx.z - gz.x, gy.x - gx.y);
      }

      // Smoothly part rushing shards around a 3D scale-marker corridor sphere
      vec3 repelCorridor(vec3 pos, vec4 marker, float strength) {
        vec3 diff = pos - marker.xyz;
        float d = length(diff);
        float r = marker.w;
        if (d < r && strength > 0.001) {
          vec3 dir = d > 0.001 ? diff / d : vec3(1.0, 0.0, 0.0);
          float push = (r - d) * smoothstep(r, r * 0.15, d) * strength;
          pos += dir * push;
        }
        return pos;
      }

      void main() {
        float phase = aSeed.x;
        float paletteMix = aSeed.y;
        float sizeVar = aSeed.z;
        float family = aSeed.w;

        // Smooth entrance as camera exits Act 06 Orrery toward [0, 14, -590]
        float reveal = smoothstep(0.728, 0.772, uProgress);

        // Stage B unfolding (0.835 -> 0.925) with per-shard stagger
        float unfoldStart = 0.824 + phase * 0.028;
        float unfoldEnd = 0.906 + phase * 0.019;
        float uUnfold = smoothstep(unfoldStart, unfoldEnd, uProgress);

        // Stage C settling onto exact grazing horizon arc (0.925 -> 0.985)
        float settleStart = 0.916 + phase * 0.016;
        float settleEnd = 0.978 + phase * 0.014;
        float uSettle = smoothstep(settleStart, settleEnd, uProgress);

        // --- STAGE A: Architectural Micro-Lattice + 3D Curl Noise ---
        vec3 relMicro = aMicroPos - uMicroCenter;
        // Subtle watchmaker counter-rotation of concentric shells & vernier rings
        float spinDir = (family > 0.55 && family < 0.85) ? -1.0 : 1.0;
        float spinAng = uTime * 0.065 * spinDir * (1.0 - uUnfold);
        float cs = cos(spinAng);
        float sn = sin(spinAng);
        vec3 spunMicro = vec3(
          relMicro.x * cs - relMicro.y * sn,
          relMicro.x * sn + relMicro.y * cs,
          relMicro.z
        ) + uMicroCenter;

        vec3 curlSample = spunMicro * 0.048 + vec3(0.0, 0.0, -uTime * 0.14);
        vec3 curlVec = curlNoise3D(curlSample);
        float curlAmp = (0.72 + 0.55 * sin(uTime * 0.6 + phase * 6.28318)) * (1.0 - uSettle * 0.94);
        vec3 stageAPos = spunMicro + curlVec * curlAmp;

        // --- STAGE B & STAGE C: Planetary Sphere & Exact Camera Grazing Horizon Arc ---
        vec3 camToPlanet = uCameraPos - uPlanetCenter;
        float camDistP = max(length(camToPlanet), uPlanetRadius + 35.0);
        vec3 U = camToPlanet / camDistP; // Unit vector from planet center toward camera

        // Singularity-free orthonormal horizon triad (U, B_up, B_right)
        vec3 refAxis = abs(U.x) < 0.92 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 0.0, 1.0);
        vec3 B_up = normalize(cross(U, refAxis));
        vec3 B_right = normalize(cross(B_up, U));

        // Exact grazing horizon polar angle: dot(N, V) == 0 <=> cos(thetaH) = R / d
        float cosThetaH = clamp(uPlanetRadius / camDistP, 0.05, 0.995);
        float thetaH = acos(cosThetaH);

        float phiHor = aPlanetParam.x;
        float stageBTheta = aPlanetParam.y * (thetaH * 1.12);
        float stageBPhi = aPlanetParam.z + uTime * 0.008 * (1.0 - uSettle);
        float horizonBand = aPlanetParam.w;

        // Stage C settles smoothly onto [thetaH - 0.030, thetaH - 0.008] with razor-clean curve (ZERO bump at phi=0!)
        float deltaTheta = horizonBand * 0.022;
        float targetTheta = mix(stageBTheta, max(0.02, thetaH - 0.008 - deltaTheta), uSettle);
        float orbitalDrift = uTime * (0.0045 + 0.0035 * fract(phase * 3.7)) * (0.35 + 0.65 * horizonBand);
        float targetPhi = mix(stageBPhi, phiHor + sin(orbitalDrift + phase * 6.2831) * 0.010, uSettle);

        vec3 ringDir = cos(targetPhi) * B_up + sin(targetPhi) * B_right;
        vec3 sphereNormal = normalize(cos(targetTheta) * U + sin(targetTheta) * ringDir);

        // Orbit radius hugs R_occ uniformly in Stage C (0.8..1.8m) so grazing silhouette is laser-smooth
        float radialLift = mix(2.2 + 5.5 * fract(phase * 7.13), 0.75 + 1.05 * (1.0 - horizonBand), uSettle);
        vec3 planetSurfacePos = uPlanetCenter + sphereNormal * (uPlanetRadius + radialLift);

        // Sweeping 4-order-of-magnitude curved mid-flight expansion arc during Stage B
        float arcBell = 4.0 * uUnfold * (1.0 - uUnfold);
        vec3 midSpiral = vec3(
          cos(phase * 12.566 + uUnfold * 2.4) * 95.0,
          sin(phase * 12.566 + uUnfold * 2.4) * 62.0 + 38.0,
          0.0
        ) * arcBell;

        vec3 worldPos = mix(stageAPos, planetSurfacePos, uUnfold) + midSpiral + curlVec * (arcBell * 14.0);

        // Open protective reading corridors around all 4 giant CSS3D scale markers (10^0 m .. 10^7 m)
        float corridorStrength = 1.0 - uSettle * 0.95;
        worldPos = repelCorridor(worldPos, uMarker0, corridorStrength * 1.18);
        worldPos = repelCorridor(worldPos, uMarker1, corridorStrength * 1.25);
        worldPos = repelCorridor(worldPos, uMarker2, corridorStrength * 1.25);
        worldPos = repelCorridor(worldPos, uMarker3, corridorStrength * 1.20);

        // Soft screen-sightline calm mask so shards passing directly behind active scale typography dim subtly
        vec3 viewSpaceCenter = (viewMatrix * vec4(worldPos, 1.0)).xyz;
        float vsDepth = max(1.0, -viewSpaceCenter.z);
        vec2 vsAng = viewSpaceCenter.xy / vsDepth;
        float centerCalm = 1.0 - smoothstep(0.08, 0.28, length((vsAng - vec2(0.0, 0.06)) * vec2(0.85, 1.15)));
        float scaleActWindow = smoothstep(0.76, 0.79, uProgress) * (1.0 - smoothstep(0.895, 0.93, uProgress));
        float textQuiet = centerCalm * scaleActWindow;

        // Tactile 3D Mouse-Ray Vortex & Repulsion Forcefield (silky magnetic eddy, never a harsh hole)
        vec3 toShard = worldPos - uMouseRayOrigin;
        float tRay = max(0.0, dot(toShard, uMouseRayDir));
        vec3 closestRay = uMouseRayOrigin + uMouseRayDir * tRay;
        vec3 radialVec = worldPos - closestRay;
        float rDist = length(radialVec);

        // Adaptive forcefield radius scales naturally from 3.8m in micro-lattice up to 145m in pullback
        float fieldRadius = clamp(tRay * 0.12, 3.8, 145.0);
        float normR = rDist / fieldRadius;
        // Ring-peaked swirl profile (normR * exp(...)) keeps vortex center organic & fluid
        float fieldMask = exp(-normR * normR * 1.45) * (1.0 - uSettle * 0.88);
        float ringSwirl = normR * exp(-normR * normR * 1.15) * (1.0 - uSettle * 0.88);

        vec3 repulseDir = rDist > 0.001 ? radialVec / rDist : B_up;
        vec3 vortexDir = cross(uMouseRayDir, repulseDir);
        float vortexLen = length(vortexDir);
        vortexDir = vortexLen > 0.001 ? vortexDir / vortexLen : B_right;

        worldPos += repulseDir * (fieldRadius * 0.16 * fieldMask)
                  + vortexDir  * (fieldRadius * 0.52 * ringSwirl);

        // Near-lens safety bubble so shards bank gracefully around the viewer's eyes
        vec3 fromCam = worldPos - uCameraPos;
        float dCam = length(fromCam);
        float minCamClear = mix(2.35, 18.0, uUnfold);
        if (dCam < minCamClear) {
          vec3 pushDir = dCam > 0.001 ? fromCam / dCam : vec3(0.0, 1.0, 0.0);
          worldPos = uCameraPos + pushDir * minCamClear;
        }

        // Compute instantaneous tangent / orientation triad for the 3D octahedral blade
        vec3 microFlow = normalize(curlVec + vec3(0.0, 0.15, -0.85) + vortexDir * fieldMask * 1.5);
        vec3 horizonTangent = normalize(cross(U, sphereNormal));
        vec3 bladeForward = normalize(mix(microFlow, horizonTangent, smoothstep(0.55, 0.96, uUnfold * 0.45 + uSettle * 0.55)));
        vec3 upRef = mix(vec3(0.0, 1.0, 0.0), sphereNormal, uUnfold);
        vec3 bladeRight = cross(upRef, bladeForward);
        float brLen = length(bladeRight);
        bladeRight = brLen > 0.001 ? bladeRight / brLen : vec3(1.0, 0.0, 0.0);
        vec3 bladeUp = normalize(cross(bladeForward, bladeRight));

        // Multi-scale blade sizing: sleek refined needles with subtle taper inside text sightline
        float nearTaper = mix(smoothstep(2.2, 8.5, dCam) * 0.62 + 0.38, 1.0, uUnfold);
        float baseLen = mix(0.20, 3.25, uUnfold);
        baseLen = mix(baseLen, 3.45, uSettle) * sizeVar * reveal * nearTaper * (1.0 - 0.58 * textQuiet);
        float baseWid = mix(0.155, 0.28, uUnfold);
        baseWid = mix(baseWid, 0.22, uSettle) * baseLen;
        float baseThick = mix(0.115, 0.20, uUnfold);
        baseThick = mix(baseThick, 0.16, uSettle) * baseLen;

        vec3 localScaled = vec3(
          position.x * (baseWid / 0.13),
          position.y * (baseThick / 0.085),
          position.z * baseLen
        );

        vec3 finalPos = worldPos
          + bladeRight * localScaled.x
          + bladeUp * localScaled.y
          + bladeForward * localScaled.z;

        vec3 rotNormal = normalize(
          bladeRight * aLocalNormal.x +
          bladeUp * aLocalNormal.y +
          bladeForward * aLocalNormal.z
        );

        // Exact palette in linear RGB:
        // Brushed Champagne (#E6CFA8), Warm Ivory (#F4EFE6), Cold Silicon-Cobalt (#82AEE0)
        vec3 colChampagne = vec3(0.791, 0.624, 0.392);
        vec3 colIvory     = vec3(0.905, 0.863, 0.791);
        vec3 colCobalt    = vec3(0.223, 0.423, 0.745);

        vec3 metalTint;
        if (paletteMix < 0.44) {
          metalTint = mix(colChampagne, colIvory, paletteMix / 0.44);
        } else if (paletteMix < 0.78) {
          metalTint = mix(colIvory, colChampagne, (paletteMix - 0.44) / 0.34);
        } else {
          metalTint = mix(colCobalt, colIvory, (paletteMix - 0.78) / 0.22 * 0.35);
        }

        vWorldPos = finalPos;
        vNormal = rotNormal;
        vBaseColor = metalTint;
        vForceGlow = fieldMask;
        vSettle = uSettle;
        vHorizonCrown = exp(-phiHor * phiHor * 1.85) * (1.0 - horizonBand * 0.75);
        vTextQuiet = textQuiet;

        if (reveal <= 0.001) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        } else {
          gl_Position = projectionMatrix * viewMatrix * vec4(finalPos, 1.0);
        }
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uCameraPos;

      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying vec3 vBaseColor;
      varying float vForceGlow;
      varying float vSettle;
      varying float vHorizonCrown;
      varying float vTextQuiet;

      void main() {
        // Blend smooth blade normal with crisp screen-space geometric facet normal
        vec3 dx = dFdx(vWorldPos);
        vec3 dy = dFdy(vWorldPos);
        vec3 flatN = cross(dx, dy);
        float fnLen = length(flatN);
        vec3 geomN = fnLen > 1e-8 ? flatN / fnLen : normalize(vNormal);
        vec3 N = normalize(mix(normalize(vNormal), geomN, 0.65));

        vec3 V = normalize(uCameraPos - vWorldPos);
        if (dot(N, V) < 0.0) N = -N;

        // Studio overhead warm softbox key + cool cobalt architectural rim light
        vec3 keyDir = normalize(vec3(0.24, 0.86, 0.45));
        vec3 rimDir = normalize(vec3(-0.55, 0.35, -0.75));
        vec3 sunDir = normalize(vec3(0.0, 0.74, -0.67));

        float ndlKey = max(dot(N, keyDir), 0.0);
        float ndlRim = max(dot(N, rimDir), 0.0);
        float ndlSun = max(dot(N, sunDir), 0.0);

        vec3 H = normalize(keyDir + V);
        float specKey = pow(max(dot(N, H), 0.0), 28.0);
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);

        // Anodized titanium / brushed champagne & cobalt metallic reflectance (calm behind scale markers!)
        vec3 studioLit = vBaseColor * (0.12 + 0.56 * ndlKey + 0.22 * ndlRim)
                       + mix(vBaseColor, vec3(0.96, 0.88, 0.74), 0.50) * (specKey * 0.52 + fresnel * 0.28)
                       + vec3(0.88, 0.72, 0.46) * (vForceGlow * 0.30);
        studioLit *= (1.0 - 0.68 * vTextQuiet);

        // Stage C orbital horizon illumination: warm liquid champagne-gold crest + serene twilight wings
        vec3 horizonSunCol = mix(vec3(0.22, 0.39, 0.68), vec3(0.94, 0.76, 0.48), vHorizonCrown);
        vec3 orbitalLit = vBaseColor * (0.05 + 0.22 * ndlSun)
                        + horizonSunCol * (0.14 + 0.30 * vHorizonCrown + 0.14 * fresnel);

        vec3 col = mix(studioLit, orbitalLit, vSettle);

        // Calibrated HDR ceiling:
        // Stage A/B <= 0.88; Stage C <= 0.44 (so shard + <=0.70 additive atmo limb stays <= 1.14 <= 1.18!)
        float maxLum = mix(0.88, 0.44, vSettle);
        col = min(col, vec3(maxLum));

        gl_FragColor = vec4(col, 1.0);
      }
    `,
    transparent: false,
    depthWrite: true,
    depthTest: true,
  });

  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'scale-explosion-shards';
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return { mesh, material };
}

/* ============================================================================
 * 3. SIX GREAT-CIRCLE ORBITAL BACKBONE RINGS & 12 MERIDIAN ARCS
 * ============================================================================ */

function buildOrbitalBackboneRings() {
  const cfg = SPATIAL_ANCHORS.scaleExplosion;
  const [pcx, pcy, pcz] = cfg.planetCenter;
  const baseR = cfg.planetRadius - OCCLUDER_OFFSET + 2.6; // 1178.6 -> cleanly above R_occ (1176.0)

  const positions = [];
  const arcMeta = []; // [arcParam, ringId, isPrimaryBackbone]

  const tmpV = new THREE.Vector3();
  const qRot = new THREE.Quaternion();
  const euler = new THREE.Euler();

  // 6 primary great-circle orbital backbone rings at sculptural inclinations
  const ringSpecs = [
    { rx: 0.18, ry: 0.00, rz:  0.14, radOffset: 0.0, id: 0.0 },
    { rx: 0.34, ry: 0.42, rz: -0.26, radOffset: 0.9, id: 0.2 },
    { rx: 0.52, ry: -0.38, rz: 0.32, radOffset: 1.7, id: 0.4 },
    { rx: 0.74, ry: 0.22, rz: -0.48, radOffset: 2.4, id: 0.6 },
    { rx: 1.02, ry: -0.28, rz: 0.18, radOffset: 3.1, id: 0.8 },
    { rx: 1.28, ry: 0.16, rz: -0.12, radOffset: 3.8, id: 1.0 },
  ];

  const segsPerCircle = 320;
  for (let r = 0; r < ringSpecs.length; r++) {
    const spec = ringSpecs[r];
    euler.set(spec.rx, spec.ry, spec.rz, 'XYZ');
    qRot.setFromEuler(euler);
    const rad = baseR + spec.radOffset;

    for (let s = 0; s < segsPerCircle; s++) {
      const a0 = (s / segsPerCircle) * Math.PI * 2.0;
      const a1 = ((s + 1) / segsPerCircle) * Math.PI * 2.0;

      tmpV.set(Math.cos(a0) * rad, Math.sin(a0) * rad, 0.0).applyQuaternion(qRot);
      positions.push(pcx + tmpV.x, pcy + tmpV.y, pcz + tmpV.z);
      arcMeta.push(s / segsPerCircle, spec.id, 1.0);

      tmpV.set(Math.cos(a1) * rad, Math.sin(a1) * rad, 0.0).applyQuaternion(qRot);
      positions.push(pcx + tmpV.x, pcy + tmpV.y, pcz + tmpV.z);
      arcMeta.push((s + 1) / segsPerCircle, spec.id, 1.0);
    }
  }

  // 12 ultra-fine meridian survey arcs on a 26-deg tilted planetary axis (avoids centered pole bullseye!)
  const meridianSegs = 128;
  const merRad = baseR + 0.45;
  euler.set(0.46, 0.18, 0.38, 'XYZ');
  qRot.setFromEuler(euler);
  const tmpV2 = new THREE.Vector3();
  for (let m = 0; m < 12; m++) {
    const lon = (m / 12.0) * Math.PI * 2.0;
    const cosLon = Math.cos(lon);
    const sinLon = Math.sin(lon);
    for (let s = 0; s < meridianSegs; s++) {
      const lat0 = -0.35 + (s / meridianSegs) * (Math.PI * 0.72);
      const lat1 = -0.35 + ((s + 1) / meridianSegs) * (Math.PI * 0.72);

      tmpV.set(Math.cos(lat0) * sinLon * merRad, Math.sin(lat0) * merRad, Math.cos(lat0) * cosLon * merRad).applyQuaternion(qRot);
      tmpV2.set(Math.cos(lat1) * sinLon * merRad, Math.sin(lat1) * merRad, Math.cos(lat1) * cosLon * merRad).applyQuaternion(qRot);

      positions.push(pcx + tmpV.x, pcy + tmpV.y, pcz + tmpV.z);
      arcMeta.push(s / meridianSegs, (m % 6) / 5.0, 0.42);

      positions.push(pcx + tmpV2.x, pcy + tmpV2.y, pcz + tmpV2.z);
      arcMeta.push((s + 1) / meridianSegs, (m % 6) / 5.0, 0.42);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('aArcMeta', new THREE.Float32BufferAttribute(arcMeta, 3));

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uCameraPos: { value: new THREE.Vector3(0, 0, 12) },
      uPlanetCenter: { value: new THREE.Vector3(pcx, pcy, pcz) },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aArcMeta;

      uniform float uTime;
      uniform float uProgress;
      uniform vec3 uCameraPos;
      uniform vec3 uPlanetCenter;

      varying float vArcParam;
      varying float vRingId;
      varying float vWeight;
      varying float vCosView;

      void main() {
        vec3 nSphere = normalize(position - uPlanetCenter);
        vec3 viewDir = normalize(uCameraPos - position);
        vCosView = dot(nSphere, viewDir);
        vArcParam = aArcMeta.x;
        vRingId = aArcMeta.y;
        vWeight = aArcMeta.z;

        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uProgress;

      varying float vArcParam;
      varying float vRingId;
      varying float vWeight;
      varying float vCosView;

      void main() {
        float reveal = smoothstep(0.824, 0.892, uProgress);
        float settle = smoothstep(0.922, 0.985, uProgress);

        // Fade cleanly to 0 before touching the grazing horizon (vCosView -> 0) so ZERO pixels enter sky!
        float limbGuard = smoothstep(0.022, 0.16, vCosView);
        if (limbGuard <= 0.001 || reveal <= 0.001) discard;

        // Deterministic telemetry packet pulses sweeping along each great-circle ring
        float pulse = pow(0.5 + 0.5 * sin(vArcParam * 37.6991 - uTime * (1.15 + vRingId * 0.55) + vRingId * 6.283), 6.0);

        vec3 champagne = vec3(0.791, 0.624, 0.392);
        vec3 cobalt = vec3(0.260, 0.470, 0.790);
        vec3 col = mix(cobalt, champagne, 0.42 + 0.58 * pulse);

        // Prominent in Stage B orbital pullback, settling to delicate etched survey lines in Act 08
        float stageAlpha = mix(0.42, 0.12, settle) * vWeight * (0.58 + 0.75 * pulse);
        float alpha = clamp(reveal * limbGuard * stageAlpha, 0.0, 0.62);

        gl_FragColor = vec4(min(col, vec3(0.76)), alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
  });

  const lines = new THREE.LineSegments(geo, material);
  lines.name = 'orbital-backbone-rings';
  lines.frustumCulled = false;
  lines.renderOrder = 2;
  return { mesh: lines, material };
}

/* ============================================================================
 * 4. OBSIDIAN PLANETARY OCCLUDER SPHERE + RAY-SPHERE ATMOSPHERIC RIM SHADER
 * ============================================================================ */

function buildPlanetaryHorizon() {
  const cfg = SPATIAL_ANCHORS.scaleExplosion;
  const [pcx, pcy, pcz] = cfg.planetCenter;
  const rOcc = cfg.planetRadius - OCCLUDER_OFFSET; // 1176.0
  const rAtmo = rOcc + ATMO_THICKNESS; // 1230.0

  // 4A. Physical Obsidian Planetary Occluder Sphere (`depthWrite: true`)
  const occGeo = new THREE.SphereGeometry(rOcc, 160, 112);
  const occMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uCameraPos: { value: new THREE.Vector3(0, 0, 12) },
      uPlanetCenter: { value: new THREE.Vector3(pcx, pcy, pcz) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vSphereNormal;

      uniform vec3 uPlanetCenter;

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vSphereNormal = normalize(wp.xyz - uPlanetCenter);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uProgress;
      uniform vec3 uCameraPos;

      varying vec3 vWorldPos;
      varying vec3 vSphereNormal;

      void main() {
        vec3 N = normalize(vSphereNormal);
        vec3 V = normalize(uCameraPos - vWorldPos);
        float ndv = max(dot(N, V), 0.0);

        float reveal = smoothstep(0.835, 0.915, uProgress);

        // Pure velvety #060709 graphite-obsidian night body (linear ~ 0.0018, 0.0021, 0.0028)
        vec3 voidCol = vec3(0.0018, 0.0021, 0.0029);

        // Subtle sunlit terminator scatter right below the grazing horizon crest
        float rim = pow(1.0 - ndv, 6.5);
        float crownMask = exp(-(N.x * N.x) * 4.2) * smoothstep(0.55, 0.99, N.y);

        // Tilted planetary axis graticule so survey lines sweep diagonally without a center bullseye
        vec3 Nt = normalize(vec3(
          N.x * 0.92 - N.y * 0.36,
          N.x * 0.34 + N.y * 0.84 - N.z * 0.42,
          N.y * 0.41 + N.z * 0.91
        ));
        float lat = asin(clamp(Nt.y, -1.0, 1.0)) * 32.0;
        float lon = atan(Nt.x, Nt.z) * 32.0;
        float gLat = abs(fract(lat - 0.5) - 0.5) / max(fwidth(lat), 0.0001);
        float gLon = abs(fract(lon - 0.5) - 0.5) / max(fwidth(lon), 0.0001);
        float gridLine = 1.0 - min(min(gLat, gLon), 1.0);

        vec3 twilightTint = mix(vec3(0.045, 0.082, 0.155), vec3(0.28, 0.205, 0.115), crownMask);
        vec3 col = voidCol + reveal * (twilightTint * rim * 0.44 + vec3(0.12, 0.14, 0.19) * gridLine * rim * 0.14);

        gl_FragColor = vec4(min(col, vec3(0.32)), 1.0);
      }
    `,
    transparent: false,
    depthWrite: true,
    depthTest: true,
  });

  const occluderMesh = new THREE.Mesh(occGeo, occMat);
  occluderMesh.position.set(pcx, pcy, pcz);
  occluderMesh.name = 'planet-obsidian-occluder';
  occluderMesh.frustumCulled = false;
  occluderMesh.renderOrder = 1;

  // 4B. Analytical Ray-Sphere Rayleigh & Champagne-Gold Orbital Sunrise Rim Shader
  const atmoGeo = new THREE.SphereGeometry(rAtmo, 128, 96);
  const atmoMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uCameraPos: { value: new THREE.Vector3(0, 0, 12) },
      uPlanetCenter: { value: new THREE.Vector3(pcx, pcy, pcz) },
      uPlanetRadius: { value: rOcc },
      uAtmoRadius: { value: rAtmo },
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
      uniform float uTime;
      uniform float uProgress;
      uniform vec3 uCameraPos;
      uniform vec3 uPlanetCenter;
      uniform float uPlanetRadius;
      uniform float uAtmoRadius;

      varying vec3 vWorldPos;

      void main() {
        float reveal = smoothstep(0.838, 0.928, uProgress);
        if (reveal <= 0.001) discard;

        vec3 ro = uCameraPos;
        vec3 rd = normalize(vWorldPos - uCameraPos);

        // Analytical ray-sphere intersection with outer atmosphere (uAtmoRadius)
        vec3 oc = ro - uPlanetCenter;
        float b = dot(oc, rd);
        float cOO = dot(oc, oc);
        float discAtmo = b * b - (cOO - uAtmoRadius * uAtmoRadius);
        if (discAtmo <= 0.0) discard;

        float sAtmo = sqrt(discAtmo);
        float tEnter = max(0.0, -b - sAtmo);
        float tExitFull = -b + sAtmo;
        if (tExitFull <= tEnter) discard;

        // Closest approach of ray to planet center & smooth sub-pixel horizon occlusion
        float rClosest = sqrt(max(0.0, cOO - b * b));
        float discOcc = b * b - (cOO - uPlanetRadius * uPlanetRadius);
        float tOcc = discOcc > 0.0 ? (-b - sqrt(max(0.0, discOcc))) : tExitFull;
        float limbPass = smoothstep(uPlanetRadius - 1.55, uPlanetRadius + 0.85, rClosest);
        float tExit = mix(tOcc, tExitFull, limbPass);
        float chord = max(0.0, tExit - tEnter);
        if (chord <= 0.01) discard;

        // 8-sample midpoint optical depth integration across Rayleigh + Mie/Champagne sunrise strata
        float dt = chord * 0.125;
        float optRayleigh = 0.0;
        float optAmber = 0.0;
        float optCrest = 0.0;

        vec3 midPos = ro + rd * (tEnter + chord * 0.5) - uPlanetCenter;
        vec3 limbNormal = normalize(midPos);

        for (int i = 0; i < 8; i++) {
          float tm = tEnter + (float(i) + 0.5) * dt;
          vec3 sampleVec = (ro + rd * tm) - uPlanetCenter;
          float r = length(sampleVec);
          float h = max(0.0, r - uPlanetRadius);

          // C1-smooth zero window at uAtmoRadius guarantees pure #060709 sky above!
          float outerWindow = smoothstep(uAtmoRadius, uAtmoRadius - 15.0, r);
          optRayleigh += exp(-h / 10.8) * outerWindow * dt;
          optAmber    += exp(-h / 3.6)  * outerWindow * dt;
          optCrest    += exp(-h / 1.45) * outerWindow * dt;
        }

        // Solar crown azimuth: orbital sunrise peaks gently near center crest (x ~ 0) with serene wings
        float sunAzimuth = exp(-(limbNormal.x * limbNormal.x) * 2.4) * smoothstep(0.30, 0.95, limbNormal.y);
        float breath = 0.97 + 0.03 * sin(uTime * 0.45);

        float fRayleigh = 1.0 - exp(-optRayleigh * 0.0038);
        float fAmber    = (1.0 - exp(-optAmber * 0.0062)) * (0.35 + 0.65 * sunAzimuth);
        float fCrest    = (1.0 - exp(-optCrest * 0.0088)) * (0.28 + 0.72 * sunAzimuth);

        // Long-path Rayleigh blue extinction at the lowest 0..3m crest turns the horizon true champagne-gold!
        float goldExtinct = clamp(fCrest * 0.82 + fAmber * 0.35, 0.0, 0.82);

        // Keep dark obsidian planet disc calm while letting the grazing horizon crest glow
        float bodyAtten = mix(0.26, 1.0, limbPass);

        // Upper Rayleigh sapphire-cobalt (#5889D0) + Warm Liquid Champagne-Gold (#E8CCA0) sunrise crest
        vec3 colRayleigh  = vec3(0.105, 0.275, 0.675) * fRayleigh * (1.0 - goldExtinct * 0.74);
        vec3 colChampagne = vec3(0.620, 0.445, 0.215) * fAmber;
        vec3 colSunrise   = vec3(0.465, 0.355, 0.185) * fCrest;

        vec3 col = (colRayleigh + colChampagne + colSunrise) * (bodyAtten * reveal * breath);

        // Strict HDR clamp <= 0.70 so combined with opaque horizon shards (<= 0.44) total <= 1.14 <= 1.18!
        col = min(col, vec3(0.70));
        if (max(col.r, max(col.g, col.b)) < 0.0004) discard;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.FrontSide,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
  });

  const atmoMesh = new THREE.Mesh(atmoGeo, atmoMat);
  atmoMesh.position.set(pcx, pcy, pcz);
  atmoMesh.name = 'planet-rayleigh-atmosphere';
  atmoMesh.frustumCulled = false;
  atmoMesh.renderOrder = 3;

  return {
    occluderMesh,
    occluderMaterial: occMat,
    atmoMesh,
    atmoMaterial: atmoMat,
  };
}

/* ============================================================================
 * PUBLIC MODULE FACTORY (`createScaleHorizon`)
 * ============================================================================ */

export function createScaleHorizon(scene) {
  const group = new THREE.Group();
  group.name = 'scale-horizon-group';
  group.frustumCulled = false;

  const dust = buildGalleryDust();
  const shards = buildScaleExplosionShards();
  const rings = buildOrbitalBackboneRings();
  const horizon = buildPlanetaryHorizon();

  group.add(dust.mesh);
  group.add(horizon.occluderMesh);
  group.add(rings.mesh);
  group.add(shards.mesh);
  group.add(horizon.atmoMesh);

  if (scene && typeof scene.add === 'function') {
    scene.add(group);
  }

  // Pre-allocated scratch vectors — ZERO per-frame GC allocations
  const safeCamPos = new THREE.Vector3(0, 0, 12);
  const safeRayOrigin = new THREE.Vector3(0, 0, 12);
  const safeRayDir = new THREE.Vector3(0, 0, -1);

  function update(state = {}) {
    const t = safeFinite(state.time, 0);
    const prog = clamp(safeFinite(state.progress, 0), 0, 1);
    const vel = clamp(safeFinite(state.velocity, 0), -10, 10);

    copySafeVec3(safeCamPos, state.cameraPos, 0, 0, 12);
    copySafeVec3(safeRayOrigin, state.mouseRayOrigin, safeCamPos.x, safeCamPos.y, safeCamPos.z);
    copySafeVec3(safeRayDir, state.mouseRayDir, 0, 0, -1);

    const dirLenSq = safeRayDir.lengthSq();
    if (dirLenSq > 1e-8 && Number.isFinite(dirLenSq)) {
      safeRayDir.multiplyScalar(1.0 / Math.sqrt(dirLenSq));
    } else {
      safeRayDir.set(0, 0, -1);
    }

    // 1. Gallery Atmospheric Dust (`z = -15 .. -575`)
    const showDust = prog > 0.028 && prog < 0.875;
    dust.mesh.visible = showDust;
    if (showDust) {
      const du = dust.material.uniforms;
      du.uTime.value = t;
      du.uProgress.value = prog;
      du.uVelocity.value = vel;
      du.uCameraPos.value.copy(safeCamPos);
      du.uMouseRayOrigin.value.copy(safeRayOrigin);
      du.uMouseRayDir.value.copy(safeRayDir);
    }

    // 2. 32,768-Facet Scale Explosion & Horizon Shards (`0.725 -> 1.00`)
    const showShards = prog > 0.724;
    shards.mesh.visible = showShards;
    if (showShards) {
      const su = shards.material.uniforms;
      su.uTime.value = t;
      su.uProgress.value = prog;
      su.uVelocity.value = vel;
      su.uCameraPos.value.copy(safeCamPos);
      su.uMouseRayOrigin.value.copy(safeRayOrigin);
      su.uMouseRayDir.value.copy(safeRayDir);
    }

    // 3. Orbital Backbone Rings & Planetary Horizon (`0.818 -> 1.00`)
    const showPlanet = prog > 0.818;
    rings.mesh.visible = showPlanet;
    horizon.occluderMesh.visible = showPlanet;
    horizon.atmoMesh.visible = showPlanet;

    if (showPlanet) {
      const ru = rings.material.uniforms;
      ru.uTime.value = t;
      ru.uProgress.value = prog;
      ru.uCameraPos.value.copy(safeCamPos);

      const ou = horizon.occluderMaterial.uniforms;
      ou.uTime.value = t;
      ou.uProgress.value = prog;
      ou.uCameraPos.value.copy(safeCamPos);

      const au = horizon.atmoMaterial.uniforms;
      au.uTime.value = t;
      au.uProgress.value = prog;
      au.uCameraPos.value.copy(safeCamPos);
    }
  }

  // Initialize cleanly at t = 0, progress = 0
  update({ time: 0, dt: 0.016, progress: 0, velocity: 0 });

  return {
    group,
    update,
  };
}
