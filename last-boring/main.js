/**
 * THE LAST BORING PORTFOLIO — JINGHAO ZHAO (jz.)
 * main.js — Master Three.js Engine, Spline Camera, Post-Processing & Brutalist Swiss HUD Director
 */

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

import {
  PROFILE,
  BARE_METAL_FOCUS,
  MONOLITH_PROJECTS,
  PUBLICATIONS,
  CREATIVE_WORLDS,
  ACTS,
  CAMERA_KEYFRAMES,
  WORLD_ANCHORS,
} from './manifest.js';
import { createWorldActs } from './world-acts.js';
import { createSwarmHorizon } from './swarm-horizon.js';
import { createAudioEngine } from './audio-engine.js';

/* ============================================================================
 * NUMERIC & STRING GUARDRAILS
 * ========================================================================== */

const clamp = (v, min, max) =>
  Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : min;

const lerp = (a, b, t) => a + (b - a) * t;

const damp = (current, target, lambda, dt) =>
  lerp(current, target, 1 - Math.exp(-lambda * dt));

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function highlightAuthor(authorsStr) {
  const safe = escapeHtml(authorsStr);
  return safe.replace(/Jinghao Zhao/g, '<strong>Jinghao Zhao</strong>');
}

const SUPERSCRIPT_MAP = {
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
  '.': '·',
  '-': '⁻',
};

function formatPowerOfTen(expVal) {
  const fixed = clamp(expVal, 0, 9.99).toFixed(2);
  const sup = fixed
    .split('')
    .map((ch) => SUPERSCRIPT_MAP[ch] || ch)
    .join('');
  return `10${sup}`;
}

function formatSignedCoord(val, intDigits = 2) {
  const safe = Number.isFinite(val) ? val : 0;
  const sign = safe >= 0 ? '+' : '-';
  const absFixed = Math.abs(safe).toFixed(1);
  const [whole, frac] = absFixed.split('.');
  return `${sign}${whole.padStart(intDigits, '0')}.${frac}`;
}

/* ============================================================================
 * MONOLITH CAMERA ANCHOR PROGRESS MAP (1:1 WITH CAMERA_KEYFRAMES)
 * ========================================================================== */

const MONOLITH_STOP_T = {
  seed: 0.36,
  securesim: 0.395,
  flora: 0.43,
  sonica: 0.46,
  'mobile-vr': 0.495,
  'gpt-code-learner': 0.535,
  acemap: 0.575,
};

/* ============================================================================
 * MASTER CAMERA SPLINE (NON-UNIFORM HERMITE -> 1,000-SEGMENT CATMULLROM LUT)
 * Aligns t in [0, 1] 1:1 with CAMERA_KEYFRAMES & WORLD_ANCHORS with zero NaN.
 * ========================================================================== */

function buildMasterCameraSpline(keyframes) {
  const N = keyframes.length;
  const ts = keyframes.map((k) => k.t);

  function buildChannelHermite(getter) {
    const vals = keyframes.map(getter);
    const slopes = new Array(N - 1);
    for (let i = 0; i < N - 1; i++) {
      const dt = Math.max(1e-6, ts[i + 1] - ts[i]);
      slopes[i] = (vals[i + 1] - vals[i]) / dt;
    }

    const tangents = new Array(N);
    tangents[0] = slopes[0];
    tangents[N - 1] = slopes[N - 2];

    for (let i = 1; i < N - 1; i++) {
      const s0 = slopes[i - 1];
      const s1 = slopes[i];
      if (s0 * s1 <= 0) {
        // Fritsch-Carlson extremum guard prevents backward Z rubber-banding
        tangents[i] = 0;
      } else {
        const dt0 = Math.max(1e-6, ts[i] - ts[i - 1]);
        const dt1 = Math.max(1e-6, ts[i + 1] - ts[i]);
        const w1 = 2 * dt1 + dt0;
        const w2 = dt1 + 2 * dt0;
        tangents[i] = (w1 + w2) / (w1 / s0 + w2 / s1);
      }
    }

    return function sampleChannel(tQuery) {
      const t = clamp(tQuery, 0, 1);
      if (t <= ts[0]) return vals[0];
      if (t >= ts[N - 1]) return vals[N - 1];

      let lo = 0;
      let hi = N - 1;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (ts[mid] <= t) lo = mid;
        else hi = mid;
      }

      const dt = Math.max(1e-6, ts[hi] - ts[lo]);
      const u = clamp((t - ts[lo]) / dt, 0, 1);
      const u2 = u * u;
      const u3 = u2 * u;

      const h00 = 2 * u3 - 3 * u2 + 1;
      const h10 = u3 - 2 * u2 + u;
      const h01 = -2 * u3 + 3 * u2;
      const h11 = u3 - u2;

      return (
        h00 * vals[lo] +
        h10 * dt * tangents[lo] +
        h01 * vals[hi] +
        h11 * dt * tangents[hi]
      );
    };
  }

  const px = buildChannelHermite((k) => k.pos[0]);
  const py = buildChannelHermite((k) => k.pos[1]);
  const pz = buildChannelHermite((k) => k.pos[2]);
  const lx = buildChannelHermite((k) => k.look[0]);
  const ly = buildChannelHermite((k) => k.look[1]);
  const lz = buildChannelHermite((k) => k.look[2]);
  const pfov = buildChannelHermite((k) => k.fov);

  const LUT_STEPS = 1000;
  const posPoints = new Array(LUT_STEPS + 1);
  const lookPoints = new Array(LUT_STEPS + 1);
  const fovLUT = new Float32Array(LUT_STEPS + 1);

  for (let i = 0; i <= LUT_STEPS; i++) {
    const t = i / LUT_STEPS;
    posPoints[i] = new THREE.Vector3(px(t), py(t), pz(t));
    lookPoints[i] = new THREE.Vector3(lx(t), ly(t), lz(t));
    fovLUT[i] = pfov(t);
  }

  const posCurve = new THREE.CatmullRomCurve3(
    posPoints,
    false,
    'catmullrom',
    0.5
  );
  const lookCurve = new THREE.CatmullRomCurve3(
    lookPoints,
    false,
    'catmullrom',
    0.5
  );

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

      if (!Number.isFinite(outPos.x)) outPos.set(0, 0, 11.5);
      if (!Number.isFinite(outLook.x)) outLook.set(0, 0, 0);

      return {
        pos: outPos,
        look: outLook,
        fov: Number.isFinite(fov) ? fov : 45,
      };
    },
  };
}

/* ============================================================================
 * CUSTOM CINEMATIC POST-PROCESSING SHADER PASS
 * Anamorphic Vignette + Velocity-Reactive Micro Chromatic Aberration + Fine Grain
 * ========================================================================== */

const CinematicFinalShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVelocity: { value: 0 },
    uVignette: { value: 0.34 },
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

    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec2 centered = vUv - 0.5;

      // Anamorphic radial weight keeps center reticle tack-sharp
      float radial = length(centered * vec2(1.0, 0.68));
      float edgeFactor = smoothstep(0.10, 0.86, radial);

      // Velocity-reactive micro chromatic aberration (subtle horizontal lens dispersion)
      float caStrength = (0.00038 + clamp(uVelocity, 0.0, 1.0) * 0.0031) * edgeFactor;
      vec2 caOffset = normalize(centered + vec2(1e-5, 0.0)) * vec2(caStrength, caStrength * 0.42);

      float r = texture2D(tDiffuse, clamp(vUv + caOffset, 0.001, 0.999)).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, clamp(vUv - caOffset, 0.001, 0.999)).b;
      vec3 col = vec3(r, g, b);

      // Gentle highlight shoulder prevents clipped whiteout while keeping obsidian true
      vec3 excess = max(col - vec3(0.88), vec3(0.0));
      col = min(col, vec3(0.88)) + excess / (1.0 + excess * 1.45);

      // Anamorphic 2.39:1 cinema vignette
      vec2 anamorphic = centered * vec2(0.92, 1.32);
      float vig = 1.0 - uVignette * smoothstep(0.28, 1.05, length(anamorphic));
      col *= vig;

      // Animated fine silver-halide film grain
      float grainSeed = fract(uTime * 17.317);
      float n = hash12(gl_FragCoord.xy + vec2(grainSeed * 419.0, grainSeed * 271.0)) - 0.5;
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      float grainMask = mix(0.65, 0.35, smoothstep(0.0, 0.85, luma));
      col += n * 0.018 * grainMask;

      gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
    }
  `,
};

/* ============================================================================
 * ACT LOOKUP & CONTINUOUS TELEMETRY INTERPOLATION
 * ========================================================================== */

function resolveActIndex(p) {
  const clamped = clamp(p, 0, 1);
  for (let i = 0; i < ACTS.length; i++) {
    const [start, end] = ACTS[i].range;
    if (clamped >= start && (clamped < end || i === ACTS.length - 1)) {
      return i;
    }
  }
  return 0;
}

const SCALE_KNOTS = [
  { t: 0.0, scale: 1.0, nodes: 12000 },
  { t: 0.1, scale: 1.4, nodes: 14400 },
  { t: 0.21, scale: 4.8, nodes: 18600 },
  { t: 0.33, scale: 12.0, nodes: 21400 },
  { t: 0.46, scale: 28.5, nodes: 23608 },
  { t: 0.58, scale: 64.0, nodes: 25800 },
  { t: 0.7, scale: 110.0, nodes: 27400 },
  { t: 0.8, scale: 140.0, nodes: 28200 },
  { t: 0.92, scale: 3200.0, nodes: 30720 },
  { t: 1.0, scale: 4800.0, nodes: 30720 },
];

function computeScaleAndNodes(p) {
  const clamped = clamp(p, 0, 1);
  for (let i = 0; i < SCALE_KNOTS.length - 1; i++) {
    const a = SCALE_KNOTS[i];
    const b = SCALE_KNOTS[i + 1];
    if (clamped <= b.t || i === SCALE_KNOTS.length - 2) {
      const u = clamp((clamped - a.t) / Math.max(1e-5, b.t - a.t), 0, 1);
      return {
        scale: a.scale * Math.pow(b.scale / a.scale, u),
        nodes: Math.round(lerp(a.nodes, b.nodes, u)),
      };
    }
  }
  return { scale: 4800.0, nodes: WORLD_ANCHORS.swarmCount };
}

function getAutoPlaySpeed(p) {
  if (p < 0.1) return 0.062;
  if (p < 0.21) return 0.017;
  if (p < 0.33) return 0.018;
  if (p < 0.58) {
    // Gentle micro-dwell as camera passes each of the 7 monoliths
    let minDist = 1;
    for (const stopT of Object.values(MONOLITH_STOP_T)) {
      minDist = Math.min(minDist, Math.abs(p - stopT));
    }
    const dwell = minDist < 0.009 ? 0.58 : 1.0;
    return 0.0165 * dwell;
  }
  if (p < 0.7) return 0.017;
  if (p < 0.8) return 0.018;
  if (p < 0.92) return 0.0215; // Majestic continuous cosmic pull-back
  return 0.014;
}

/* ============================================================================
 * APPLICATION BOOTSTRAP
 * ========================================================================== */

const stageEl = document.getElementById('webgl-stage');
const act0PaperEl = document.getElementById('act0-paper');
const shatterFlashEl = document.getElementById('shatter-flash');
const glitchBoxEl = document.getElementById('act0-glitch-box');
const glitchTypedEnEl = document.getElementById('glitch-typed-en');
const glitchTypedZhEl = document.getElementById('glitch-typed-zh');
const hudRootEl = document.getElementById('hud-root');

const GLITCH_EN_TEXT = "> No. Let's not do another boring page.";
const GLITCH_ZH_TEXT =
  '不。真正的系统不在死板的纸面上——我们直接潜入裸金属底层。';

const state = {
  progress: 0.0,
  targetProgress: 0.0,
  velocity: 0.0,
  actIndex: 0,
  lang: 'bi', // 'bi' (中英) | 'en'
  shattered: false,
  shatterAmount: 0.0,
  glitchPhase: 'idle', // 'idle' | 'running' | 'broken'
  autoPlay: false,
  activeMonolithId: MONOLITH_PROJECTS[0].id,
  manualMonolithUntil: 0,
  activePubIndex: 0,
  pubFilter: 'all',
  userLockedPub: false,
  scaleMultiplier: 1.0,
  nodeCount: 12000,
  fps: 60,
  uptime: 0,
};

/* ----------------------------------------------------------------------------
 * THREE.JS SCENE, CAMERA, LIGHTS & COMPOSER
 * -------------------------------------------------------------------------- */

const getViewport = () => ({
  w: Math.max(1, window.innerWidth || document.documentElement.clientWidth || 1280),
  h: Math.max(1, window.innerHeight || document.documentElement.clientHeight || 720),
  dpr: Math.min(window.devicePixelRatio || 1, 2),
});

const initialVp = getViewport();

const renderer = new THREE.WebGLRenderer({
  antialias: false,
  powerPreference: 'high-performance',
  stencil: false,
  depth: true,
});
renderer.setPixelRatio(initialVp.dpr);
renderer.setSize(initialVp.w, initialVp.h);
renderer.setClearColor(new THREE.Color().setRGB(0.0196, 0.0235, 0.0314), 1.0);
stageEl.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color().setRGB(0.0196, 0.0235, 0.0314);

const camera = new THREE.PerspectiveCamera(
  45,
  initialVp.w / initialVp.h,
  0.2,
  9500
);

// Note: world-acts.js installs its own bloom-calibrated architectural studio lighting rig.

// Master Camera Spline
const cameraSpline = buildMasterCameraSpline(CAMERA_KEYFRAMES);

// Post-Processing Pipeline: RenderPass -> UnrealBloomPass -> Cinematic ShaderPass
const composer = new EffectComposer(renderer);
composer.setPixelRatio(initialVp.dpr);
composer.setSize(initialVp.w, initialVp.h);

const renderPass = new RenderPass(scene, camera);
composer.addPass(renderPass);

const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(initialVp.w, initialVp.h),
  0.62,
  0.45,
  0.76
);
bloomPass.threshold = 0.76;
bloomPass.strength = 0.62;
bloomPass.radius = 0.45;
composer.addPass(bloomPass);

const cinematicPass = new ShaderPass(CinematicFinalShader);
composer.addPass(cinematicPass);

/* ----------------------------------------------------------------------------
 * INSTANTIATE WORLD ACTS, 30,720-NODE SWARM HORIZON & SPATIAL AUDIO ENGINE
 * -------------------------------------------------------------------------- */

const worldActs = createWorldActs(scene);
const swarmHorizon = createSwarmHorizon(scene);
const audio = createAudioEngine();

function safeAudioIsEnabled() {
  try {
    return Boolean(audio && typeof audio.isEnabled === 'function' && audio.isEnabled());
  } catch (_) {
    return false;
  }
}

/* ============================================================================
 * POPULATE DIEGETIC SWISS HUD FROM MANIFEST.JS
 * ========================================================================== */

const dom = {
  actCode: document.getElementById('hud-act-code'),
  actTitleEn: document.getElementById('hud-act-title-en'),
  actTitleZh: document.getElementById('hud-act-title-zh'),
  telXyz: document.getElementById('tel-xyz'),
  telScale: document.getElementById('tel-scale'),
  telNodes: document.getElementById('tel-nodes'),
  telFps: document.getElementById('tel-fps'),
  telUptime: document.getElementById('tel-uptime'),
  btnLang: document.getElementById('btn-lang'),
  btnAuto: document.getElementById('btn-auto'),
  btnAudio: document.getElementById('btn-audio'),
  btnFull: document.getElementById('btn-full'),
  btnReplay: document.getElementById('btn-replay'),
  act3Tabs: document.getElementById('act3-tabs'),
  act3Body: document.getElementById('act3-monolith-body'),
  act4Tabs: document.getElementById('act4-tabs'),
  act4Body: document.getElementById('act4-monolith-body'),
  pubSpotlight: document.getElementById('pub-spotlight'),
  pubList: document.getElementById('pub-list'),
  pubFilterBar: document.getElementById('pub-filter-bar'),
  act7Exp: document.getElementById('act7-exponent'),
  act7Mult: document.getElementById('act7-multiplier'),
  act7Z: document.getElementById('act7-zdepth'),
  progressRail: document.getElementById('progress-rail'),
  progressFill: document.getElementById('progress-fill'),
  progressThumb: document.getElementById('progress-thumb'),
  railStops: document.getElementById('rail-stops'),
  bottomSubEn: document.getElementById('bottom-sub-en'),
  bottomSubZh: document.getElementById('bottom-sub-zh'),
  actPanels: Array.from(document.querySelectorAll('[data-act-panel]')),
  strikeLines: Array.from(document.querySelectorAll('.cv-strike-line')),
};

function renderStaticManifestPanels() {
  // ACT 1: Hero, Capabilities & 3-Stage Trajectory
  document.getElementById('act1-role-en').textContent = PROFILE.roleEn;
  document.getElementById('act1-role-zh').textContent = PROFILE.roleZh;
  document.getElementById('act1-manifesto-en').textContent = PROFILE.manifestoEn;
  document.getElementById('act1-manifesto-zh').textContent = PROFILE.manifestoZh;
  document.getElementById('act1-sub-en').textContent = PROFILE.subManifestoEn;
  document.getElementById('act1-sub-zh').textContent = PROFILE.subManifestoZh;

  document.getElementById('act1-capabilities').innerHTML = PROFILE.capabilities
    .map((cap) => `<span class="cap-tag">${escapeHtml(cap)}</span>`)
    .join('');

  document.getElementById('act1-journey').innerHTML = PROFILE.journey
    .map(
      (j) => `
      <div class="journey-item">
        <div class="j-phase">
          <span>${escapeHtml(j.phase)}</span>
          <span data-zh>${escapeHtml(j.phaseZh)}</span>
        </div>
        <div class="j-org">${escapeHtml(j.org)}</div>
        <div class="j-detail">${escapeHtml(j.detailEn)}</div>
        <div class="j-detail" data-zh>${escapeHtml(j.detailZh)}</div>
      </div>
    `
    )
    .join('');

  // ACT 2: GCE Bare Metal & CME Group Case Study
  document.getElementById('act2-platform').textContent = `ACT 02 // ${BARE_METAL_FOCUS.platform.toUpperCase()}`;
  document.getElementById('act2-headline-en').textContent =
    BARE_METAL_FOCUS.headlineEn;
  document.getElementById('act2-headline-zh').textContent =
    BARE_METAL_FOCUS.headlineZh;
  document.getElementById('act2-summary-en').textContent =
    BARE_METAL_FOCUS.summaryEn;
  document.getElementById('act2-summary-zh').textContent =
    BARE_METAL_FOCUS.summaryZh;

  document.getElementById('act2-pillars').innerHTML = BARE_METAL_FOCUS.pillars
    .map(
      (p) => `
      <div class="pillar-box">
        <div class="pillar-idx">${escapeHtml(p.index)} // PILLAR</div>
        <div class="pillar-title">${escapeHtml(p.titleEn)}</div>
        <div class="pillar-title-zh" data-zh>${escapeHtml(p.titleZh)}</div>
        <div class="pillar-desc">${escapeHtml(p.descEn)}</div>
        <div class="pillar-desc" data-zh>${escapeHtml(p.descZh)}</div>
      </div>
    `
    )
    .join('');

  const cs = BARE_METAL_FOCUS.caseStudy;
  document.getElementById('act2-casestudy').innerHTML = `
    <div class="cs-eyebrow">
      <span>${escapeHtml(cs.eyebrowEn)}</span>
      <span data-zh> · ${escapeHtml(cs.eyebrowZh)}</span>
    </div>
    <div class="cs-title-row">
      <span class="cs-title">${escapeHtml(cs.titleEn)}</span>
      <span class="cs-sub">${escapeHtml(cs.subtitleEn)}</span>
    </div>
    <p class="cs-body">${escapeHtml(cs.bodyEn)}</p>
    <p class="cs-body-zh" data-zh>${escapeHtml(cs.bodyZh)}</p>
    <div class="cs-links">
      ${cs.links
        .map(
          (l) => `
        <a href="${escapeHtml(l.url)}" target="_blank" rel="noopener" class="cs-link" data-hover-tick>
          <span class="cs-link-en">${escapeHtml(l.labelEn)}</span>
        </a>
      `
        )
        .join('')}
    </div>
    <p class="cs-prov">${escapeHtml(cs.provenanceEn)}</p>
  `;

  // ACT 6: Interactive Worlds & Daily Craft
  document.getElementById('act6-worlds-grid').innerHTML = CREATIVE_WORLDS.map(
    (w) => `
      <a href="${escapeHtml(w.url)}" class="world-tile" data-hover-tick>
        <div>
          <div class="wt-badge">${escapeHtml(w.badge)}</div>
          <h3 class="wt-title">${escapeHtml(w.titleEn)}</h3>
          <div class="wt-title-zh" data-zh>${escapeHtml(w.titleZh)}</div>
          <p class="wt-desc">${escapeHtml(w.descEn)}</p>
          <p class="wt-desc-zh" data-zh>${escapeHtml(w.descZh)}</p>
        </div>
        <div class="wt-cta">${escapeHtml(w.cta)}</div>
      </a>
    `
  ).join('');

  // ACT 8: Canonical Finale Links from PROFILE.links
  document.getElementById('fin-linkedin').href = PROFILE.links.linkedin;
  document.getElementById('fin-github').href = PROFILE.links.github;
  document.getElementById('fin-scholar').href = PROFILE.links.scholar;
  document.getElementById('fin-cv').href = PROFILE.links.cv;
  document.getElementById('fin-home').href = PROFILE.links.homepage;

  // Bottom 9-Act Rail Stops (00..08)
  dom.railStops.innerHTML = ACTS.map((act) => {
    const leftPct = (act.snapProgress * 100).toFixed(2);
    return `
      <button
        type="button"
        class="rail-stop"
        style="left: ${leftPct}%"
        data-stop-act="${act.index}"
        title="ACT ${act.code} — ${escapeHtml(act.titleEn)}"
      >
        <span class="stop-tick"></span>
        <span class="stop-code">${act.code}</span>
      </button>
    `;
  }).join('');
}

