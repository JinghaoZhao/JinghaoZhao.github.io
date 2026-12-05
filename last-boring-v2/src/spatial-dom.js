/**
 * THE LAST BORING PORTFOLIO v2 — JINGHAO ZHAO (jz.)
 * 100% Diegetic THREE.CSS3DRenderer World-Space Typography & Whisper Chrome.
 *
 * Desktop: every narrative element lives at exact [x, y, z] & [rx, ry, rz]
 * from `SPATIAL_ANCHORS` / `getHelixPaperTransform(i)`, tethered to WebGL PBR
 * sculptures.
 *
 * Compact (`innerWidth < 960 || aspect < 1.15`, matching `app.js` & `pbr-world.js`):
 * every active node remains a real 3D `CSS3DObject` at its true 3D `Z` depth,
 * dynamically centered horizontally onto the live camera sightline in `update()`
 * so mid-scroll lateral drift is 0px while depth approach/recede stays genuine 3D.
 */

import * as THREE from 'three';
import { CSS3DObject } from 'three/addons/renderers/CSS3DRenderer.js';
import {
  CHAPTERS,
  CAMERA_WAYPOINTS,
  SPATIAL_ANCHORS,
  getHelixPaperTransform,
} from './choreography.js';

const SLIDE_CSS_SCALE = 8.7353 / 900; // Exact 16:10 frustum fill at z=12, fov=40

const COMPACT_MAX_WIDTH = 960;
const COMPACT_MAX_ASPECT = 1.15;
const SHORT_MAX_HEIGHT = 720;

const COMPACT_TOP_NDC = 0.80;

const ACEMAP_TAG_TRANSFORMS = [
  { pos: [2.35, 3.55, -354.2], rot: [0.0, -0.16, 0.0] },
  { pos: [3.85, 1.95, -356.8], rot: [0.0, -0.22, 0.0] },
  { pos: [1.65, 0.55, -355.4], rot: [0.0, -0.12, 0.0] },
  { pos: [-0.65, 3.95, -357.6], rot: [0.0, 0.08, 0.0] },
  { pos: [2.95, 3.10, -361.2], rot: [0.0, -0.18, 0.0] },
  { pos: [-0.25, 0.65, -360.4], rot: [0.0, 0.14, 0.0] }, // Shifted right to clear Acemap body on desktop
];

// Compact staging of the 6 Acemap discipline tags (NDC x, NDC y, depth) inside lower crystal cloud
const ACEMAP_TAG_COMPACT = [
  [-0.44, -0.18, 15.0],
  [0.42, -0.29, 16.5],
  [-0.30, -0.42, 18.0],
  [0.46, -0.53, 19.5],
  [-0.46, -0.64, 21.0],
  [0.18, -0.73, 22.5],
];

// Mutually exclusive compact progress & scale bands for Act 07 scale markers
const SCALE_MARKER_COMPACT = {
  m0: { refDepth: 12.0, refFov: 56.0, minP: 0.760, maxP: 0.810 },
  m2: { refDepth: 54.0, refFov: 59.0, minP: 0.806, maxP: 0.848 },
  m4: { refDepth: 300.0, refFov: 56.0, minP: 0.844, maxP: 0.876 },
  m7: { refDepth: 400.0, refFov: 46.0, minP: 0.872, maxP: 0.945 },
};

const HORIZON_SOLVE_T = 1.0;
const HORIZON_DEPTH = 115.0;

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(edge0, edge1, x) {
  if (edge1 <= edge0) return x >= edge1 ? 1 : 0;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatAuthors(authors) {
  const escaped = escapeHtml(authors);
  return escaped.replace(
    /Jinghao Zhao/g,
    '<span class="sp-author-self">Jinghao Zhao</span>'
  );
}

function formatScaleExponent(expStr) {
  const raw = String(expStr ?? '').trim();
  const supMap = {
    '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4',
    '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9',
  };
  const m = raw.match(/^10([⁰¹²³⁴⁵⁶⁷⁸⁹]+)\s*(.*)$/);
  if (!m) return escapeHtml(raw);
  const digits = m[1].replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/g, (c) => supMap[c] || c);
  const unit = m[2] ? `<span class="sp-scale-unit">${escapeHtml(m[2])}</span>` : '';
  return `<span class="sp-scale-base">10</span><sup class="sp-scale-sup">${escapeHtml(digits)}</sup>${unit}`;
}

function linkAttrs(url) {
  const safeUrl = escapeHtml(url);
  if (/^https?:\/\//i.test(String(url || ''))) {
    return `href="${safeUrl}" target="_blank" rel="noopener noreferrer"`;
  }
  return `href="${safeUrl}"`;
}

function preventDragOnInteractive(rootEl) {
  const stop = (e) => e.stopPropagation();
  const controls = rootEl.querySelectorAll('a, button');
  for (let i = 0; i < controls.length; i++) {
    controls[i].addEventListener('pointerdown', stop);
    controls[i].addEventListener('mousedown', stop);
    controls[i].addEventListener('touchstart', stop, { passive: true });
  }
}

function cameraAt(tRaw) {
  const t = clamp(tRaw, 0, 1);
  const wps = CAMERA_WAYPOINTS;
  let a = wps[0];
  let b = wps[wps.length - 1];
  for (let i = 0; i < wps.length - 1; i++) {
    if (t >= wps[i].t && t <= wps[i + 1].t) {
      a = wps[i];
      b = wps[i + 1];
      break;
    }
  }
  const span = Math.max(1e-6, b.t - a.t);
  const k = clamp((t - a.t) / span, 0, 1);
  const mix = (x, y) => x + (y - x) * k;
  return {
    pos: [mix(a.pos[0], b.pos[0]), mix(a.pos[1], b.pos[1]), mix(a.pos[2], b.pos[2])],
    look: [mix(a.look[0], b.look[0]), mix(a.look[1], b.look[1]), mix(a.look[2], b.look[2])],
    fov: mix(a.fov, b.fov),
  };
}

function adaptedFov(fov, aspect) {
  if (!(aspect < 1.18)) return fov;
  const boost = clamp((1.18 - aspect) * 11.5, 0, 8.5);
  return Math.max(fov, Math.min(54.0, fov + boost));
}

function readViewport() {
  const w = Math.max(
    1,
    (typeof window !== 'undefined' && window.innerWidth) ||
      (document.documentElement && document.documentElement.clientWidth) ||
      1440
  );
  const h = Math.max(
    1,
    (typeof window !== 'undefined' && window.innerHeight) ||
      (document.documentElement && document.documentElement.clientHeight) ||
      900
  );
  const aspect = w / h;
  const compact = w < COMPACT_MAX_WIDTH || aspect < COMPACT_MAX_ASPECT;
  return {
    w,
    h,
    aspect,
    compact,
    shortCompact: compact && h < SHORT_MAX_HEIGHT,
    portrait: aspect < 1.0,
    tightBar: w <= 768,
  };
}

