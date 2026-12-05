/**
 * THE LAST BORING PORTFOLIO — JINGHAO ZHAO (jz.)
 * shaders-core.js — Principal Custom GLSL Shader Library (Acts 0–6)
 *
 * Pure procedural GLSL shaders engineered for Three.js r169 WebGL2 + UnrealBloomPass (threshold 0.76).
 * Peak HDR emission is calibrated to ~0.90–1.32 so specular rims, molten cracks, and data pulses
 * catch a crisp optical halo without ever washing out into neon glare.
 */

import * as THREE from 'three';

/* ============================================================================
 * SHARED GLSL — ASHIMA 3D SIMPLEX NOISE, RODRIGUES ROTATION & RAY MATH
 * ========================================================================== */
export const GLSL_COMMON = /* glsl */ `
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
`;

/* ============================================================================
 * ACT 0 — 3D SHATTERING 1999 CV PLANE SHADER
 * ========================================================================== */
export const SHATTER_CV_VERTEX = /* glsl */ `
${GLSL_COMMON}

attribute vec3 aCentroid;
attribute vec3 aVelocity;
attribute vec4 aSpin;
attribute vec3 aBary;
attribute float aSeed;

uniform float uShatter;
uniform float uProgress;
uniform float uTime;
uniform vec3 uMouseRayOrigin;
uniform vec3 uMouseRayDir;

varying vec2 vUv;
varying vec3 vBary;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;
varying float vLocalShatter;
varying float vCrackHeat;
varying float vSeed;

void main() {
  vUv = uv;
  vBary = aBary;
  vSeed = aSeed;

  // Radial propagation from center glitch strike outward
  float radialNorm = clamp(length(aCentroid.xy * vec2(0.11, 0.16)), 0.0, 1.0);
  float delay = radialNorm * 0.22 + aSeed * 0.09;
  float s = smoothstep(delay * 0.45, 0.92 + aSeed * 0.08, uShatter);
  float preCrack = smoothstep(0.001, 0.08, uShatter);

  vLocalShatter = s;
  vCrackHeat = preCrack * (1.0 - smoothstep(0.55, 1.0, s));

  // Local offset of vertex relative to triangle shard centroid
  vec3 localVert = position - aCentroid;

  // Subtle physical kerf separation as fracture opens
  float shrink = 1.0 - 0.035 * smoothstep(0.0, 0.14, s);
  localVert *= shrink;

  // Tumbling 3D axis-angle rotation
  float spinAngle = pow(s, 1.12) * aSpin.w * (4.2 + 2.4 * aSeed)
                  + s * 0.28 * sin(uTime * 1.7 + aSeed * 19.0);
  vec3 rotatedVert = rotateAxis(localVert, aSpin.xyz, spinAngle);
  vec3 rotatedNormal = rotateAxis(vec3(0.0, 0.0, 1.0), aSpin.xyz, spinAngle);

  // Explosive impulse + curl drift + camera-corridor shockwave parting
  float impulse = 1.0 - pow(1.0 - s, 2.6);
  float drift = s * s;

  vec3 curlOffset = vec3(
    snoise(aCentroid * 0.35 + vec3(0.0, 0.0, uTime * 0.25)),
    snoise(aCentroid * 0.35 + vec3(13.7, 4.2, uTime * 0.25)),
    snoise(aCentroid * 0.35 + vec3(29.1, 17.3, uTime * 0.25))
  ) * (1.45 * drift);

  // Part center shards radially so flying camera at [0, 0.4, 3.5 -> -18] sees clean shockwave tunnel
  vec2 fromLens = aCentroid.xy - vec2(0.0, 0.25);
  float lensDist = length(fromLens);
  vec2 lensDir = lensDist > 1e-4 ? fromLens / lensDist : vec2(1.0, 0.0);
  float corridorPush = exp(-lensDist * 0.38) * smoothstep(0.08, 0.55, s) * 4.6;

  vec3 centerPos = aCentroid
    + aVelocity * (impulse * 0.68 + drift * 0.52)
    + curlOffset
    + vec3(lensDir * corridorPush, 0.0);

  // Subtle mouse-ray kinetic brush on floating shards
  vec3 rayClosest;
  float dRay = rayDistance(centerPos, uMouseRayOrigin, uMouseRayDir, rayClosest);
  if (s > 0.02 && dRay < 3.2) {
    vec3 pushDir = safeNormalize(centerPos - rayClosest + vec3(0.0, 0.0, 0.15));
    float pushAmt = pow(1.0 - dRay / 3.2, 2.0) * s * 1.15;
    centerPos += pushDir * pushAmt;
  }

  vec3 finalPos = centerPos + rotatedVert;
  vec4 worldPos = modelMatrix * vec4(finalPos, 1.0);

  vWorldPos = worldPos.xyz;
  vWorldNormal = safeNormalize(mat3(modelMatrix) * rotatedNormal);

  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

export const SHATTER_CV_FRAGMENT = /* glsl */ `
${GLSL_COMMON}