/* ----------------------------------------------------------------------------
 * MONOLITHS I & II DYNAMIC RENDERING (ACTS 3 & 4)
 * -------------------------------------------------------------------------- */

const act3Projects = MONOLITH_PROJECTS.filter((m) => m.act === 3);
const act4Projects = MONOLITH_PROJECTS.filter((m) => m.act === 4);

function buildMonolithTabs(container, projects) {
  container.innerHTML = projects
    .map(
      (proj) => `
      <button
        type="button"
        class="mono-tab"
        data-mono-id="${escapeHtml(proj.id)}"
        style="--mono-accent: ${escapeHtml(proj.accent)}"
      >
        <span class="mono-tab-idx">${escapeHtml(proj.index)}</span>
        <span>${escapeHtml(proj.name)}</span>
      </button>
    `
    )
    .join('');

  container.querySelectorAll('[data-mono-id]').forEach((btn) => {
    btn.addEventListener('mouseenter', () => audio.playHoverTick());
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.getAttribute('data-mono-id');
      selectMonolith(id, true);
    });
  });
}

function renderMonolithInspector(actNum, activeId) {
  const projects = actNum === 3 ? act3Projects : act4Projects;
  const tabsContainer = actNum === 3 ? dom.act3Tabs : dom.act4Tabs;
  const bodyContainer = actNum === 3 ? dom.act3Body : dom.act4Body;

  const proj = projects.find((p) => p.id === activeId) || projects[0];
  if (!proj) return;

  tabsContainer.querySelectorAll('[data-mono-id]').forEach((btn) => {
    btn.classList.toggle(
      'is-active',
      btn.getAttribute('data-mono-id') === proj.id
    );
  });

  const [mx, my, mz] = proj.position;
  bodyContainer.innerHTML = `
    <div class="mono-meta-row">
      <span class="mono-venue">${escapeHtml(proj.index)} // ${escapeHtml(proj.venue)}</span>
      <span class="mono-coords">Z:${mz.toFixed(0)}m · X:${mx >= 0 ? '+' : ''}${mx.toFixed(1)}</span>
    </div>
    <h3 class="mono-title">${escapeHtml(proj.name)}</h3>
    <div class="mono-tag-en">${escapeHtml(proj.tagEn)}</div>
    <div class="mono-tag-zh" data-zh>${escapeHtml(proj.tagZh)}</div>
    <p class="mono-summary-en">${escapeHtml(proj.summaryEn)}</p>
    <p class="mono-summary-zh" data-zh>${escapeHtml(proj.summaryZh)}</p>
    <div class="mono-footer">
      <a
        href="${escapeHtml(proj.url)}"
        target="_blank"
        rel="noopener"
        class="swiss-cta"
        style="border-color: ${escapeHtml(proj.accent)}"
      >
        <span>${escapeHtml(proj.cta)}</span>
      </a>
      <span class="cs-prov">SCULPTURE // ${escapeHtml(proj.sculptureType.toUpperCase())}</span>
    </div>
  `;
}

