/**
 * THE LAST BORING PORTFOLIO v2 — JINGHAO ZHAO (jz.)
 * src/app.js — Synchronized Dual-Renderer Engine (WebGLRenderer + CSS3DRenderer),
 * Monotone Hermite Camera Spline with Aerodynamic Roll Banking, Act 00 3-Beat
 * Subversion Choreography & Studio Optical Post-Processing.
 */

import * as THREE from 'three';
import { CSS3DRenderer } from 'three/addons/renderers/CSS3DRenderer.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

import {
  CHAPTERS,
  NAV_STOPS,
  CAMERA_WAYPOINTS,
  SPATIAL_ANCHORS,
} from './choreography.js';
import { createPBRWorld } from './pbr-world.js';
import { createScaleHorizon } from './scale-horizon.js';
import { createSpatialDOM } from './spatial-dom.js';
import { createAudioLux } from './audio-lux.js';

/* ============================================================================
 * MATH & INTERPOLATION UTILITIES (ZERO-NaN GUARANTEED)
 * ========================================================================== */

const clamp = (v, min, max) =>
  Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : min;

const lerp = (a, b, t) => a + (b - a) * t;

const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / Math.max(1e-6, e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

const damp = (current, target, lambda, dt) =>
  lerp(current, target, 1 - Math.exp(-lambda * Math.max(0, dt)));

function parseHashProgress(hashStr) {
  if (!hashStr) return null;
  const match = String(hashStr).match(/[#&?]p=([0-9]*\.?[0-9]+)/i);
  if (!match) return null;
  const val = parseFloat(match[1]);
  return Number.isFinite(val) ? clamp(val, 0, 1) : null;
}

function resolveChapterIndex(progress) {
  const p = clamp(progress, 0, 1);
  for (let i = 0; i < CHAPTERS.length; i++) {
    const [lo, hi] = CHAPTERS[i].range;
    if (p >= lo && (p < hi || i === CHAPTERS.length - 1)) {
      return i;
    }
  }
  return 0;
}

/* ============================================================================
 * MONOTONE FRITSCH-CARLSON HERMITE -> 1,001-SAMPLE CAMERA SPLINE + BANK LUT
 * Guarantees 1:1 alignment between t in [0, 1] and SPATIAL_ANCHORS.
 * ========================================================================== */

function buildCameraSpline(waypoints) {
  const N = waypoints.length;
  const ts = waypoints.map((w) => w.t);

  function buildMonotoneHermite(getter) {
    const ys = waypoints.map(getter);
    const slopes = new Array(N - 1);
    for (let i = 0; i < N - 1; i++) {
      const h = Math.max(1e-6, ts[i + 1] - ts[i]);
      slopes[i] = (ys[i + 1] - ys[i]) / h;
    }

    const m = new Array(N);
    m[0] = slopes[0];
    m[N - 1] = slopes[N - 2];

    for (let i = 1; i < N - 1; i++) {
      const s0 = slopes[i - 1];
      const s1 = slopes[i];
      if (s0 * s1 <= 0) {
        m[i] = 0;
      } else {
        const h0 = Math.max(1e-6, ts[i] - ts[i - 1]);
        const h1 = Math.max(1e-6, ts[i + 1] - ts[i]);
        const w1 = 2 * h1 + h0;
        const w2 = h1 + 2 * h0;
        m[i] = (w1 + w2) / (w1 / s0 + w2 / s1);
      }
    }

    return function evalChannel(tQuery) {
      const t = clamp(tQuery, 0, 1);
      if (t <= ts[0]) return ys[0];
      if (t >= ts[N - 1]) return ys[N - 1];

      let lo = 0;
      let hi = N - 1;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (ts[mid] <= t) lo = mid;
        else hi = mid;
      }

      const h = Math.max(1e-6, ts[hi] - ts[lo]);
      const u = clamp((t - ts[lo]) / h, 0, 1);
      const u2 = u * u;
      const u3 = u2 * u;

      const h00 = 2 * u3 - 3 * u2 + 1;
      const h10 = u3 - 2 * u2 + u;
      const h01 = -2 * u3 + 3 * u2;
      const h11 = u3 - u2;

      return h00 * ys[lo] + h10 * h * m[lo] + h01 * ys[hi] + h11 * h * m[hi];
    };
  }

  const evalPosX = buildMonotoneHermite((w) => w.pos[0]);
  const evalPosY = buildMonotoneHermite((w) => w.pos[1]);
  const evalPosZ = buildMonotoneHermite((w) => w.pos[2]);
  const evalLookX = buildMonotoneHermite((w) => w.look[0]);
  const evalLookY = buildMonotoneHermite((w) => w.look[1]);
  const evalLookZ = buildMonotoneHermite((w) => w.look[2]);
  const evalFov = buildMonotoneHermite((w) => w.fov);
  const evalBank = buildMonotoneHermite((w) => w.bank || 0);

  const LUT_STEPS = 1000;
  const posPoints = new Array(LUT_STEPS + 1);
  const lookPoints = new Array(LUT_STEPS + 1);
  const fovLUT = new Float32Array(LUT_STEPS + 1);
  const bankLUT = new Float32Array(LUT_STEPS + 1);

  for (let i = 0; i <= LUT_STEPS; i++) {
    const t = i / LUT_STEPS;
    posPoints[i] = new THREE.Vector3(evalPosX(t), evalPosY(t), evalPosZ(t));
    lookPoints[i] = new THREE.Vector3(evalLookX(t), evalLookY(t), evalLookZ(t));
    fovLUT[i] = evalFov(t);
    bankLUT[i] = evalBank(t);
  }

  const posCurve = new THREE.CatmullRomCurve3(posPoints, false, 'catmullrom', 0.5);
  const lookCurve = new THREE.CatmullRomCurve3(lookPoints, false, 'catmullrom', 0.5);

  const outPos = new THREE.Vector3();
  const outLook = new THREE.Vector3();

  return {
    posCurve,
    lookCurve,
    sample(tRaw) {
      const t = clamp(tRaw, 0, 1);
      posCurve.getPoint(t, outPos);
      lookCurve.getPoint(t, outLook);

      const fIdx = t * LUT_STEPS;
      const i0 = Math.min(LUT_STEPS, Math.floor(fIdx));
      const i1 = Math.min(LUT_STEPS, i0 + 1);
      const frac = fIdx - i0;

      const fov = lerp(fovLUT[i0], fovLUT[i1], frac);
      const bank = lerp(bankLUT[i0], bankLUT[i1], frac);

      // Lateral curve slope dx/dt for subtle velocity-coupled aerodynamic banking
      const iPrev = Math.max(0, i0 - 2);
      const iNext = Math.min(LUT_STEPS, i0 + 2);
      const dx = posPoints[iNext].x - posPoints[iPrev].x;

      if (!Number.isFinite(outPos.x)) outPos.set(0, 0, 12);
      if (!Number.isFinite(outLook.x)) outLook.set(0, 0, 0);

      return {
        pos: outPos,
        look: outLook,
        fov: Number.isFinite(fov) ? fov : 43,
        bank: Number.isFinite(bank) ? bank : 0,
        lateralSlope: Number.isFinite(dx) ? clamp(dx * 0.12, -1, 1) : 0,
      };
    },
  };
}

/* ============================================================================
 * STUDIO OPTICAL GRADE PASS (ShaderPass)
 * - Velocity-proportional micro chromatic edge dispersion
 * - Shadow-floor-preserving ACES Filmic Tone Mapping (exposure 1.04) -> sRGB
 * - Subtle anamorphic optical vignette + ultra-fine animated 35mm silver grain
 * ========================================================================== */

const OpticalGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0.0 },
    uVelocity: { value: 0.0 },
    uVignette: { value: 0.28 },
    uExposure: { value: 1.04 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uVelocity;
    uniform float uVignette;
    uniform float uExposure;

    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    vec3 rrtAndOdtFit(vec3 v) {
      vec3 a = max(vec3(0.0), v * (v + 0.0245786) - 0.000090537);
      vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
      return a / b;
    }

    vec3 acesFilmicStudio(vec3 linearCol, float exposure) {
      const mat3 ACESInput = mat3(
        vec3(0.59719, 0.07600, 0.02840),
        vec3(0.35458, 0.90834, 0.13383),
        vec3(0.04823, 0.01566, 0.83777)
      );
      const mat3 ACESOutput = mat3(
        vec3( 1.60475, -0.10208, -0.00327),
        vec3(-0.53108,  1.10813, -0.07276),
        vec3(-0.07367, -0.00605,  1.07602)
      );

      vec3 scaled = max(linearCol, vec3(0.0)) * (exposure / 0.6);
      vec3 mapped = ACESOutput * rrtAndOdtFit(ACESInput * scaled);
      mapped = clamp(mapped, 0.0, 1.0);

      // Preserve exact #060709 studio graphite background floor without shadow crush
      float peak = max(linearCol.r, max(linearCol.g, linearCol.b));
      float toeBlend = smoothstep(0.0015, 0.0195, peak);
      return mix(clamp(linearCol, 0.0, 1.0), mapped, toeBlend);
    }

    vec3 linearToSRGBExact(vec3 x) {
      vec3 c = clamp(x, 0.0, 1.0);
      vec3 lo = c * 12.92;
      vec3 hi = 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055;
      return mix(hi, lo, vec3(lessThanEqual(c, vec3(0.0031308))));
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float radial = length(centered * vec2(1.0, 0.72));
      float edgeMask = smoothstep(0.14, 0.88, radial);

      // Subtle optical edge dispersion proportional to camera flight velocity
      float disp = (0.00022 + clamp(uVelocity, 0.0, 1.0) * 0.0024) * edgeMask;
      vec2 dir = normalize(centered + vec2(1e-5, 0.0)) * vec2(disp, disp * 0.45);

      float rLin = texture2D(tDiffuse, clamp(vUv + dir, 0.0005, 0.9995)).r;
      vec2 gaLin = texture2D(tDiffuse, vUv).ga;
      float bLin = texture2D(tDiffuse, clamp(vUv - dir, 0.0005, 0.9995)).b;
      vec3 hdrLinear = vec3(rLin, gaLin.x, bLin);

      // Studio ACES Filmic tone mapping + exact IEC sRGB transfer
      vec3 col = linearToSRGBExact(acesFilmicStudio(hdrLinear, uExposure));

      // Subtle 2.39:1 anamorphic lens vignette
      vec2 anamorphic = centered * vec2(0.90, 1.28);
      float vig = 1.0 - uVignette * smoothstep(0.32, 1.06, length(anamorphic));
      col *= vig;

      // Ultra-fine animated 35mm silver-halide grain
      float seed = fract(uTime * 19.173);
      float grain = hash12(gl_FragCoord.xy + vec2(seed * 397.0, seed * 263.0)) - 0.5;
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      float grainWeight = mix(0.45, 0.75, smoothstep(0.02, 0.35, luma)) * (1.0 - 0.45 * smoothstep(0.7, 1.0, luma));
      col += grain * 0.0115 * grainWeight;

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `,
};

/* ============================================================================
 * ENGINE INITIALIZATION
 * ========================================================================== */

const lang = window.__LB_LANG__ === 'zh' ? 'zh' : 'en';
const content =
  lang === 'zh'
    ? (await import('./content-zh.js')).CONTENT_ZH
    : (await import('./content-en.js')).CONTENT_EN;

const webglLayer = document.getElementById('webgl-layer') || document.body;
const css3dLayer = document.getElementById('css3d-layer') || document.body;
const chromeRoot = document.getElementById('whisper-chrome') || document.body;

function readViewport() {
  const w = Math.max(1, window.innerWidth || document.documentElement.clientWidth || 1440);
  const h = Math.max(1, window.innerHeight || document.documentElement.clientHeight || 900);
  const aspect = w / h;
  const isCompact = w < 960 || aspect < 1.15;
  const dpr = Math.min(window.devicePixelRatio || 1, isCompact ? 1.5 : 2);
  return { w, h, dpr, aspect, isCompact };
}

let vp = readViewport();

// 1. WebGLRenderer (ACESFilmicToneMapping, exposure 1.04, #060709 studio void)
const renderer = new THREE.WebGLRenderer({
  antialias: false,
  powerPreference: 'high-performance',
  stencil: false,
  depth: true,
});
// Eliminate synchronous gl.getProgramInfoLog() pipeline flushes during shader linking (~30ms savings!)
renderer.debug.checkShaderErrors = false;
renderer.setPixelRatio(vp.dpr);
renderer.setSize(vp.w, vp.h);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.04;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setClearColor(0x060709, 1.0);
renderer.domElement.style.display = 'block';
renderer.domElement.style.width = '100%';
renderer.domElement.style.height = '100%';
renderer.domElement.style.touchAction = 'none';
webglLayer.appendChild(renderer.domElement);

// 2. Scene & Exponential Studio Fog (0.011 in gallery -> 0.00018 in Acts 07-08)
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x060709);
scene.fog = new THREE.FogExp2(0x060709, 0.011);

// 3. PerspectiveCamera (matrixWorld updated explicitly once per frame before both renderers)
const camera = new THREE.PerspectiveCamera(40, vp.aspect, 0.25, 9200);

// 4. EffectComposer: Adaptive MSAA (2x Mobile / 4x Desktop) HalfFloat HDR Target -> RenderPass -> UnrealBloomPass -> OpticalGradePass
const msaaSamples = renderer.capabilities.isWebGL2 ? (vp.isCompact ? 2 : 4) : 0;
const msaaTarget = new THREE.WebGLRenderTarget(
  Math.max(1, Math.floor(vp.w * vp.dpr)),
  Math.max(1, Math.floor(vp.h * vp.dpr)),
  {
    type: THREE.HalfFloatType,
    samples: msaaSamples,
  }
);
const composer = new EffectComposer(renderer, msaaTarget);
composer.setPixelRatio(vp.dpr);
composer.setSize(vp.w, vp.h);

const renderPass = new RenderPass(scene, camera);
composer.addPass(renderPass);

const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(vp.w, vp.h),
  0.36,
  0.52,
  0.86
);
bloomPass.strength = 0.36;
bloomPass.radius = 0.52;
bloomPass.threshold = 0.86;
composer.addPass(bloomPass);

const opticalGradePass = new ShaderPass(OpticalGradeShader);
opticalGradePass.material.toneMapped = false;
composer.addPass(opticalGradePass);

// 5. CSS3DRenderer (1:1 world-space typography synchronized with camera.matrixWorldInverse)
const cssScene = new THREE.Scene();
const cssRenderer = new CSS3DRenderer();
cssRenderer.setSize(vp.w, vp.h);

if (css3dLayer !== document.body) {
  css3dLayer.style.position = 'fixed';
  css3dLayer.style.inset = '0';
  css3dLayer.style.pointerEvents = 'none';
  css3dLayer.style.zIndex = '2';
}
cssRenderer.domElement.style.position = 'fixed';
cssRenderer.domElement.style.inset = '0';
cssRenderer.domElement.style.pointerEvents = 'none';
cssRenderer.domElement.style.zIndex = '2';
if (cssRenderer.domElement.firstElementChild) {
  cssRenderer.domElement.firstElementChild.style.pointerEvents = 'none';
}
css3dLayer.appendChild(cssRenderer.domElement);

/* ============================================================================
 * MASTER STATE & HASH-PROGRESS RESTORATION
 * ========================================================================== */

const initialHashP = parseHashProgress(window.location.hash);
const startInShattered = initialHashP !== null && initialHashP >= 0.085;
const startMidShatter =
  initialHashP !== null && initialHashP > 0.032 && initialHashP < 0.085;
const startInJam =
  initialHashP !== null && initialHashP > 0.002 && initialHashP <= 0.032;
const isColdSlide0Start = initialHashP === null || initialHashP <= 0.002;

const cameraSpline = buildCameraSpline(CAMERA_WAYPOINTS);
const audio = createAudioLux();
const pbrWorld = createPBRWorld(scene, renderer, {
  isCompact: vp.isCompact,
  deferBuild: isColdSlide0Start,
});
const scaleHorizon = createScaleHorizon(scene, {
  isCompact: vp.isCompact,
  deferBuild: isColdSlide0Start,
});

const state = {
  progress: initialHashP !== null ? initialHashP : 0.0,
  targetProgress: initialHashP !== null ? initialHashP : 0.0,
  velocity: 0.0,
  chapterIndex: resolveChapterIndex(initialHashP !== null ? initialHashP : 0.0),

  slidePhase:
    startInShattered || startMidShatter
      ? 'shattered'
      : startInJam
        ? 'jam'
        : 'idle',
  typedRatio:
    startInShattered || startMidShatter
      ? 1.0
      : startInJam
        ? clamp(initialHashP / 0.028, 0.25, 0.95)
        : 0.0,
  slideBreakAmount: startInShattered
    ? 1.0
    : startMidShatter
      ? Math.max(0.55, smoothstep(0.032, 0.085, initialHashP))
      : 0.0,

  autoIntroArmed: initialHashP === null || initialHashP <= 0.002,
  idleElapsed: 0.0,
  jamElapsed: startInJam ? clamp(initialHashP / 0.028, 0, 1) * 1.45 : 0.0,
  lastTickStep: -1,
  shatterTimer: startInShattered ? 1.5 : startMidShatter ? 0.65 : 0.0,
  shatterGlideActive: false,
  shatterGlideElapsed: 0.0,
  shatterGlideFrom: 0.028,

  autoPlaying: false,

  pointerActive: false,
  pointerTargetX: 0.0,
  pointerTargetY: 0.0,
  pointerSmoothX: 0.0,
  pointerSmoothY: 0.0,
  velocityBank: 0.0,
  currentBank: 0.0,
  lastUserInputTime: -10.0,
  detentArmed: false,

  time: 0.0,
  fps: 60.0,
};

if (state.slidePhase === 'shattered') {
  pbrWorld.triggerSlideBreak();
}

/* ============================================================================
 * TIME-SLICED BACKGROUND BUILD & WEBGL2 GPU PRE-WARMING ENGINE
 * Runs behind opaque #slide-curtain during Slide 0 dwell (1 small slice/frame)
 * using KHR_parallel_shader_compile (compileAsync) + 16x16 HalfFloat MSAA PSO
 * warm draws so ZERO shaders compile mid-shatter or on Act 01-08 entry!
 * ========================================================================== */

let criticalWarmReady = !isColdSlide0Start;
let allWarmReady = !isColdSlide0Start;
let composerWarmed = !isColdSlide0Start;
let fontsSettled = false;

if (typeof document !== 'undefined' && document.fonts && document.fonts.ready) {
  document.fonts.ready.then(() => {
    fontsSettled = true;
  }).catch(() => {
    fontsSettled = true;
  });
} else {
  fontsSettled = true;
}
// Cap font wait so slow CJK/CDN connections never stall Slide 0 auto-jam
setTimeout(() => {
  fontsSettled = true;
}, 1100);

let warmTarget = null;
function getWarmTarget() {
  if (!warmTarget) {
    warmTarget = new THREE.WebGLRenderTarget(16, 16, {
      type: THREE.HalfFloatType,
      samples: msaaSamples,
    });
  }
  return warmTarget;
}

function disposeWarmTarget() {
  if (warmTarget) {
    warmTarget.dispose();
    warmTarget = null;
  }
}

function compileBatchAsync(batch) {
  if (!batch || !batch.targets || batch.targets.length === 0) {
    return Promise.resolve();
  }
  const target = getWarmTarget();
  const prevTarget = renderer.getRenderTarget();
  batch.prepare?.();
  renderer.setRenderTarget(target);
  const promises = [];
  for (let i = 0; i < batch.targets.length; i++) {
    promises.push(renderer.compileAsync(batch.targets[i], camera, scene));
  }
  renderer.setRenderTarget(prevTarget);
  batch.restore?.();
  return Promise.all(promises).catch(() => {});
}

function drawBatchOffscreenWarm(batch) {
  if (!batch || !batch.targets || batch.targets.length === 0) return;
  const target = getWarmTarget();
  const prevTarget = renderer.getRenderTarget();

  // Save visibility of pbrWorld & scaleHorizon top-level non-light children
  const savedTop = [];
  const stashChildren = (grp) => {
    if (!grp) return;
    for (let i = 0; i < grp.children.length; i++) {
      const ch = grp.children[i];
      if (ch.isLight) continue;
      savedTop.push([ch, ch.visible]);
      ch.visible = false;
    }
  };
  stashChildren(pbrWorld.group);
  stashChildren(scaleHorizon.group);

  // Reveal ONLY batch.targets & all their descendants with frustumCulled=false for 16x16 PSO + VBO upload
  const savedNodes = [];
  for (let i = 0; i < batch.targets.length; i++) {
    const rootObj = batch.targets[i];
    let p = rootObj.parent;
    while (p && p !== scene) {
      savedNodes.push([p, p.visible, p.frustumCulled]);
      p.visible = true;
      p = p.parent;
    }
    rootObj.traverse((node) => {
      savedNodes.push([node, node.visible, node.frustumCulled]);
      node.visible = true;
      node.frustumCulled = false;
    });
  }

  batch.prepare?.();
  renderer.setRenderTarget(target);
  renderer.clear();
  renderer.render(scene, camera);
  renderer.setRenderTarget(prevTarget);
  batch.restore?.();

  for (let i = savedNodes.length - 1; i >= 0; i--) {
    const [node, vis, fc] = savedNodes[i];
    node.visible = vis;
    node.frustumCulled = fc;
  }
  for (let i = savedTop.length - 1; i >= 0; i--) {
    const [ch, vis] = savedTop[i];
    ch.visible = vis;
  }
}

function mergeBatches(a, b) {
  const targets = [...(a?.targets || []), ...(b?.targets || [])];
  return {
    targets,
    prepare() {
      a?.prepare?.();
      b?.prepare?.();
    },
    restore() {
      b?.restore?.();
      a?.restore?.();
    },
  };
}

function compilePostPassesAsync() {
  const quadGeo = new THREE.PlaneGeometry(2, 2);
  const orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const rtScene = new THREE.Scene();
  const rtMats = [
    bloomPass.materialHighPassFilter,
    ...(bloomPass.separableBlurMaterials || []),
    bloomPass.compositeMaterial,
    bloomPass.materialCopy,
    composer.copyPass?.material,
  ].filter(Boolean);
  for (let i = 0; i < rtMats.length; i++) {
    rtScene.add(new THREE.Mesh(quadGeo, rtMats[i]));
  }

  const screenScene = new THREE.Scene();
  if (opticalGradePass.material) {
    screenScene.add(new THREE.Mesh(quadGeo, opticalGradePass.material));
  }

  const prevTarget = renderer.getRenderTarget();
  const target = getWarmTarget();
  renderer.setRenderTarget(target);
  const p1 = renderer.compileAsync(rtScene, orthoCam, rtScene);
  renderer.setRenderTarget(null);
  const p2 = renderer.compileAsync(screenScene, orthoCam, screenScene);
  renderer.setRenderTarget(prevTarget);

  return Promise.all([p1, p2])
    .catch(() => {})
    .finally(() => {
      quadGeo.dispose();
    });
}

let cachedBatches = {};
let warmStepIdx = isColdSlide0Start ? 0 : 999;
let warmAsyncPending = false;

const WARM_PIPELINE = [
  // Phase 1: Critical Path FIRST (micro-sliced <=12ms each -> silky 60fps even during idle!)
  () => { pbrWorld.initEnvPrepare(); },
  () => { pbrWorld.initEnvTexture(); },
  () => { pbrWorld.initEnv(); },
  () => { pbrWorld.initMaterials(); },
  () => { pbrWorld.initCore(); },
  () => compilePostPassesAsync(),
  () => {
    pbrWorld.initAct00();
    scaleHorizon.initDust();
  },
  () => {
    cachedBatches.a0 = mergeBatches(
      pbrWorld.getWarmupBatch('act00'),
      scaleHorizon.getWarmupBatch('dust')
    );
    return compileBatchAsync(cachedBatches.a0);
  },
  () => {
    drawBatchOffscreenWarm(cachedBatches.a0);
    cachedBatches.a0 = null;
  },
  () => {
    if (!composerWarmed) {
      composer.render();
      composerWarmed = true;
    }
  },
  () => { pbrWorld.initAct01(); },
  () => {
    cachedBatches.a1 = pbrWorld.getWarmupBatch('act01');
    return compileBatchAsync(cachedBatches.a1);
  },
  () => {
    drawBatchOffscreenWarm(cachedBatches.a1);
    cachedBatches.a1 = null;
    criticalWarmReady = true;
  },
  () => { spatialDOM.prepareLayoutGroup('act01'); },

  // Phase 2: Granular Downstream Acts 02-08 + Compact Groups (<12ms per slice even at 4x CPU!)
  () => { pbrWorld.initAct02And03(); },
  () => {
    cachedBatches.a23 = pbrWorld.getWarmupBatch('act02_03');
    return compileBatchAsync(cachedBatches.a23);
  },
  () => {
    drawBatchOffscreenWarm(cachedBatches.a23);
    cachedBatches.a23 = null;
  },
  () => { spatialDOM.prepareLayoutGroup('act02_03'); },

  () => { pbrWorld.initAct04SeedGyro(); },
  () => { pbrWorld.initAct04FloraSonica(); },
  () => {
    cachedBatches.a4a = pbrWorld.getWarmupBatch('act04a');
    return compileBatchAsync(cachedBatches.a4a);
  },
  () => {
    drawBatchOffscreenWarm(cachedBatches.a4a);
    cachedBatches.a4a = null;
  },
  () => { spatialDOM.prepareLayoutGroup('act04a'); },

  () => { pbrWorld.initAct04VrAst(); },
  () => { pbrWorld.initAct04Acemap(); },
  () => { pbrWorld.initAct05And06(); },
  () => {
    cachedBatches.a4b = pbrWorld.getWarmupBatch('act04b_06');
    return compileBatchAsync(cachedBatches.a4b);
  },
  () => {
    drawBatchOffscreenWarm(cachedBatches.a4b);
    cachedBatches.a4b = null;
  },
  () => { spatialDOM.prepareLayoutGroup('act04b'); },
  () => { spatialDOM.prepareLayoutGroup('act05_06'); },

  () => { scaleHorizon.initPlanetAndRings(); },
  () => { scaleHorizon.initShardsPart1(); },
  () => { scaleHorizon.initShardsPart2(); },
  () => {
    cachedBatches.hor = scaleHorizon.getWarmupBatch('horizon');
    return compileBatchAsync(cachedBatches.hor);
  },
  () => {
    drawBatchOffscreenWarm(cachedBatches.hor);
    cachedBatches.hor = null;
  },
  () => { spatialDOM.prepareLayoutGroup('act07_08'); },
  () => { audio.prewarmImpulse(); },
  () => {
    disposeWarmTarget();
    allWarmReady = true;
  },
];

function ensureCriticalBuiltSync() {
  pbrWorld.initEnvPrepare();
  pbrWorld.initEnvTexture();
  pbrWorld.initEnv();
  pbrWorld.initMaterials();
  pbrWorld.initCore();
  pbrWorld.initAct00And01();
  scaleHorizon.initDust();
  // Do NOT skip async compile/warm steps so Act 00/01 still warm cleanly during jam!
  if (warmStepIdx < 5) warmStepIdx = 5;
}

function ensureAllBuiltSync() {
  pbrWorld.ensureAllBuilt();
  scaleHorizon.ensureAllBuilt();
  spatialDOM.prepareWorldLayout();
  criticalWarmReady = true;
  allWarmReady = true;
  composerWarmed = true;
  warmStepIdx = WARM_PIPELINE.length;
  disposeWarmTarget();
}

function pumpWarmPipeline() {
  if (allWarmReady || warmAsyncPending || warmStepIdx >= WARM_PIPELINE.length) return;
  // Pause non-critical Act 02-08 warmup during the high-motion jam -> shatter dive,
  // while still letting Act 00/01 critical async compile finish if user clicked early!
  if (criticalWarmReady && (state.slidePhase === 'jam' || (state.slidePhase === 'shattered' && state.progress < 0.115))) {
    return;
  }
  const fn = WARM_PIPELINE[warmStepIdx++];
  const res = fn();
  if (res && typeof res.then === 'function') {
    warmAsyncPending = true;
    res.then(() => {
      warmAsyncPending = false;
    });
  }
}

/* ============================================================================
 * ACT 00 3-BEAT CHOREOGRAPHY & NAVIGATION CONTROLLERS
 * ========================================================================== */

function enterSlideJam() {
  if (state.slidePhase !== 'idle') return;
  if (!criticalWarmReady) {
    ensureCriticalBuiltSync();
  }
  state.slidePhase = 'jam';
  state.jamElapsed = 0.0;
  state.lastTickStep = -1;
  state.autoIntroArmed = true;
  // Swing camera physically off-axis to [-3.4, 1.35, 15.2] revealing Slide 1 in 3D space!
  state.targetProgress = Math.max(state.targetProgress, 0.028);
  audio.playSlideJam();
}

function triggerBreak(destinationT = CHAPTERS[1].stop) {
  const dest = clamp(Number.isFinite(destinationT) ? destinationT : CHAPTERS[1].stop, 0.088, 1.0);
  if (!criticalWarmReady) {
    ensureCriticalBuiltSync();
  }
  if (dest > 0.16 && !allWarmReady) {
    ensureAllBuiltSync();
  }
  if (state.slidePhase !== 'shattered') {
    state.slidePhase = 'shattered';
    state.typedRatio = 1.0;
    state.shatterTimer = Math.max(state.shatterTimer, 0.02);
    state.slideBreakAmount = Math.max(state.slideBreakAmount, 0.02);
    audio.playPorcelainShatter();
    pbrWorld.triggerSlideBreak();
  }

  // Smoothly glide camera through the bursting shards (t = 0.058) to Act 01 (t = 0.125)
  if (state.progress < 0.095 && dest <= 0.14) {
    state.shatterGlideActive = true;
    state.shatterGlideElapsed = 0.0;
    state.shatterGlideFrom = state.progress;
    state.targetProgress = Math.max(state.targetProgress, 0.036);
  } else {
    state.shatterGlideActive = false;
    state.targetProgress = Math.max(state.targetProgress, dest);
  }
  return state.slidePhase;
}

function setProgress(pRaw, immediate = false) {
  const p = clamp(Number(pRaw) || 0, 0, 1);
  if (p > 0.002 && !allWarmReady) {
    ensureAllBuiltSync();
  }
  state.autoPlaying = false;
  state.shatterGlideActive = false;
  state.detentArmed = false;
  state.lastUserInputTime = state.time;

  if (p <= 0.002) {
    state.slidePhase = 'idle';
    state.typedRatio = 0.0;
    state.slideBreakAmount = 0.0;
    state.idleElapsed = 0.0;
    state.jamElapsed = 0.0;
    state.shatterTimer = 0.0;
    state.autoIntroArmed = !immediate;
    pbrWorld.resetSlideBreak();
  } else if (p <= 0.032) {
    state.slidePhase = 'jam';
    state.typedRatio = clamp((p - 0.002) / 0.026, 0.35, 0.96);
    state.jamElapsed = state.typedRatio * 1.45;
    state.slideBreakAmount = 0.0;
    state.shatterTimer = 0.0;
    state.autoIntroArmed = !immediate;
    pbrWorld.resetSlideBreak();
  } else {
    if (state.slidePhase !== 'shattered') {
      state.slidePhase = 'shattered';
      pbrWorld.triggerSlideBreak();
    }
    state.typedRatio = 1.0;
    state.autoIntroArmed = false;
    const minBreak = p < 0.115 ? Math.max(0.58, smoothstep(0.032, 0.09, p)) : 1.0;
    state.shatterTimer = Math.max(state.shatterTimer, minBreak * 1.35);
    state.slideBreakAmount = Math.max(state.slideBreakAmount, minBreak);
  }

  state.targetProgress = p;
  if (immediate) {
    state.progress = p;
    state.velocity = 0.0;
    state.velocityBank = 0.0;
    stepAndRender(0.016, true);
  }
  return state.progress;
}

function snapToStop(idxRaw, immediate = false) {
  const idx = clamp(Math.round(Number(idxRaw) || 0), 0, NAV_STOPS.length - 1);
  const stopT = NAV_STOPS[idx];
  if (idx === 0 && !immediate) {
    replay();
    return 0;
  }
  return setProgress(stopT, immediate);
}

function selectChapter(chapterIdx) {
  const idx = clamp(Math.round(Number(chapterIdx) || 0), 0, CHAPTERS.length - 1);
  audio.unlock();
  if (idx === 0) {
    replay();
    return;
  }
  if (!allWarmReady) {
    ensureAllBuiltSync();
  }
  state.autoPlaying = false;
  state.shatterGlideActive = false;
  if (state.slidePhase !== 'shattered') {
    state.slidePhase = 'shattered';
    state.typedRatio = 1.0;
    state.shatterTimer = Math.max(state.shatterTimer, 0.35);
    state.slideBreakAmount = Math.max(state.slideBreakAmount, 0.35);
    audio.playPorcelainShatter();
    pbrWorld.triggerSlideBreak();
  }
  state.targetProgress = CHAPTERS[idx].stop;
}

function replay() {
  audio.unlock();
  state.autoPlaying = false;
  state.shatterGlideActive = false;
  state.progress = 0.0;
  state.targetProgress = 0.0;
  state.velocity = 0.0;
  state.velocityBank = 0.0;
  state.slidePhase = 'idle';
  state.typedRatio = 0.0;
  state.slideBreakAmount = 0.0;
  state.idleElapsed = 0.0;
  state.jamElapsed = 0.0;
  state.lastTickStep = -1;
  state.shatterTimer = 0.0;
  state.autoIntroArmed = true;

  pbrWorld.resetSlideBreak();
  audio.onChapter(0, true);

  if (window.location.hash && window.history && window.history.replaceState) {
    window.history.replaceState(
      null,
      '',
      window.location.pathname + window.location.search
    );
  }
  return state.progress;
}

function toggleAuto() {
  audio.unlock();
  state.autoPlaying = !state.autoPlaying;
  if (state.autoPlaying) {
    state.shatterGlideActive = false;
    if (state.slidePhase !== 'shattered') {
      state.slidePhase = 'shattered';
      state.typedRatio = 1.0;
      state.shatterTimer = Math.max(state.shatterTimer, 0.05);
      state.slideBreakAmount = Math.max(state.slideBreakAmount, 0.05);
      audio.playPorcelainShatter();
      pbrWorld.triggerSlideBreak();
      state.targetProgress = Math.max(state.targetProgress, 0.045);
    } else if (state.progress >= 0.978) {
      state.progress = 0.092;
      state.targetProgress = 0.098;
    }
  }
  return state.autoPlaying;
}

function toggleSound() {
  return audio.toggle();
}

function toggleFullscreen() {
  audio.unlock();
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen?.().catch(() => {});
  } else {
    document.exitFullscreen?.().catch(() => {});
  }
}

/* ============================================================================
 * SPATIAL DOM MOUNT (CSS3DRenderer World Typography + Whisper Chrome)
 * ========================================================================== */

const spatialDOM = createSpatialDOM({
  cssScene,
  chromeRoot,
  content,
  lang,
  callbacks: {
    onUserInteract() {
      audio.unlock();
      if (state.slidePhase === 'idle') {
        enterSlideJam();
      }
    },
    onToggleSound() {
      return toggleSound();
    },
    onToggleAuto() {
      return toggleAuto();
    },
    onScrub(t) {
      audio.unlock();
      const target = clamp(Number(t) || 0, 0, 1);
      state.autoPlaying = false;
      state.shatterGlideActive = false;
      if (target <= 0.002 && state.slidePhase === 'shattered') {
        replay();
        return;
      }
      if (target > 0.032 && !allWarmReady) {
        ensureAllBuiltSync();
      }
      if (target > 0.032 && state.slidePhase !== 'shattered') {
        state.slidePhase = 'shattered';
        state.typedRatio = 1.0;
        state.shatterTimer = Math.max(state.shatterTimer, 0.25);
        state.slideBreakAmount = Math.max(state.slideBreakAmount, 0.25);
        audio.playPorcelainShatter();
        pbrWorld.triggerSlideBreak();
      } else if (target > 0.002 && state.slidePhase === 'idle') {
        enterSlideJam();
      }
      state.targetProgress = target;
    },
    onSelectChapter(idx) {
      selectChapter(idx);
    },
    onReplay() {
      replay();
    },
    onStep(dir) {
      audio.unlock();
      stepStop(Number(dir) < 0 ? -1 : 1);
    },
    nextStop() {
      audio.unlock();
      stepStop(1);
    },
    prevStop() {
      audio.unlock();
      stepStop(-1);
    },
  },
});

/* ============================================================================
 * INPUT CONTROLS (WHEEL, DRAG, POINTER PARALLAX, KEYBOARD, RESIZE)
 * ========================================================================== */

const raycaster = new THREE.Raycaster();
const mouseNDC = new THREE.Vector2(0.16, 0.08);
const mouseRayOrigin = new THREE.Vector3(0, 0, 12);
const mouseRayDir = new THREE.Vector3(0, 0, -1);

const forwardVec = new THREE.Vector3();
const rightVec = new THREE.Vector3();
const orthoUpVec = new THREE.Vector3();
const worldUp = new THREE.Vector3(0, 1, 0);
const finalPos = new THREE.Vector3();
const finalLook = new THREE.Vector3();

function isInteractiveTarget(target) {
  if (!target || typeof target.closest !== 'function') return false;
  return Boolean(
    target.closest('a, button, [role="button"], input, select, textarea, #whisper-chrome')
  );
}

// 1. Wheel / Trackpad Scrubbing
window.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();

    // Note: wheel is not a Chromium AudioContext userActivation gesture unless already active
    if (window.navigator?.userActivation?.hasBeenActive) {
      audio.unlock();
    }

    let dy = e.deltaY;
    if (e.deltaMode === 1) dy *= 18;
    else if (e.deltaMode === 2) dy *= vp.h * 0.85;
    if (Math.abs(e.deltaX) > Math.abs(dy) * 1.25) {
      dy = e.deltaX;
    }
    const clampedDy = clamp(dy, -165, 165);

    if (state.slidePhase === 'idle') {
      enterSlideJam();
      if (clampedDy > 0) {
        state.targetProgress = clamp(state.targetProgress + clampedDy * 0.00004, 0.028, 0.030);
      }
      return;
    }

    state.autoPlaying = false;

    // Gentle speed pacing inside dense sculptural gallery so installations breathe
    const inDenseGallery = state.progress >= 0.33 && state.progress <= 0.72;
    const sensitivity = inDenseGallery ? 0.000145 : 0.000175;
    const nextTarget = clamp(state.targetProgress + clampedDy * sensitivity, 0, 1);

    if (state.slidePhase === 'jam') {
      state.targetProgress = Math.max(0.015, nextTarget);
      if (state.targetProgress > 0.032) {
        state.shatterGlideActive = false;
        state.slidePhase = 'shattered';
        state.typedRatio = 1.0;
        state.shatterTimer = Math.max(state.shatterTimer, 0.06);
        state.slideBreakAmount = Math.max(state.slideBreakAmount, 0.06);
        audio.playPorcelainShatter();
        pbrWorld.triggerSlideBreak();
        state.targetProgress = Math.max(state.targetProgress, 0.095);
      }
      return;
    }

    state.shatterGlideActive = false;
    state.targetProgress = nextTarget;
    state.lastUserInputTime = state.time;
    state.detentArmed = true;
  },
  { passive: false }
);

// 2. Pointer Move, Click Unlock & Drag Scrubbing
let dragActive = false;
let dragMoved = false;
let dragIsTouch = false;
let dragStartX = 0;
let dragStartY = 0;
let lastDragX = 0;
let lastDragY = 0;

function updatePointerCoords(clientX, clientY) {
  const nx = clamp((clientX / Math.max(1, vp.w)) * 2 - 1, -1, 1);
  const ny = clamp(-((clientY / Math.max(1, vp.h)) * 2 - 1), -1, 1);
  state.pointerActive = true;
  state.pointerTargetX = nx;
  state.pointerTargetY = ny;
  mouseNDC.set(nx, ny);
}

window.addEventListener(
  'pointerdown',
  (e) => {
    updatePointerCoords(e.clientX, e.clientY);

    if (
      e.target &&
      typeof e.target.closest === 'function' &&
      e.target.closest('[data-action="sound"]')
    ) {
      return;
    }

    audio.unlock();

    if (isInteractiveTarget(e.target)) {
      return;
    }

    if (state.slidePhase === 'idle') {
      enterSlideJam();
    }

    if (e.button === 0 || e.pointerType === 'touch' || e.pointerType === 'pen') {
      dragActive = true;
      dragMoved = false;
      dragIsTouch = e.pointerType === 'touch' || e.pointerType === 'pen';
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      lastDragX = e.clientX;
      lastDragY = e.clientY;
    }
  },
  { passive: true }
);

window.addEventListener(
  'pointermove',
  (e) => {
    updatePointerCoords(e.clientX, e.clientY);

    if (!dragActive) return;
    const totalDist = Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY);
    if (!dragMoved && totalDist < 6) return;
    dragMoved = true;

    const dx = e.clientX - lastDragX;
    const dy = e.clientY - lastDragY;
    lastDragX = e.clientX;
    lastDragY = e.clientY;

    state.autoPlaying = false;
    // Thumb swipes glide ~1.5x more responsively on touch / pen
    const vSens = dragIsTouch ? 0.00102 : 0.00068;
    const hSens = dragIsTouch ? 0.0003 : 0.00024;
    const deltaP = (-dy * vSens - dx * hSens);
    const nextTarget = clamp(state.targetProgress + deltaP, 0, 1);

    if (state.slidePhase === 'jam') {
      state.targetProgress = Math.max(0.015, nextTarget);
      if (state.targetProgress > 0.032) {
        triggerBreak(Math.max(0.125, nextTarget));
      }
    } else if (state.slidePhase === 'shattered') {
      state.shatterGlideActive = false;
      state.targetProgress = nextTarget;
      state.lastUserInputTime = state.time;
      state.detentArmed = true;
    }
  },
  { passive: true }
);

const endDrag = () => {
  dragActive = false;
  dragMoved = false;
};
window.addEventListener('pointerup', endDrag, { passive: true });
window.addEventListener('pointercancel', endDrag, { passive: true });

// Ensure immediate Act 0 jam trigger on touchstart as specified
window.addEventListener(
  'touchstart',
  (e) => {
    if (e.touches && e.touches.length > 0) {
      updatePointerCoords(e.touches[0].clientX, e.touches[0].clientY);
    }
    if (!isInteractiveTarget(e.target) && state.slidePhase === 'idle') {
      enterSlideJam();
    }
  },
  { passive: true }
);

// 3. Keyboard Navigation (ArrowRight / ArrowLeft / Space / [A] / [M] / [F])
function stepStop(direction) {
  state.autoPlaying = false;
  state.detentArmed = false;
  state.lastUserInputTime = state.time;
  const ref = state.targetProgress;

  if (direction > 0) {
    if (state.slidePhase === 'idle') {
      enterSlideJam();
      return;
    }
    if (state.slidePhase === 'jam') {
      triggerBreak(NAV_STOPS[1]);
      return;
    }
    state.shatterGlideActive = false;
    for (let i = 0; i < NAV_STOPS.length; i++) {
      if (NAV_STOPS[i] > ref + 0.007) {
        state.targetProgress = NAV_STOPS[i];
        return;
      }
    }
    state.targetProgress = NAV_STOPS[NAV_STOPS.length - 1];
  } else {
    state.shatterGlideActive = false;
    for (let i = NAV_STOPS.length - 1; i >= 0; i--) {
      if (NAV_STOPS[i] < ref - 0.007) {
        if (i === 0) {
          replay();
        } else {
          state.targetProgress = NAV_STOPS[i];
        }
        return;
      }
    }
    replay();
  }
}

window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
  if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) {
    return;
  }

  if (e.key === 'm' || e.key === 'M') {
    e.preventDefault();
    toggleSound();
    return;
  }

  audio.unlock();

  if (
    e.code === 'ArrowRight' ||
    e.code === 'ArrowDown' ||
    e.code === 'PageDown' ||
    e.code === 'Space'
  ) {
    e.preventDefault();
    stepStop(1);
    return;
  }

  if (e.code === 'ArrowLeft' || e.code === 'ArrowUp' || e.code === 'PageUp') {
    e.preventDefault();
    stepStop(-1);
    return;
  }

  if (e.key === 'a' || e.key === 'A') {
    e.preventDefault();
    toggleAuto();
    return;
  }

  if (e.key === 'f' || e.key === 'F') {
    e.preventDefault();
    toggleFullscreen();
    return;
  }

  if (e.code === 'Home') {
    e.preventDefault();
    replay();
    return;
  }

  if (e.code === 'End') {
    e.preventDefault();
    if (state.slidePhase !== 'shattered') {
      triggerBreak(NAV_STOPS[NAV_STOPS.length - 1]);
    }
    state.shatterGlideActive = false;
    state.targetProgress = NAV_STOPS[NAV_STOPS.length - 1];
    return;
  }

  // Any other keydown during Act 0 idle initiates the slide jam
  if (state.slidePhase === 'idle') {
    enterSlideJam();
  }
});

// 4. Hash-Change Listener & Responsive Resize
window.addEventListener('hashchange', () => {
  const hp = parseHashProgress(window.location.hash);
  if (hp !== null) {
    setProgress(hp, true);
  }
});

function handleResize() {
  vp = readViewport();
  renderer.setPixelRatio(vp.dpr);
  renderer.setSize(vp.w, vp.h);
  composer.setPixelRatio(vp.dpr);
  composer.setSize(vp.w, vp.h);
  bloomPass.resolution.set(vp.w, vp.h);
  cssRenderer.setSize(vp.w, vp.h);
}

window.addEventListener('resize', handleResize, { passive: true });

/* ============================================================================
 * SYNCHRONIZED DUAL-RENDERER FRAME LOOP
 * ========================================================================== */

function computeDirectorAutoSpeed(p) {
  // Pause gently near NAV_STOPS so sculptures & spatial typography breathe, soar in Act 07
  let minStopDist = 1.0;
  for (let i = 1; i < NAV_STOPS.length; i++) {
    const d = Math.abs(p - NAV_STOPS[i]);
    if (d < minStopDist) minStopDist = d;
  }
  const dwellFactor = lerp(0.54, 1.0, smoothstep(0.002, 0.022, minStopDist));
  const scaleSoar = 1.0 + 0.58 * smoothstep(0.78, 0.85, p) * (1.0 - smoothstep(0.91, 0.96, p));
  return 0.0155 * dwellFactor * scaleSoar;
}

const COMPACT_SCULPT_X_STOPS = [
  [0.000, 0.0],
  [0.065, 0.0],
  [0.125, SPATIAL_ANCHORS.identityCore.sculpturePos[0]],
  [0.160, -1.1],
  [0.215, SPATIAL_ANCHORS.bareMetal.sculpturePos[0]],
  [0.290, SPATIAL_ANCHORS.cmeWaveguide.sculpturePos[0]],
  [0.355, SPATIAL_ANCHORS.projects[0].sculpturePos[0]],
  [0.390, SPATIAL_ANCHORS.projects[1].sculpturePos[0]],
  [0.425, SPATIAL_ANCHORS.projects[2].sculpturePos[0]],
  [0.460, SPATIAL_ANCHORS.projects[3].sculpturePos[0]],
  [0.495, SPATIAL_ANCHORS.projects[4].sculpturePos[0]],
  [0.530, SPATIAL_ANCHORS.projects[5].sculpturePos[0]],
  [0.562, 0.0],
  [0.635, 0.0],
  [0.740, SPATIAL_ANCHORS.playableOrrery.sculpturePos[0]],
  [0.785, 0.0],
  [1.000, 0.0],
];

function sampleCompactSculptX(p) {
  for (let i = 0; i < COMPACT_SCULPT_X_STOPS.length - 1; i++) {
    const a = COMPACT_SCULPT_X_STOPS[i];
    const b = COMPACT_SCULPT_X_STOPS[i + 1];
    if (p >= a[0] && p <= b[0]) {
      const u = smoothstep(a[0], b[0], p);
      return lerp(a[1], b[1], u);
    }
  }
  return 0.0;
}

function stepAndRender(dt, immediateSync = false) {
  state.time += dt;

  // ---------------------------------------------------------------------------
  // 1. Act 00 3-Beat Subversion Choreography (idle -> jam -> shattered -> Act 01)
  // ---------------------------------------------------------------------------
  if (!immediateSync) {
    if (state.slidePhase === 'idle' && state.autoIntroArmed) {
      state.idleElapsed += dt;
      // Honor early user click on the HTML first-paint shell as soon as critical Act 00+01 shaders are warm
      if (window.__LB_EARLY_INTERACT__ && (criticalWarmReady || state.idleElapsed >= 0.45)) {
        window.__LB_EARLY_INTERACT__ = false;
        enterSlideJam();
      } else {
        // Calm opening dwell (2.0s) while background WebGL2 pre-warm & fonts settle silently behind paper
        const readyToAutoJam =
          (allWarmReady && fontsSettled && state.idleElapsed >= 2.0) ||
          (allWarmReady && state.idleElapsed >= 2.5) ||
          state.idleElapsed >= 3.2;
        if (readyToAutoJam) {
          enterSlideJam();
        }
      }
    } else if (state.slidePhase === 'jam') {
      if (state.autoIntroArmed) {
        state.jamElapsed += dt;
        state.typedRatio = clamp(state.jamElapsed / 1.45, 0, 1);

        // Human-cadence felt typewriter ticks (~26 ticks across 1.45s)
        const tickStep = Math.floor(state.typedRatio * 26);
        if (tickStep > state.lastTickStep && tickStep <= 26) {
          state.lastTickStep = tickStep;
          // Brief breath pauses between the 3 override lines
          if (tickStep !== 9 && tickStep !== 18) {
            audio.playKeyTick();
          }
        }

        if (state.typedRatio >= 1.0) {
          triggerBreak(CHAPTERS[1].stop);
        }
      }
    }

    if (state.slidePhase === 'shattered') {
      state.shatterTimer = Math.min(2.0, state.shatterTimer + dt);

      // Smooth forward dive from [-3.4, 1.35, 15.2] (0.028) through shards (0.058) to Act 01 (0.125)
      if (state.shatterGlideActive) {
        state.shatterGlideElapsed += dt;
        const glideU = clamp(state.shatterGlideElapsed / 1.95, 0, 1);
        const eased = glideU < 0.5
          ? 2 * glideU * glideU
          : 1 - Math.pow(-2 * glideU + 2, 2) * 0.5;
        state.targetProgress = lerp(state.shatterGlideFrom, CHAPTERS[1].stop, eased);
        if (glideU >= 1.0) {
          state.shatterGlideActive = false;
          state.targetProgress = CHAPTERS[1].stop;
        }
      }
    }

    // Variable-speed Director Auto-Flight ([A])
    if (state.autoPlaying) {
      state.detentArmed = false;
      const speed = computeDirectorAutoSpeed(state.progress);
      state.targetProgress = clamp(state.targetProgress + speed * dt, 0, 0.988);
      if (state.progress >= 0.985 && state.targetProgress >= 0.988) {
        state.autoPlaying = false;
      }
    }

    // Gentle magnetic stop detent after wheel/touch coast settles within ±0.011 of a NAV_STOP
    if (
      state.detentArmed &&
      !dragActive &&
      !state.autoPlaying &&
      !state.shatterGlideActive &&
      state.slidePhase === 'shattered' &&
      state.time - state.lastUserInputTime > 0.35 &&
      Math.abs(state.velocity) < 0.006
    ) {
      let nearestStop = -1;
      let nearestDist = 0.011;
      for (let i = 1; i < NAV_STOPS.length; i++) {
        const d = Math.abs(state.targetProgress - NAV_STOPS[i]);
        if (d <= nearestDist) {
          nearestDist = d;
          nearestStop = NAV_STOPS[i];
        }
      }
      if (nearestStop >= 0) {
        state.targetProgress = damp(state.targetProgress, nearestStop, 2.4, dt);
        if (Math.abs(state.targetProgress - nearestStop) < 1e-5) {
          state.targetProgress = nearestStop;
          state.detentArmed = false;
        }
      } else {
        state.detentArmed = false;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 2. Smooth Progress Damping & Velocity Telemetry
  // ---------------------------------------------------------------------------
  const prevProgress = state.progress;
  const smoothLambda =
    state.slidePhase === 'jam'
      ? 3.4
      : state.shatterGlideActive
        ? 5.2
        : state.autoPlaying
          ? 4.6
          : 6.2;

  if (!immediateSync) {
    state.progress = damp(state.progress, state.targetProgress, smoothLambda, dt);
    if (Math.abs(state.targetProgress - state.progress) < 1e-6) {
      state.progress = state.targetProgress;
    }
    const rawVel = (state.progress - prevProgress) / Math.max(dt, 1e-4);
    state.velocity = damp(state.velocity, rawVel, 10.0, dt);
  }

  // Hard invariant: never cross 0.0318 (where CSS3D Slide 1 hides) without shattering 3D shards
  if (state.progress > 0.0318 && state.slidePhase !== 'shattered') {
    state.slidePhase = 'shattered';
    state.typedRatio = 1.0;
    state.shatterTimer = Math.max(state.shatterTimer, 0.08);
    audio.playPorcelainShatter();
    pbrWorld.triggerSlideBreak();
  }

  // Synchronize slideBreakAmount for pbrWorld's 8,500 physical shards
  if (state.slidePhase === 'shattered') {
    const timedBreak = clamp(state.shatterTimer / 1.25, 0, 1);
    const splineBreak = smoothstep(0.028, 0.092, state.progress);
    state.slideBreakAmount = clamp(Math.max(timedBreak, splineBreak), 0, 1);
  } else {
    state.slideBreakAmount = 0.0;
  }

  state.chapterIndex = resolveChapterIndex(state.progress);

  // ---------------------------------------------------------------------------
  // 3. Dynamic Exponential Fog (0.011 in Gallery -> 0.00018 in Acts 07-08)
  // ---------------------------------------------------------------------------
  const horizonClearFactor = smoothstep(0.73, 0.81, state.progress);
  scene.fog.density = lerp(0.011, 0.00018, horizonClearFactor);

  // ---------------------------------------------------------------------------
  // 4. Camera Spline + Responsive FOV + Pointer Parallax + Aerodynamic Roll Bank
  // ---------------------------------------------------------------------------
  const sample = cameraSpline.sample(state.progress);

  // Restrained portrait cinema-lens adaptation (exact 40 deg on Slide 0; <= 54 deg cap,
  // never narrower than the spline's own Act 07 warp FOV) so CSS3D text stays legible
  let effectiveFov = sample.fov;
  if (vp.aspect < 1.18) {
    const fovBlend = smoothstep(0.005, 0.032, state.progress);
    const portraitBoost = clamp((1.18 - vp.aspect) * 11.5, 0.0, 8.5);
    const adaptedFov = Math.max(sample.fov, Math.min(54.0, sample.fov + portraitBoost));
    effectiveFov = lerp(sample.fov, adaptedFov, fovBlend);
  }
  if (
    Math.abs(camera.fov - effectiveFov) > 1e-4 ||
    Math.abs(camera.aspect - vp.aspect) > 1e-5
  ) {
    camera.fov = effectiveFov;
    camera.aspect = vp.aspect;
    camera.updateProjectionMatrix();
  }

  // Smooth pointer parallax (±0.32 world units desktop, subtly attenuated on compact; strictly zero at t < 0.02!)
  const isCompact = vp.isCompact;
  state.pointerSmoothX = damp(state.pointerSmoothX, state.pointerTargetX, 5.5, dt);
  state.pointerSmoothY = damp(state.pointerSmoothY, state.pointerTargetY, 5.5, dt);
  const parallaxMask = smoothstep(0.02, 0.048, state.progress);
  const parallaxScale = isCompact ? 0.12 : 0.32;

  // Compact mode: smoothly center every sculpture dead-on (x = 50% museum pedestal!) beneath centered typography,
  // and frame Act 06 Orrery cleanly below the 2x2 portal grid on Foldable (720x840) & Mobile (390x640)!
  finalPos.copy(sample.pos);
  finalLook.copy(sample.look);

  if (isCompact) {
    const centerMask =
      smoothstep(0.075, 0.115, state.progress) *
      (1.0 - smoothstep(0.760, 0.795, state.progress));
    if (centerMask > 1e-5) {
      const sx = sampleCompactSculptX(state.progress);
      // Poise camera gently on-axis with subtle 3/4 dimensionality while centering sculpture dead-on!
      finalPos.x = lerp(finalPos.x, sx * 0.55, centerMask);
      finalLook.x = lerp(finalLook.x, sx, centerMask);
    }

    // Pull compact gallery camera slightly closer (-1.0m) across Acts 02-04 for heroic pedestal scale,
    // widen Act 01B milestones (+4.8m pullback so all 3 sapphire-gold plinths frame cleanly with zero edge crop!),
    // and balance Act 06 Orrery pullback (+2.4m) so it floats dead-centered between cards and bottom rail!
    const milestonesCompactMask =
      smoothstep(0.135, 0.158, state.progress) *
      (1.0 - smoothstep(0.168, 0.195, state.progress));
    const galleryCloseMask =
      smoothstep(0.185, 0.215, state.progress) *
      (1.0 - smoothstep(0.540, 0.565, state.progress));
    const orreryShowcaseMask =
      smoothstep(0.685, 0.730, state.progress) *
      (1.0 - smoothstep(0.758, 0.790, state.progress));
    finalPos.z += 6.5 * milestonesCompactMask - 1.0 * galleryCloseMask + 2.4 * orreryShowcaseMask;
    if (milestonesCompactMask > 1e-5) {
      finalPos.x = lerp(finalPos.x, -1.05, milestonesCompactMask);
      finalLook.x = lerp(finalLook.x, -1.05, milestonesCompactMask);
    }
  }

  forwardVec.subVectors(finalLook, finalPos);
  if (forwardVec.lengthSq() < 1e-8) {
    forwardVec.set(0, 0, -1);
  } else {
    forwardVec.normalize();
  }

  rightVec.crossVectors(forwardVec, worldUp);
  if (rightVec.lengthSq() < 1e-8) {
    rightVec.set(1, 0, 0);
  } else {
    rightVec.normalize();
  }
  orthoUpVec.crossVectors(rightVec, forwardVec).normalize();

  const pxOffset = state.pointerSmoothX * parallaxScale * parallaxMask;
  const pyOffset = state.pointerSmoothY * parallaxScale * parallaxMask;

  finalPos
    .addScaledVector(rightVec, pxOffset)
    .addScaledVector(orthoUpVec, pyOffset);

  finalLook
    .addScaledVector(rightVec, pxOffset * 0.55)
    .addScaledVector(orthoUpVec, pyOffset * 0.55);

  // Compact/portrait upward gallery pitch: shifts sculptures cleanly into lower 56%-86% pedestal zone,
  // softens slightly on Act 01B plinths (above bottom rail!) and centers Act 06 Orrery dead-center in y=58%..88%!
  const galleryPitchMask = isCompact
    ? smoothstep(0.055, 0.105, state.progress) * (1.0 - smoothstep(0.755, 0.805, state.progress))
    : 0.0;
  if (galleryPitchMask > 1e-5) {
    const viewDist = Math.max(1.0, finalLook.distanceTo(finalPos));
    const milestonesCompactMask =
      smoothstep(0.135, 0.158, state.progress) *
      (1.0 - smoothstep(0.168, 0.195, state.progress));
    const orreryExtra =
      smoothstep(0.685, 0.730, state.progress) *
      (1.0 - smoothstep(0.758, 0.790, state.progress));
    let pitchTan = lerp(0.142, 0.192, orreryExtra);
    pitchTan = lerp(pitchTan, 0.068, milestonesCompactMask);
    finalLook.addScaledVector(orthoUpVec, viewDist * pitchTan * galleryPitchMask);
  }

  // Recompute exact forward view axis after parallax & compact pitch offset
  forwardVec.subVectors(finalLook, finalPos);
  if (forwardVec.lengthSq() < 1e-8) {
    forwardVec.set(0, 0, -1);
  } else {
    forwardVec.normalize();
  }

  // Aerodynamic roll banking: waypoint bank + subtle velocity-induced turn bank + pointer roll
  const targetVelBank = clamp(
    -sample.lateralSlope * state.velocity * 0.42,
    -0.032,
    0.032
  );
  state.velocityBank = damp(state.velocityBank, targetVelBank, 6.0, dt);

  let totalBank =
    sample.bank +
    state.velocityBank * parallaxMask +
    state.pointerSmoothX * -0.011 * parallaxMask;
  if (isCompact) {
    totalBank = clamp(totalBank * 0.15, -0.005, 0.005);
  }
  state.currentBank = Number.isFinite(totalBank) ? totalBank : 0.0;

  camera.position.copy(finalPos);
  camera.up.set(0, 1, 0);
  if (Math.abs(state.currentBank) > 1e-6) {
    camera.up.applyAxisAngle(forwardVec, state.currentBank);
  }
  camera.lookAt(finalLook);

  // Update camera.matrixWorld & camera.matrixWorldInverse ONCE for sub-pixel 1:1 WebGL + CSS3D lock!
  camera.updateMatrixWorld(true);

  // ---------------------------------------------------------------------------
  // 5. 3D Mouse Raycaster for PBR Ferro-Core & 32,768-Shard Vortex Forcefield
  //    (Keep ray off-sculpture until real pointer interaction so Act 01 rests mirror-calm!)
  // ---------------------------------------------------------------------------
  if (state.pointerActive) {
    raycaster.setFromCamera(mouseNDC, camera);
    if (Number.isFinite(raycaster.ray.origin.x)) {
      mouseRayOrigin.copy(raycaster.ray.origin);
    }
    if (Number.isFinite(raycaster.ray.direction.x)) {
      mouseRayDir.copy(raycaster.ray.direction);
    }
  } else {
    mouseRayOrigin.set(0, 9999, 0);
    mouseRayDir.set(0, 0, -1);
  }

  // ---------------------------------------------------------------------------
  // 6. Sibling World, Horizon, Spatial DOM & Acoustic Score Updates
  // ---------------------------------------------------------------------------
  const absSpeedNorm = clamp(Math.abs(state.velocity) * 6.5, 0, 1);

  // Ensure downstream acts exist before scrolling past Act 01 if user clicked early
  if (state.progress > 0.13 && !allWarmReady) {
    ensureAllBuiltSync();
  }

  // Skip redundant WebGL world & post-process work while opaque #slide-curtain covers canvas on Slide 0 idle!
  const canvasOccluded =
    state.slidePhase === 'idle' && state.progress < 0.0005 && (composerWarmed || isColdSlide0Start);

  if (!canvasOccluded) {
    pbrWorld.update({
      time: state.time,
      dt,
      progress: state.progress,
      slideBreakAmount: state.slideBreakAmount,
      mouseRayOrigin,
      mouseRayDir,
      cameraPos: camera.position,
      isCompact,
    });

    scaleHorizon.update({
      time: state.time,
      dt,
      progress: state.progress,
      velocity: state.velocity,
      mouseRayOrigin,
      mouseRayDir,
      cameraPos: camera.position,
    });
  }

  spatialDOM.update({
    time: state.time,
    dt,
    progress: state.progress,
    chapterIndex: state.chapterIndex,
    camera,
    slidePhase: state.slidePhase,
    typedRatio: state.typedRatio,
    soundEnabled: audio.isEnabled(),
    autoPlaying: state.autoPlaying,
  });

  audio.update({
    time: state.time,
    dt,
    progress: state.progress,
    velocity: state.velocity,
    chapterIndex: state.chapterIndex,
  });

  // ---------------------------------------------------------------------------
  // 7. Post-Processing Uniforms & Synchronized Dual-Renderer Draw
  // ---------------------------------------------------------------------------
  if (!canvasOccluded) {
    opticalGradePass.uniforms.uTime.value = state.time;
    opticalGradePass.uniforms.uVelocity.value = absSpeedNorm;
    opticalGradePass.uniforms.uExposure.value = renderer.toneMappingExposure;
    opticalGradePass.uniforms.uVignette.value = lerp(
      0.06,
      0.29,
      smoothstep(0.005, 0.035, state.progress)
    );
    composer.render();
    composerWarmed = true;
  }

  cssRenderer.render(cssScene, camera);
}

let lastRafMs = performance.now();

function animate(nowMs) {
  requestAnimationFrame(animate);
  const rawDt = (nowMs - lastRafMs) * 0.001;
  lastRafMs = nowMs;
  const maxDt = state.progress < 0.125 ? 0.035 : 0.05;
  const dt = clamp(rawDt, 0.0005, maxDt);
  if (rawDt > 0.001) {
    state.fps = damp(state.fps, 1 / rawDt, 4.0, dt);
  }
  stepAndRender(dt, false);
  pumpWarmPipeline();
}

/* ============================================================================
 * QA & TELEMETRY HOOK (window.__LAST_BORING_V2__)
 * ========================================================================== */

window.__LAST_BORING_V2__ = {
  lang,
  setProgress,
  snapToStop,
  triggerBreak,
  replay,
  toggleAuto,
  toggleSound,
  nextStop: () => stepStop(1),
  prevStop: () => stepStop(-1),
  getState() {
    return {
      lang,
      progress: state.progress,
      targetProgress: state.targetProgress,
      velocity: state.velocity,
      chapterIndex: state.chapterIndex,
      chapterId: CHAPTERS[state.chapterIndex]?.id || 'slide',
      slidePhase: state.slidePhase,
      typedRatio: state.typedRatio,
      slideBreakAmount: state.slideBreakAmount,
      autoPlaying: state.autoPlaying,
      soundEnabled: audio.isEnabled(),
      cameraPos: [camera.position.x, camera.position.y, camera.position.z],
      cameraFov: camera.fov,
      cameraBank: state.currentBank,
      fogDensity: scene.fog ? scene.fog.density : 0,
      fps: Math.round(state.fps),
      warmReady: allWarmReady,
      criticalWarmReady,
      warmProgress: Number(clamp(warmStepIdx / WARM_PIPELINE.length, 0, 1).toFixed(2)),
    };
  },
};

// Render initial synchronous frame so Frame 0 has zero layout or matrix flash,
// then atomically hand off from the instant HTML first-paint Slide 0 shell (0px shift!)
stepAndRender(0.016, true);
const bootShellEl = document.getElementById('boot-slide0-shell');
if (bootShellEl) {
  bootShellEl.remove();
}
lastRafMs = performance.now();
requestAnimationFrame(animate);