uniform sampler2D uMap;
uniform float uShatter;
uniform float uFade;
uniform float uTime;

varying vec2 vUv;
varying vec3 vBary;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;
varying float vLocalShatter;
varying float vCrackHeat;
varying float vSeed;

void main() {
  if (uFade <= 0.002) discard;

  vec3 N = safeNormalize(vWorldNormal);
  if (!gl_FrontFacing) N = -N;
  vec3 V = safeNormalize(cameraPosition - vWorldPos);
  vec3 L = safeNormalize(vec3(0.35, 0.55, 0.85));

  float diff = max(dot(N, L), 0.0);
  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);

  vec3 baseCol;
  if (gl_FrontFacing) {
    vec4 tex = texture2D(uMap, vUv);
    // At uShatter == 0 keep crisp exact paper luminance; add dynamic 3D shading as shards tilt
    float shadeMix = smoothstep(0.0, 0.18, uShatter);
    float lit = mix(1.0, 0.58 + 0.46 * diff, shadeMix);
    baseCol = tex.rgb * lit + vec3(0.95, 0.82, 0.62) * fres * 0.22 * shadeMix;

    // Carbonize / darken paper slightly near late shatter as space plunges to obsidian
    float charMix = smoothstep(0.45, 0.95, vLocalShatter) * 0.38;
    baseCol = mix(baseCol, vec3(0.07, 0.09, 0.13), charMix);
  } else {
    // Back of CV reveals dark etched silicon wafer substrate
    float traceA = smoothstep(0.46, 0.50, abs(fract((vUv.x + vUv.y) * 36.0) - 0.5));
    float traceB = smoothstep(0.47, 0.50, abs(fract((vUv.x * 24.0 - vUv.y * 24.0)) - 0.5));
    vec3 wafer = vec3(0.035, 0.045, 0.068) * (0.55 + 0.65 * diff);
    vec3 copperTrace = mix(vec3(0.36, 0.67, 0.92), vec3(0.95, 0.79, 0.54), vSeed);
    baseCol = wafer + copperTrace * (traceA * 0.26 + traceB * 0.16) + copperTrace * fres * 0.38;
  }

  // Anti-aliased glowing molten tungsten / sapphire fracture edges via screen-space derivatives
  vec3 dBary = max(fwidth(vBary), vec3(1e-4));
  vec3 edgeSmooth = smoothstep(vec3(0.0), dBary * (1.35 + 1.15 * vCrackHeat), vBary);
  float edgeMask = 1.0 - min(min(edgeSmooth.x, edgeSmooth.y), edgeSmooth.z);

  float crackAppear = smoothstep(0.002, 0.035, uShatter);
  vec3 tungsten = vec3(1.22, 0.92, 0.54); // #F2C98A warm molten edge
  vec3 sapphire = vec3(0.42, 0.78, 1.16); // #5CABEA electric silicon edge
  vec3 edgeColor = mix(tungsten, sapphire, smoothstep(0.25, 0.85, fract(vSeed * 3.7 + vUv.x * 0.4)));

  float edgeEnergy = crackAppear * (0.42 + 0.78 * vCrackHeat + 0.35 * sin(uTime * 6.0 + vSeed * 25.0) * vCrackHeat);
  vec3 finalColor = mix(baseCol, edgeColor, clamp(edgeMask * edgeEnergy, 0.0, 1.0));
  finalColor += edgeColor * edgeMask * vCrackHeat * 0.42;

  float alpha = uFade * (1.0 - 0.15 * smoothstep(0.82, 1.0, vLocalShatter));
  gl_FragColor = vec4(finalColor, alpha);
}
`;

/* ============================================================================
 * ACT 1 — FERRO-SILICON VOLUMETRIC CORE SHADER
 * ========================================================================== */
export const FERRO_CORE_VERTEX = /* glsl */ `
${GLSL_COMMON}