let renderedAct3MonoId = null;
let renderedAct4MonoId = null;

function syncMonolithCards(force = false) {
  const activeProj =
    MONOLITH_PROJECTS.find((m) => m.id === state.activeMonolithId) ||
    MONOLITH_PROJECTS[0];

  const act3Target = activeProj.act === 3 ? activeProj.id : act3Projects[0].id;
  if (force || renderedAct3MonoId !== act3Target) {
    renderedAct3MonoId = act3Target;
    renderMonolithInspector(3, act3Target);
  }

  const act4Target = activeProj.act === 4 ? activeProj.id : act4Projects[0].id;
  if (force || renderedAct4MonoId !== act4Target) {
    renderedAct4MonoId = act4Target;
    renderMonolithInspector(4, act4Target);
  }
}

function selectMonolith(id, snapCamera = false) {
  const proj = MONOLITH_PROJECTS.find((m) => m.id === id);
  if (!proj) return;
  audio.unlock();
  audio.playHoverTick();
  state.activeMonolithId = proj.id;
  state.manualMonolithUntil = performance.now() + 1800;

  if (snapCamera && MONOLITH_STOP_T[proj.id] !== undefined) {
    state.autoPlay = false;
    syncControlPills();
    if (!state.shattered) executeBreak(MONOLITH_STOP_T[proj.id]);
    else state.targetProgress = MONOLITH_STOP_T[proj.id];
  }
  syncMonolithCards();
}

/* ----------------------------------------------------------------------------
 * ACT 5: 12-PUBLICATION RESEARCH ARCHIVE RING SELECTOR
 * -------------------------------------------------------------------------- */

function renderPubSpotlight() {
  const idx = clamp(state.activePubIndex, 0, PUBLICATIONS.length - 1);
  const pub = PUBLICATIONS[idx];
  const steleNum = String(idx + 1).padStart(2, '0');
  dom.pubSpotlight.innerHTML = `
    <div class="spot-top">
      <span>STELE #${steleNum} / 12 &mdash; ${escapeHtml(pub.venue)}</span>
      <span>${escapeHtml(pub.kind.toUpperCase())} · ${pub.year}</span>
    </div>
    <div class="spot-title">${escapeHtml(pub.title)}</div>
    <p class="spot-authors">${highlightAuthor(pub.authors)}</p>
    <a href="${escapeHtml(pub.url)}" target="_blank" rel="noopener" class="swiss-cta">
      <span>Open Publication (${escapeHtml(pub.venue)}) &#8599;</span>
    </a>
  `;
}

function renderPubList() {
  const rowsHtml = PUBLICATIONS.map((pub, idx) => {
    if (state.pubFilter !== 'all' && pub.kind !== state.pubFilter) return '';
    const code = String(idx + 1).padStart(2, '0');
    const isActive = idx === state.activePubIndex;
    return `
      <div
        class="pub-row${isActive ? ' is-active' : ''}"
        role="option"
        aria-selected="${isActive}"
        data-pub-idx="${idx}"
      >
        <span class="pub-idx">[${code}]</span>
        <span class="pub-venue">${escapeHtml(pub.venue)}</span>
        <span class="pub-title-short" title="${escapeHtml(pub.title)}">${escapeHtml(pub.title)}</span>
        <a
          href="${escapeHtml(pub.url)}"
          target="_blank"
          rel="noopener"
          class="pub-ext-link"
          title="Open Paper"
          onclick="event.stopPropagation();"
        >&#8599;</a>
      </div>
    `;
  }).join('');

  dom.pubList.innerHTML = rowsHtml;

  dom.pubList.querySelectorAll('[data-pub-idx]').forEach((row) => {
    const idx = Number(row.getAttribute('data-pub-idx'));
    const activate = () => {
      state.userLockedPub = true;
      if (state.activePubIndex !== idx) {
        state.activePubIndex = idx;
        audio.playHoverTick();
        renderPubSpotlight();
        dom.pubList.querySelectorAll('[data-pub-idx]').forEach((r) => {
          r.classList.toggle(
            'is-active',
            Number(r.getAttribute('data-pub-idx')) === idx
          );
        });
      }
    };
    row.addEventListener('mouseenter', activate);
    row.addEventListener('click', (e) => {
      e.stopPropagation();
      audio.unlock();
      activate();
    });
  });
}