export function createSpatialDOM({
  cssScene,
  chromeRoot,
  content,
  lang = 'en',
  callbacks = {},
}) {
  const spatialNodes = [];
  const _camSpacePos = new THREE.Vector3();

  // Reusable camera/staging vectors (zero per-frame allocations)
  const _camPos = new THREE.Vector3();
  const _camRight = new THREE.Vector3();
  const _camUp = new THREE.Vector3();
  const _camFwd = new THREE.Vector3();
  const _camBack = new THREE.Vector3();
  const _p = new THREE.Vector3();
  const _worldUp = new THREE.Vector3(0, 1, 0);
  const _basis = new THREE.Matrix4();
  const _liveQuat = new THREE.Quaternion();
  const _tiltQ = new THREE.Quaternion();
  const _tiltE = new THREE.Euler();

  // Seamless paper-white backdrop curtain behind #css3d-layer ONLY for Slide 0 idle
  let curtainEl = document.getElementById('slide-curtain');
  if (!curtainEl) {
    curtainEl = document.createElement('div');
    curtainEl.id = 'slide-curtain';
    curtainEl.setAttribute('aria-hidden', 'true');
    const stageRoot = (chromeRoot && chromeRoot.parentElement) || document.body;
    const cssLayer = document.getElementById('css3d-layer');
    if (cssLayer && cssLayer.parentElement === stageRoot) {
      stageRoot.insertBefore(curtainEl, cssLayer);
    } else {
      stageRoot.appendChild(curtainEl);
    }
  }
  let curtainRevealed = false;

  // Off-screen host for layout height measurement
  const measureHost = document.createElement('div');
  measureHost.setAttribute('aria-hidden', 'true');
  measureHost.style.cssText =
    'position:fixed;left:-20000px;top:0;visibility:hidden;pointer-events:none;contain:layout style;';
  document.body.appendChild(measureHost);

  function addSpatialNode({
    html,
    pos,
    rot = [0, 0, 0],
    scale = 0.0115,
    nearFade = [1.8, 5.2],
    farFade = [21.0, 31.0],
    minProgress = -1,
    minProgressRamp = 0.02,
    maxProgress = 2,
    interactive = false,
    role = 'gallery',
  }) {
    const outer = document.createElement('div');
    outer.className = 'spatial-node';

    const inner = document.createElement('div');
    inner.className = 'spatial-inner';
    inner.innerHTML = html;
    outer.appendChild(inner);

    if (interactive) {
      preventDragOnInteractive(inner);
    }

    const obj = new CSS3DObject(outer);
    obj.position.set(pos[0], pos[1], pos[2]);
    obj.rotation.set(rot[0] || 0, rot[1] || 0, rot[2] || 0);
    obj.scale.setScalar(scale);
    obj.visible = false;
    cssScene.add(obj);

    const record = {
      obj,
      outer,
      inner,
      role,
      base: {
        pos: [pos[0], pos[1], pos[2]],
        rot: [rot[0] || 0, rot[1] || 0, rot[2] || 0],
        scale,
        nearFade,
        farFade,
        minProgress,
        minProgressRamp,
        maxProgress,
      },
      posVec: new THREE.Vector3(pos[0], pos[1], pos[2]),
      nearFade,
      farFade,
      minProgress,
      minProgressRamp,
      maxProgress,
      interactive,
      hidden: false,
      liveTrack: null, // In compact mode: { z, ndcX, ndcY, topNdc, measuredH, scale, yawTilt, pitchTilt }
      wasVisible: false,
      lastOpacity: -1,
      pointerActive: false,
    };

    spatialNodes.push(record);
    return record;
  }

  // =========================================================================
  // ACT 00: DEADPAN WHITE PRESENTATION SLIDE 1 ([0, 0, 0], 1440 x 900)
  // =========================================================================
  const s0 = content.slide0;
  const overrideRawLines = Array.isArray(s0.overrideLines) ? s0.overrideLines : [];
  const totalOverrideChars = overrideRawLines.reduce((acc, l) => acc + l.length, 0);

  const slideOuter = document.createElement('div');
  slideOuter.className = 'spatial-node';
  slideOuter.innerHTML = `
    <div class="slide0-sheet" role="region" aria-label="${escapeHtml(s0.title)}">
      <div class="slide0-inner">
        <div class="slide0-topbar">
          <span>${escapeHtml(s0.deckHeader)}</span>
          <span class="slide0-topbar-meta">16:10  ·  40° PERSP</span>
        </div>

        <div class="slide0-body">
          <div class="slide0-accent-bar"></div>
          <h1 class="slide0-title">${escapeHtml(s0.title)}</h1>
          <p class="slide0-subtitle">${escapeHtml(s0.subtitle)}</p>

          <ul class="slide0-bullets">
            ${(s0.bullets || [])
              .map(
                (b) => `
              <li class="slide0-bullet">
                <span class="slide0-bullet-text">${escapeHtml(b)}</span>
                <span class="slide0-strike"></span>
              </li>`
              )
              .join('')}
          </ul>

          <div class="slide0-override" aria-live="polite">
            <div class="slide0-jam-badge">${escapeHtml(s0.jamNotice)}</div>
            <div class="slide0-override-lines">
              <div class="slide0-override-line" data-line="0"><span class="slide0-override-text"></span><span class="slide0-caret" aria-hidden="true" style="display:none">▍</span></div>
              <div class="slide0-override-line" data-line="1"><span class="slide0-override-text"></span><span class="slide0-caret" aria-hidden="true" style="display:none">▍</span></div>
              <div class="slide0-override-line" data-line="2"><span class="slide0-override-text"></span><span class="slide0-caret" aria-hidden="true" style="display:none">▍</span></div>
            </div>
          </div>
        </div>

        <div class="slide0-footer">
          <span class="slide0-footer-prompt">${escapeHtml(s0.footerPrompt)}</span>
          <span class="slide0-sound-hint">${escapeHtml(s0.soundHint)}</span>
          <span class="slide0-counter">${escapeHtml(s0.slideCounter)}</span>
        </div>
      </div>
    </div>
  `;

  const slideSheetEl = slideOuter.querySelector('.slide0-sheet');
  const slideBulletTextEls = Array.from(slideOuter.querySelectorAll('.slide0-bullet-text'));
  const slideOverrideLineEls = Array.from(
    slideOuter.querySelectorAll('.slide0-override-line')
  );
  const slideOverrideTextEls = slideOverrideLineEls.map((el) =>
    el.querySelector('.slide0-override-text')
  );
  const slideOverrideCaretEls = slideOverrideLineEls.map((el) =>
    el.querySelector('.slide0-caret')
  );

  slideSheetEl.style.pointerEvents = 'auto';
  slideSheetEl.addEventListener('click', () => {
    if (typeof callbacks.onUserInteract === 'function') {
      callbacks.onUserInteract();
    }
  });

  const slideObj = new CSS3DObject(slideOuter);
  slideObj.position.set(
    SPATIAL_ANCHORS.slideSlab.pos[0],
    SPATIAL_ANCHORS.slideSlab.pos[1],
    SPATIAL_ANCHORS.slideSlab.pos[2]
  );
  slideObj.rotation.set(0, 0, 0);
  slideObj.scale.setScalar(SLIDE_CSS_SCALE);
  slideObj.visible = true;
  cssScene.add(slideObj);

  let lastSlidePhase = '';
  let lastTypedChars = -1;
  let lastStrikeBucket = -1;
  let curtainFast = false;
  let hashJumpCleared = false;

  function updateSlide0(progress, slidePhase, typedRatio) {
    const isShattered = slidePhase === 'shattered' || progress > 0.032;

    const shouldRevealRoom = slidePhase !== 'idle' || progress >= 0.001;
    if (shouldRevealRoom !== curtainRevealed) {
      curtainRevealed = shouldRevealRoom;
      curtainEl.classList.toggle('is-revealed', shouldRevealRoom);
    }
    const shouldRevealFast = progress >= 0.012;
    if (shouldRevealFast !== curtainFast) {
      curtainFast = shouldRevealFast;
      curtainEl.classList.toggle('is-revealed-fast', shouldRevealFast);
    }
    if (!hashJumpCleared && document.documentElement.classList.contains('lb-hash-jump')) {
      hashJumpCleared = true;
      document.documentElement.classList.remove('lb-hash-jump');
    }

    if (isShattered) {
      if (slideObj.visible) {
        slideObj.visible = false;
        slideSheetEl.style.pointerEvents = 'none';
      }
      lastSlidePhase = slidePhase;
      return;
    }

    if (!slideObj.visible) {
      slideObj.visible = true;
      slideSheetEl.style.pointerEvents = 'auto';
    }

    const jammed = slidePhase === 'jam';
    if (slidePhase !== lastSlidePhase) {
      slideSheetEl.classList.toggle('is-jammed', jammed);
      if (!jammed) {
        for (let i = 0; i < slideBulletTextEls.length; i++) {
          slideBulletTextEls[i].style.setProperty('--strike', '0%');
        }
        for (let i = 0; i < slideOverrideTextEls.length; i++) {
          slideOverrideTextEls[i].textContent = '';
          slideOverrideCaretEls[i].style.display = 'none';
        }
        lastTypedChars = -1;
        lastStrikeBucket = -1;
      }
      lastSlidePhase = slidePhase;
    }

    if (jammed) {
      const ratio = clamp(Number.isFinite(typedRatio) ? typedRatio : 0, 0, 1);

      const strikeBucket = Math.round(ratio * 40);
      if (strikeBucket !== lastStrikeBucket) {
        lastStrikeBucket = strikeBucket;
        for (let i = 0; i < slideBulletTextEls.length; i++) {
          const start = i * 0.09;
          const s = clamp((ratio + 0.08 - start) / 0.18, 0, 1);
          slideBulletTextEls[i].style.setProperty('--strike', `${(s * 100).toFixed(1)}%`);
        }
      }

      const targetChars = Math.round(totalOverrideChars * ratio);
      if (targetChars !== lastTypedChars) {
        lastTypedChars = targetChars;
        let remaining = targetChars;
        let caretPlaced = false;

        for (let i = 0; i < slideOverrideTextEls.length; i++) {
          const full = overrideRawLines[i] || '';
          const take = clamp(remaining, 0, full.length);
          const sub = full.slice(0, take);
          remaining -= take;

          const isActiveLine =
            !caretPlaced &&
            ((take > 0 && take < full.length) ||
              (take === full.length &&
                (i === slideOverrideTextEls.length - 1 || remaining === 0)));

          if (slideOverrideTextEls[i].textContent !== sub) {
            slideOverrideTextEls[i].textContent = sub;
          }
          const showCaret = isActiveLine && targetChars > 0;
          if (showCaret) caretPlaced = true;
          const nextDisplay = showCaret ? '' : 'none';
          if (slideOverrideCaretEls[i].style.display !== nextDisplay) {
            slideOverrideCaretEls[i].style.display = nextDisplay;
          }
        }
      }
    }
  }

  // =========================================================================
  // ACT 01: IDENTITY CORE + 3 STEPPED TRAJECTORY MILESTONES
  // =========================================================================
  const idContent = content.identity;
  const idAnchor = SPATIAL_ANCHORS.identityCore;

  const heroNode = addSpatialNode({
    pos: idAnchor.heroTextPos,
    rot: idAnchor.heroTextRot,
    scale: idAnchor.cssScale,
    nearFade: [8.8, 12.0], // Dissolves smoothly before camera passes at t=0.142 (zero lens blow-up!)
    farFade: [21.0, 31.0],
    maxProgress: 0.140,
    html: `
      <section class="sp-hero-block">
        <p class="sp-kicker"><span class="sp-kicker-dot"></span>${escapeHtml(idContent.kicker)}</p>
        <h2 class="sp-display-xl">${escapeHtml(idContent.name)}</h2>
        <p class="sp-role-sub">${escapeHtml(idContent.role)}</p>
        <div class="sp-hairline sp-hairline--to-right"></div>
        <p class="sp-lead">
          ${escapeHtml(idContent.lead)}
          <span class="sp-lead-italic">${escapeHtml(idContent.italic)}</span>
        </p>
        <p class="sp-caption">${escapeHtml(idContent.caption)}</p>
      </section>
    `,
  });

  const milestoneNodes = [];
  for (let i = 0; i < idAnchor.milestones.length; i++) {
    const mAnchor = idAnchor.milestones[i];
    const mData = idContent.milestones[mAnchor.id];
    if (!mData) continue;

    milestoneNodes.push(
      addSpatialNode({
        pos: mAnchor.pos,
        rot: mAnchor.rot,
        scale: 0.0138, // Desktop polish: crisp above gold plinth caps with 0 box-edge touch
        nearFade: [1.8, 4.6],
        farFade: [18.5, 25.5],
        minProgress: 0.136,
        minProgressRamp: 0.018,
        html: `
          <article class="sp-milestone">
            <div class="sp-milestone-era">${escapeHtml(mData.era)}</div>
            <h3 class="sp-milestone-place">${escapeHtml(mData.place)}</h3>
            <p class="sp-milestone-role">${escapeHtml(mData.role)}</p>
            <p class="sp-milestone-note">${escapeHtml(mData.note)}</p>
          </article>
        `,
      })
    );
  }

  // =========================================================================
  // ACT 02: GCE BARE METAL + 3 TIER CALLOUTS
  // =========================================================================
  const bmContent = content.bareMetal;
  const bmAnchor = SPATIAL_ANCHORS.bareMetal;

  const bareNode = addSpatialNode({
    pos: bmAnchor.mainTextPos,
    rot: bmAnchor.mainTextRot,
    scale: bmAnchor.cssScale,
    nearFade: [8.2, 11.4],
    farFade: [21.0, 31.0],
    html: `
      <section class="sp-bare-block">
        <p class="sp-kicker"><span class="sp-kicker-dot"></span>${escapeHtml(bmContent.kicker)}</p>
        <h2 class="sp-display-lg">
          ${escapeHtml(bmContent.headline)}
          <span class="sp-display-italic">${escapeHtml(bmContent.headlineItalic)}</span>
        </h2>
        <div class="sp-hairline sp-hairline--to-left"></div>
        <p class="sp-body">${escapeHtml(bmContent.body)}</p>
      </section>
    `,
  });

  const tierNodes = [];
  for (let i = 0; i < bmAnchor.tierCallouts.length; i++) {
    const tAnchor = bmAnchor.tierCallouts[i];
    const tData = bmContent.tiers[i];
    if (!tData) continue;

    tierNodes.push(
      addSpatialNode({
        pos: [tAnchor.pos[0] - 1.24, tAnchor.pos[1], tAnchor.pos[2]], // Generous clearance off upper-left Bare Metal canopy standoff
        rot: tAnchor.rot,
        scale: 0.0112,
        nearFade: [7.6, 10.8],
        farFade: [21.5, 31.0],
        html: `
          <article class="sp-tier-callout sp-tier-callout--${i + 1}">
            <div class="sp-tier-head">
              <span class="sp-tier-idx">${escapeHtml(tData.index)}</span>
              <h3 class="sp-tier-title">${escapeHtml(tData.title)}</h3>
            </div>
            <div class="sp-tier-rule"></div>
            <p class="sp-tier-detail">${escapeHtml(tData.detail)}</p>
          </article>
        `,
      })
    );
  }

  // =========================================================================
  // ACT 03: GOOGLE CLOUD x CME WAVEGUIDE
  // =========================================================================
  const cmeContent = content.cmeWaveguide;
  const cmeAnchor = SPATIAL_ANCHORS.cmeWaveguide;

  const cmeNode = addSpatialNode({
    pos: cmeAnchor.textPos,
    rot: cmeAnchor.textRot,
    scale: cmeAnchor.cssScale,
    nearFade: [8.2, 11.4],
    farFade: [21.0, 31.0],
    interactive: true,
    html: `
      <section class="sp-cme-block">
        <p class="sp-kicker"><span class="sp-kicker-dot"></span>${escapeHtml(cmeContent.kicker)}</p>
        <h2 class="sp-display-lg">
          ${escapeHtml(cmeContent.headline)}
          <span class="sp-display-italic">${escapeHtml(cmeContent.headlineItalic)}</span>
        </h2>
        <div class="sp-hairline sp-hairline--to-right"></div>
        <p class="sp-body">${escapeHtml(cmeContent.body)}</p>
        <p class="sp-provenance">${escapeHtml(cmeContent.provenance)}</p>
        <div class="sp-links">
          ${(cmeContent.links || [])
            .map(
              (lnk) =>
                `<a class="sp-link" ${linkAttrs(lnk.url)}>${escapeHtml(lnk.label)}</a>`
            )
            .join('')}
        </div>
      </section>
    `,
  });

  // =========================================================================
  // ACT 04: THE SEVEN SYSTEMS OPEN SCULPTURAL GALLERY + ACEMAP TAGS
  // =========================================================================
  const projectNodes = [];
  for (let i = 0; i < SPATIAL_ANCHORS.projects.length; i++) {
    const pAnchor = SPATIAL_ANCHORS.projects[i];
    const pData = content.projects[pAnchor.id];
    if (!pData) continue;

    const sculptureOnLeft = pAnchor.sculpturePos[0] < pAnchor.textPos[0];
    const hairlineMod = sculptureOnLeft
      ? 'sp-hairline--to-left'
      : 'sp-hairline--to-right';

    const node = addSpatialNode({
      pos: pAnchor.textPos,
      rot: pAnchor.textRot,
      scale: 0.0112,
      nearFade: [8.4, 11.6],
      farFade: [21.0, 31.0],
      interactive: true,
      html: `
        <article class="sp-project sp-project--${escapeHtml(pAnchor.id)}" style="--proj-accent: ${escapeHtml(pAnchor.accent)};">
          <div class="sp-project-meta">
            <span class="sp-kicker-dot"></span>
            <span class="sp-project-idx">${escapeHtml(pData.index)}</span>
            <span class="sp-project-venue">${escapeHtml(pData.venue)}</span>
          </div>
          <h2 class="sp-project-name">${escapeHtml(pData.name)}</h2>
          <div class="sp-hairline ${hairlineMod}"></div>
          <p class="sp-project-headline">${escapeHtml(pData.headline)}</p>
          <p class="sp-body">${escapeHtml(pData.body)}</p>
          <div class="sp-links">
            <a class="sp-link sp-link--primary" ${linkAttrs(pData.url)}>${escapeHtml(pData.cta)}</a>
          </div>
        </article>
      `,
    });
    node.stopT = pAnchor.stopT;
    node.textSide = pAnchor.textPos[0] < 0 ? -1 : 1;
    projectNodes.push(node);
  }

  const acemapDisciplines =
    (content.projects.acemap && content.projects.acemap.disciplines) || [];
  const acemapTagNodes = [];
  for (let i = 0; i < acemapDisciplines.length && i < ACEMAP_TAG_TRANSFORMS.length; i++) {
    const tagTf = ACEMAP_TAG_TRANSFORMS[i];
    acemapTagNodes.push(
      addSpatialNode({
        pos: tagTf.pos,
        rot: tagTf.rot,
        scale: 0.0132,
        nearFade: [3.2, 6.2],
        farFade: [23.0, 33.0],
        html: `<span class="sp-discipline-tag">${escapeHtml(acemapDisciplines[i])}</span>`,
      })
    );
  }

  // =========================================================================
  // ACT 05: ASCENDING 12-PUBLICATION RESEARCH HELIX
  // =========================================================================
  const resContent = content.research;
  const resAnchor = SPATIAL_ANCHORS.researchHelix;

  const researchHeaderNode = addSpatialNode({
    pos: resAnchor.headerPos,
    rot: resAnchor.headerRot,
    scale: 0.0168,
    nearFade: [13.5, 17.5],
    farFade: [24.0, 38.0],
    maxProgress: 0.650,
    html: `
      <header class="sp-section-header">
        <p class="sp-kicker"><span class="sp-kicker-dot"></span>${escapeHtml(resContent.kicker)}</p>
        <h2 class="sp-display-lg">${escapeHtml(resContent.headline)}</h2>
        <p class="sp-section-sub">${escapeHtml(resContent.sub)}</p>
      </header>
    `,
  });

  const paperNodes = [];
  const papers = resContent.papers || [];
  for (let i = 0; i < papers.length; i++) {
    const paper = papers[i];
    const tf = getHelixPaperTransform(i);
    const sideClass = i % 2 === 0 ? 'is-left-plate' : 'is-right-plate';

    const node = addSpatialNode({
      pos: tf.pos,
      rot: tf.rot,
      scale: 0.0116,
      nearFade: [7.4, 10.8],
      farFade: [14.8, 19.6], // Crisp 2-3 foreground cards with zero card-on-card bounding-box overlap!
      interactive: true,
      html: `
        <article class="sp-wafer sp-paper-plate ${sideClass}">
          <div class="sp-paper-meta">
            <span class="sp-paper-num">${escapeHtml(paper.num)}</span>
            <span class="sp-paper-venue">${escapeHtml(paper.venue)}</span>
          </div>
          <a class="sp-paper-title" ${linkAttrs(paper.url)}>
            ${escapeHtml(paper.title)} <span class="sp-paper-arrow" aria-hidden="true">↗</span>
          </a>
          <p class="sp-paper-authors">${formatAuthors(paper.authors)}</p>
        </article>
      `,
    });
    node.side = i % 2 === 0 ? -1 : 1;
    paperNodes.push(node);
  }

  // =========================================================================
  // ACT 06: PLAYABLE ORRERY & 4 MIND-GAME PORTALS
  // =========================================================================
  const worldsContent = content.worlds;
  const worldsAnchor = SPATIAL_ANCHORS.playableOrrery;

  const worldsHeaderNode = addSpatialNode({
    pos: worldsAnchor.headerPos,
    rot: worldsAnchor.headerRot,
    scale: 0.0112,
    nearFade: [2.0, 5.2],
    farFade: [22.0, 34.0],
    html: `
      <header class="sp-worlds-header">
        <p class="sp-kicker"><span class="sp-kicker-dot"></span>${escapeHtml(worldsContent.kicker)}</p>
        <h2 class="sp-display-lg">${escapeHtml(worldsContent.headline)}</h2>
      </header>
    `,
  });

  const portalNodes = [];
  for (let i = 0; i < worldsAnchor.portals.length; i++) {
    const portalAnchor = worldsAnchor.portals[i];
    const portalData = worldsContent.portals[portalAnchor.id];
    if (!portalData) continue;

    portalNodes.push(
      addSpatialNode({
        pos: portalAnchor.pos,
        rot: portalAnchor.rot,
        scale: 0.0132, // Desktop polish: matches widened choreography.js portals
        nearFade: [1.8, 4.8],
        farFade: [21.0, 32.0],
        interactive: true,
        html: `
          <a class="sp-wafer sp-portal-plaque" ${linkAttrs(portalData.url)}>
            <div class="sp-portal-tag">${escapeHtml(portalData.tag)}</div>
            <h3 class="sp-portal-title">${escapeHtml(portalData.title)}</h3>
            <p class="sp-portal-desc">${escapeHtml(portalData.desc)}</p>
            <span class="sp-portal-cta">${escapeHtml(portalData.cta)}</span>
          </a>
        `,
      })
    );
  }

  // =========================================================================
  // ACT 07: 4 MONUMENTAL 3D SCALE MARKERS (10^0 m .. 10^7 m)
  // Mutually exclusive progress windows prevent side-by-side double-vision!
  // =========================================================================
  const scaleFadeTable = {
    m0: { nearFade: [2.0, 5.5], farFade: [28.0, 58.0], minProgress: 0.755, maxProgress: 0.810 },
    m2: { nearFade: [6.0, 18.0], farFade: [115.0, 225.0], minProgress: 0.804, maxProgress: 0.844 },
    m4: { nearFade: [24.0, 75.0], farFade: [600.0, 960.0], minProgress: 0.838, maxProgress: 0.874 },
    m7: { nearFade: [60.0, 175.0], farFade: [840.0, 1520.0], minProgress: 0.868, maxProgress: 0.945 },
  };

  const markerNodes = [];
  for (let i = 0; i < SPATIAL_ANCHORS.scaleExplosion.scaleMarkers.length; i++) {
    const marker = SPATIAL_ANCHORS.scaleExplosion.scaleMarkers[i];
    const mText = content.scaleMarkers[marker.id];
    if (!mText) continue;
    const cfg = scaleFadeTable[marker.id] || scaleFadeTable.m0;

    const node = addSpatialNode({
      pos: marker.pos,
      rot: marker.rot,
      scale: marker.cssScale,
      nearFade: cfg.nearFade,
      farFade: cfg.farFade,
      minProgress: cfg.minProgress,
      minProgressRamp: 0.012,
      maxProgress: cfg.maxProgress,
      role: 'scaleMarker',
      html: `
        <div class="sp-scale-marker">
          <div class="sp-scale-exp">${formatScaleExponent(marker.exponent)}</div>
          <div class="sp-scale-rule"></div>
          <p class="sp-scale-label">${escapeHtml(mText.label)}</p>
          <p class="sp-scale-sub">${escapeHtml(mText.sub)}</p>
        </div>
      `,
    });
    node.markerId = marker.id;
    markerNodes.push(node);
  }

  // =========================================================================
  // ACT 08: THE QUIET HORIZON FINALE
  // =========================================================================
  const fin = content.finale;
  const qhAnchor = SPATIAL_ANCHORS.quietHorizon;

  const horizonNode = addSpatialNode({
    pos: qhAnchor.textPos,
    rot: qhAnchor.textRot,
    scale: qhAnchor.cssScale,
    nearFade: [25.0, 62.0],
    farFade: [190.0, 380.0],
    minProgress: 0.9,
    maxProgress: 1.01,
    interactive: true,
    role: 'horizon',
    html: `
      <section class="sp-horizon">
        <p class="sp-kicker"><span class="sp-kicker-dot"></span>${escapeHtml(fin.kicker)}</p>
        <h2 class="sp-horizon-question">${escapeHtml(fin.question)}</h2>
        <div class="sp-hairline sp-hairline--center"></div>
        <p class="sp-horizon-sub">${escapeHtml(fin.sub)}</p>
        <nav class="sp-horizon-links" aria-label="${lang === 'zh' ? '外部链接' : 'External links'}">
          ${(fin.links || [])
            .map(
              (lnk) =>
                `<a class="sp-link ${lnk.primary ? 'sp-link--primary' : ''}" ${linkAttrs(
                  lnk.url
                )}>${escapeHtml(lnk.label)}</a>`
            )
            .join('')}
        </nav>
        <div class="sp-replay-wrap">
          <button type="button" class="sp-replay-btn" data-replay="1">${escapeHtml(fin.replay)}</button>
        </div>
      </section>
    `,
  });

  const replayBtn = horizonNode.inner.querySelector('[data-replay="1"]');
  if (replayBtn) {
    replayBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (typeof callbacks.onReplay === 'function') {
        callbacks.onReplay();
      }
    });
  }

  // =========================================================================
  // RESPONSIVE STAGING & LIVE COMPACT SIGHTLINE ENGINE
  // =========================================================================

  // Batched 3-phase measurement: 1 single browser layout reflow for ALL nodes (vs 20 thrashing reflows!)
  function measureNodesBatch(nodes) {
    const saved = new Array(nodes.length);
    const results = new Map();

    // Phase 1: Write-only DOM moves
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      const el = node.outer;
      saved[i] = {
        node,
        el,
        parent: el.parentNode,
        next: el.nextSibling,
        prevDisplay: el.style.display,
        prevTransform: el.style.transform,
      };
      measureHost.appendChild(el);
      el.style.display = '';
      el.style.transform = 'none';
    }

    // Phase 2: Read-only measurements (triggers exactly ONE browser layout sync!)
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      results.set(node, {
        w: node.inner.offsetWidth || 0,
        h: node.inner.offsetHeight || 0,
      });
    }

    // Phase 3: Write-only DOM restore
    for (let i = saved.length - 1; i >= 0; i--) {
      const s = saved[i];
      s.el.style.transform = s.prevTransform;
      s.el.style.display = s.prevDisplay;
      if (s.parent && s.parent !== measureHost) {
        if (s.next && s.next.parentNode === s.parent) s.parent.insertBefore(s.el, s.next);
        else s.parent.appendChild(s.el);
      } else if (s.el.parentNode === measureHost) {
        measureHost.removeChild(s.el);
      }
    }

    return results;
  }

  function measureNode(node) {
    const map = measureNodesBatch([node]);
    return map.get(node) || { w: 0, h: 0 };
  }

  function sightFrame(stopT, vp) {
    const cam = cameraAt(stopT);
    const pos = new THREE.Vector3(cam.pos[0], cam.pos[1], cam.pos[2]);
    const look = new THREE.Vector3(cam.look[0], cam.look[1], cam.look[2]);
    const f = new THREE.Vector3().subVectors(look, pos).normalize();
    const r = new THREE.Vector3().crossVectors(f, _worldUp).normalize();
    const u = new THREE.Vector3().crossVectors(r, f).normalize();
    return { pos, f, r, u, fov: adaptedFov(cam.fov, vp.aspect) };
  }

  function worldPerPx(depth, fovDeg, vp) {
    return (2 * depth * Math.tan((fovDeg * Math.PI) / 360)) / vp.h;
  }

  function widthRatio(cssW, vp, fill, maxPx, minPx = Math.min(280, vp.w * 0.88), maxRatio = 1.25) {
    const targetScreenW = clamp(vp.w * fill, minPx, maxPx);
    return Math.min(maxRatio, targetScreenW / Math.max(1, cssW));
  }

  function placeOnSight(frame, depth, ndcX, ndcY, ratio, vp, yawTilt = 0, pitchTilt = 0) {
    const halfH = depth * Math.tan((frame.fov * Math.PI) / 360);
    const halfW = halfH * vp.aspect;
    _p.copy(frame.pos)
      .addScaledVector(frame.f, depth)
      .addScaledVector(frame.r, ndcX * halfW)
      .addScaledVector(frame.u, ndcY * halfH);

    _camBack.copy(frame.f).multiplyScalar(-1);
    _basis.makeBasis(frame.r, frame.u, _camBack);
    const quat = new THREE.Quaternion().setFromRotationMatrix(_basis);
    _tiltQ.setFromEuler(_tiltE.set(pitchTilt, yawTilt, 0));
    quat.multiply(_tiltQ);

    return {
      pos: [_p.x, _p.y, _p.z],
      quat,
      scale: ratio * worldPerPx(depth, frame.fov, vp),
    };
  }

  function applyPlacement(node, placement, nearFade, farFade) {
    node.obj.position.set(placement.pos[0], placement.pos[1], placement.pos[2]);
    if (placement.quat) node.obj.quaternion.copy(placement.quat);
    else node.obj.rotation.set(placement.rot[0], placement.rot[1], placement.rot[2]);
    node.obj.scale.setScalar(placement.scale);
    node.posVec.set(placement.pos[0], placement.pos[1], placement.pos[2]);
    node.nearFade = nearFade || node.base.nearFade;
    node.farFade = farFade || node.base.farFade;
  }

  function applyBase(node) {
    node.liveTrack = null;
    node.minProgress = node.base.minProgress;
    node.minProgressRamp = node.base.minProgressRamp;
    node.maxProgress = node.base.maxProgress;
    applyPlacement(node, {
      pos: node.base.pos,
      rot: node.base.rot,
      scale: node.base.scale,
    });
    node.hidden = false;
  }

  function hideNode(node) {
    node.hidden = true;
    node.liveTrack = null;
    if (node.wasVisible) {
      node.obj.visible = false;
      node.wasVisible = false;
      node.lastOpacity = 0;
    }
    if (node.pointerActive) {
      node.inner.style.pointerEvents = 'none';
      node.pointerActive = false;
    }
  }

  /**
   * Configure a compact node for live horizontal sightline centering at its real 3D Z plane.
   * `refDepth` = distance from stop camera to `node.base.pos[2]` so at the stop it hits exact
   * `ratio`, while mid-scroll it stays centered horizontally (hSkewPx ≈ 0) and zooms genuinely in 3D!
   */
  function configureLiveBlock(node, stopT, vp, opts, measuredHOverride = null) {
    const cam = cameraAt(stopT);
    const fov = adaptedFov(cam.fov, vp.aspect);
    const z = opts.z != null ? opts.z : node.base.pos[2];
    const refDepth = opts.refDepth != null ? opts.refDepth : Math.max(6.0, cam.pos[2] - z);
    const h = measuredHOverride != null ? measuredHOverride : measureNode(node).h;
    let ratio = widthRatio(opts.cssW, vp, opts.fill, opts.maxPx, opts.minPx, opts.maxRatio || 1.25);
    if (h > 0 && opts.budget) {
      ratio = Math.min(ratio, (opts.budget * vp.h) / (2 * h));
    }
    const scale = ratio * worldPerPx(refDepth, fov, vp);
    const blockNdcH = h > 0 ? (2 * h * ratio) / vp.h : 0.72;
    const topNdc = opts.top != null ? opts.top : COMPACT_TOP_NDC;
    const ndcY = opts.centerY != null ? opts.centerY : topNdc - blockNdcH / 2;

    node.obj.scale.setScalar(scale);
    node.nearFade = opts.nearFade || node.base.nearFade;
    node.farFade = opts.farFade || node.base.farFade;
    node.minProgress = opts.minProgress != null ? opts.minProgress : node.base.minProgress;
    node.minProgressRamp =
      opts.minProgressRamp != null ? opts.minProgressRamp : node.base.minProgressRamp;
    node.maxProgress = opts.maxProgress != null ? opts.maxProgress : node.base.maxProgress;
    node.hidden = false;

    node.liveTrack = {
      z,
      ndcX: opts.ndcX || 0,
      ndcY,
      topNdc: opts.pinTop ? topNdc : null,
      measuredH: h || 240,
      scale,
      yawTilt: opts.yawTilt || 0,
      pitchTilt: opts.pitchTilt || 0,
    };

    return { ratio, blockNdcH, ndcY, scale };
  }

  /** Act 08: fit the whole finale block between top bar and planetary limb glow. */
  let horizonStaged = false;
  function stageHorizon(vp, measuredHOverride = null) {
    horizonStaged = true;
    const frame = sightFrame(HORIZON_SOLVE_T, vp);
    const h = measuredHOverride != null ? measuredHOverride : measureNode(horizonNode).h;
    if (!(h > 0)) {
      applyBase(horizonNode);
      return;
    }
    horizonNode.liveTrack = null;
    horizonNode.minProgress = horizonNode.base.minProgress;
    horizonNode.maxProgress = horizonNode.base.maxProgress;

    const top = vp.compact ? (vp.shortCompact ? 0.85 : 0.83) : 0.84;
    // Glow halo top sits near NDC +0.06 on 390x640, +0.07 on 390x844
    const glowClear = vp.shortCompact ? 0.14 : 0.13;
    const budget = top - glowClear;

    let ratio;
    if (vp.compact) {
      ratio = widthRatio(340, vp, 0.88, 480);
    } else {
      ratio = horizonNode.base.scale / worldPerPx(HORIZON_DEPTH, frame.fov, vp);
    }
    ratio = Math.min(ratio, (budget * vp.h) / (2 * h));

    const blockNdcH = (2 * h * ratio) / vp.h;
    const placement = placeOnSight(
      frame,
      HORIZON_DEPTH,
      0,
      top - blockNdcH / 2,
      ratio,
      vp,
      0,
      0.06
    );
    applyPlacement(horizonNode, placement, [25.0, 62.0], [190.0, 380.0]);
    horizonNode.hidden = false;
  }

  function layoutDesktop(vp, deferHorizonMeasure = false) {
    for (let i = 0; i < spatialNodes.length; i++) {
      applyBase(spatialNodes[i]);
    }
    // Reset any compact minHeight equalization on portal plaques before desktop display
    for (let i = 0; i < portalNodes.length; i++) {
      const card = portalNodes[i].inner.querySelector('.sp-portal-plaque');
      if (card) card.style.minHeight = '';
    }
    if (deferHorizonMeasure) {
      horizonStaged = false;
    } else {
      stageHorizon(vp);
    }
  }

  const COMPACT_GROUP_ORDER = [
    'act01',
    'act02_03',
    'act04a',
    'act04b',
    'act05_06',
    'act07_08',
  ];
  const compactGroupsDone = new Set();
  const fontRefreshQueue = [];

  function compactSingleOpts(vp) {
    const blockBudget = vp.shortCompact ? 0.96 : vp.portrait ? 0.94 : 1.08;
    const topNdc = vp.shortCompact ? 0.81 : COMPACT_TOP_NDC;
    return {
      topNdc,
      singleOpts: {
        cssW: 340,
        fill: 0.86,
        maxPx: 440,
        top: topNdc,
        pinTop: true,
        budget: blockBudget,
      },
    };
  }

  function layoutCompactGroup(groupName, vp) {
    const { topNdc, singleOpts } = compactSingleOpts(vp);

    if (groupName === 'act01') {
      const measured = measureNodesBatch([heroNode, ...milestoneNodes]);
      const getH = (n, fb = 0) => measured.get(n)?.h || fb;

      configureLiveBlock(heroNode, CHAPTERS[1].stop, vp, {
        ...singleOpts,
        nearFade: [5.5, 9.2],
        farFade: [22.0, 32.0],
        yawTilt: 0.03,
      }, getH(heroNode, 0));

      for (let i = 0; i < tierNodes.length; i++) hideNode(tierNodes[i]);

      if (milestoneNodes.length) {
        const cam = cameraAt(0.16);
        const fov = adaptedFov(cam.fov, vp.aspect);
        const cssW = 268;
        const heights = milestoneNodes.map((n) => getH(n, 120));
        const gap = vp.shortCompact ? 0.020 : 0.026;
        const budget = vp.shortCompact ? 0.98 : vp.portrait ? 0.98 : 0.96;
        let ratio = Math.min(1.18, (vp.w * 0.68) / cssW);
        const sumH = heights.reduce((a, b) => a + b, 0);
        const gapsTotal = gap * (heights.length - 1);
        ratio = Math.min(ratio, ((budget - gapsTotal) * vp.h) / (2 * sumH));
        const wN = (2 * cssW * ratio) / vp.w;
        const margin = 0.06;
        const xs = [-1 + margin + wN / 2, 0, 1 - margin - wN / 2];
        const yaws = [0.03, 0, -0.03];
        let top = topNdc + 0.025;
        for (let i = 0; i < milestoneNodes.length; i++) {
          const node = milestoneNodes[i];
          const z = node.base.pos[2];
          const refDepth = Math.max(6.0, (cam.pos[2] + 6.5) - z);
          const scale = ratio * worldPerPx(refDepth, fov, vp);
          const hN = (2 * heights[i] * ratio) / vp.h;
          node.obj.scale.setScalar(scale);
          node.nearFade = [5.5, 8.5];
          node.farFade = [34.0, 44.0];
          node.minProgress = 0.136;
          node.minProgressRamp = 0.018;
          node.maxProgress = 0.195;
          node.hidden = false;
          node.liveTrack = {
            z,
            ndcX: xs[i % 3],
            ndcY: top - hN / 2,
            topNdc: null,
            measuredH: heights[i],
            scale,
            yawTilt: yaws[i % 3],
            pitchTilt: 0,
          };
          top -= hN + gap;
        }
      }
      compactGroupsDone.add('act01');
      return;
    }

    if (groupName === 'act02_03') {
      const measured = measureNodesBatch([bareNode, cmeNode]);
      const getH = (n, fb = 0) => measured.get(n)?.h || fb;
      configureLiveBlock(bareNode, CHAPTERS[2].stop, vp, {
        ...singleOpts,
        nearFade: [6.5, 10.5],
        farFade: [23.0, 34.0],
        yawTilt: -0.03,
      }, getH(bareNode, 0));
      configureLiveBlock(cmeNode, CHAPTERS[3].stop, vp, {
        ...singleOpts,
        budget: vp.shortCompact ? 0.84 : vp.portrait ? 0.86 : 0.92,
        nearFade: [6.5, 10.5],
        farFade: [23.0, 34.0],
        yawTilt: 0.03,
      }, getH(cmeNode, 0));
      compactGroupsDone.add('act02_03');
      return;
    }

    if (groupName === 'act04a') {
      const sliceA = projectNodes.slice(0, 4);
      const measured = measureNodesBatch(sliceA);
      const getH = (n, fb = 0) => measured.get(n)?.h || fb;
      for (let i = 0; i < sliceA.length; i++) {
        const node = sliceA[i];
        configureLiveBlock(node, node.stopT, vp, {
          ...singleOpts,
          nearFade: [10.2, 13.0],
          farFade: [24.0, 39.0],
          yawTilt: node.textSide < 0 ? 0.03 : -0.03,
        }, getH(node, 0));
      }
      compactGroupsDone.add('act04a');
      return;
    }

    if (groupName === 'act04b') {
      const sliceB = projectNodes.slice(4);
      const measured = measureNodesBatch(sliceB);
      const getH = (n, fb = 0) => measured.get(n)?.h || fb;
      for (let i = 0; i < sliceB.length; i++) {
        const node = sliceB[i];
        configureLiveBlock(node, node.stopT, vp, {
          ...singleOpts,
          nearFade: [10.2, 13.0],
          farFade: [24.0, 39.0],
          yawTilt: node.textSide < 0 ? 0.03 : -0.03,
        }, getH(node, 0));
      }

      if (acemapTagNodes.length) {
        const cam = cameraAt(0.562);
        const fov = adaptedFov(cam.fov, vp.aspect);
        const tagRatio = Math.min(1.12, Math.max(0.92, vp.w / 400));
        for (let i = 0; i < acemapTagNodes.length; i++) {
          const node = acemapTagNodes[i];
          const cfg = ACEMAP_TAG_COMPACT[i % ACEMAP_TAG_COMPACT.length];
          const z = cam.pos[2] - cfg[2];
          const scale = tagRatio * worldPerPx(cfg[2], fov, vp);
          node.obj.scale.setScalar(scale);
          node.nearFade = [7.5, 11.0];
          node.farFade = [24.0, 32.0];
          node.minProgress = 0.54;
          node.maxProgress = 0.59;
          node.hidden = false;
          node.liveTrack = {
            z,
            ndcX: cfg[0],
            ndcY: cfg[1],
            topNdc: null,
            measuredH: 26,
            scale,
            yawTilt: cfg[0] < 0 ? 0.04 : -0.04,
            pitchTilt: 0,
          };
        }
      }
      compactGroupsDone.add('act04b');
      return;
    }

    if (groupName === 'act05_06') {
      for (let i = 0; i < portalNodes.length; i++) {
        const card = portalNodes[i].inner.querySelector('.sp-portal-plaque');
        if (card) card.style.minHeight = '';
      }
      const measured = measureNodesBatch([researchHeaderNode, worldsHeaderNode, ...portalNodes]);
      const getH = (n, fb = 0) => measured.get(n)?.h || fb;

      configureLiveBlock(researchHeaderNode, 0.635, vp, {
        ...singleOpts,
        budget: vp.shortCompact ? 0.44 : 0.48,
        nearFade: [12.5, 16.5],
        farFade: [25.0, 36.0],
        maxProgress: 0.650,
        yawTilt: 0,
      }, getH(researchHeaderNode, 0));

      {
        const paperFov = adaptedFov(48, vp.aspect);
        const ratio = widthRatio(330, vp, 0.84, 420);
        const scale = ratio * worldPerPx(13.6, paperFov, vp);
        const paperNdcY = vp.shortCompact ? -0.08 : -0.06;
        for (let i = 0; i < paperNodes.length; i++) {
          const node = paperNodes[i];
          node.obj.scale.setScalar(scale);
          node.nearFade = [11.2, 12.6];
          node.farFade = [14.8, 16.4];
          node.minProgress = 0.585;
          node.maxProgress = 0.715;
          node.hidden = false;
          node.liveTrack = {
            z: node.base.pos[2],
            ndcX: 0,
            ndcY: paperNdcY,
            topNdc: null,
            measuredH: 130,
            scale,
            yawTilt: node.side * -0.03,
            pitchTilt: 0,
          };
        }
      }

      {
        const cam = cameraAt(0.74);
        const fov = adaptedFov(cam.fov, vp.aspect);
        const z = worldsAnchor.headerPos[2];
        const refDepth = Math.max(10.0, cam.pos[2] - z);
        const headerH = getH(worldsHeaderNode, 86);
        const portalW = 176;
        const portalH = portalNodes.map((n) => getH(n, 140));
        const row1 = Math.max(portalH[0] || 0, portalH[1] || 0);
        const row2 = Math.max(portalH[2] || 0, portalH[3] || 0);
        const rowHeights = [row1, row1, row2, row2];
        for (let i = 0; i < portalNodes.length; i++) {
          const card = portalNodes[i].inner.querySelector('.sp-portal-plaque');
          if (card) card.style.minHeight = `${rowHeights[i]}px`;
        }
        const gapHead = vp.shortCompact ? 0.024 : 0.030;
        const gapRow = vp.shortCompact ? 0.022 : 0.026;
        const gapCol = 0.035;
        const budget = vp.shortCompact ? 0.98 : vp.portrait ? 1.02 : 1.00;
        const act06Top = topNdc + 0.025;

        let rH = widthRatio(340, vp, 0.86, 440);
        let rP = Math.min(1.22, (vp.w * 0.44) / portalW);
        const contentN = (2 * (headerH * rH + (row1 + row2) * rP)) / vp.h;
        const avail = budget - gapHead - gapRow;
        if (contentN > avail) {
          const k = avail / contentN;
          rH *= k;
          rP *= k;
        }

        const headNdcH = (2 * headerH * rH) / vp.h;
        const headScale = rH * worldPerPx(refDepth, fov, vp);
        worldsHeaderNode.obj.scale.setScalar(headScale);
        worldsHeaderNode.nearFade = [8.5, 12.0];
        worldsHeaderNode.farFade = [24.0, 34.0];
        worldsHeaderNode.minProgress = 0.695;
        worldsHeaderNode.maxProgress = 0.785;
        worldsHeaderNode.hidden = false;
        worldsHeaderNode.liveTrack = {
          z,
          ndcX: 0,
          ndcY: act06Top - headNdcH / 2,
          topNdc: act06Top,
          measuredH: headerH,
          scale: headScale,
          yawTilt: 0,
          pitchTilt: 0,
        };

        const wN = (2 * portalW * rP) / vp.w;
        const colX = gapCol / 2 + wN / 2;
        const row1Top = act06Top - headNdcH - gapHead;
        const row2Top = row1Top - (2 * row1 * rP) / vp.h - gapRow;
        const portalScale = rP * worldPerPx(refDepth, fov, vp);

        for (let i = 0; i < portalNodes.length; i++) {
          const node = portalNodes[i];
          const isLeft = i % 2 === 0;
          const rowTop = i < 2 ? row1Top : row2Top;
          const eqH = rowHeights[i] || row1;
          const hN = (2 * eqH * rP) / vp.h;
          node.obj.scale.setScalar(portalScale);
          node.nearFade = [8.5, 12.0];
          node.farFade = [24.0, 34.0];
          node.minProgress = 0.695;
          node.maxProgress = 0.785;
          node.hidden = false;
          node.liveTrack = {
            z,
            ndcX: isLeft ? -colX : colX,
            ndcY: rowTop - hN / 2,
            topNdc: null,
            measuredH: eqH,
            scale: portalScale,
            yawTilt: isLeft ? 0.03 : -0.03,
            pitchTilt: 0,
          };
        }
      }
      compactGroupsDone.add('act05_06');
      return;
    }

    if (groupName === 'act07_08') {
      for (let i = 0; i < markerNodes.length; i++) {
        const node = markerNodes[i];
        const cfg = SCALE_MARKER_COMPACT[node.markerId] || SCALE_MARKER_COMPACT.m0;
        const fitRatio = Math.min(1.26, (vp.w * 0.78) / 320);
        const scale = fitRatio * worldPerPx(cfg.refDepth, adaptedFov(cfg.refFov, vp.aspect), vp);
        const nearFadeC = [
          Math.max(node.base.nearFade[0], cfg.refDepth * 0.55),
          Math.max(node.base.nearFade[1], cfg.refDepth * 0.8),
        ];
        node.obj.scale.setScalar(scale);
        node.nearFade = nearFadeC;
        node.farFade = node.base.farFade;
        node.minProgress = cfg.minP;
        node.minProgressRamp = 0.012;
        node.maxProgress = cfg.maxP;
        node.hidden = false;
        node.liveTrack = {
          z: node.base.pos[2],
          ndcX: 0,
          ndcY: node.markerId === 'm7' ? 0.42 : 0.26,
          topNdc: null,
          measuredH: 150,
          scale,
          yawTilt: 0,
          pitchTilt: 0,
        };
      }
      stageHorizon(vp);
      compactGroupsDone.add('act07_08');
    }
  }

  function layoutCompact(vp) {
    compactGroupsDone.clear();
    for (let i = 0; i < COMPACT_GROUP_ORDER.length; i++) {
      layoutCompactGroup(COMPACT_GROUP_ORDER[i], vp);
    }
  }

  function requiredCompactGroupForProgress(p) {
    if (p < 0.175) return 'act01';
    if (p < 0.33) return 'act02_03';
    if (p < 0.47) return 'act04a';
    if (p < 0.585) return 'act04b';
    if (p < 0.76) return 'act05_06';
    return 'act07_08';
  }

  // Slide 0 proportional safe width (generous on short 390x640 Chrome too!)
  function layoutSlide0(vp) {
    const safeW = Math.round(clamp(900 * vp.aspect * 0.90, 340, 1280));
    slideSheetEl.style.setProperty('--slide0-safe-w', `${safeW}px`);
  }

  let viewportDirty = true;
  let worldLayoutVpKey = '';
  let pendingFontRelayout = false;
  let fontRelayoutTimer = 0;
  let lastVpKey = '';
  let currentVp = readViewport();

  function markViewportDirty() {
    viewportDirty = true;
  }

  function scheduleFontRelayout() {
    if (fontRelayoutTimer) clearTimeout(fontRelayoutTimer);
    fontRelayoutTimer = setTimeout(() => {
      fontRelayoutTimer = 0;
      if (!currentVp.compact) {
        // On Desktop, ONLY Act 08 horizonNode depends on font metrics -> zero mid-journey reflows!
        horizonStaged = false;
      } else {
        // Queue 1-group-per-calm-frame re-measurement (never 20 nodes at once -> 0 freeze!)
        fontRefreshQueue.length = 0;
        for (let i = 0; i < COMPACT_GROUP_ORDER.length; i++) {
          if (compactGroupsDone.has(COMPACT_GROUP_ORDER[i])) {
            fontRefreshQueue.push(COMPACT_GROUP_ORDER[i]);
          }
        }
        pendingFontRelayout = fontRefreshQueue.length > 0;
      }
    }, 240);
  }

  // =========================================================================
  // WHISPER-MINIMAL MARGIN CHROME (#whisper-chrome)
  // =========================================================================
  const ch = content.chrome;
  const stepPrevLabel = lang === 'zh' ? '上一幕' : 'Previous stop';
  const stepNextLabel = lang === 'zh' ? '下一幕' : 'Next stop';
  const touchHint =
    lang === 'zh'
      ? '滑动穿行空间  ·  轻点 ← → 逐幕跃迁'
      : 'Swipe to fly  ·  Tap ← → to step';
  const shortAutoLabels =
    lang === 'zh'
      ? { idle: '巡航', active: '巡航中' }
      : { idle: 'Auto', active: 'Flying' };
  const shortSoundLabels =
    lang === 'zh'
      ? { on: '声场', off: '静音' }
      : { on: 'Sound', off: 'Muted' };

  chromeRoot.classList.add('is-on-paper');
  chromeRoot.innerHTML = `
    <div class="wc-top-left">
      <a class="wc-wordmark" href="/">${escapeHtml(ch.wordmark)}</a>
      <span class="wc-sep" aria-hidden="true">/</span>
      <span class="wc-chapter">${escapeHtml((ch.chapters && ch.chapters[0]) || '')}</span>
    </div>

    <div class="wc-top-right">
      <button type="button" class="wc-trigger" data-action="auto">${escapeHtml(ch.autoPlay)}</button>
      <span class="wc-sep" aria-hidden="true">·</span>
      <button type="button" class="wc-trigger" data-action="sound">${escapeHtml(ch.soundOff)}</button>
      <span class="wc-sep" aria-hidden="true">·</span>
      <a id="lang-switch" class="wc-trigger wc-lang" href="${escapeHtml(content.siblingPath)}#p=0.0000">${escapeHtml(content.siblingLabel)}</a>
    </div>

    <div class="wc-bottom">
      <div class="wc-hint">${escapeHtml(ch.hint)}</div>
      <div class="wc-rail-row">
        <button type="button" class="wc-step wc-step--prev" data-step="-1" aria-label="${escapeHtml(stepPrevLabel)}">←</button>
        <div class="wc-rail-hit" role="slider" aria-label="Flight timeline" aria-valuemin="0" aria-valuemax="1" aria-valuenow="0" tabindex="0">
          <div class="wc-rail-track">
            <div class="wc-rail-fill"></div>
            ${CHAPTERS.map(
              (chap, idx) => `
              <button
                type="button"
                class="wc-dot ${idx === 0 ? 'is-active' : ''}"
                data-chapter="${idx}"
                style="left: ${(chap.stop * 100).toFixed(3)}%;"
                title="${escapeHtml((ch.chapters && ch.chapters[idx]) || chap.code)}"
                aria-label="${escapeHtml((ch.chapters && ch.chapters[idx]) || chap.code)}"
              ></button>`
            ).join('')}
          </div>
        </div>
        <button type="button" class="wc-step wc-step--next" data-step="1" aria-label="${escapeHtml(stepNextLabel)}">→</button>
      </div>
    </div>
  `;

  const wcChapterEl = chromeRoot.querySelector('.wc-chapter');
  const wcAutoBtn = chromeRoot.querySelector('[data-action="auto"]');
  const wcSoundBtn = chromeRoot.querySelector('[data-action="sound"]');
  const wcLangLink = chromeRoot.querySelector('#lang-switch');
  const wcHintEl = chromeRoot.querySelector('.wc-hint');
  const wcRailHit = chromeRoot.querySelector('.wc-rail-hit');
  const wcRailFill = chromeRoot.querySelector('.wc-rail-fill');
  const wcDotEls = Array.from(chromeRoot.querySelectorAll('.wc-dot'));
  const wcStepEls = Array.from(chromeRoot.querySelectorAll('.wc-step'));

  preventDragOnInteractive(chromeRoot);

  wcAutoBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (typeof callbacks.onToggleAuto === 'function') {
      callbacks.onToggleAuto();
    }
  });

  wcSoundBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (typeof callbacks.onToggleSound === 'function') {
      callbacks.onToggleSound();
    }
  });

  let currentChapterIdx = 0;
  function stepBy(dir) {
    if (typeof callbacks.onStep === 'function') {
      callbacks.onStep(dir);
    } else if (dir > 0 && typeof callbacks.nextStop === 'function') {
      callbacks.nextStop();
    } else if (dir < 0 && typeof callbacks.prevStop === 'function') {
      callbacks.prevStop();
    } else if (typeof callbacks.onSelectChapter === 'function') {
      callbacks.onSelectChapter(clamp(currentChapterIdx + dir, 0, CHAPTERS.length - 1));
    }
  }

  for (let i = 0; i < wcStepEls.length; i++) {
    wcStepEls[i].addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const dir = Number(wcStepEls[i].getAttribute('data-step')) < 0 ? -1 : 1;
      stepBy(dir);
    });
  }

  for (let i = 0; i < wcDotEls.length; i++) {
    wcDotEls[i].addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const idx = Number(wcDotEls[i].getAttribute('data-chapter'));
      if (Number.isFinite(idx) && typeof callbacks.onSelectChapter === 'function') {
        callbacks.onSelectChapter(idx);
      }
    });
  }

  let isScrubbingRail = false;
  function scrubFromPointer(clientX) {
    const rect = wcRailHit.getBoundingClientRect();
    if (rect.width <= 0) return;
    const t = clamp((clientX - rect.left) / rect.width, 0, 1);
    if (typeof callbacks.onScrub === 'function') {
      callbacks.onScrub(t);
    }
  }

  wcRailHit.addEventListener('pointerdown', (e) => {
    if (e.target && e.target.closest('.wc-dot')) return;
    e.stopPropagation();
    isScrubbingRail = true;
    try {
      wcRailHit.setPointerCapture(e.pointerId);
    } catch (_) {}
    scrubFromPointer(e.clientX);
  });

  wcRailHit.addEventListener('pointermove', (e) => {
    if (!isScrubbingRail) return;
    e.stopPropagation();
    scrubFromPointer(e.clientX);
  });

  const endRailScrub = (e) => {
    if (!isScrubbingRail) return;
    isScrubbingRail = false;
    try {
      wcRailHit.releasePointerCapture(e.pointerId);
    } catch (_) {}
  };
  wcRailHit.addEventListener('pointerup', endRailScrub);
  wcRailHit.addEventListener('pointercancel', endRailScrub);

  let lastChapterIdx = -1;
  let lastAutoState = null;
  let lastSoundState = null;
  let lastOnPaper = true;
  let lastHintQuiet = false;
  let lastLangHashP = '';
  let lastRailP = '';
  let lastCompactChrome = null;

  function syncChromeLabels(autoPlaying, soundEnabled) {
    const tight = currentVp.tightBar;
    wcAutoBtn.textContent = autoPlaying
      ? tight ? shortAutoLabels.active : ch.autoPlaying
      : tight ? shortAutoLabels.idle : ch.autoPlay;
    wcSoundBtn.textContent = soundEnabled
      ? tight ? shortSoundLabels.on : ch.soundOn
      : tight ? shortSoundLabels.off : ch.soundOff;
    wcHintEl.textContent = currentVp.compact ? touchHint : ch.hint;
  }

  function syncViewportClasses(vp) {
    document.body.classList.toggle('lb-compact', vp.compact);
    document.body.classList.toggle('lb-portrait', vp.compact && vp.portrait);
    document.body.classList.toggle('lb-short', vp.shortCompact);
    layoutSlide0(vp);
    lastCompactChrome = null;
  }

  function relayoutWorld(vp, deferDesktopHorizon = false) {
    worldLayoutVpKey = `${vp.w}x${vp.h}`;
    pendingFontRelayout = false;
    fontRefreshQueue.length = 0;
    if (vp.compact) layoutCompact(vp);
    else {
      compactGroupsDone.clear();
      layoutDesktop(vp, deferDesktopHorizon);
    }
  }

  // Time-sliced layout step: measures 1 compact chapter group (1..6 nodes, <3ms!) per call
  function prepareLayoutGroup(groupName) {
    if (viewportDirty) {
      viewportDirty = false;
      currentVp = readViewport();
      lastVpKey = `${currentVp.w}x${currentVp.h}`;
      syncViewportClasses(currentVp);
    }
    if (!currentVp.compact) {
      if (worldLayoutVpKey !== lastVpKey) {
        relayoutWorld(currentVp, true);
      }
      if (groupName === 'act07_08' && !horizonStaged) {
        stageHorizon(currentVp);
      }
      return;
    }
    if (worldLayoutVpKey !== lastVpKey) {
      compactGroupsDone.clear();
      worldLayoutVpKey = lastVpKey;
    }
    if (!compactGroupsDone.has(groupName)) {
      layoutCompactGroup(groupName, currentVp);
    }
  }

  function prepareWorldLayout() {
    if (viewportDirty) {
      viewportDirty = false;
      currentVp = readViewport();
      lastVpKey = `${currentVp.w}x${currentVp.h}`;
      syncViewportClasses(currentVp);
    }
    if (!currentVp.compact) {
      if (worldLayoutVpKey !== lastVpKey) {
        relayoutWorld(currentVp, false);
      } else if (!horizonStaged) {
        stageHorizon(currentVp);
      }
      return;
    }
    if (worldLayoutVpKey !== lastVpKey) {
      relayoutWorld(currentVp, false);
      return;
    }
    for (let i = 0; i < COMPACT_GROUP_ORDER.length; i++) {
      const g = COMPACT_GROUP_ORDER[i];
      if (!compactGroupsDone.has(g)) {
        layoutCompactGroup(g, currentVp);
      }
    }
    fontRefreshQueue.length = 0;
    pendingFontRelayout = false;
  }

  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('resize', markViewportDirty, { passive: true });
    window.addEventListener('orientationchange', markViewportDirty, { passive: true });
  }
  if (typeof document !== 'undefined' && document.fonts) {
    if (document.fonts.ready && typeof document.fonts.ready.then === 'function') {
      document.fonts.ready.then(scheduleFontRelayout).catch(() => {});
    }
    if (typeof document.fonts.addEventListener === 'function') {
      document.fonts.addEventListener('loadingdone', scheduleFontRelayout);
    }
  }

  // =========================================================================
  // PER-FRAME ATMOSPHERIC DEPTH, LIVE COMPACT CENTERING & CHROME UPDATE
  // =========================================================================
  function update({
    progress = 0,
    chapterIndex = 0,
    camera,
    slidePhase = 'idle',
    typedRatio = 0,
    soundEnabled = false,
    autoPlaying = false,
  } = {}) {
    const p = clamp(Number.isFinite(progress) ? progress : 0, 0, 1);

    if (viewportDirty) {
      viewportDirty = false;
      currentVp = readViewport();
      lastVpKey = `${currentVp.w}x${currentVp.h}`;
      syncViewportClasses(currentVp);
      compactGroupsDone.clear();
      fontRefreshQueue.length = 0;
      pendingFontRelayout = false;
      // On cold Slide 0 idle (p <= 0.002), defer Acts 01-08 DOM measurement to time-sliced warm-up!
      if (!currentVp.compact) {
        relayoutWorld(currentVp, slidePhase === 'idle' && p <= 0.002);
      } else if (slidePhase !== 'idle' || p > 0.002) {
        worldLayoutVpKey = lastVpKey;
        layoutCompactGroup(requiredCompactGroupForProgress(p), currentVp);
      }
    }

    // Guarantee ONLY the active compact chapter group (1..6 nodes = <2ms!) on early click / scroll
    if (currentVp.compact && (slidePhase !== 'idle' || p > 0.002)) {
      if (worldLayoutVpKey !== lastVpKey) {
        compactGroupsDone.clear();
        worldLayoutVpKey = lastVpKey;
      }
      const needGroup = requiredCompactGroupForProgress(p);
      if (!compactGroupsDone.has(needGroup)) {
        layoutCompactGroup(needGroup, currentVp);
      }
      // Also pre-stage next adjacent group lazily once settled past shatter!
      if (p >= 0.115 && slidePhase === 'shattered') {
        const idx = COMPACT_GROUP_ORDER.indexOf(needGroup);
        if (idx >= 0 && idx + 1 < COMPACT_GROUP_ORDER.length) {
          const nextGroup = COMPACT_GROUP_ORDER[idx + 1];
          if (!compactGroupsDone.has(nextGroup)) {
            layoutCompactGroup(nextGroup, currentVp);
          }
        }
      }
    }

    // Drain at most ONE font-refresh group per calm frame (NEVER mid-jam or mid-shatter!)
    if (
      pendingFontRelayout &&
      currentVp.compact &&
      slidePhase !== 'jam' &&
      !(slidePhase === 'shattered' && p < 0.115)
    ) {
      const nextRefresh = fontRefreshQueue.shift();
      if (nextRefresh) {
        layoutCompactGroup(nextRefresh, currentVp);
      }
      if (fontRefreshQueue.length === 0) {
        pendingFontRelayout = false;
      }
    }

    // Lazily stage Desktop Act 08 horizon before approaching Act 08 (zero startup reflow!)
    if (!horizonStaged && p > 0.84) {
      stageHorizon(currentVp);
    }
    const cIdx = clamp(
      Number.isFinite(chapterIndex) ? Math.floor(chapterIndex) : 0,
      0,
      CHAPTERS.length - 1
    );
    currentChapterIdx = cIdx;

    // 1. Act 00 Slide 1 slab & curtain
    updateSlide0(p, slidePhase, typedRatio);

    // 2. Whisper chrome
    const onPaper = slidePhase === 'idle' && p < 0.001;
    if (onPaper !== lastOnPaper) {
      lastOnPaper = onPaper;
      chromeRoot.classList.toggle('is-on-paper', onPaper);
    }

    const hintQuiet = p > 0.095;
    if (hintQuiet !== lastHintQuiet) {
      lastHintQuiet = hintQuiet;
      wcHintEl.classList.toggle('is-quiet', hintQuiet);
    }

    if (cIdx !== lastChapterIdx) {
      lastChapterIdx = cIdx;
      const label = (ch.chapters && ch.chapters[cIdx]) || CHAPTERS[cIdx].code;
      wcChapterEl.textContent = label;
      for (let i = 0; i < wcDotEls.length; i++) {
        wcDotEls[i].classList.toggle('is-active', i === cIdx);
      }
    }

    const chromeModeKey = `${currentVp.compact ? 1 : 0}-${currentVp.tightBar ? 1 : 0}`;
    if (
      chromeModeKey !== lastCompactChrome ||
      autoPlaying !== lastAutoState ||
      soundEnabled !== lastSoundState
    ) {
      lastCompactChrome = chromeModeKey;
      lastAutoState = autoPlaying;
      lastSoundState = soundEnabled;
      syncChromeLabels(Boolean(autoPlaying), Boolean(soundEnabled));
      wcAutoBtn.classList.toggle('is-active', Boolean(autoPlaying));
      wcSoundBtn.classList.toggle('is-active', Boolean(soundEnabled));
    }

    const pFixed = p.toFixed(4);
    if (pFixed !== lastRailP) {
      lastRailP = pFixed;
      wcRailFill.style.transform = `scaleX(${pFixed})`;
    }
    if (pFixed !== lastLangHashP) {
      lastLangHashP = pFixed;
      wcLangLink.setAttribute('href', `${content.siblingPath}#p=${pFixed}`);
      wcRailHit.setAttribute('aria-valuenow', p.toFixed(3));
    }

    // 3. Camera-space depth fading + live compact sightline centering
    if (!camera || !camera.matrixWorldInverse) return;
    const invMatrix = camera.matrixWorldInverse;

    const hasLiveMatrix = Boolean(currentVp.compact && camera.matrixWorld);
    let tanHalfFov = 0;
    let liveAspect = currentVp.aspect;
    if (hasLiveMatrix) {
      _camPos.setFromMatrixPosition(camera.matrixWorld);
      _camRight.setFromMatrixColumn(camera.matrixWorld, 0).normalize();
      _camUp.setFromMatrixColumn(camera.matrixWorld, 1).normalize();
      _camBack.setFromMatrixColumn(camera.matrixWorld, 2).normalize();
      _camFwd.copy(_camBack).multiplyScalar(-1);
      _basis.makeBasis(_camRight, _camUp, _camBack);
      _liveQuat.setFromRotationMatrix(_basis);
      tanHalfFov = Math.tan(((camera.fov || 46) * Math.PI) / 360);
      liveAspect = camera.aspect || currentVp.aspect;
    }

    for (let i = 0; i < spatialNodes.length; i++) {
      const node = spatialNodes[i];

      if (node.hidden || p < node.minProgress || p > node.maxProgress) {
        if (node.wasVisible) {
          node.obj.visible = false;
          node.wasVisible = false;
          node.lastOpacity = 0;
          if (node.pointerActive) {
            node.inner.style.pointerEvents = 'none';
            node.pointerActive = false;
          }
        }
        continue;
      }

      const n0 = node.nearFade[0];
      const n1 = node.nearFade[1];
      const f0 = node.farFade[0];
      const f1 = node.farFade[1];

      let depth;
      if (hasLiveMatrix && node.liveTrack) {
        const lt = node.liveTrack;
        const fz = Math.abs(_camFwd.z) > 0.15 ? _camFwd.z : -1.0;
        depth = (lt.z - _camPos.z) / fz;
      } else {
        _camSpacePos.copy(node.posVec).applyMatrix4(invMatrix);
        depth = -_camSpacePos.z;
      }

      if (depth <= 0.8 || depth >= f1) {
        if (node.wasVisible) {
          node.obj.visible = false;
          node.wasVisible = false;
          node.lastOpacity = 0;
          if (node.pointerActive) {
            node.inner.style.pointerEvents = 'none';
            node.pointerActive = false;
          }
        }
        continue;
      }

      const nearAlpha = smoothstep(n0, n1, depth);
      const farAlpha = 1.0 - smoothstep(f0, f1, depth);
      let opacity = nearAlpha * farAlpha;

      if (node.minProgress > 0) {
        opacity *= smoothstep(
          node.minProgress,
          node.minProgress + (node.minProgressRamp || 0.02),
          p
        );
      }
      if (node.maxProgress < 1.0) {
        const rampOut = node.role === 'scaleMarker' ? 0.009 : 0.014;
        opacity *= 1.0 - smoothstep(node.maxProgress - rampOut, node.maxProgress, p);
      }

      if (opacity < 0.008) {
        if (node.wasVisible) {
          node.obj.visible = false;
          node.wasVisible = false;
          node.lastOpacity = 0;
          if (node.pointerActive) {
            node.inner.style.pointerEvents = 'none';
            node.pointerActive = false;
          }
        }
        continue;
      }

      // Live compact horizontal centering at true 3D depth (0px mid-scroll drift!)
      if (hasLiveMatrix && node.liveTrack) {
        const lt = node.liveTrack;
        const halfH = depth * tanHalfFov;
        const halfW = halfH * liveAspect;
        let ndcY = lt.ndcY;
        if (lt.topNdc !== null) {
          const halfBlockNdcH = (lt.measuredH * lt.scale) / (2 * Math.max(0.01, halfH));
          ndcY = lt.topNdc - halfBlockNdcH;
        }
        _p.copy(_camPos)
          .addScaledVector(_camFwd, depth)
          .addScaledVector(_camRight, lt.ndcX * halfW)
          .addScaledVector(_camUp, ndcY * halfH);
        node.obj.position.copy(_p);
        node.posVec.copy(_p);
        node.obj.quaternion.copy(_liveQuat);
        if (lt.yawTilt || lt.pitchTilt) {
          _tiltQ.setFromEuler(_tiltE.set(lt.pitchTilt, lt.yawTilt, 0));
          node.obj.quaternion.multiply(_tiltQ);
        }
      }

      if (!node.wasVisible) {
        node.obj.visible = true;
        node.wasVisible = true;
      }

      if (Math.abs(opacity - node.lastOpacity) > 0.003) {
        node.lastOpacity = opacity;
        node.inner.style.opacity = opacity.toFixed(3);
      }

      const shouldPoint = node.interactive && opacity > 0.35;
      if (shouldPoint !== node.pointerActive) {
        node.pointerActive = shouldPoint;
        node.inner.style.pointerEvents = shouldPoint ? 'auto' : 'none';
      }
    }
  }

  return {
    update,
    prepareLayoutGroup,
    prepareWorldLayout,
  };
}
