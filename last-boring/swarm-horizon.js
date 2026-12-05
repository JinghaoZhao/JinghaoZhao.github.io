/**
 * THE LAST BORING PORTFOLIO — JINGHAO ZHAO (jz.)
 * Act 7 Exponential Scale Jump, Act 8 Quiet Horizon & Pre-Act Ambient Continuity
 *
 * GPU-instanced 30,720-node crystalline octahedron swarm + 3D analytical curl-noise
 * & mouse-ray vortex forcefield + planetary horizon occluder + volumetric Rayleigh/Mie
 * limb-glow shell + morphing orbital backbone filaments + 2,400-mote telemetry dust.
 *
 * Zero external assets. 100% custom GLSL shaders & deterministic procedural buffers.
 */

import * as THREE from 'three';
import { WORLD_ANCHORS, CAMERA_KEYFRAMES } from './manifest.js';

/* -------------------------------------------------------------------------- */
/* Deterministic PRNG & Defensive Math Helpers                                */
/* -------------------------------------------------------------------------- */

function createPRNG(seed = 0x5f3759df) {
  let s = seed >>> 0;
  return function rand() {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function safeNum(val, fallback = 0) {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function clamp(val, min, max) {
  return val < min ? min : val > max ? max : val;
}

function smoothstepJS(e0, e1, x) {
  const denom = e1 - e0;
  if (Math.abs(denom) < 1e-8) return x >= e1 ? 1 : 0;
  const t = clamp((x - e0) / denom, 0, 1);
  return t * t * (3 - 2 * t);
}

function readVec3Safe(input, out, fx, fy, fz) {
  if (!input) {
    out.set(fx, fy, fz);
    return out;
  }
  let x;
  let y;
  let z;
  if (Array.isArray(input)) {
    x = input[0];
    y = input[1];
    z = input[2];
  } else {
    x = input.x;
    y = input.y;
    z = input.z;
  }
  if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) {
    out.set(x, y, z);
  } else {
    out.set(fx, fy, fz);
  }
  return out;
}

function readDir3Safe(input, out) {
  readVec3Safe(input, out, 0, 0, -1);
  const lenSq = out.lengthSq();
  if (lenSq > 1e-10 && Number.isFinite(lenSq)) {
    out.multiplyScalar(1 / Math.sqrt(lenSq));
  } else {
    out.set(0, 0, -1);
  }
  return out;
}

function sampleFallbackCameraPos(progress, out) {
  const p = clamp(progress, 0, 1);
  const frames = CAMERA_KEYFRAMES;
  if (!frames || frames.length === 0) {
    return out.set(0, 0, 11.5);
  }
  for (let i = 0; i < frames.length - 1; i++) {
    const k0 = frames[i];
    const k1 = frames[i + 1];
    if (p <= k1.t || i === frames.length - 2) {
      const span = Math.max(1e-6, k1.t - k0.t);
      const u = smoothstepJS(0, 1, (p - k0.t) / span);
      out.set(
        k0.pos[0] + (k1.pos[0] - k0.pos[0]) * u,
        k0.pos[1] + (k1.pos[1] - k0.pos[1]) * u,
        k0.pos[2] + (k1.pos[2] - k0.pos[2]) * u
      );
      return out;
    }
  }
  const last = frames[frames.length - 1].pos;
  return out.set(last[0], last[1], last[2]);
}

/* -------------------------------------------------------------------------- */
/* Shared GLSL Library: Safe Math, Analytical Simplex Grad & 3D Curl Noise    */
/* -------------------------------------------------------------------------- */

const GLSL_COMMON = /* glsl */ `
vec3 safeNormalize(vec3 v, vec3 fallback) {
  float lenSq = dot(v, v);
  return lenSq > 1e-8 ? v * inversesqrt(lenSq) : fallback;
}

vec4 permute4(vec4 x) {
  return mod(((x * 34.0) + 1.0) * x, 289.0);
}

vec4 taylorInvSqrt4(vec4 r) {
  return 1.79284291400159 - 0.85373472095314 * r;
}

// Analytical 3D Simplex Noise + Exact Spatial Gradient: vec4(dx, dy, dz, value)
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
  vec4 p = permute4(permute4(permute4(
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

  vec4 norm = taylorInvSqrt4(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x;
  p1 *= norm.y;
  p2 *= norm.z;
  p3 *= norm.w;

  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  vec4 m2 = m * m;
  vec4 m3 = m2 * m;
  vec4 m4 = m2 * m2;

  vec3 grad =
    -6.0 * m3.x * x0 * dot(x0, p0) + m4.x * p0 +
    -6.0 * m3.y * x1 * dot(x1, p1) + m4.y * p1 +
    -6.0 * m3.z * x2 * dot(x2, p2) + m4.z * p2 +
    -6.0 * m3.w * x3 * dot(x3, p3) + m4.w * p3;
  float val = 42.0 * dot(m4, vec4(dot(x0, p0), dot(x1, p1), dot(x2, p2), dot(x3, p3)));
  return vec4(42.0 * grad, val);
}

// Divergence-free 3D Curl Noise from analytical vector potential gradients
vec3 curlNoise3D(vec3 p) {
  vec4 gx = snoiseGrad(p);
  vec4 gy = snoiseGrad(p + vec3(31.416, -47.853, 12.793));
  vec4 gz = snoiseGrad(p + vec3(-73.156, 19.425, 53.618));
  return vec3(gz.y - gy.z, gx.z - gz.x, gy.x - gx.y);
}
`;

/* -------------------------------------------------------------------------- */
/* Restrained Spectral Palette for 19 Clusters                                */
/* -------------------------------------------------------------------------- */

function getClusterPalette() {
  // Grounded in restrained sapphire (#5CABEA), ice (#B6ECFF), warm tungsten (#F2C98A), ivory (#F2E9DC)
  const anchors = [
    new THREE.Color('#5CABEA'), // Sapphire
    new THREE.Color('#B6ECFF'), // Ice
    new THREE.Color('#F2C98A'), // Warm Tungsten
    new THREE.Color('#F2E9DC'), // Ivory
    new THREE.Color('#78BFF2'), // Pale Cobalt
    new THREE.Color('#E3BA78'), // Brushed Gold-Tungsten
  ];

  const clusters = [];
  for (let c = 0; c < 19; c++) {
    const cA = anchors[c % anchors.length];
    const cB = anchors[(c + 2) % anchors.length];
    const mixT = ((c * 7) % 19) / 19.0;
    const col = cA.clone().lerp(cB, mixT * 0.42);
    clusters.push(col);
  }
  return clusters;
}

function generate19ClusterCenters(microCenter) {
  const centers = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let c = 0; c < 19; c++) {
    if (c === 0) {
      // Central bare-metal / Acemap nexus core slightly ahead of entry camera [0, 14, -636]
      centers.push(new THREE.Vector3(microCenter.x, microCenter.y, microCenter.z - 6.0));
      continue;
    }
    const u = (c - 0.5) / 18.0;
    const yNorm = 1.0 - 2.0 * u;
    const r = Math.sqrt(Math.max(0.0, 1.0 - yNorm * yNorm));
    const theta = goldenAngle * c * 2.0;
    const shell = c % 2 === 0 ? 1.0 : 0.64;
    const cx = microCenter.x + Math.cos(theta) * r * 20.5 * shell;
    const cy = microCenter.y + yNorm * 13.5 * shell;
    const cz = microCenter.z - 8.0 + Math.sin(theta) * r * 28.0 * shell;
    centers.push(new THREE.Vector3(cx, cy, cz));
  }
  return centers;
}

/* -------------------------------------------------------------------------- */
/* System 1: Pre-Act Ambient Deep-Space Telemetry Dust (2,400 Shards)         */
/* -------------------------------------------------------------------------- */

function buildAmbientDust(rand, sharedUniforms) {
  const DUST_COUNT = 2400;

  // Instanced diamond quad (4 vertices, 2 triangles) — zero gl_PointSize driver issues
  const baseGeo = new THREE.InstancedBufferGeometry();
  const quadPos = new Float32Array([
    0.0,  1.0, 0.0,
    1.0,  0.0, 0.0,
    0.0, -1.0, 0.0,
   -1.0,  0.0, 0.0,
  ]);
  const quadUv = new Float32Array([
    0.0,  1.0,
    1.0,  0.0,
    0.0, -1.0,
   -1.0,  0.0,
  ]);
  baseGeo.setAttribute('position', new THREE.BufferAttribute(quadPos, 3));
  baseGeo.setAttribute('aQuadCoord', new THREE.BufferAttribute(quadUv, 2));
  baseGeo.setIndex([0, 2, 1, 0, 3, 2]);

  const aOrigin = new Float32Array(DUST_COUNT * 3);
  const aDustMeta = new Float32Array(DUST_COUNT * 4); // size, phase, driftSpeed, colorMix
  const aDustColor = new Float32Array(DUST_COUNT * 3);

  const cSapphire = new THREE.Color('#5CABEA');
  const cIce = new THREE.Color('#B6ECFF');
  const cTungsten = new THREE.Color('#F2C98A');
  const cIvory = new THREE.Color('#F2E9DC');
  const tmpCol = new THREE.Color();

  for (let i = 0; i < DUST_COUNT; i++) {
    // Span z = -18 to z = -705 with hollow reading corridor near central camera path
    const z = -18.0 - rand() * 687.0;
    // Camera rises gently from y ~ 1.5 (z=-30) to y ~ 13.5 (z=-620)
    const spineY = 1.5 + clamp((-z - 20.0) / 600.0, 0, 1) * 11.5;
    const angle = rand() * Math.PI * 2.0;
    // Keep inner radius >= 4.2m clear so HUD & monolith headers stay crystal legible
    const radius = 4.2 + Math.pow(rand(), 0.72) * 29.0;
    const x = Math.cos(angle) * radius * 1.25;
    let y = spineY + Math.sin(angle) * radius * 0.72;
    // Respect grid floor at y = -4.5
    if (y < WORLD_ANCHORS.gridFloorY + 0.65) {
      y = WORLD_ANCHORS.gridFloorY + 0.65 + rand() * 3.5;
    }

    aOrigin[i * 3 + 0] = x;
    aOrigin[i * 3 + 1] = y;
    aOrigin[i * 3 + 2] = z;

    const size = 0.022 + Math.pow(rand(), 2.2) * 0.068;
    const phase = rand();
    const drift = 0.25 + rand() * 0.75;
    const specPick = rand();

    if (specPick < 0.42) tmpCol.copy(cSapphire);
    else if (specPick < 0.72) tmpCol.copy(cIce);
    else if (specPick < 0.88) tmpCol.copy(cIvory);
    else tmpCol.copy(cTungsten);

    aDustMeta[i * 4 + 0] = size;
    aDustMeta[i * 4 + 1] = phase;
    aDustMeta[i * 4 + 2] = drift;
    aDustMeta[i * 4 + 3] = specPick;

    aDustColor[i * 3 + 0] = tmpCol.r;
    aDustColor[i * 3 + 1] = tmpCol.g;
    aDustColor[i * 3 + 2] = tmpCol.b;
  }

  baseGeo.setAttribute('aOrigin', new THREE.InstancedBufferAttribute(aOrigin, 3));
  baseGeo.setAttribute('aDustMeta', new THREE.InstancedBufferAttribute(aDustMeta, 4));
  baseGeo.setAttribute('aDustColor', new THREE.InstancedBufferAttribute(aDustColor, 3));
  baseGeo.instanceCount = DUST_COUNT;

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: sharedUniforms.uTime,
      uProgress: sharedUniforms.uProgress,
      uVelocity: sharedUniforms.uVelocity,
      uCameraPos: sharedUniforms.uCameraPos,
      uMouseRayOrigin: sharedUniforms.uMouseRayOrigin,
      uMouseRayDir: sharedUniforms.uMouseRayDir,
    },
    vertexShader: /* glsl */ `
      attribute vec2 aQuadCoord;
      attribute vec3 aOrigin;
      attribute vec4 aDustMeta;
      attribute vec3 aDustColor;

      uniform float uTime;
      uniform float uProgress;
      uniform float uVelocity;
      uniform vec3 uCameraPos;
      uniform vec3 uMouseRayOrigin;
      uniform vec3 uMouseRayDir;

      varying vec2 vQuad;
      varying vec3 vColor;
      varying float vAlpha;

      ${GLSL_COMMON}

      void main() {
        float baseSize = aDustMeta.x;
        float phase = aDustMeta.y;
        float drift = aDustMeta.z;

        // Gentle orbital/harmonic telemetry drift in 3D space
        float t = uTime * (0.28 * drift) + phase * 6.2831853;
        vec3 worldCenter = aOrigin + vec3(
          sin(t * 1.13 + aOrigin.z * 0.04) * 0.55,
          cos(t * 0.89 + aOrigin.x * 0.07) * 0.42,
          sin(t * 0.67 + phase * 3.1) * 0.65
        );

        // Subtle mouse-ray wake repulsion
        vec3 rayDir = safeNormalize(uMouseRayDir, vec3(0.0, 0.0, -1.0));
        vec3 toP = worldCenter - uMouseRayOrigin;
        float projT = max(0.0, dot(toP, rayDir));
        vec3 radial = worldCenter - (uMouseRayOrigin + rayDir * projT);
        float rDist = sqrt(dot(radial, radial) + 1e-4);
        float wake = exp(-rDist * rDist * 0.09) * step(projT, 180.0);
        worldCenter += (radial / rDist) * (wake * 1.35);

        vec4 mvCenter = viewMatrix * vec4(worldCenter, 1.0);
        float viewDepth = -mvCenter.z;

        // Act visibility envelope: active across Acts 1-6 (0.06 -> 0.82), smooth handoff to Act 7 swarm
        float actFade = smoothstep(0.055, 0.12, uProgress) * (1.0 - smoothstep(0.765, 0.825, uProgress));
        // Local depth window so distant clutter never builds up
        float depthFade = smoothstep(1.8, 9.0, viewDepth) * (1.0 - smoothstep(105.0, 215.0, viewDepth));
        float twinkle = 0.62 + 0.38 * sin(uTime * (1.6 + drift) + phase * 19.7);

        // Enforce crisp minimum screen-space footprint (~1.6px) while preserving perspective
        float minWorldSize = max(0.0, viewDepth) * 0.0014;
        float radius = max(baseSize, minWorldSize);

        // Subtle optical velocity streak along Z/view motion when scrubbing fast
        float speedStreak = clamp(abs(uVelocity) * 14.0, 0.0, 3.2);
        vec2 quadOffset = aQuadCoord * radius;
        mvCenter.x += quadOffset.x;
        mvCenter.y += quadOffset.y * (1.0 + speedStreak * 0.35);
        mvCenter.z -= aQuadCoord.y * radius * speedStreak * 1.4;

        vQuad = aQuadCoord;
        vColor = mix(aDustColor, vec3(0.95, 0.91, 0.86), wake * 0.65);
        vAlpha = actFade * depthFade * twinkle * (0.46 + wake * 0.38);

        if (vAlpha < 0.002 || viewDepth <= 0.2) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }

        gl_Position = projectionMatrix * mvCenter;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vQuad;
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        // Anti-aliased diamond/star-mote falloff inside instanced quad
        float manhattan = abs(vQuad.x) + abs(vQuad.y);
        float radial = length(vQuad);
        float core = exp(-radial * radial * 5.5);
        float edge = 1.0 - smoothstep(0.65, 1.0, manhattan);
        float intensity = (core * 0.78 + edge * 0.34) * vAlpha;
        if (intensity < 0.002) discard;

        vec3 hdr = clamp(vColor * intensity * 1.05, 0.0, 0.88);
        gl_FragColor = vec4(hdr, 1.0);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    fog: false,
  });

  const mesh = new THREE.Mesh(baseGeo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 8;
  return mesh;
}

/* -------------------------------------------------------------------------- */
/* System 2: Deep-Space Astral Backdrop Behind Planet (Occluded by Planet)    */
/* -------------------------------------------------------------------------- */

function buildAstralBackdrop(rand, sharedUniforms) {
  const STAR_COUNT = 960;

  const geo = new THREE.InstancedBufferGeometry();
  const quadPos = new Float32Array([
    0.0,  1.0, 0.0,
    1.0,  0.0, 0.0,
    0.0, -1.0, 0.0,
   -1.0,  0.0, 0.0,
  ]);
  const quadUv = new Float32Array([
    0.0,  1.0,
    1.0,  0.0,
    0.0, -1.0,
   -1.0,  0.0,
  ]);
  geo.setAttribute('position', new THREE.BufferAttribute(quadPos, 3));
  geo.setAttribute('aQuadCoord', new THREE.BufferAttribute(quadUv, 2));
  geo.setIndex([0, 2, 1, 0, 3, 2]);

  const aStarPos = new Float32Array(STAR_COUNT * 3);
  const aStarMeta = new Float32Array(STAR_COUNT * 3); // size, twinklePhase, warmth

  for (let i = 0; i < STAR_COUNT; i++) {
    // Positioned behind planetCenter (z = -4200) within safe camera far plane (z = -4620..-4920)
    const x = (rand() * 2.0 - 1.0) * 2350.0;
    const y = -680.0 + rand() * 1920.0;
    const z = -4620.0 - rand() * 300.0;

    aStarPos[i * 3 + 0] = x;
    aStarPos[i * 3 + 1] = y;
    aStarPos[i * 3 + 2] = z;

    aStarMeta[i * 3 + 0] = 1.4 + Math.pow(rand(), 2.6) * 2.8;
    aStarMeta[i * 3 + 1] = rand() * Math.PI * 2.0;
    aStarMeta[i * 3 + 2] = rand();
  }

  geo.setAttribute('aStarPos', new THREE.InstancedBufferAttribute(aStarPos, 3));
  geo.setAttribute('aStarMeta', new THREE.InstancedBufferAttribute(aStarMeta, 3));
  geo.instanceCount = STAR_COUNT;

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: sharedUniforms.uTime,
      uProgress: sharedUniforms.uProgress,
    },
    vertexShader: /* glsl */ `
      attribute vec2 aQuadCoord;
      attribute vec3 aStarPos;
      attribute vec3 aStarMeta;

      uniform float uTime;
      uniform float uProgress;

      varying vec2 vQuad;
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        float reveal = smoothstep(0.75, 0.84, uProgress);
        if (reveal <= 0.001) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }

        vec4 mvCenter = viewMatrix * vec4(aStarPos, 1.0);
        float viewDepth = max(1.0, -mvCenter.z);
        float worldRadius = max(aStarMeta.x, viewDepth * 0.00085);
        mvCenter.xy += aQuadCoord * worldRadius;

        vec4 clipPos = projectionMatrix * mvCenter;
        vec2 ndc = clipPos.xy / max(1e-4, clipPos.w);

        // Keep center-upper HUD question zone extra serene in Act 8
        float quietStage = smoothstep(0.91, 0.97, uProgress);
        float textBoxMask =
          (1.0 - smoothstep(0.18, 0.52, abs(ndc.x))) *
          (1.0 - smoothstep(0.12, 0.42, abs(ndc.y - 0.16)));
        float hudCalm = 1.0 - quietStage * textBoxMask * 0.72;

        float twinkle = 0.72 + 0.28 * sin(uTime * 0.95 + aStarMeta.y);
        vec3 coolStar = vec3(0.38, 0.62, 0.90);
        vec3 warmStar = vec3(0.88, 0.74, 0.56);
        vColor = mix(coolStar, warmStar, aStarMeta.z);
        vAlpha = reveal * twinkle * hudCalm * 0.19;
        vQuad = aQuadCoord;

        gl_Position = clipPos;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vQuad;
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        float r = length(vQuad);
        float mask = exp(-r * r * 6.0) * (1.0 - smoothstep(0.55, 1.0, r));
        float lum = mask * vAlpha;
        if (lum < 0.002) discard;
        // Strictly sub-bloom (< 0.45 HDR) for needle-sharp deep space pinpoints
        gl_FragColor = vec4(clamp(vColor * lum, 0.0, 0.42), 1.0);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    fog: false,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 11; // Drawn after opaque planetMesh (renderOrder 10) so planet occludes lower stars
  return mesh;
}