dom.pubFilterBar.querySelectorAll('[data-pub-filter]').forEach((btn) => {
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    audio.unlock();
    audio.playHoverTick();
    state.pubFilter = btn.getAttribute('data-pub-filter') || 'all';
    dom.pubFilterBar.querySelectorAll('[data-pub-filter]').forEach((b) => {
      b.classList.toggle('is-active', b === btn);
    });
    // Ensure activePubIndex matches filter if needed
    if (
      state.pubFilter !== 'all' &&
      PUBLICATIONS[state.activePubIndex]?.kind !== state.pubFilter
    ) {
      const firstMatch = PUBLICATIONS.findIndex(
        (p) => p.kind === state.pubFilter
      );
      if (firstMatch >= 0) state.activePubIndex = firstMatch;
    }
    renderPubSpotlight();
    renderPubList();
  });
});

renderStaticManifestPanels();
buildMonolithTabs(dom.act3Tabs, act3Projects);
buildMonolithTabs(dom.act4Tabs, act4Projects);
syncMonolithCards(true);
renderPubSpotlight();
renderPubList();

// Attach hover audio ticks to static links/buttons
document.querySelectorAll('[data-hover-tick], .finale-btn, .hud-pill').forEach((el) => {
  el.addEventListener('mouseenter', () => audio.playHoverTick());
});

/* ============================================================================
 * ACT 0: 1999 PAPER CV SELF-EDITING GLITCH & SHATTER CHOREOGRAPHY
 * ========================================================================== */

let act0Timers = [];

function clearAct0Timers() {
  for (const id of act0Timers) clearTimeout(id);
  act0Timers = [];
}

function scheduleTimer(fn, delayMs) {
  const id = window.setTimeout(fn, delayMs);
  act0Timers.push(id);
  return id;
}

function resetAct0PaperDOM() {
  clearAct0Timers();
  state.glitchPhase = 'idle';
  dom.strikeLines.forEach((line) => line.classList.remove('is-struck'));
  glitchBoxEl.hidden = true;
  glitchTypedEnEl.textContent = '';
  glitchTypedZhEl.textContent = '';
  act0PaperEl.classList.remove('is-shattered');
  hudRootEl.classList.add('is-act0-veiled');
}

function executeBreak(destinationProgress = ACTS[1].snapProgress) {
  clearAct0Timers();
  if (!state.shattered) {
    state.shattered = true;
    state.glitchPhase = 'broken';
    state.shatterAmount = Math.max(state.shatterAmount, 0.06);

    audio.unlock();
    audio.playShatter();
    worldActs.triggerShatter();

    shatterFlashEl.classList.add('is-active');
    window.setTimeout(() => {
      shatterFlashEl.classList.remove('is-active');
    }, 95);

    act0PaperEl.classList.add('is-shattered');
    hudRootEl.classList.remove('is-act0-veiled');
  }

  if (Number.isFinite(destinationProgress)) {
    state.targetProgress = Math.max(state.targetProgress, destinationProgress);
  }
}

function startGlitchSequence(accelerated = false) {
  if (state.shattered || state.glitchPhase === 'broken') return;
  if (state.glitchPhase === 'running') {
    if (accelerated) executeBreak(ACTS[1].snapProgress);
    return;
  }

  clearAct0Timers();
  state.glitchPhase = 'running';
  const speedScale = accelerated ? 0.42 : 1.0;

  // 1. Rapidly strike through the 4 sterile 1999 academic lines
  dom.strikeLines.forEach((lineEl, idx) => {
    scheduleTimer(() => {
      lineEl.classList.add('is-struck');
      audio.playTypeTick(idx === dom.strikeLines.length - 1);
    }, Math.round(idx * 125 * speedScale));
  });

  // 2. Open terminal override box & type out bilingual subversion manifesto
  const boxStartMs = Math.round(dom.strikeLines.length * 120 * speedScale + 70);
  scheduleTimer(() => {
    glitchBoxEl.hidden = false;
    glitchTypedZhEl.textContent = GLITCH_ZH_TEXT;

    const totalChars = GLITCH_EN_TEXT.length;
    const charStepMs = Math.max(9, Math.round(21 * speedScale));

    for (let i = 1; i <= totalChars; i++) {
      scheduleTimer(() => {
        glitchTypedEnEl.textContent = GLITCH_EN_TEXT.slice(0, i);
        if (i % 2 === 1 || i === totalChars) {
          audio.playTypeTick(i === totalChars);
        }
      }, i * charStepMs);
    }

    // 3. Fire The Break immediately after typing completes
    const breakDelayMs = totalChars * charStepMs + Math.round(210 * speedScale);
    scheduleTimer(() => {
      executeBreak(ACTS[1].snapProgress);
    }, breakDelayMs);
  }, boxStartMs);
}

function armInitialAct0Timer() {
  clearAct0Timers();
  scheduleTimer(() => {
    startGlitchSequence(false);
  }, 1400);
}

/* ============================================================================
 * HUD CONTROLS, LANGUAGE SWITCH, RAIL SCRUBBING & KEYBOARD NAVIGATION
 * ========================================================================== */

function syncControlPills() {
  dom.btnAuto.classList.toggle('is-active', state.autoPlay);

  const audioOn = safeAudioIsEnabled();
  dom.btnAudio.classList.toggle('is-active', audioOn);

  dom.btnLang.querySelectorAll('[data-lang-indicator]').forEach((el) => {
    el.classList.toggle(
      'is-active',
      el.getAttribute('data-lang-indicator') === state.lang
    );
  });
}

function setLang(mode) {
  const norm = String(mode ?? '').toLowerCase().trim();
  state.lang = norm === 'en' || norm === 'english' ? 'en' : 'bi';
  document.documentElement.dataset.lang = state.lang;
  syncControlPills();
  return state.lang;
}

function toggleAutoPlay() {
  audio.unlock();
  state.autoPlay = !state.autoPlay;
  if (state.autoPlay) {
    if (!state.shattered) {
      executeBreak(ACTS[1].snapProgress);
    } else if (state.progress >= 0.985) {
      state.progress = 0.11;
      state.targetProgress = 0.12;
    }
  }
  syncControlPills();
  return state.autoPlay;
}

function toggleAudio() {
  audio.unlock();
  const enabled = audio.toggleMute();
  syncControlPills();
  return enabled;
}

function toggleFullscreen() {
  audio.unlock();
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen?.().catch(() => {});
  } else {
    document.exitFullscreen?.().catch(() => {});
  }
}