uniform float uTime;
uniform float uProgress;
uniform vec3 uMouseRayOrigin;
uniform vec3 uMouseRayDir;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying float vDisplacement;
varying float vMagneticPull;
varying float vFacet;

float sampleFerroDisplacement(vec3 unitDir, out float magOut, out float facetOut) {
  // Base crystalline silicon harmonic facets + liquid ferrofluid breathing
  float t = uTime * 0.38;
  float n1 = snoise(unitDir * 2.15 + vec3(t * 0.55, -t * 0.42, t * 0.31));
  float n2 = snoise(unitDir * 4.60 - vec3(t * 0.70, t * 0.50, -t * 0.62));
  float ridge = 1.0 - abs(n2);
  float crystal = pow(clamp(ridge, 0.0, 1.0), 2.4);

  // Standing harmonic lobes
  float harmonic = sin(unitDir.x * 6.0 + t) * cos(unitDir.y * 6.0 - t * 0.8) * sin(unitDir.z * 6.0 + t * 0.6);

  float baseDisp = n1 * 0.24 + crystal * 0.26 + harmonic * 0.07;

  // World-space surface estimate for mouse-ray Rosensweig magnetic spike attraction
  vec3 approxWorld = (modelMatrix * vec4(unitDir * 3.2, 1.0)).xyz;
  vec3 closestPt;
  float dRay = rayDistance(approxWorld, uMouseRayOrigin, uMouseRayDir, closestPt);

  float magMask = smoothstep(2.85, 0.25, dRay);
  // Concentric ferrofluid spike lattice pulled along magnetic flux lines
  float spikeWave = snoise(unitDir * 9.5 + vec3(0.0, 0.0, uTime * 1.4));
  float rosensweig = pow(clamp(0.55 + 0.45 * sin(dRay * 5.2 - uTime * 3.2) + spikeWave * 0.55, 0.0, 1.0), 2.6);
  float magDisp = magMask * (0.18 + 0.58 * rosensweig);

  magOut = magMask * pow(rosensweig, 1.5);
  facetOut = crystal;
  return baseDisp + magDisp;
}