/* -------------------------------------------------------------------------- */
/* System 3: Dark Planetary Silhouette Sphere & Volumetric Limb-Glow Shell    */
/* -------------------------------------------------------------------------- */

function buildPlanetaryHorizonMeshes(sharedUniforms) {
  // High-density unit sphere scaled in vertex shader so sphere normal & horizon match swarm 1:1
  const unitSphereGeo = new THREE.SphereGeometry(1.0, 128, 96);

  const planetMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: sharedUniforms.uTime,
      uProgress: sharedUniforms.uProgress,
      uCameraPos: sharedUniforms.uCameraPos,
      uPlanetBaseCenter: sharedUniforms.uPlanetBaseCenter,
      uPlanetRadius: sharedUniforms.uPlanetRadius,
      uHorizonSettle: sharedUniforms.uHorizonSettle,
      uPlanetXScale: sharedUniforms.uPlanetXScale,
    },
    vertexShader: /* glsl */ `
      uniform vec3 uPlanetBaseCenter;
      uniform float uPlanetRadius;
      uniform float uHorizonSettle;
      uniform float uPlanetXScale;

      varying vec3 vUnitPos;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      ${GLSL_COMMON}

      void main() {
        vec3 center = uPlanetBaseCenter + vec3(0.0, -110.0 * uHorizonSettle, 0.0);
        vec3 scaledOffset = uPlanetRadius * vec3(position.x * uPlanetXScale, position.y, position.z);
        vec3 worldPos = center + scaledOffset;

        vUnitPos = position;
        vWorldPos = worldPos;
        vWorldNormal = safeNormalize(
          vec3(position.x / max(0.1, uPlanetXScale), position.y, position.z),
          vec3(0.0, 1.0, 0.0)
        );

        gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uProgress;
      uniform vec3 uCameraPos;
      uniform float uHorizonSettle;

      varying vec3 vUnitPos;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      ${GLSL_COMMON}

      void main() {
        float reveal = smoothstep(0.852, 0.908, uProgress);
        vec3 N = safeNormalize(vWorldNormal, vec3(0.0, 1.0, 0.0));
        vec3 V = safeNormalize(uCameraPos - vWorldPos, vec3(0.0, 0.0, 1.0));

        float ndotv = clamp(dot(N, V), 0.0, 1.0);
        float fresnel = 1.0 - ndotv;

        // Upper-hemisphere crest illumination weight
        float crestCrown = smoothstep(-0.22, 0.58, vUnitPos.y);
        float centerWarmth = exp(-vUnitPos.x * vUnitPos.x * 2.2);

        // Deep obsidian night-side disk in linear RGB (subtly darker than #050608 deep space)
        vec3 nightCore = vec3(0.0010, 0.0013, 0.0022);

        // Stage B faint oblique geodesic cloud-backbone trace (tilted axis avoids crest pole spokes)
        vec3 tiltedU = vec3(
          vUnitPos.x * 0.78 + vUnitPos.y * 0.62,
          -vUnitPos.x * 0.62 + vUnitPos.y * 0.78,
          vUnitPos.z
        );
        float latLines = smoothstep(0.976, 0.998, abs(sin(tiltedU.x * 34.0)));
        float lonLines = smoothstep(0.978, 0.998, abs(sin(atan(tiltedU.y, tiltedU.z) * 24.0 - uTime * 0.04)));
        float geoGrid = (latLines + lonLines) * 0.006 * crestCrown * (1.0 - uHorizonSettle) * smoothstep(0.35, 0.94, fresnel);
        vec3 gridTint = vec3(0.107, 0.412, 0.828) * geoGrid;

        // Multi-layer Rayleigh/Mie grazing limb rim in true Linear RGB
        vec3 twilightBlue  = vec3(0.042, 0.147, 0.340); // #3A6B9C linear
        vec3 tungstenAmber = vec3(0.701, 0.394, 0.145); // #D9A76A linear
        vec3 warmTungsten  = vec3(0.891, 0.591, 0.259); // #F2C98A linear
        vec3 ivoryCrest    = vec3(0.890, 0.815, 0.715); // #F2E9DC linear
        vec3 stageBSapph   = vec3(0.107, 0.412, 0.828); // #5CABEA linear

        float bandBroad = pow(max(fresnel, 1e-5), 4.4) * crestCrown;
        float bandMid   = pow(max(fresnel, 1e-5), 11.0) * crestCrown;
        float bandEdge  = pow(max(fresnel, 1e-5), 25.0) * crestCrown;

        vec3 outerTint = mix(stageBSapph * 0.62, twilightBlue, uHorizonSettle);
        vec3 midTint   = mix(warmTungsten * 0.55, tungstenAmber, uHorizonSettle);

        vec3 rimLight =
          outerTint * (bandBroad * 0.26) +
          midTint * (bandMid * (0.34 + 0.22 * centerWarmth)) +
          ivoryCrest * (bandEdge * (0.38 + 0.18 * centerWarmth));

        vec3 spaceBg = vec3(0.0015, 0.0018, 0.0025);
        vec3 finalCol = mix(spaceBg, nightCore + gridTint + rimLight, reveal);
        gl_FragColor = vec4(clamp(finalCol, 0.0, 1.15), 1.0);
      }
    `,
    side: THREE.FrontSide,
    transparent: false,
    depthWrite: true,
    depthTest: true,
    fog: false,
  });

  const planetMesh = new THREE.Mesh(unitSphereGeo, planetMat);
  planetMesh.frustumCulled = false;
  planetMesh.renderOrder = 10;

  // Outer Volumetric Atmospheric Halo Shell (Analytical Ray-Ellipsoid Optical Depth)
  const atmoGeo = new THREE.SphereGeometry(1.0, 128, 64);
  const ATMO_OUTER_RATIO = 1.058;

  const atmoMat = new THREE.ShaderMaterial({
    uniforms: {
      uProgress: sharedUniforms.uProgress,
      uCameraPos: sharedUniforms.uCameraPos,
      uPlanetBaseCenter: sharedUniforms.uPlanetBaseCenter,
      uPlanetRadius: sharedUniforms.uPlanetRadius,
      uHorizonSettle: sharedUniforms.uHorizonSettle,
      uPlanetXScale: sharedUniforms.uPlanetXScale,
    },
    vertexShader: /* glsl */ `
      uniform vec3 uPlanetBaseCenter;
      uniform float uPlanetRadius;
      uniform float uHorizonSettle;
      uniform float uPlanetXScale;

      varying vec3 vWorldPos;
      varying vec3 vPlanetCenter;

      void main() {
        vec3 center = uPlanetBaseCenter + vec3(0.0, -110.0 * uHorizonSettle, 0.0);
        float rOuter = uPlanetRadius * ${ATMO_OUTER_RATIO.toFixed(4)};
        vec3 worldPos = center + rOuter * vec3(position.x * uPlanetXScale, position.y, position.z);

        vWorldPos = worldPos;
        vPlanetCenter = center;
        gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uProgress;
      uniform vec3 uCameraPos;
      uniform float uPlanetRadius;
      uniform float uHorizonSettle;
      uniform float uPlanetXScale;

      varying vec3 vWorldPos;
      varying vec3 vPlanetCenter;

      ${GLSL_COMMON}

      void main() {
        float reveal = smoothstep(0.854, 0.912, uProgress);
        if (reveal <= 0.001) discard;

        // Transform ray into isotropic unit-planet space where planet surface has R = 1.0
        vec3 invAxes = vec3(
          1.0 / max(1.0, uPlanetRadius * uPlanetXScale),
          1.0 / max(1.0, uPlanetRadius),
          1.0 / max(1.0, uPlanetRadius)
        );
        vec3 ro = (uCameraPos - vPlanetCenter) * invAxes;
        vec3 pOuter = (vWorldPos - vPlanetCenter) * invAxes;
        vec3 rd = safeNormalize(pOuter - ro, vec3(0.0, 0.0, -1.0));

        float tClosest = max(0.0, -dot(ro, rd));
        vec3 closest = ro + rd * tClosest;
        float minR = length(closest);

        float shellSpan = ${(ATMO_OUTER_RATIO - 1.0).toFixed(4)};
        float hNorm = clamp((minR - 1.0) / shellSpan, 0.0, 1.0);

        // Smooth inner edge right at grazing horizon + exponential outer scale-height decay
        float horizonGuard = smoothstep(0.995, 1.0005, minR);
        float outerZero = 1.0 - smoothstep(0.80, 1.0, hNorm);

        float crestMask = smoothstep(-0.28, 0.52, closest.y);
        float centerCrown = exp(-closest.x * closest.x * 1.55);

        float silkCore = exp(-hNorm * 16.0) * outerZero;
        float midGlow  = exp(-hNorm * 5.8) * outerZero;
        float highAir  = exp(-hNorm * 2.4) * outerZero;

        vec3 cIvory    = vec3(0.890, 0.815, 0.715); // #F2E9DC linear
        vec3 cTungsten = vec3(0.701, 0.394, 0.145); // #D9A76A linear
        vec3 cTwilight = vec3(0.042, 0.147, 0.340); // #3A6B9C linear
        vec3 cSapphire = vec3(0.107, 0.412, 0.828); // #5CABEA linear

        vec3 stageBCol =
          cIvory * (silkCore * 0.22) +
          cSapphire * (midGlow * 0.26) +
          cTwilight * (highAir * 0.18);

        vec3 stageCCol =
          cIvory * (silkCore * (0.28 + 0.12 * centerCrown)) +
          cTungsten * (midGlow * (0.28 + 0.16 * centerCrown)) +
          cTwilight * (highAir * 0.24);

        vec3 col = mix(stageBCol, stageCCol, uHorizonSettle) * crestMask * horizonGuard * reveal;
        if (dot(col, vec3(1.0)) < 0.0008) discard;

        // Refined below glare threshold so atmosphere stays velvety silk
        gl_FragColor = vec4(clamp(col, 0.0, 0.82), 1.0);
      }
    `,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    fog: false,
  });

  const atmosphereMesh = new THREE.Mesh(atmoGeo, atmoMat);
  atmosphereMesh.frustumCulled = false;
  atmosphereMesh.renderOrder = 12;

  return { planetMesh, atmosphereMesh };
}