function snapToAct(index, immediate = false) {
  const idx = clamp(Math.round(Number(index) || 0), 0, ACTS.length - 1);
  state.autoPlay = false;
  syncControlPills();

  if (idx === 0 && immediate) {
    replay();
    return;
  }

  const dest = ACTS[idx].snapProgress;
  if (idx > 0 && !state.shattered) {
    state.shattered = true;
    state.glitchPhase = 'broken';
    state.shatterAmount = 1.0;
    clearAct0Timers();
    act0PaperEl.classList.add('is-shattered');
    hudRootEl.classList.remove('is-act0-veiled');
    worldActs.triggerShatter();
  }

  setProgress(dest, immediate);
}

function setProgress(p, immediate = false) {
  const clamped = clamp(Number(p), 0, 1);
  state.autoPlay = false;
  syncControlPills();

  if (clamped > 0.02 && !state.shattered) {
    clearAct0Timers();
    state.shattered = true;
    state.glitchPhase = 'broken';
    state.shatterAmount = 1.0;
    act0PaperEl.classList.add('is-shattered');
    hudRootEl.classList.remove('is-act0-veiled');
    worldActs.triggerShatter();
  } else if (clamped === 0 && immediate) {
    worldActs.resetShatter();
    state.shattered = false;
    state.shatterAmount = 0;
    resetAct0PaperDOM();
  }

  state.targetProgress = clamped;
  if (immediate) {
    hudRootEl.classList.add('is-instant');
    act0PaperEl.classList.add('is-instant');
    state.progress = clamped;
    state.velocity = 0;
    stepSimulation(0.016, true);
    void hudRootEl.offsetHeight;
    void act0PaperEl.offsetHeight;
    hudRootEl.classList.remove('is-instant');
    act0PaperEl.classList.remove('is-instant');
  }
}

function replay() {
  audio.unlock();
  state.autoPlay = false;
  state.shattered = false;
  state.shatterAmount = 0.0;
  state.progress = 0.0;
  state.targetProgress = 0.0;
  state.velocity = 0.0;
  state.userLockedPub = false;
  hudRootEl.classList.add('is-instant');
  act0PaperEl.classList.add('is-instant');
  worldActs.resetShatter();
  resetAct0PaperDOM();
  syncControlPills();
  stepSimulation(0.016, true);
  void hudRootEl.offsetHeight;
  void act0PaperEl.offsetHeight;
  hudRootEl.classList.remove('is-instant');
  act0PaperEl.classList.remove('is-instant');
  armInitialAct0Timer();
}

// Button Bindings
dom.btnLang.addEventListener('click', (e) => {
  e.stopPropagation();
  audio.unlock();
  audio.playHoverTick();
  setLang(state.lang === 'bi' ? 'en' : 'bi');
});

dom.btnAuto.addEventListener('click', (e) => {
  e.stopPropagation();
  toggleAutoPlay();
});

dom.btnAudio.addEventListener('click', (e) => {
  e.stopPropagation();
  toggleAudio();
});

dom.btnFull.addEventListener('click', (e) => {
  e.stopPropagation();
  toggleFullscreen();
});

dom.btnReplay.addEventListener('click', (e) => {
  e.stopPropagation();
  replay();
});

// Act 0 Paper Click Interaction
act0PaperEl.addEventListener('click', (e) => {
  if (e.target.closest('a')) return;
  audio.unlock();
  syncControlPills();
  if (!state.shattered) {
    if (state.glitchPhase === 'idle') {
      startGlitchSequence(true);
    } else {
      executeBreak(ACTS[1].snapProgress);
    }
  }
});

// Global first-gesture audio unlock
['pointerdown', 'keydown', 'touchstart'].forEach((evtName) => {
  window.addEventListener(
    evtName,
    () => {
      audio.unlock();
      syncControlPills();
    },
    { passive: true }
  );
});

// Wheel / Trackpad Flight Scrubbing
window.addEventListener(
  'wheel',
  (e) => {
    // Allow natural list scrolling inside scrollable HUD cards when overflowing
    const scrollBox = e.target.closest('.pub-list, .swiss-card');
    if (scrollBox && scrollBox.scrollHeight > scrollBox.clientHeight + 4) {
      const atTop = scrollBox.scrollTop <= 0 && e.deltaY < 0;
      const atBottom =
        scrollBox.scrollTop + scrollBox.clientHeight >=
          scrollBox.scrollHeight - 2 && e.deltaY > 0;
      if (!atTop && !atBottom) return;
    }

    e.preventDefault();
    audio.unlock();
    syncControlPills();

    if (!state.shattered) {
      if (Math.abs(e.deltaY) > 2) {
        if (state.glitchPhase === 'idle') startGlitchSequence(true);
        else executeBreak(ACTS[1].snapProgress);
      }
      return;
    }

    if (state.autoPlay) {
      state.autoPlay = false;
      syncControlPills();
    }

    const modeMultiplier = e.deltaMode === 1 ? 28 : e.deltaMode === 2 ? 320 : 1;
    const rawDelta = (e.deltaY || e.deltaX) * modeMultiplier;
    const clampedDelta = clamp(rawDelta, -180, 180);
    state.targetProgress = clamp(
      state.targetProgress + clampedDelta * 0.00028,
      0.015,
      1.0
    );
    state.userLockedPub = false;
  },
  { passive: false }
);

// Touch / Canvas Drag Scrubbing & Mouse NDC Tracking (starts off-axis until pointer enters)
const mouseNDC = new THREE.Vector2(-1.8, 1.8);
const dampedMouse = new THREE.Vector2(-1.8, 1.8);
let hasRealPointer = false;
const raycaster = new THREE.Raycaster();
const mouseRayOrigin = new THREE.Vector3();
const mouseRayDir = new THREE.Vector3(0, 0, -1);

let isStageDragging = false;
let lastDragY = 0;

window.addEventListener(
  'pointermove',
  (e) => {
    const vp = getViewport();
    const nx = clamp((e.clientX / vp.w) * 2 - 1, -1, 1);
    const ny = clamp(-(e.clientY / vp.h) * 2 + 1, -1, 1);
    if (!hasRealPointer) {
      hasRealPointer = true;
      dampedMouse.set(nx, ny);
    }
    mouseNDC.set(nx, ny);

    if (isStageDragging && state.shattered) {
      const dy = lastDragY - e.clientY;
      lastDragY = e.clientY;
      if (Math.abs(dy) > 0.2) {
        if (state.autoPlay) {
          state.autoPlay = false;
          syncControlPills();
        }
        state.targetProgress = clamp(
          state.targetProgress + dy * 0.0011,
          0.015,
          1.0
        );
      }
    }
  },
  { passive: true }
);

stageEl.addEventListener('pointerdown', (e) => {
  isStageDragging = true;
  lastDragY = e.clientY;
  stageEl.setPointerCapture?.(e.pointerId);
});

window.addEventListener('pointerup', () => {
  isStageDragging = false;
});

// Bottom Progress Rail Scrubbing & Act Stop Snapping
let isRailScrubbing = false;

function scrubRailFromClientX(clientX) {
  const rect = dom.progressRail.getBoundingClientRect();
  if (rect.width <= 1) return;
  const ratio = clamp((clientX - rect.left) / rect.width, 0, 1);
  state.autoPlay = false;
  syncControlPills();

  if (ratio > 0.015 && !state.shattered) {
    executeBreak(ratio);
  }
  state.targetProgress = ratio;
}