void main() {
  vec3 unitDir = safeNormalize(position);
  float baseRadius = length(position);

  float mag0, facet0;
  float d0 = sampleFerroDisplacement(unitDir, mag0, facet0);

  // Orthogonal tangent frame on sphere for accurate perturbed normals
  vec3 refAxis = abs(unitDir.y) < 0.92 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 tanU = safeNormalize(cross(refAxis, unitDir));
  vec3 tanV = safeNormalize(cross(unitDir, tanU));

  float eps = 0.016;
  vec3 dirU = safeNormalize(unitDir + tanU * eps);
  vec3 dirV = safeNormalize(unitDir + tanV * eps);

  float dummyA, dummyB;
  float dU = sampleFerroDisplacement(dirU, dummyA, dummyB);
  float dV = sampleFerroDisplacement(dirV, dummyA, dummyB);

  vec3 p0 = unitDir * (baseRadius + d0);
  vec3 pU = dirU * (baseRadius + dU);
  vec3 pV = dirV * (baseRadius + dV);

  vec3 localNormal = safeNormalize(cross(pU - p0, pV - p0));
  if (dot(localNormal, unitDir) < 0.0) localNormal = -localNormal;

  vec4 worldPos = modelMatrix * vec4(p0, 1.0);
  vWorldPos = worldPos.xyz;
  vWorldNormal = safeNormalize(mat3(modelMatrix) * localNormal);
  vDisplacement = d0;
  vMagneticPull = mag0;
  vFacet = facet0;

  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

export const FERRO_CORE_FRAGMENT = /* glsl */ `
${GLSL_COMMON}

uniform float uTime;
uniform float uVisibility;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying float vDisplacement;
varying float vMagneticPull;
varying float vFacet;

void main() {
  if (uVisibility <= 0.002) discard;

  vec3 N = safeNormalize(vWorldNormal);
  vec3 V = safeNormalize(cameraPosition - vWorldPos);
  vec3 R = reflect(-V, N);

  // Analytic dark architectural studio reflection (liquid obsidian chrome)
  float skyGrad = smoothstep(-0.45, 0.85, R.y);
  float studioStripA = smoothstep(0.76, 0.96, sin(R.x * 3.4 + R.y * 2.1));
  float studioStripB = smoothstep(0.82, 0.98, cos(R.z * 4.0 - R.y * 1.8));

  vec3 obsidianBase = mix(vec3(0.018, 0.024, 0.036), vec3(0.065, 0.088, 0.132), skyGrad);
  obsidianBase += vec3(0.24, 0.36, 0.52) * studioStripA * 0.38;
  obsidianBase += vec3(0.45, 0.38, 0.28) * studioStripB * 0.26;

  // Dual directional specular highlights (key sapphire-ivory + rim warm tungsten)
  vec3 L1 = safeNormalize(vec3(-0.55, 0.68, 0.48));
  vec3 L2 = safeNormalize(vec3(0.68, -0.22, -0.65));
  vec3 H1 = safeNormalize(L1 + V);
  vec3 H2 = safeNormalize(L2 + V);

  float spec1 = pow(max(dot(N, H1), 0.0), 96.0);
  float spec2 = pow(max(dot(N, H2), 0.0), 54.0);

  // Multi-spectral Fresnel rim (sapphire -> ivory -> warm tungsten)
  float ndotv = max(dot(N, V), 0.0);
  float fresnel = pow(1.0 - ndotv, 5.0);
  float rimTight = pow(1.0 - ndotv, 7.5);

  vec3 sapphire = vec3(0.36, 0.67, 0.92); // #5CABEA
  vec3 ivory    = vec3(0.95, 0.91, 0.86); // #F2E9DC
  vec3 tungsten = vec3(0.95, 0.79, 0.54); // #F2C98A

  vec3 rimPalette = mix(sapphire, tungsten, smoothstep(-0.35, 0.65, N.x * 0.7 + N.y * 0.4));
  rimPalette = mix(rimPalette, ivory, rimTight * 0.55);

  // Subsurface silicon ridge & magnetic Rosensweig spike luminescence (kept well below whiteout)
  float ridgeGlow = smoothstep(0.24, 0.68, vDisplacement) * 0.14 + pow(vFacet, 2.6) * 0.10;
  vec3 coreGlow = mix(sapphire, tungsten, clamp(vMagneticPull * 1.15, 0.0, 1.0));

  vec3 col = obsidianBase;
  col += ivory * spec1 * 0.54;
  col += tungsten * spec2 * 0.24;
  col += rimPalette * fresnel * 0.48;
  col += coreGlow * (ridgeGlow + pow(vMagneticPull, 1.8) * 0.18);

  // Soft-shoulder HDR clamp: preserves rich liquid-mercury ripples (< 0.62) and caps specular/rims <= 0.95
  vec3 excess = max(col - vec3(0.62), vec3(0.0));
  col = min(col, vec3(0.62)) + excess / (1.0 + excess * 2.35);

  col *= uVisibility;
  gl_FragColor = vec4(col, uVisibility);
}
`;

/* ============================================================================
 * ACT 2 — INFINITE ANTI-ALIASED GLSL MICRO-GRID & CIRCUIT FLOOR (y = -4.5)
 * ========================================================================== */
export const MICRO_GRID_VERTEX = /* glsl */ `
varying vec3 vWorldPos;

void main() {
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPos.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

export const MICRO_GRID_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uProgress;
uniform vec3 uCameraPos;
uniform float uVisibility;

varying vec3 vWorldPos;

float gridLineAA(vec2 coord, float spacing, float thicknessPx) {
  vec2 scaled = coord / spacing;
  vec2 deriv = max(fwidth(scaled), vec2(1e-4));
  vec2 dist = abs(fract(scaled - 0.5) - 0.5) / deriv;
  float d = min(dist.x, dist.y);
  return 1.0 - smoothstep(thicknessPx * 0.45, thicknessPx * 1.45, d);
}

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  if (uVisibility <= 0.002) discard;

  vec2 xz = vWorldPos.xz;
  float camDist = length(xz - uCameraPos.xz);

  // Smooth distance envelope + front/rear world horizon fade
  float radialFade = 1.0 - smoothstep(32.0, 145.0, camDist);
  float zFrontFade = smoothstep(2.0, -12.0, xz.y);
  float zBackFade  = 1.0 - smoothstep(-575.0, -622.0, xz.y);
  float env = radialFade * zFrontFade * zBackFade * uVisibility;

  if (env <= 0.003) discard;

  // 1) Multi-scale anti-aliased Cartesian grid
  float fineGrid  = gridLineAA(xz, 1.0, 0.85) * (1.0 - smoothstep(14.0, 48.0, camDist));
  float bayGrid   = gridLineAA(xz, 5.0, 1.05);
  float majorGrid = gridLineAA(xz, 20.0, 1.35);

  // 2) Precision Swiss fiducial crosshairs (+) at 5m intersections
  vec2 bayLocal = fract(xz / 5.0 + 0.5) - 0.5; // [-0.5, 0.5] -> [-2.5m, 2.5m]
  vec2 bayMeters = abs(bayLocal * 5.0);
  float crossArm = step(max(bayMeters.x, bayMeters.y), 0.24);
  float crossLine = gridLineAA(xz, 5.0, 1.55) * crossArm * (1.0 - smoothstep(18.0, 68.0, camDist));

  // 3) Isometric 45-degree PCB / optical interconnect traces in central corridor
  vec2 isoCoord = vec2(xz.x + xz.y, xz.x - xz.y) * 0.70710678;
  vec2 cellId = floor(xz / 5.0);
  float cellRand = hash21(cellId);
  float corridorMask = 1.0 - smoothstep(6.0, 26.0, abs(xz.x));
  float isoMask = step(0.58, cellRand) * corridorMask;
  float isoTrace = gridLineAA(isoCoord, 2.5, 0.90) * isoMask * (1.0 - smoothstep(22.0, 78.0, camDist));

  // 4) High-velocity deterministic U4 data-bus pulses streaming along -Z & lateral feeds
  float busLane = exp(-pow(abs(fract(xz.x / 2.5 + 0.5) - 0.5) * 18.0, 2.0)) * corridorMask;
  float laneSeed = hash21(vec2(floor(xz.x / 2.5), 7.0));
  float speed = 18.0 + laneSeed * 26.0;
  float packetWaveA = pow(max(0.0, sin(xz.y * 0.14 + uTime * speed * 0.18 + laneSeed * 6.2831)), 22.0);
  float packetWaveB = pow(max(0.0, sin(xz.y * 0.09 - uTime * speed * 0.13 + laneSeed * 11.7)), 28.0);
  float busPulse = busLane * (packetWaveA + packetWaveB * 0.75) * bayGrid;

  // Lateral cathedral & monolith branch pulses
  float lateralWave = pow(max(0.0, sin(abs(xz.x) * 0.55 - uTime * 3.8 + floor(xz.y / 20.0) * 1.7)), 18.0);
  float lateralPulse = majorGrid * lateralWave * smoothstep(28.0, 2.0, abs(xz.x)) * 0.65;

  vec3 slateLine = vec3(0.11, 0.16, 0.24);
  vec3 sapphire  = vec3(0.36, 0.67, 0.92);
  vec3 tungsten  = vec3(0.95, 0.79, 0.54);
  vec3 ivory     = vec3(0.92, 0.90, 0.86);

  vec3 col = vec3(0.0);
  col += slateLine * (fineGrid * 0.26 + bayGrid * 0.52 + isoTrace * 0.42);
  col += mix(slateLine, sapphire, 0.48) * majorGrid * 0.68;
  col += ivory * crossLine * 0.55;
  col += mix(sapphire, tungsten, step(0.62, laneSeed)) * busPulse * 1.15;
  col += tungsten * lateralPulse * 0.85;

  float alpha = clamp(
    (fineGrid * 0.22 + bayGrid * 0.46 + majorGrid * 0.68 + isoTrace * 0.36 + crossLine * 0.65 + busPulse * 0.95 + lateralPulse * 0.75) * env,
    0.0,
    0.96
  );

  gl_FragColor = vec4(col * env, alpha);
}
`;

/* ============================================================================
 * ACTS 3, 4 & 5 — HOLOGRAPHIC WAVEGUIDE / PHASED-ARRAY / SPECTRAL STELE SHADER
 * ========================================================================== */
export const HOLO_WAVE_VERTEX = /* glsl */ `
uniform float uTime;
uniform float uWaveAmp;
uniform float uWaveFreq;
uniform float uMode;

varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying float vWaveVal;

void main() {
  vUv = uv;
  vec3 pos = position;
  vec3 norm = normal;

  float w = 0.0;
  if (uMode > 0.5 && uMode < 1.5) {
    // Mode 1: NB-IoT hexagonal radial interference lattice
    float r1 = length(pos.xy - vec2(-0.65, 0.35));
    float r2 = length(pos.xy - vec2(0.65, -0.35));
    float r3 = length(pos.xy - vec2(0.0, 0.55));
    w = (sin(r1 * uWaveFreq - uTime * 3.2) + sin(r2 * uWaveFreq - uTime * 2.8) + sin(r3 * uWaveFreq - uTime * 3.5)) / 3.0;
    pos.z += w * uWaveAmp;
  } else if (uMode >= 1.5) {
    // Mode 2: VR-Slicer spike-to-laminar wave transformation along X
    float laminarBlend = smoothstep(-0.12, 0.22, uv.x - 0.5);
    float chaoticSpike = pow(abs(sin(uv.x * 26.0 - uTime * 5.2) * cos(uv.y * 9.0 + uTime * 3.1)), 3.0) * 1.35;
    float smoothLaminar = sin(uv.x * 10.0 - uTime * 4.2) * 0.22;
    w = mix(chaoticSpike, smoothLaminar, laminarBlend);
    pos.z += w * uWaveAmp;
  } else {
    // Mode 0: SDN flat waveguide subtle harmonic ripple
    w = sin((uv.x + uv.y) * uWaveFreq - uTime * 2.6);
    pos.z += w * uWaveAmp;
  }

  vWaveVal = w;
  vec4 worldPos = modelMatrix * vec4(pos, 1.0);
  vWorldPos = worldPos.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * norm + vec3(1e-6));
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

export const HOLO_WAVE_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform float uIntensity;
uniform float uMode;

varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying float vWaveVal;

void main() {
  vec2 centered = vUv - 0.5;
  vec2 dUv = max(fwidth(vUv), vec2(1e-4));

  // Crisp outer rectangular frame border
  vec2 borderDist = (0.5 - abs(centered)) / dUv;
  float borderLine = 1.0 - smoothstep(1.0, 2.6, min(borderDist.x, borderDist.y));

  // Scanline / hexagonal / laminar contour isolines
  float gridPattern = 0.0;
  if (uMode > 0.5 && uMode < 1.5) {
    // Hex-inspired triangular lattice lines
    vec2 p = centered * 11.0;
    float l1 = abs(fract(p.y) - 0.5);
    float l2 = abs(fract(p.x * 0.866025 + p.y * 0.5) - 0.5);
    float l3 = abs(fract(p.x * 0.866025 - p.y * 0.5) - 0.5);
    float hexD = min(min(l1, l2), l3);
    gridPattern = 1.0 - smoothstep(0.02, 0.085, hexD);
  } else {
    vec2 g = abs(fract(vUv * vec2(14.0, 10.0)) - 0.5) / (dUv * vec2(14.0, 10.0));
    gridPattern = (1.0 - smoothstep(0.6, 1.8, min(g.x, g.y))) * 0.55;
  }

  float waveHighlight = clamp(0.5 + 0.5 * vWaveVal, 0.0, 1.0);
  float sweep = pow(max(0.0, sin((vUv.y * 5.0 - uTime * 2.1))), 12.0);

  vec3 col = mix(uColorA, uColorB, waveHighlight);
  float lum = (0.14 + gridPattern * 0.45 + borderLine * 0.82 + sweep * 0.35 + abs(vWaveVal) * 0.35) * uIntensity;

  gl_FragColor = vec4(col * lum, clamp(lum * 0.88, 0.06, 0.92));
}
`;

/* ============================================================================
 * ACT 4 MONOLITH 07 — ACEMAP 2,208-TOPIC KNOWLEDGE GALAXY SPARK SHADER
 * ========================================================================== */
export const GALAXY_SPARK_VERTEX = /* glsl */ `
${GLSL_COMMON}

attribute vec3 aBasePos;
attribute vec3 aClusterColor;
attribute float aTopicSeed;

uniform float uTime;
uniform float uFocusBoost;

varying vec3 vColor;
varying float vPulse;

void main() {
  // Force-directed gentle orbital breathing around central gateway [0, 2.2, -375]
  float angle = uTime * (0.14 + 0.12 * fract(aTopicSeed * 7.13));
  vec3 orbited = rotateAxis(aBasePos, vec3(0.18, 1.0, 0.08), angle);

  // Synaptic citation pulse propagating through the 19-discipline topology
  float r = length(aBasePos);
  float wave = sin(r * 2.6 - uTime * 2.4 + aTopicSeed * 6.2831);
  float pulse = pow(max(0.0, wave), 6.0);

  float scale = (0.022 + 0.018 * fract(aTopicSeed * 13.7)) * (1.0 + 0.45 * pulse + 0.25 * uFocusBoost);
  vec3 transformed = orbited + position * scale;

  vColor = aClusterColor;
  vPulse = pulse;

  gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.0);
}
`;

export const GALAXY_SPARK_FRAGMENT = /* glsl */ `
uniform float uFocusBoost;

varying vec3 vColor;
varying float vPulse;

void main() {
  float gain = 0.72 + 0.52 * vPulse + 0.22 * uFocusBoost;
  gl_FragColor = vec4(vColor * gain, 0.94);
}
`;

/* ============================================================================
 * MATERIAL FACTORIES
 * ========================================================================== */
export function createShatterMaterial(cvTexture) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: cvTexture },
      uShatter: { value: 0.0 },
      uProgress: { value: 0.0 },
      uTime: { value: 0.0 },
      uFade: { value: 1.0 },
      uMouseRayOrigin: { value: new THREE.Vector3(0, 0, 11.5) },
      uMouseRayDir: { value: new THREE.Vector3(0, 0, -1) },
    },
    vertexShader: SHATTER_CV_VERTEX,
    fragmentShader: SHATTER_CV_FRAGMENT,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: true,
  });
}