/* -------------------------------------------------------------------------- */
/* System 4: Interconnecting Micro-Lattice & Orbital Arc Filaments            */
/* -------------------------------------------------------------------------- */

function buildOrbitalFilaments(rand, clusterCenters, palette, sharedUniforms) {
  const CURVE_COUNT = 532; // 28 multi-segment filaments across each of the 19 clusters
  const SEGMENTS_PER_CURVE = 8;
  const TOTAL_VERTS = CURVE_COUNT * SEGMENTS_PER_CURVE * 2;

  const geo = new THREE.BufferGeometry();
  const positions = new Float32Array(TOTAL_VERTS * 3); // Stage A lattice positions
  const aFilOrbitalA = new Float32Array(TOTAL_VERTS * 4); // theta, inc, alt, limbAng
  const aFilMeta = new Float32Array(TOTAL_VERTS * 4); // arcU, phase, speed, clusterNorm
  const aFilColor = new Float32Array(TOTAL_VERTS * 3);

  const ringInclinations = [-0.42, -0.24, 0.0, 0.12, 0.28, 0.45];

  let vIdx = 0;
  for (let c = 0; c < CURVE_COUNT; c++) {
    const clusterIdx = c % 19;
    const nextCluster = (clusterIdx + (c % 5 === 0 ? 3 : 0)) % 19;
    const cCenterA = clusterCenters[clusterIdx];
    const cCenterB = clusterCenters[nextCluster];
    const col = palette[clusterIdx];

    // Stage A endpoints inside/between the 19 micro-lattice clusters
    const p0x = cCenterA.x + (rand() - 0.5) * 8.5;
    const p0y = cCenterA.y + (rand() - 0.5) * 7.2;
    const p0z = cCenterA.z + (rand() - 0.5) * 11.0;

    const p1x = cCenterB.x + (rand() - 0.5) * 8.5;
    const p1y = cCenterB.y + (rand() - 0.5) * 7.2;
    const p1z = cCenterB.z + (rand() - 0.5) * 11.0;

    const midBowX = (p0x + p1x) * 0.5 + (rand() - 0.5) * 3.2;
    const midBowY = (p0y + p1y) * 0.5 + (rand() - 0.5) * 3.2;
    const midBowZ = (p0z + p1z) * 0.5 + (rand() - 0.5) * 3.6;

    // Stage B & C orbital arc span
    const inc = ringInclinations[c % ringInclinations.length];
    const isHorizonArc = inc === 0.0 || c % 3 === 0;
    const baseLimbCenter = (rand() * 2.0 - 1.0) * 1.02;
    const arcSpan = 0.14 + rand() * 0.26;
    const baseThetaCenter = isHorizonArc
      ? baseLimbCenter
      : (rand() * 2.0 - 1.0) * 1.55;
    const ringAlt = isHorizonArc ? 3.5 + rand() * 14.0 : 38.0 + rand() * 175.0;

    const phase = rand();
    const speed = (c % 2 === 0 ? 1 : -1) * (0.035 + rand() * 0.065);

    for (let s = 0; s < SEGMENTS_PER_CURVE; s++) {
      for (let end = 0; end < 2; end++) {
        const u = (s + end) / SEGMENTS_PER_CURVE;
        const oneMinusU = 1.0 - u;

        // Quadratic Bezier in Stage A lattice
        const lx = oneMinusU * oneMinusU * p0x + 2.0 * oneMinusU * u * midBowX + u * u * p1x;
        const ly = oneMinusU * oneMinusU * p0y + 2.0 * oneMinusU * u * midBowY + u * u * p1y;
        const lz = oneMinusU * oneMinusU * p0z + 2.0 * oneMinusU * u * midBowZ + u * u * p1z;

        positions[vIdx * 3 + 0] = lx;
        positions[vIdx * 3 + 1] = ly;
        positions[vIdx * 3 + 2] = lz;

        const theta = baseThetaCenter + (u - 0.5) * arcSpan;
        const limbAng = clamp(baseLimbCenter + (u - 0.5) * (arcSpan * 0.72), -1.20, 1.20);

        aFilOrbitalA[vIdx * 4 + 0] = theta;
        aFilOrbitalA[vIdx * 4 + 1] = isHorizonArc ? 0.0 : inc;
        aFilOrbitalA[vIdx * 4 + 2] = ringAlt;
        aFilOrbitalA[vIdx * 4 + 3] = limbAng;

        aFilMeta[vIdx * 4 + 0] = u;
        aFilMeta[vIdx * 4 + 1] = phase;
        aFilMeta[vIdx * 4 + 2] = speed;
        aFilMeta[vIdx * 4 + 3] = clusterIdx / 18.0;

        aFilColor[vIdx * 3 + 0] = col.r;
        aFilColor[vIdx * 3 + 1] = col.g;
        aFilColor[vIdx * 3 + 2] = col.b;

        vIdx++;
      }
    }
  }

  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aFilOrbital', new THREE.BufferAttribute(aFilOrbitalA, 4));
  geo.setAttribute('aFilMeta', new THREE.BufferAttribute(aFilMeta, 4));
  geo.setAttribute('aFilColor', new THREE.BufferAttribute(aFilColor, 3));

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: sharedUniforms.uTime,
      uProgress: sharedUniforms.uProgress,
      uCameraPos: sharedUniforms.uCameraPos,
      uMouseRayOrigin: sharedUniforms.uMouseRayOrigin,
      uMouseRayDir: sharedUniforms.uMouseRayDir,
      uForceStrength: sharedUniforms.uForceStrength,
      uPlanetBaseCenter: sharedUniforms.uPlanetBaseCenter,
      uPlanetRadius: sharedUniforms.uPlanetRadius,
      uHorizonSettle: sharedUniforms.uHorizonSettle,
      uPlanetXScale: sharedUniforms.uPlanetXScale,
    },
    vertexShader: /* glsl */ `
      attribute vec4 aFilOrbital;
      attribute vec4 aFilMeta;
      attribute vec3 aFilColor;

      uniform float uTime;
      uniform float uProgress;
      uniform vec3 uCameraPos;
      uniform vec3 uMouseRayOrigin;
      uniform vec3 uMouseRayDir;
      uniform float uForceStrength;
      uniform vec3 uPlanetBaseCenter;
      uniform float uPlanetRadius;
      uniform float uHorizonSettle;
      uniform float uPlanetXScale;

      varying vec3 vColor;
      varying float vAlpha;

      ${GLSL_COMMON}

      void main() {
        float appear = smoothstep(0.755, 0.798, uProgress);
        if (appear <= 0.001) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }

        float arcU = aFilMeta.x;
        float phase = aFilMeta.y;
        float speed = aFilMeta.z;

        float theta0 = aFilOrbital.x;
        float inc = aFilOrbital.y;
        float ringAlt = aFilOrbital.z;
        float limbAng = aFilOrbital.w;

        // Stage A: Micro-lattice with curl turbulence
        float stageC = uHorizonSettle;
        float mRaw = smoothstep(0.816 + phase * 0.016, 0.916 + phase * 0.010, uProgress);

        vec3 curl = curlNoise3D(position * 0.075 + vec3(0.0, 0.0, uTime * 0.14));
        vec3 posA = position + curl * (1.35 * (1.0 - mRaw));

        // Live planetary tangent frame from camera
        vec3 pCenter = uPlanetBaseCenter + vec3(0.0, -110.0 * stageC, 0.0);
        vec2 camYZ = vec2(uCameraPos.y, uCameraPos.z) - pCenter.yz;
        float distYZ = max(uPlanetRadius * 1.08, length(camYZ));
        vec2 wYZ = camYZ / distYZ;
        float cosD = clamp(uPlanetRadius / distYZ, 0.0, 0.995);
        float sinD = sqrt(max(1.0 - cosD * cosD, 1e-6));
        vec2 upYZ = vec2(wYZ.y, -wYZ.x);

        vec3 u1 = vec3(1.0, 0.0, 0.0);
        vec3 u2 = vec3(0.0, upYZ.x, upYZ.y);
        vec3 u3 = vec3(0.0, wYZ.x, wYZ.y);

        // Stage B orbital ring unit vector
        float thetaLive = theta0 + uTime * speed * (1.0 - stageC * 0.94);
        float cr = cos(inc);
        float sr = sin(inc);
        vec3 ringRight = u1 * cr + u2 * sr;
        vec3 ringUp = (-u1 * sr + u2 * cr) * cos(0.40) + u3 * sin(0.40);
        vec3 sRing = sin(thetaLive) * ringRight + cos(thetaLive) * ringUp;

        // Stage C horizon tangent unit vector
        float sa = sin(limbAng);
        float ca = cos(limbAng);
        vec2 limbYZ = cosD * wYZ + sinD * ca * upYZ;
        vec3 sLimb = vec3(sinD * sa, limbYZ.x, limbYZ.y);

        // Spherical arc blend outside planet surface
        vec3 sBlended = safeNormalize(
          mix(sRing, sLimb, stageC) + u2 * (0.28 * sin(stageC * 3.14159265)),
          sLimb
        );
        float alt = mix(ringAlt, 1.4 + phase * 1.6, stageC);
        float rTotal = uPlanetRadius + alt;
        vec3 posOrbital = pCenter + rTotal * vec3(sBlended.x * uPlanetXScale, sBlended.y, sBlended.z);

        // Exponential scale-jump bridge with panoramic mid-jump spiral expansion
        float mz = pow(max(mRaw, 1e-6), 0.78);
        float mxy = pow(max(mRaw, 1e-6), 0.58);
        float jumpArc = sin(mRaw * 3.14159265);
        float spiralAz = aFilMeta.w * 6.2831853 + phase * 3.1;
        float leadPush = smoothstep(0.815, 0.852, uProgress) * (1.0 - mRaw) * 245.0;

        vec3 worldPos = vec3(
          mix(posA.x, posOrbital.x, mxy) + jumpArc * cos(spiralAz) * 260.0,
          mix(posA.y, posOrbital.y, mxy) + jumpArc * (sin(spiralAz) * 140.0 + (phase - 0.38) * 95.0),
          mix(posA.z, posOrbital.z, mz) - leadPush
        );

        // Real-time 3D mouse-ray repulsion & tangential swirl
        vec3 rayDir = safeNormalize(uMouseRayDir, vec3(0.0, 0.0, -1.0));
        vec3 toP = worldPos - uMouseRayOrigin;
        float projT = max(0.0, dot(toP, rayDir));
        vec3 radialVec = worldPos - (uMouseRayOrigin + rayDir * projT);
        float rDist = sqrt(dot(radialVec, radialVec) + 1e-4);
        vec3 radialDir = radialVec / rDist;
        vec3 swirlDir = safeNormalize(cross(rayDir, radialDir), vec3(0.0, 1.0, 0.0));

        float fRadius = max(6.5, projT * mix(0.095, 0.16, stageC));
        float fFalloff = exp(-(rDist * rDist) / max(1.0, fRadius * fRadius));
        float calmFactor = mix(1.0, 0.032, stageC) * uForceStrength;
        float dispMag = fFalloff * fRadius * 0.34 * calmFactor;
        worldPos += (radialDir * 0.75 + swirlDir * 0.65) * dispMag;

        float camDistFil = length(uCameraPos - worldPos);
        float nearFilFade = smoothstep(5.5, 16.0, camDistFil);

        // Traveling optical data pulse along filament arc
        float pulseWave = fract(arcU * 2.0 - uTime * (0.65 + abs(speed) * 4.0) + phase);
        float packet = exp(-pow(abs(pulseWave - 0.5) * 6.5, 2.0));
        float endTaper = sin(arcU * 3.14159265);

        vec3 ivory    = vec3(0.890, 0.815, 0.715); // #F2E9DC linear
        vec3 tungsten = vec3(0.701, 0.394, 0.145); // #D9A76A linear
        vec3 twilight = vec3(0.042, 0.147, 0.340); // #3A6B9C linear
        float wingFade = smoothstep(0.32, 1.12, abs(limbAng));
        vec3 horizonCol = mix(mix(tungsten, ivory, 0.42), twilight, wingFade * 0.78);

        vec3 baseCol = mix(aFilColor, horizonCol, stageC);
        vColor = mix(baseCol, ivory, packet * 0.55 + fFalloff * uForceStrength * mix(0.65, 0.25, stageC));

        float stageAlpha = mix(0.15 + packet * 0.22, 0.06 + packet * 0.04, stageC);
        vAlpha = appear * nearFilFade * endTaper * (stageAlpha + fFalloff * calmFactor * 0.25);

        gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        if (vAlpha < 0.002) discard;
        vec3 hdr = clamp(vColor * vAlpha, 0.0, 0.95);
        gl_FragColor = vec4(hdr, 1.0);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    fog: false,
  });

  const lines = new THREE.LineSegments(geo, mat);
  lines.frustumCulled = false;
  lines.renderOrder = 13;
  return lines;
}

/* -------------------------------------------------------------------------- */
/* System 5: Signature 30,720-Node GPU-Instanced Crystalline Swarm            */
/* -------------------------------------------------------------------------- */

function buildSwarmNodes(rand, clusterCenters, palette, sharedUniforms) {
  const COUNT = WORLD_ANCHORS.swarmCount || 30720;

  // Indexed 6-vertex, 8-triangle 3D Octahedron Crystal Shard (4x fewer vertex calls than unindexed)
  const geo = new THREE.InstancedBufferGeometry();
  const octVerts = new Float32Array([
     0.00,  0.00,  1.65, // 0: forward crystal tip
     0.00,  0.00, -1.65, // 1: tail crystal tip
     0.64,  0.00,  0.00, // 2: +X equator
    -0.64,  0.00,  0.00, // 3: -X equator
     0.00,  0.64,  0.00, // 4: +Y equator
     0.00, -0.64,  0.00, // 5: -Y equator
  ]);
  const octIndices = [
    0, 2, 4,
    0, 4, 3,
    0, 3, 5,
    0, 5, 2,
    1, 4, 2,
    1, 3, 4,
    1, 5, 3,
    1, 2, 5,
  ];
  geo.setAttribute('position', new THREE.BufferAttribute(octVerts, 3));
  geo.setIndex(octIndices);

  const aLatticePos = new Float32Array(COUNT * 3);
  const aNodeColor = new Float32Array(COUNT * 3);
  const aOrbital = new Float32Array(COUNT * 4); // limbAng, orbitTheta0, ringInc, ringAlt
  const aMeta = new Float32Array(COUNT * 4);    // phase, speed, sizeScale, popType

  const ringPlanes = [-0.44, -0.25, 0.11, 0.27, 0.46];

  for (let i = 0; i < COUNT; i++) {
    const clusterIdx = i % 19;
    const center = clusterCenters[clusterIdx];
    const baseCol = palette[clusterIdx];

    // Stage A: Quantized 3D crystal sub-lattice around each of the 19 cluster hubs
    const localIdx = Math.floor(i / 19);
    const gx = ((localIdx % 12) - 5.5) * 0.92;
    const gy = ((Math.floor(localIdx / 12) % 10) - 4.5) * 0.86;
    const gz = ((Math.floor(localIdx / 120) % 14) - 6.5) * 1.18;
    //Body-centered crystal stagger + subtle organic jitter
    const bcc = (localIdx & 1) * 0.46;

    const lx = center.x + gx + bcc + (rand() - 0.5) * 0.65;
    const ly = center.y + gy + bcc * 0.8 + (rand() - 0.5) * 0.65;
    const lz = center.z + gz + (rand() - 0.5) * 0.85;

    aLatticePos[i * 3 + 0] = lx;
    aLatticePos[i * 3 + 1] = ly;
    aLatticePos[i * 3 + 2] = lz;

    // Subtle tonal variation per particle within restrained palette
    const brightJitter = 0.88 + rand() * 0.24;
    aNodeColor[i * 3 + 0] = clamp(baseCol.r * brightJitter, 0, 1);
    aNodeColor[i * 3 + 1] = clamp(baseCol.g * brightJitter, 0, 1);
    aNodeColor[i * 3 + 2] = clamp(baseCol.b * brightJitter, 0, 1);

    // Stage B & Stage C planetary horizon / orbital backbone coordinates
    const popRoll = rand();
    // Smooth wide horizon angle in [-1.22, +1.22] rad (~ +-70 deg) spanning full ultrawide viewport
    const uSigned = rand() * 2.0 - 1.0;
    const shapedU = rand() < 0.62 ? Math.sin(uSigned * Math.PI * 0.5) * 0.88 + uSigned * 0.12 : uSigned;
    const limbAng = shapedU * 1.21;

    let orbitTheta0;
    let ringInc;
    let ringAlt;
    let popType;
    let speed;

    if (popRoll < 0.55) {
      // Population 0 (55%): Primary planetary horizon limb & atmospheric crest shell
      popType = 0.0;
      orbitTheta0 = limbAng + (rand() - 0.5) * 0.18;
      ringInc = (rand() - 0.5) * 0.045;
      ringAlt = 1.2 + Math.pow(rand(), 1.6) * 20.0;
      speed = (rand() - 0.5) * 0.028;
    } else if (popRoll < 0.88) {
      // Population 1 (33%): 5 inclined 3D orbital cloud-backbone rings
      popType = 1.0;
      const ringChoice = i % ringPlanes.length;
      ringInc = ringPlanes[ringChoice] + (rand() - 0.5) * 0.032;
      // Concentrate 72% on forward-visible orbital hemisphere, 28% wrapping behind planet silhouette
      orbitTheta0 = rand() < 0.72
        ? (rand() * 2.0 - 1.0) * 1.48
        : (rand() * 2.0 - 1.0) * Math.PI;
      ringAlt = 36.0 + ringChoice * 42.0 + rand() * 26.0;
      speed = (ringChoice % 2 === 0 ? 1 : -1) * (0.045 + rand() * 0.075);
    } else {
      // Population 2 (12%): High-altitude meridian packet relay arcs
      popType = 2.0;
      ringInc = (rand() * 2.0 - 1.0) * 0.62;
      orbitTheta0 = (rand() * 2.0 - 1.0) * 1.35;
      ringAlt = 22.0 + Math.pow(rand(), 1.4) * 145.0;
      speed = (rand() < 0.5 ? 1 : -1) * (0.06 + rand() * 0.09);
    }

    aOrbital[i * 4 + 0] = limbAng;
    aOrbital[i * 4 + 1] = orbitTheta0;
    aOrbital[i * 4 + 2] = ringInc;
    aOrbital[i * 4 + 3] = ringAlt;

    const phase = rand();
    const isHubNode = rand() > 0.94;
    const sizeScale = isHubNode ? 1.55 + rand() * 0.55 : 0.68 + rand() * 0.78;

    aMeta[i * 4 + 0] = phase;
    aMeta[i * 4 + 1] = speed;
    aMeta[i * 4 + 2] = sizeScale;
    aMeta[i * 4 + 3] = popType;
  }

  geo.setAttribute('aLatticePos', new THREE.InstancedBufferAttribute(aLatticePos, 3));
  geo.setAttribute('aNodeColor', new THREE.InstancedBufferAttribute(aNodeColor, 3));
  geo.setAttribute('aOrbital', new THREE.InstancedBufferAttribute(aOrbital, 4));
  geo.setAttribute('aMeta', new THREE.InstancedBufferAttribute(aMeta, 4));
  geo.instanceCount = COUNT;

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: sharedUniforms.uTime,
      uProgress: sharedUniforms.uProgress,
      uVelocity: sharedUniforms.uVelocity,
      uCameraPos: sharedUniforms.uCameraPos,
      uMouseRayOrigin: sharedUniforms.uMouseRayOrigin,
      uMouseRayDir: sharedUniforms.uMouseRayDir,
      uForceStrength: sharedUniforms.uForceStrength,
      uPlanetBaseCenter: sharedUniforms.uPlanetBaseCenter,
      uPlanetRadius: sharedUniforms.uPlanetRadius,
      uHorizonSettle: sharedUniforms.uHorizonSettle,
      uPlanetXScale: sharedUniforms.uPlanetXScale,
    },
    vertexShader: /* glsl */ `
      attribute vec3 aLatticePos;
      attribute vec3 aNodeColor;
      attribute vec4 aOrbital;
      attribute vec4 aMeta;

      uniform float uTime;
      uniform float uProgress;
      uniform float uVelocity;
      uniform vec3 uCameraPos;
      uniform vec3 uMouseRayOrigin;
      uniform vec3 uMouseRayDir;
      uniform float uForceStrength;
      uniform vec3 uPlanetBaseCenter;
      uniform float uPlanetRadius;
      uniform float uHorizonSettle;
      uniform float uPlanetXScale;

      varying vec3 vLocalPos;
      varying vec3 vColor;
      varying float vIntensity;
      varying float vStageC;

      ${GLSL_COMMON}

      void main() {
        // Emergence envelope approaching Act 7
        float appear = smoothstep(0.745, 0.792, uProgress);
        if (appear <= 0.001) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }

        float limbAng     = aOrbital.x;
        float orbitTheta0 = aOrbital.y;
        float ringInc     = aOrbital.z;
        float ringAlt     = aOrbital.w;

        float phase     = aMeta.x;
        float speed     = aMeta.y;
        float sizeScale = aMeta.z;
        float popType   = aMeta.w;

        float stageC = uHorizonSettle;
        // Cascading shockwave morph across Stage B (0.816 -> 0.924)
        float mRaw = smoothstep(0.816 + phase * 0.018, 0.916 + phase * 0.010, uProgress);

        // 1. Stage A: Dense 3D Micro-Lattice + Divergence-Free Curl Noise Turbulence
        vec3 noiseCoord = aLatticePos * 0.078 + vec3(
          uTime * 0.11,
          -uTime * 0.09,
          uTime * 0.15 + phase * 1.7
        );
        vec3 curlVec = curlNoise3D(noiseCoord);
        float curlAmpA = 1.65 * (1.0 - mRaw * 0.85);
        vec3 posStageA = aLatticePos + curlVec * curlAmpA;

        // 2. Stage B & Stage C: Live Grazing Tangent Basis on Colossal Planetary Sphere
        vec3 pCenter = uPlanetBaseCenter + vec3(0.0, -110.0 * stageC, 0.0);
        vec2 camYZ = vec2(uCameraPos.y, uCameraPos.z) - pCenter.yz;
        float distYZ = max(uPlanetRadius * 1.08, length(camYZ));
        vec2 wYZ = camYZ / distYZ;
        float cosD = clamp(uPlanetRadius / distYZ, 0.0, 0.995);
        float sinD = sqrt(max(1.0 - cosD * cosD, 1e-6));
        vec2 upYZ = vec2(wYZ.y, -wYZ.x);

        // Exact orthonormal planetary frame: u1 = +X, u2 = upper crest tangent, u3 = camera radial
        vec3 u1 = vec3(1.0, 0.0, 0.0);
        vec3 u2 = vec3(0.0, upYZ.x, upYZ.y);
        vec3 u3 = vec3(0.0, wYZ.x, wYZ.y);

        // Stage B 3D inclined orbital ring unit position & orbital velocity tangent
        float thetaLive = orbitTheta0 + uTime * speed * (1.0 - stageC * 0.95);
        float cr = cos(ringInc);
        float sr = sin(ringInc);
        vec3 ringRight = u1 * cr + u2 * sr;
        vec3 ringUp = (-u1 * sr + u2 * cr) * cos(0.42) + u3 * sin(0.42);

        vec3 sRing;
        vec3 orbitTangentB;
        if (popType < 0.5) {
          // Horizon limb shell with subtle Stage B orbital shimmer
          float angB = limbAng + sin(uTime * 0.35 + phase * 6.2831853) * 0.035;
          float saB = sin(angB);
          float caB = cos(angB);
          vec2 yzB = cosD * wYZ + sinD * (caB * upYZ);
          sRing = safeNormalize(
            vec3(sinD * saB, yzB.x, yzB.y) + u2 * (ringInc * 1.8),
            u2
          );
          orbitTangentB = safeNormalize(
            vec3(cos(angB) * uPlanetXScale, -sin(angB) * upYZ.x, -sin(angB) * upYZ.y),
            u1
          );
        } else {
          sRing = sin(thetaLive) * ringRight + cos(thetaLive) * ringUp;
          vec3 rawTan = cos(thetaLive) * ringRight - sin(thetaLive) * ringUp;
          orbitTangentB = safeNormalize(vec3(rawTan.x * uPlanetXScale, rawTan.y, rawTan.z), u1);
        }

        // Stage C: Razor-thin planetary horizon curve (exact dot(N, V) == 0 grazing limb)
        float sereneAng = limbAng + sin(uTime * 0.16 + phase * 6.2831853) * 0.0022;
        float saC = sin(sereneAng);
        float caC = cos(sereneAng);
        vec2 yzC = cosD * wYZ + sinD * caC * upYZ;
        vec3 sLimb = vec3(sinD * saC, yzC.x, yzC.y);
        vec3 horizonTangent = safeNormalize(
          vec3(caC * uPlanetXScale, -saC * upYZ.x, -saC * upYZ.y),
          u1
        );

        // Spherical arc blend keeps every node outside the planetary surface during coalescence
        vec3 sOrbital = safeNormalize(
          mix(sRing, sLimb, stageC) + u2 * (0.32 * sin(stageC * 3.14159265)),
          sLimb
        );

        //Razor-thin altitude in Stage C (0.45m .. 3.4m above R = 1180m)
        float quietAlt = 0.45 + pow(phase, 1.85) * 2.95;
        float orbitalTurbulence = (1.0 - stageC) * 9.5;
        float curAlt = mix(ringAlt, quietAlt, stageC);
        float rTotal = uPlanetRadius + curAlt;

        vec3 posOrbital =
          pCenter +
          rTotal * vec3(sOrbital.x * uPlanetXScale, sOrbital.y, sOrbital.z) +
          curlVec * orbitalTurbulence;

        // 3. Continuous 3-Order-of-Magnitude Exponential Pull-Back Trajectory
        float mz = pow(max(mRaw, 1e-6), 0.78);
        float mxy = pow(max(mRaw, 1e-6), 0.58);
        float jumpArc = sin(mRaw * 3.14159265);
        float spiralAngle = orbitTheta0 * 1.7 + phase * 6.2831853 + uTime * 0.12;
        float depthLayer = (phase - 0.5) * 620.0 * jumpArc;
        // Forward surge keeps lattice ahead as camera accelerates past z = -636 -> -760
        float leadPush = smoothstep(0.815, 0.852, uProgress) * (1.0 - mRaw) * 245.0;

        vec3 worldCenter = vec3(
          mix(posStageA.x, posOrbital.x, mxy) + jumpArc * cos(spiralAngle) * (190.0 + ringAlt * 1.4),
          mix(posStageA.y, posOrbital.y, mxy) + jumpArc * (sin(spiralAngle) * 115.0 + (phase - 0.38) * 110.0),
          mix(posStageA.z, posOrbital.z, mz) - leadPush + depthLayer
        );

        // 4. Real-Time 3D Mouse-Ray Repulsion & Tangential Vortex Forcefield
        vec3 rayDir = safeNormalize(uMouseRayDir, vec3(0.0, 0.0, -1.0));
        vec3 toNode = worldCenter - uMouseRayOrigin;
        float projT = max(0.0, dot(toNode, rayDir));
        vec3 closestOnRay = uMouseRayOrigin + rayDir * projT;
        vec3 radialVec = worldCenter - closestOnRay;
        float rayDist = sqrt(dot(radialVec, radialVec) + 1e-4);
        vec3 radialDir = radialVec / rayDist;
        vec3 swirlDir = safeNormalize(cross(rayDir, radialDir), vec3(0.0, 1.0, 0.0));

        // Scale-adaptive interaction radius (broadens into a gentle silk wave in Stage C)
        float forceRadius = max(6.8, projT * mix(0.095, 0.165, stageC));
        float normDist = rayDist / forceRadius;
        float forceMask = exp(-normDist * normDist * 1.35) * uForceStrength;
        float stageForceDamp = mix(1.0, 0.028, stageC);
        float dispMag = forceMask * forceRadius * 0.38 * stageForceDamp;
        vec3 forceVel = radialDir * 0.68 + swirlDir * 0.78;
        worldCenter += forceVel * dispMag;

        // 5. 3D Crystal Shard Orientation & Perspective-Safe Anti-Aliased Sizing
        vec3 toCam = uCameraPos - worldCenter;
        float camDist = sqrt(dot(toCam, toCam) + 1e-4);
        vec3 viewDir = toCam / camDist;

        // Flow axis blends from Stage A curl/vortex -> mid-jump expansion streamline -> Stage C horizon tangent
        vec3 flowA = safeNormalize(curlVec + forceVel * (forceMask * 2.5) + vec3(0.0, 0.15, -0.35), vec3(0.0, 0.0, -1.0));
        vec3 jumpDir = safeNormalize(posOrbital - posStageA, vec3(0.0, 0.0, -1.0));
        vec3 flowOrbital = safeNormalize(mix(orbitTangentB, horizonTangent, stageC), u1);
        vec3 forwardAxis = safeNormalize(
          mix(mix(flowA, jumpDir, smoothstep(0.08, 0.45, mRaw)), flowOrbital, smoothstep(0.35, 0.92, mRaw)),
          horizonTangent
        );
        vec3 rightAxis = safeNormalize(cross(forwardAxis, viewDir), u1);
        vec3 upAxis = safeNormalize(cross(rightAxis, forwardAxis), u2);

        // Sleek jewel-sized close-up facets in Stage A + crisp planetary angular minimum in Stage B/C
        float nearLensGuard = smoothstep(0.85, 3.4, camDist);
        float scaleUniform = mix(sizeScale, 1.0, stageC * 0.76);
        float rStageA = 0.036 * scaleUniform * nearLensGuard;
        float rStageB = camDist * 0.00090 * scaleUniform;
        float rStageC = camDist * 0.00062;
        float baseRadius = mix(max(rStageA, camDist * 0.00070 * nearLensGuard), mix(rStageB, rStageC, stageC), mRaw);

        // Elongate crystal shards during warp pull-back & along the razor-thin Stage C horizon
        float lengthStretch = 1.0 + jumpArc * 2.8 + stageC * 2.5 + clamp(abs(uVelocity) * 6.0, 0.0, 1.8) * (1.0 - stageC);
        float thicknessScale = mix(0.88, 0.54, stageC);

        vec3 localScaled = vec3(
          position.x * baseRadius * thicknessScale,
          position.y * baseRadius * thicknessScale,
          position.z * baseRadius * lengthStretch
        );
        vec3 finalWorldPos =
          worldCenter +
          rightAxis * localScaled.x +
          upAxis * localScaled.y +
          forwardAxis * localScaled.z;

        // 6. True Linear RGB Spectral Color & Calibrated HDR Luminance (Zero Whiteout Glare)
        vec3 cIvory    = vec3(0.890, 0.815, 0.715); // #F2E9DC linear
        vec3 cTungsten = vec3(0.891, 0.591, 0.259); // #F2C98A linear
        vec3 cAmber    = vec3(0.701, 0.394, 0.145); // #D9A76A linear
        vec3 cTwilight = vec3(0.042, 0.147, 0.340); // #3A6B9C linear
        vec3 cFlash    = vec3(0.95, 0.88, 0.76);

        float absLimb = abs(limbAng);
        float centerGlow = exp(-absLimb * absLimb * 2.2);
        float outerWing = smoothstep(0.36, 1.18, absLimb);
        vec3 warmHorizonCore = mix(cAmber, mix(cTungsten, cIvory, 0.55), centerGlow);
        vec3 quietHorizonCol = mix(warmHorizonCore, cTwilight, outerWing * 0.76);

        vec3 stageColor = mix(aNodeColor, quietHorizonCol, stageC);
        float forceFlash = forceMask * mix(1.0, 0.42, stageC);
        vColor = mix(stageColor, cFlash, clamp(forceFlash * 0.72, 0.0, 0.82));

        float shimmer = 0.82 + 0.18 * sin(uTime * (2.1 - 1.6 * stageC) + phase * 25.13);
        // Density-aware additive gain calibrated for linear HDR + UnrealBloomPass(threshold=0.76)
        float stageGain = mix(0.82, mix(0.26, 0.036 * (0.62 + 0.52 * centerGlow), stageC), smoothstep(0.22, 0.94, mRaw));
        vIntensity = appear * nearLensGuard * shimmer * (stageGain + forceFlash * mix(0.55, 0.018, stageC));
        vLocalPos = position;
        vStageC = stageC;

        gl_Position = projectionMatrix * viewMatrix * vec4(finalWorldPos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vLocalPos;
      varying vec3 vColor;
      varying float vIntensity;
      varying float vStageC;

      void main() {
        // Analytical crystalline diamond spine & jewel-faceted core falloff
        float eqDist = length(vLocalPos.xy) / 0.64;
        float tipDist = abs(vLocalPos.z) / 1.65;
        float diamondMetric = clamp(eqDist * 0.76 + tipDist * 0.44, 0.0, 1.4);

        float coreHotspot = exp(-diamondMetric * diamondMetric * 4.6);
        float facetBody = (1.0 - smoothstep(0.32, 1.12, diamondMetric)) * 0.55;
        float shape = mix(coreHotspot * 0.88 + facetBody, coreHotspot * 0.88 + facetBody * 0.35, vStageC);

        float lum = vIntensity * shape;
        if (lum < 0.0009) discard;

        // Incandescent warm-ivory jewel spine with rich spectral crystal wings
        vec3 coreBoost = mix(vColor, vec3(0.94, 0.87, 0.76), coreHotspot * 0.42 * (1.0 - vStageC * 0.35));
        vec3 hdr = coreBoost * lum;
        // Soft shoulder limiter guarantees refined sculptural bloom without whiteout
        float peak = max(hdr.r, max(hdr.g, hdr.b));
        if (peak > 1.02) {
          hdr *= (1.02 + 0.28 * (1.0 - exp(-(peak - 1.02) * 1.8))) / peak;
        }

        gl_FragColor = vec4(clamp(hdr, 0.0, 1.32), 1.0);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    fog: false,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 14;
  return mesh;
}

/* -------------------------------------------------------------------------- */
/* Public Factory: createSwarmHorizon(scene)                                  */
/* -------------------------------------------------------------------------- */

export function createSwarmHorizon(scene) {
  const group = new THREE.Group();
  group.name = 'SwarmHorizonGroup';
  group.frustumCulled = false;

  const rand = createPRNG(0x20261205);

  const microArr = WORLD_ANCHORS.swarmMicroCenter || [0, 14.0, -642.0];
  const planetArr = WORLD_ANCHORS.planetCenter || [0, -1040.0, -4200.0];
  const microCenter = new THREE.Vector3(microArr[0], microArr[1], microArr[2]);
  const planetBaseCenter = new THREE.Vector3(planetArr[0], planetArr[1], planetArr[2]);
  const planetRadius = safeNum(WORLD_ANCHORS.planetRadius, 1180.0);

  const sharedUniforms = {
    uTime: { value: 0.0 },
    uProgress: { value: 0.0 },
    uVelocity: { value: 0.0 },
    uCameraPos: { value: new THREE.Vector3(0.0, 0.0, 11.5) },
    uMouseRayOrigin: { value: new THREE.Vector3(0.0, 0.0, 9999.0) },
    uMouseRayDir: { value: new THREE.Vector3(0.0, 0.0, -1.0) },
    uForceStrength: { value: 0.0 },
    uPlanetBaseCenter: { value: planetBaseCenter },
    uPlanetRadius: { value: planetRadius },
    uHorizonSettle: { value: 0.0 },
    uPlanetXScale: { value: 1.12 },
  };

  const palette = getClusterPalette();
  const clusterCenters = generate19ClusterCenters(microCenter);

  const ambientDustMesh = buildAmbientDust(rand, sharedUniforms);
  const astralBackdropMesh = buildAstralBackdrop(rand, sharedUniforms);
  const { planetMesh, atmosphereMesh } = buildPlanetaryHorizonMeshes(sharedUniforms);
  const filamentLines = buildOrbitalFilaments(rand, clusterCenters, palette, sharedUniforms);
  const swarmMesh = buildSwarmNodes(rand, clusterCenters, palette, sharedUniforms);

  group.add(ambientDustMesh);
  group.add(planetMesh);
  group.add(astralBackdropMesh);
  group.add(atmosphereMesh);
  group.add(filamentLines);
  group.add(swarmMesh);

  if (scene && typeof scene.add === 'function') {
    scene.add(group);
  }

  // Reusable scratch state — zero per-frame heap allocations
  const tmpCam = new THREE.Vector3();
  const tmpRayOrigin = new THREE.Vector3();
  const tmpRayDir = new THREE.Vector3(0, 0, -1);
  const smoothedRayOrigin = new THREE.Vector3(0, 0, 9999);
  const smoothedRayDir = new THREE.Vector3(0, 0, -1);
  let smoothedVel = 0.0;
  let rayInitialized = false;
  let lastProgress = 0.0;

  function update(state = {}) {
    if (!state || typeof state !== 'object') state = {};

    const dt = clamp(safeNum(state.dt, 0.016), 0.0, 0.1);
    const time = safeNum(state.time, sharedUniforms.uTime.value + dt);
    const progress = clamp(safeNum(state.progress, 0.0), 0.0, 1.0);
    const rawVel = clamp(safeNum(state.velocity, 0.0), -5.0, 5.0);

    // Reset smoothing cleanly on large snap/replay jumps (e.g. Replay Flight 1.0 -> 0.0)
    const jumped = Math.abs(progress - lastProgress) > 0.22;
    lastProgress = progress;

    const velLerp = jumped ? 1.0 : 1.0 - Math.exp(-dt * 12.0);
    smoothedVel += (rawVel - smoothedVel) * velLerp;
    if (!Number.isFinite(smoothedVel)) smoothedVel = 0.0;

    // Camera position (with deterministic spline fallback if omitted)
    if (state.cameraPos) {
      sampleFallbackCameraPos(progress, tmpCam);
      readVec3Safe(state.cameraPos, sharedUniforms.uCameraPos.value, tmpCam.x, tmpCam.y, tmpCam.z);
    } else {
      sampleFallbackCameraPos(progress, sharedUniforms.uCameraPos.value);
    }

    // MouseNDC & 3D Mouse Ray validation + smooth forcefield tracking
    let hasValidRay = false;
    if (state.mouseRayOrigin && state.mouseRayDir) {
      readVec3Safe(state.mouseRayOrigin, tmpRayOrigin, NaN, NaN, NaN);
      if (Number.isFinite(tmpRayOrigin.x)) {
        readDir3Safe(state.mouseRayDir, tmpRayDir);
        hasValidRay = true;
      }
    }

    let ndcActive = true;
    if (state.mouseNDC) {
      const mx = Array.isArray(state.mouseNDC) ? state.mouseNDC[0] : state.mouseNDC.x;
      const my = Array.isArray(state.mouseNDC) ? state.mouseNDC[1] : state.mouseNDC.y;
      if (Number.isFinite(mx) && Number.isFinite(my)) {
        ndcActive = Math.abs(mx) <= 1.25 && Math.abs(my) <= 1.25;
      }
    }

    if (hasValidRay && ndcActive) {
      if (!rayInitialized || jumped) {
        smoothedRayOrigin.copy(tmpRayOrigin);
        smoothedRayDir.copy(tmpRayDir);
        rayInitialized = true;
      } else {
        const rayAlpha = 1.0 - Math.exp(-dt * 18.0);
        smoothedRayOrigin.lerp(tmpRayOrigin, rayAlpha);
        smoothedRayDir.lerp(tmpRayDir, rayAlpha);
        const dirLenSq = smoothedRayDir.lengthSq();
        if (dirLenSq > 1e-10) {
          smoothedRayDir.multiplyScalar(1.0 / Math.sqrt(dirLenSq));
        } else {
          smoothedRayDir.set(0, 0, -1);
        }
      }
      sharedUniforms.uMouseRayOrigin.value.copy(smoothedRayOrigin);
      sharedUniforms.uMouseRayDir.value.copy(smoothedRayDir);
      const targetForce = 1.0;
      sharedUniforms.uForceStrength.value +=
        (targetForce - sharedUniforms.uForceStrength.value) * (1.0 - Math.exp(-dt * 10.0));
    } else {
      sharedUniforms.uForceStrength.value *= Math.exp(-dt * 6.0);
    }

    // Synchronized Stage C horizon settle parameters
    const horizonSettle = smoothstepJS(0.920, 0.980, progress);
    sharedUniforms.uTime.value = time;
    sharedUniforms.uProgress.value = progress;
    sharedUniforms.uVelocity.value = smoothedVel;
    sharedUniforms.uHorizonSettle.value = horizonSettle;
    sharedUniforms.uPlanetXScale.value = 1.12 + (1.42 - 1.12) * horizonSettle;

    // Coarse visibility gates so inactive acts consume zero GPU vertex/fragment work
    ambientDustMesh.visible = progress > 0.045 && progress < 0.835;
    const cosmicActive = progress > 0.74;
    swarmMesh.visible = cosmicActive;
    filamentLines.visible = cosmicActive;
    astralBackdropMesh.visible = cosmicActive;
    planetMesh.visible = progress > 0.850;
    atmosphereMesh.visible = progress > 0.852;
  }

  // Initialize cleanly at progress 0
  update({ time: 0, dt: 0.016, progress: 0 });

  return {
    group,
    update,
  };
}