dom.railStops.querySelectorAll('[data-stop-act]').forEach((stopBtn) => {
  stopBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
  stopBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const idx = Number(stopBtn.getAttribute('data-stop-act'));
    audio.unlock();
    audio.playHoverTick();
    if (idx === 0) replay();
    else snapToAct(idx, false);
  });
});

dom.progressRail.addEventListener('pointerdown', (e) => {
  if (e.target.closest('[data-stop-act]')) return;
  isRailScrubbing = true;
  audio.unlock();
  dom.progressRail.setPointerCapture?.(e.pointerId);
  scrubRailFromClientX(e.clientX);
});

dom.progressRail.addEventListener('pointermove', (e) => {
  if (!isRailScrubbing) return;
  scrubRailFromClientX(e.clientX);
});

dom.progressRail.addEventListener('pointerup', () => {
  isRailScrubbing = false;
});

// Keyboard Shortcuts: ArrowRight, ArrowLeft, Space, [A], [M], [F]
window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const key = e.key;

  if (key === 'ArrowRight' || key === ' ') {
    e.preventDefault();
    if (!state.shattered) {
      executeBreak(ACTS[1].snapProgress);
      return;
    }
    const nextIdx = Math.min(ACTS.length - 1, state.actIndex + 1);
    snapToAct(nextIdx, false);
  } else if (key === 'ArrowLeft') {
    e.preventDefault();
    if (!state.shattered) return;
    const prevIdx = Math.max(1, state.actIndex - 1);
    snapToAct(prevIdx, false);
  } else if (key === 'a' || key === 'A') {
    e.preventDefault();
    toggleAutoPlay();
  } else if (key === 'm' || key === 'M') {
    e.preventDefault();
    toggleAudio();
  } else if (key === 'f' || key === 'F') {
    e.preventDefault();
    toggleFullscreen();
  }
});

// Resize Handler with Strict Pixel-Ratio Clamping & NaN Guards
window.addEventListener('resize', () => {
  const vp = getViewport();
  camera.aspect = vp.w / vp.h;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(vp.dpr);
  renderer.setSize(vp.w, vp.h);
  composer.setPixelRatio(vp.dpr);
  composer.setSize(vp.w, vp.h);
  bloomPass.resolution.set(vp.w, vp.h);
});

/* ============================================================================
 * REAL-TIME SIMULATION, CAMERA FLIGHT & HUD SYNCHRONIZATION LOOP
 * ========================================================================== */

const camForward = new THREE.Vector3();
const camRight = new THREE.Vector3();
const camUp = new THREE.Vector3();
const finalCamPos = new THREE.Vector3();
const worldUp = new THREE.Vector3(0, 1, 0);

let lastActiveActDom = -1;
let fpsAccumTime = 0;
let fpsFrames = 0;
let startTimestamp = performance.now();
let prevTimestamp = startTimestamp;

function syncHudFrame(nowMs) {
  const p = state.progress;
  const actIdx = resolveActIndex(p);
  const act = ACTS[actIdx];

  // Act transition detection
  if (actIdx !== lastActiveActDom) {
    lastActiveActDom = actIdx;
    state.actIndex = actIdx;
    if (actIdx > 0 && state.shattered) {
      audio.onActChange(actIdx);
    }

    dom.actCode.textContent = `ACT ${act.code} / 09`;
    dom.actTitleEn.textContent = act.titleEn;
    dom.actTitleZh.textContent = act.titleZh;
    dom.bottomSubEn.textContent = act.subtitleEn;
    dom.bottomSubZh.textContent = act.subtitleZh;

    dom.actPanels.forEach((panel) => {
      const pIdx = Number(panel.getAttribute('data-act-panel'));
      const show = pIdx === actIdx && (actIdx > 0 || state.shattered);
      panel.classList.toggle('is-active', show);
      panel.setAttribute('aria-hidden', show ? 'false' : 'true');
    });

    dom.railStops.querySelectorAll('[data-stop-act]').forEach((stopEl) => {
      stopEl.classList.toggle(
        'is-active',
        Number(stopEl.getAttribute('data-stop-act')) === actIdx
      );
    });
  } else if (actIdx === 0) {
    // Reveal Act 0 post-break micro banner right after shatter triggers
    const panel0 = dom.actPanels[0];
    if (panel0) {
      panel0.classList.toggle('is-active', state.shattered);
      panel0.setAttribute('aria-hidden', state.shattered ? 'false' : 'true');
    }
  }

  // Dynamic Monolith Tracking across Acts 3 & 4
  if ((actIdx === 3 || actIdx === 4) && nowMs > state.manualMonolithUntil) {
    const candidates = actIdx === 3 ? act3Projects : act4Projects;
    let closest = candidates[0];
    let bestDist = Infinity;
    for (const m of candidates) {
      const d = Math.abs(p - (MONOLITH_STOP_T[m.id] ?? 0.4));
      if (d < bestDist) {
        bestDist = d;
        closest = m;
      }
    }
    if (closest && closest.id !== state.activeMonolithId) {
      state.activeMonolithId = closest.id;
      syncMonolithCards();
    }
  }

  // Dynamic Stele Sweep across Act 5 when user hasn't hover-locked a paper
  if (actIdx === 5 && !state.userLockedPub) {
    const localU = clamp((p - 0.58) / 0.12, 0, 0.999);
    const sweptIdx = Math.floor(localU * PUBLICATIONS.length);
    if (sweptIdx !== state.activePubIndex) {
      state.activePubIndex = sweptIdx;
      renderPubSpotlight();
      dom.pubList.querySelectorAll('[data-pub-idx]').forEach((r) => {
        r.classList.toggle(
          'is-active',
          Number(r.getAttribute('data-pub-idx')) === sweptIdx
        );
      });
    }
  }

  // Live Telemetry Strip
  const { scale, nodes } = computeScaleAndNodes(p);
  state.scaleMultiplier = scale;
  state.nodeCount = nodes;

  dom.telXyz.textContent = `${formatSignedCoord(camera.position.x, 2)} ${formatSignedCoord(camera.position.y, 2)} ${formatSignedCoord(camera.position.z, 4)}`;
  dom.telScale.textContent =
    scale >= 100
      ? `${scale.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}×`
      : `${scale.toFixed(1)}×`;
  dom.telNodes.textContent = nodes.toLocaleString('en-US');
  dom.telFps.textContent = String(state.fps);

  const mins = Math.floor(state.uptime / 60);
  const secs = (state.uptime % 60).toFixed(1).padStart(4, '0');
  dom.telUptime.textContent = `${String(mins).padStart(2, '0')}:${secs}`;

  // Act 7 Exponential Scale Jump Perimeter Readouts
  if (actIdx === 7) {
    const logExp = Math.log10(Math.max(1, scale));
    dom.act7Exp.textContent = formatPowerOfTen(logExp);
    dom.act7Mult.textContent = `${scale.toLocaleString('en-US', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    })}×`;
    dom.act7Z.textContent = `${Math.round(camera.position.z)}m`;
  }

  // Bottom Progress Rail Playhead
  const pctStr = `${(p * 100).toFixed(3)}%`;
  dom.progressFill.style.width = pctStr;
  dom.progressThumb.style.left = pctStr;
  dom.progressRail.setAttribute('aria-valuenow', String(Math.round(p * 100)));
}