export function createFerroCoreMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0.0 },
      uProgress: { value: 0.0 },
      uVisibility: { value: 1.0 },
      uMouseRayOrigin: { value: new THREE.Vector3(0, 0, 11.5) },
      uMouseRayDir: { value: new THREE.Vector3(0, 0, -1) },
    },
    vertexShader: FERRO_CORE_VERTEX,
    fragmentShader: FERRO_CORE_FRAGMENT,
    transparent: true,
    depthWrite: true,
  });
}

export function createMicroGridMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0.0 },
      uProgress: { value: 0.0 },
      uCameraPos: { value: new THREE.Vector3(0, 0, 11.5) },
      uVisibility: { value: 1.0 },
    },
    vertexShader: MICRO_GRID_VERTEX,
    fragmentShader: MICRO_GRID_FRAGMENT,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

export function createHoloWaveMaterial({
  colorA = '#5cabea',
  colorB = '#f2c98a',
  waveAmp = 0.08,
  waveFreq = 7.0,
  mode = 0.0,
  intensity = 0.95,
} = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0.0 },
      uColorA: { value: new THREE.Color(colorA) },
      uColorB: { value: new THREE.Color(colorB) },
      uWaveAmp: { value: waveAmp },
      uWaveFreq: { value: waveFreq },
      uMode: { value: mode },
      uIntensity: { value: intensity },
    },
    vertexShader: HOLO_WAVE_VERTEX,
    fragmentShader: HOLO_WAVE_FRAGMENT,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
}

export function createGalaxySparkMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0.0 },
      uFocusBoost: { value: 0.0 },
    },
    vertexShader: GALAXY_SPARK_VERTEX,
    fragmentShader: GALAXY_SPARK_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}