function stepSimulation(dt, immediate = false) {
  const safeDt = clamp(dt, 0.0005, 0.05);
  const nowMs = performance.now();
  const elapsedSec = (nowMs - startTimestamp) * 0.001;
  state.uptime = elapsedSec;

  // Auto-Play Director Pacing
  if (state.autoPlay && state.shattered) {
    const speed = getAutoPlaySpeed(state.progress);
    state.targetProgress = clamp(
      state.targetProgress + speed * safeDt,
      0,
      0.982
    );
    if (state.progress >= 0.98) {
      state.autoPlay = false;
      syncControlPills();
    }
  }

  // Exponential progress damping & velocity measurement
  const prevP = state.progress;
  if (immediate) {
    state.progress = state.targetProgress;
    state.velocity = 0;
  } else {
    state.progress = damp(state.progress, state.targetProgress, 5.2, safeDt);
    const rawVel = Math.abs(state.progress - prevP) / safeDt;
    state.velocity = damp(state.velocity, clamp(rawVel * 4.8, 0, 1), 8.0, safeDt);
  }

  // Ramp shatterAmount cleanly once broken
  if (state.shattered) {
    state.shatterAmount = immediate
      ? 1.0
      : Math.min(1.0, state.shatterAmount + safeDt * 0.92);
  }

  // Sample Master Camera Spline
  const sampled = cameraSpline.sample(state.progress);

  // Subtle Damped Mouse Parallax (±0.45 world units, scaled down in Act 0 & Act 8)
  dampedMouse.x = damp(dampedMouse.x, mouseNDC.x, 6.5, safeDt);
  dampedMouse.y = damp(dampedMouse.y, mouseNDC.y, 6.5, safeDt);

  const act0Atten = THREE.MathUtils.smoothstep(state.progress, 0.02, 0.11);
  const act8Atten = 1.0 - 0.68 * THREE.MathUtils.smoothstep(state.progress, 0.9, 0.98);
  const parallaxAmp = 0.45 * act0Atten * act8Atten;

  camForward.subVectors(sampled.look, sampled.pos);
  camRight.crossVectors(camForward, worldUp);
  if (camRight.lengthSq() > 1e-6) camRight.normalize();
  else camRight.set(1, 0, 0);

  camUp.crossVectors(camRight, camForward);
  if (camUp.lengthSq() > 1e-6) camUp.normalize();
  else camUp.set(0, 1, 0);

  const parallaxX = hasRealPointer ? dampedMouse.x : 0;
  const parallaxY = hasRealPointer ? dampedMouse.y : 0;

  finalCamPos
    .copy(sampled.pos)
    .addScaledVector(camRight, parallaxX * parallaxAmp)
    .addScaledVector(camUp, parallaxY * parallaxAmp * 0.72);

  camera.position.copy(finalCamPos);
  camera.lookAt(sampled.look);
  if (Math.abs(camera.fov - sampled.fov) > 0.005) {
    camera.fov = sampled.fov;
    camera.updateProjectionMatrix();
  }
  camera.updateMatrixWorld();

  // Compute 3D Mouse Ray for Ferro-Silicon Core & 30,720-Node Curl Forcefield
  raycaster.setFromCamera(dampedMouse, camera);
  mouseRayOrigin.copy(raycaster.ray.origin);
  mouseRayDir.copy(raycaster.ray.direction);

  // Update World Acts (Acts 0–6)
  worldActs.update({
    time: elapsedSec,
    dt: safeDt,
    progress: state.progress,
    shatterAmount: state.shatterAmount,
    mouseNDC: dampedMouse,
    mouseRayOrigin,
    mouseRayDir,
    activeMonolithId: state.activeMonolithId,
    activePubIndex: state.activePubIndex,
    cameraPos: camera.position,
  });

  // Update 30,720-Node Swarm & Planetary Horizon (Acts 1–8)
  swarmHorizon.update({
    time: elapsedSec,
    dt: safeDt,
    progress: state.progress,
    velocity: state.velocity,
    mouseNDC: dampedMouse,
    mouseRayOrigin,
    mouseRayDir,
    cameraPos: camera.position,
  });

  // Update Procedural Spatial Web Audio
  const currentAct = resolveActIndex(state.progress);
  audio.update({
    time: elapsedSec,
    dt: safeDt,
    progress: state.progress,
    velocity: state.velocity,
    actIndex: currentAct,
  });

  // Update Post-Processing Uniforms
  cinematicPass.uniforms.uTime.value = elapsedSec;
  cinematicPass.uniforms.uVelocity.value = state.velocity;
  cinematicPass.uniforms.uVignette.value = state.shattered ? 0.34 : 0.06;

  // Render Post-Processed WebGL Frame & Sync Diegetic HTML HUD
  composer.render();
  syncHudFrame(nowMs);
}

function animate(now) {
  requestAnimationFrame(animate);
  const dt = (now - prevTimestamp) * 0.001;
  prevTimestamp = now;

  fpsFrames++;
  fpsAccumTime += dt;
  if (fpsAccumTime >= 0.5) {
    state.fps = clamp(Math.round(fpsFrames / fpsAccumTime), 1, 240);
    fpsFrames = 0;
    fpsAccumTime = 0;
  }

  stepSimulation(dt, false);
}

/* ============================================================================
 * AUTOMATED DIRECTOR & VISUAL QA HOOK (window.__LAST_BORING__)
 * ========================================================================== */

window.__LAST_BORING__ = {
  setProgress(p, immediate = false) {
    setProgress(p, immediate);
    return this.getState();
  },
  snapToAct(index, immediate = false) {
    snapToAct(index, immediate);
    return this.getState();
  },
  triggerShatter() {
    executeBreak(ACTS[1].snapProgress);
    return this.getState();
  },
  replay() {
    replay();
    return this.getState();
  },
  toggleAutoPlay() {
    return toggleAutoPlay();
  },
  toggleAudio() {
    return toggleAudio();
  },
  setLang(mode) {
    return setLang(mode);
  },
  getState() {
    return {
      progress: Number(state.progress.toFixed(5)),
      targetProgress: Number(state.targetProgress.toFixed(5)),
      actIndex: state.actIndex,
      actCode: ACTS[state.actIndex]?.code ?? '00',
      actId: ACTS[state.actIndex]?.id ?? 'shatter',
      actTitle: ACTS[state.actIndex]?.titleEn ?? '',
      shattered: state.shattered,
      shatterAmount: Number(state.shatterAmount.toFixed(4)),
      glitchPhase: state.glitchPhase,
      autoPlay: state.autoPlay,
      audioEnabled: safeAudioIsEnabled(),
      lang: state.lang,
      activeMonolithId: state.activeMonolithId,
      activePubIndex: state.activePubIndex,
      scaleMultiplier: Number(state.scaleMultiplier.toFixed(2)),
      nodeCount: state.nodeCount,
      fps: state.fps,
      cameraPos: [
        Number(camera.position.x.toFixed(2)),
        Number(camera.position.y.toFixed(2)),
        Number(camera.position.z.toFixed(2)),
      ],
      cameraFov: Number(camera.fov.toFixed(2)),
    };
  },
};

/* ============================================================================
 * START INITIAL FRAME & ACT 0 1.4s SELF-EDITING SEQUENCE
 * ========================================================================== */

syncControlPills();
stepSimulation(0.016, true);
armInitialAct0Timer();
requestAnimationFrame(animate);
