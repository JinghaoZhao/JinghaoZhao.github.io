/**
 * THE LAST BORING PORTFOLIO v2 — JINGHAO ZHAO (jz.)
 * 100% Diegetic THREE.CSS3DRenderer World-Space Typography & Whisper Chrome.
 *
 * Desktop: every narrative element lives at the exact [x, y, z] & [rx, ry, rz]
 * coordinate from `SPATIAL_ANCHORS` / `getHelixPaperTransform(i)`, tethered to
 * the PBR sculptures in `WebGLRenderer`.
 *
 * Compact (phone / foldable / narrow window — `innerWidth < 960 || aspect < 1.15`,
 * the same rule `pbr-world.js` uses to hide lateral tethers): every node is
 * re-staged as a real 3D CSS3DObject on the camera sightline of its chapter stop,
 * with a projection-locked scale so it renders at a guaranteed on-screen width:
 *
 *   screenPx = cssPx * worldScale * vpH / (2 * depth * tan(fov / 2))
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

// NDC y of the top edge of compact text blocks (keeps clear of the whisper top bar)
const COMPACT_TOP_NDC = 0.8;

const ACEMAP_TAG_TRANSFORMS = [
  { pos: [2.35, 3.55, -354.2], rot: [0.0, -0.16, 0.0] },
  { pos: [3.85, 1.95, -356.8], rot: [0.0, -0.22, 0.0] },
  { pos: [1.65, 0.55, -355.4], rot: [0.0, -0.12, 0.0] },
  { pos: [-0.65, 3.95, -357.6], rot: [0.0, 0.08, 0.0] },
  { pos: [2.95, 3.10, -361.2], rot: [0.0, -0.18, 0.0] },
  { pos: [-1.45, 0.65, -360.4], rot: [0.0, 0.14, 0.0] },
];

// Compact staging of the 6 Acemap discipline tags (NDC x, NDC y, depth) inside the cloud
const ACEMAP_TAG_COMPACT = [
  [-0.44, -0.2, 15.0],
  [0.42, -0.31, 16.5],
  [-0.3, -0.44, 18.0],
  [0.46, -0.55, 19.5],
  [-0.48, -0.65, 21.0],
  [0.16, -0.74, 22.5],
];

// Reference viewing depth & lens for each giant Act 07 scale marker in compact mode
const SCALE_MARKER_COMPACT = {
  m0: { refDepth: 12.0, refFov: 56.0 },
  m2: { refDepth: 54.0, refFov: 59.0 },
  m4: { refDepth: 300.0, refFov: 56.0 },
  m7: { refDepth: 400.0, refFov: 46.0 },
};

// Act 08 is solved at the end of the flight (largest on-screen size) so it never clips
const HORIZON_SOLVE_T = 1.0;
const HORIZON_DEPTH = 115.0;
const HORIZON_GLOW_CLEAR_NDC = 0.13; // block bottom stays above the planetary limb glow (limb ~0.03, halo ~0.1)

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

/** Camera pose at spline time t (linear between waypoints; all stops are exact waypoints). */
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

/** Mirrors app.js portrait lens adaptation (boost capped at 54°, never below spline fov). */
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
  return {
    w,
    h,
    aspect,
    compact: w < COMPACT_MAX_WIDTH || aspect < COMPACT_MAX_ASPECT,
    portrait: aspect < 1.0,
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

  // Reusable staging math
  const _f = new THREE.Vector3();
  const _r = new THREE.Vector3();
  const _u = new THREE.Vector3();
  const _back = new THREE.Vector3();
  const _p = new THREE.Vector3();
  const _worldUp = new THREE.Vector3(0, 1, 0);
  const _basis = new THREE.Matrix4();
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

  // Off-screen host used to measure block heights for compact staging
  const measureHost = document.createElement('div');
  measureHost.setAttribute('aria-hidden', 'true');
  measureHost.style.cssText =
    'position:fixed;left:-20000px;top:0;visibility:hidden;pointer-events:none;contain:layout style;';
  document.body.appendChild(measureHost);

  /**
   * Mount a world-space CSS3DObject. `desktop` fade config is the default;
   * `compact` overrides are filled in by the staging pass.
   */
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
      },
      posVec: new THREE.Vector3(pos[0], pos[1], pos[2]),
      nearFade,
      farFade,
      minProgress,
      minProgressRamp,
      maxProgress,
      interactive,
      hidden: false,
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
              <div class="slide0-override-line" data-line="0"></div>
              <div class="slide0-override-line" data-line="1"></div>
              <div class="slide0-override-line" data-line="2"></div>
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
  const slideStrikeEls = Array.from(slideOuter.querySelectorAll('.slide0-strike'));
  const slideOverrideLineEls = Array.from(
    slideOuter.querySelectorAll('.slide0-override-line')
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

  function updateSlide0(progress, slidePhase, typedRatio) {
    const isShattered = slidePhase === 'shattered' || progress > 0.032;

    // Reveal the dark 3D studio room the instant Slide 1 jams or camera unlocks
    const shouldRevealRoom = slidePhase !== 'idle' || progress >= 0.001;
    if (shouldRevealRoom !== curtainRevealed) {
      curtainRevealed = shouldRevealRoom;
      curtainEl.classList.toggle('is-revealed', shouldRevealRoom);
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
        for (let i = 0; i < slideStrikeEls.length; i++) {
          slideStrikeEls[i].style.transform = 'scaleX(0)';
        }
        for (let i = 0; i < slideOverrideLineEls.length; i++) {
          slideOverrideLineEls[i].textContent = '';
        }
        lastTypedChars = -1;
        lastStrikeBucket = -1;
      }
      lastSlidePhase = slidePhase;
    }

    if (jammed) {
      const ratio = clamp(Number.isFinite(typedRatio) ? typedRatio : 0, 0, 1);

      // Progressive red/ink strikethrough across the 4 bullets
      const strikeBucket = Math.round(ratio * 40);
      if (strikeBucket !== lastStrikeBucket) {
        lastStrikeBucket = strikeBucket;
        for (let i = 0; i < slideStrikeEls.length; i++) {
          const start = i * 0.09;
          const s = clamp((ratio + 0.08 - start) / 0.18, 0, 1);
          slideStrikeEls[i].style.transform = `scaleX(${s.toFixed(3)})`;
        }
      }

      // Deterministic character-by-character typewriter override
      const targetChars = Math.round(totalOverrideChars * ratio);
      if (targetChars !== lastTypedChars) {
        lastTypedChars = targetChars;
        let remaining = targetChars;
        let caretPlaced = false;

        for (let i = 0; i < slideOverrideLineEls.length; i++) {
          const full = overrideRawLines[i] || '';
          const take = clamp(remaining, 0, full.length);
          const sub = full.slice(0, take);
          remaining -= take;

          const isActiveLine =
            !caretPlaced &&
            ((take > 0 && take < full.length) ||
              (take === full.length &&
                (i === slideOverrideLineEls.length - 1 || remaining === 0)));

          if (isActiveLine && targetChars > 0) {
            caretPlaced = true;
            slideOverrideLineEls[i].innerHTML =
              `${escapeHtml(sub)}<span class="slide0-caret" aria-hidden="true">▍</span>`;
          } else {
            slideOverrideLineEls[i].textContent = sub;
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
    nearFade: [2.0, 5.2],
    farFade: [21.0, 31.0],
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
        scale: 0.0126,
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
    nearFade: [2.0, 5.2],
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
        pos: tAnchor.pos,
        rot: tAnchor.rot,
        scale: 0.0116,
        nearFade: [1.8, 4.8],
        farFade: [21.5, 31.0],
        html: `
          <article class="sp-tier-callout">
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
    nearFade: [2.0, 5.2],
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
      nearFade: [2.0, 5.2],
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

  // Acemap 6 floating 3D discipline tags inside the 2,208-crystal cloud
  const acemapDisciplines =
    (content.projects.acemap && content.projects.acemap.disciplines) || [];
  const acemapTagNodes = [];
  for (let i = 0; i < acemapDisciplines.length && i < ACEMAP_TAG_TRANSFORMS.length; i++) {
    const tagTf = ACEMAP_TAG_TRANSFORMS[i];
    acemapTagNodes.push(
      addSpatialNode({
        pos: tagTf.pos,
        rot: tagTf.rot,
        scale: 0.0095,
        nearFade: [1.6, 4.2],
        farFade: [21.0, 31.0],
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
    scale: 0.0178,
    nearFade: [4.5, 8.5],
    farFade: [24.0, 38.0],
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
      scale: 0.0124,
      nearFade: [6.4, 10.2],
      farFade: [18.0, 27.0],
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
    scale: 0.0108,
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
        scale: 0.0102,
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
  // =========================================================================
  const scaleFadeTable = {
    m0: { nearFade: [2.0, 5.5], farFade: [28.0, 58.0], minProgress: 0.72 },
    m2: { nearFade: [6.0, 18.0], farFade: [115.0, 225.0], minProgress: 0.75 },
    m4: { nearFade: [24.0, 75.0], farFade: [600.0, 960.0], minProgress: 0.78 },
    m7: { nearFade: [60.0, 175.0], farFade: [840.0, 1520.0], minProgress: 0.81 },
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
      maxProgress: 0.965,
      role: 'scaleMarker',
      html: `
        <div class="sp-scale-marker">
          <div class="sp-scale-exp">${escapeHtml(marker.exponent)}</div>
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
  // RESPONSIVE STAGING (DESKTOP ANCHORS  <->  COMPACT PROJECTION-LOCKED SIGHTLINES)
  // =========================================================================

  /** Measure the laid-out CSS box of a node without its 3D transform. */
  function measureNode(node) {
    const el = node.outer;
    const parent = el.parentNode;
    const next = el.nextSibling;
    const prevDisplay = el.style.display;
    const prevTransform = el.style.transform;
    measureHost.appendChild(el);
    el.style.display = '';
    el.style.transform = 'none';
    const w = node.inner.offsetWidth || 0;
    const h = node.inner.offsetHeight || 0;
    el.style.transform = prevTransform;
    el.style.display = prevDisplay;
    if (parent && parent !== measureHost) {
      if (next && next.parentNode === parent) parent.insertBefore(el, next);
      else parent.appendChild(el);
    } else {
      measureHost.removeChild(el);
    }
    return { w, h };
  }

  /** Camera frame (pos, forward, right, up, fov) at a chapter stop for the current viewport. */
  function sightFrame(stopT, vp) {
    const cam = cameraAt(stopT);
    const pos = new THREE.Vector3(cam.pos[0], cam.pos[1], cam.pos[2]);
    const f = new THREE.Vector3(
      cam.look[0] - cam.pos[0],
      cam.look[1] - cam.pos[1],
      cam.look[2] - cam.pos[2]
    ).normalize();
    const r = new THREE.Vector3().crossVectors(f, _worldUp).normalize();
    const u = new THREE.Vector3().crossVectors(r, f).normalize();
    return { pos, f, r, u, fov: adaptedFov(cam.fov, vp.aspect) };
  }

  /** World units per screen pixel at a given depth & vertical fov. */
  function worldPerPx(depth, fovDeg, vp) {
    return (2 * depth * Math.tan((fovDeg * Math.PI) / 360)) / vp.h;
  }

  /**
   * Screen-px-per-CSS-px ratio so a `cssW` block fills `fill` of the viewport width,
   * clamped to [minPx, maxPx] on screen and never magnified beyond `maxRatio`.
   */
  function widthRatio(cssW, vp, fill, maxPx, minPx = Math.min(280, vp.w * 0.88), maxRatio = 1.25) {
    const targetScreenW = clamp(vp.w * fill, minPx, maxPx);
    return Math.min(maxRatio, targetScreenW / Math.max(1, cssW));
  }

  /**
   * Place a block on a chapter sightline: centre at (ndcX, ndcY) of the stop camera,
   * `depth` metres ahead, facing the lens, rendered at `ratio` screen px per CSS px.
   */
  function placeOnSight(frame, depth, ndcX, ndcY, ratio, vp, yawTilt = 0, pitchTilt = 0) {
    const halfH = depth * Math.tan((frame.fov * Math.PI) / 360);
    const halfW = halfH * vp.aspect;
    _p.copy(frame.pos)
      .addScaledVector(frame.f, depth)
      .addScaledVector(frame.r, ndcX * halfW)
      .addScaledVector(frame.u, ndcY * halfH);

    _back.copy(frame.f).multiplyScalar(-1);
    _basis.makeBasis(frame.r, frame.u, _back);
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
    applyPlacement(node, {
      pos: node.base.pos,
      rot: node.base.rot,
      scale: node.base.scale,
    });
    node.hidden = false;
  }

  function hideNode(node) {
    node.hidden = true;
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

  /** Stage one top-anchored block on a sightline (hero / chapter / project compositions). */
  function stageBlock(node, stopT, vp, opts) {
    const frame = sightFrame(stopT, vp);
    const { h } = measureNode(node);
    const cssW = opts.cssW;
    let ratio = widthRatio(cssW, vp, opts.fill, opts.maxPx, opts.minPx);
    if (h > 0 && opts.budget) {
      ratio = Math.min(ratio, (opts.budget * vp.h) / (2 * h));
    }
    const blockNdcH = h > 0 ? (2 * h * ratio) / vp.h : 0.8;
    const top = opts.top != null ? opts.top : COMPACT_TOP_NDC;
    const centerY = top - blockNdcH / 2;
    const placement = placeOnSight(
      frame,
      opts.depth,
      opts.ndcX || 0,
      centerY,
      ratio,
      vp,
      opts.yawTilt || 0,
      opts.pitchTilt || 0
    );
    if (opts.yOffset) placement.pos[1] += opts.yOffset;
    applyPlacement(node, placement, opts.nearFade, opts.farFade);
    node.hidden = false;
    return { ratio, blockNdcH, centerY };
  }

  /** Act 08: fit the whole finale block between the top bar and the planetary limb glow. */
  function stageHorizon(vp) {
    const frame = sightFrame(HORIZON_SOLVE_T, vp);
    const { h } = measureNode(horizonNode);
    if (!(h > 0)) {
      applyBase(horizonNode);
      return;
    }
    const top = vp.compact ? 0.83 : 0.84;
    const budget = top - HORIZON_GLOW_CLEAR_NDC;

    let ratio;
    if (vp.compact) {
      ratio = widthRatio(340, vp, 0.86, 480);
    } else {
      // Desktop keeps the choreographed lens size unless it would spill onto the glow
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

  function layoutDesktop(vp) {
    for (let i = 0; i < spatialNodes.length; i++) {
      applyBase(spatialNodes[i]);
    }
    stageHorizon(vp);
  }

  function layoutCompact(vp) {
    const blockBudget = vp.portrait ? 1.0 : 1.35;
    const sightOpts = {
      cssW: 340,
      fill: 0.84,
      maxPx: 440,
      depth: 15.5,
      budget: blockBudget,
      nearFade: [8.5, 12.5],
      farFade: [21.0, 31.0],
    };

    // Act 01 / 02 / 03 chapter compositions
    stageBlock(heroNode, CHAPTERS[1].stop, vp, { ...sightOpts, yawTilt: 0.08 });
    stageBlock(bareNode, CHAPTERS[2].stop, vp, { ...sightOpts, yawTilt: -0.08 });
    stageBlock(cmeNode, CHAPTERS[3].stop, vp, { ...sightOpts, yawTilt: 0.08 });

    // Act 02 secondary tier callouts: the main composition already summarises the tiers
    for (let i = 0; i < tierNodes.length; i++) hideNode(tierNodes[i]);

    // Act 01B: 3 milestones as a stepped diagonal staircase (left -> centre -> right)
    if (milestoneNodes.length) {
      const frame = sightFrame(0.16, vp);
      const cssW = 250;
      const heights = milestoneNodes.map((n) => measureNode(n).h || 180);
      const gap = 0.05;
      const budget = vp.portrait ? 1.34 : 1.6;
      let ratio = Math.min(1.25, (vp.w * 0.62) / cssW);
      const sumH = heights.reduce((a, b) => a + b, 0);
      const gapsTotal = gap * (heights.length - 1);
      ratio = Math.min(ratio, ((budget - gapsTotal) * vp.h) / (2 * sumH));
      const wN = (2 * cssW * ratio) / vp.w;
      const margin = 0.08;
      const xs = [-1 + margin + wN / 2, 0, 1 - margin - wN / 2];
      const depths = [13.5, 15.5, 17.5];
      const yaws = [0.06, 0, -0.06];
      let top = COMPACT_TOP_NDC;
      for (let i = 0; i < milestoneNodes.length; i++) {
        const hN = (2 * heights[i] * ratio) / vp.h;
        const placement = placeOnSight(
          frame,
          depths[i % 3],
          xs[i % 3],
          top - hN / 2,
          ratio,
          vp,
          yaws[i % 3],
          0
        );
        applyPlacement(milestoneNodes[i], placement, [7.0, 10.5], [22.0, 30.0]);
        milestoneNodes[i].hidden = false;
        top -= hN + gap;
      }
    }

    // Act 04: 7 projects on their own stop sightlines (lifted +0.45m for clean sky clearance above sculptures)
    for (let i = 0; i < projectNodes.length; i++) {
      const node = projectNodes[i];
      stageBlock(node, node.stopT, vp, {
        ...sightOpts,
        yOffset: 0.45,
        yawTilt: node.textSide < 0 ? 0.08 : -0.08,
      });
    }

    // Acemap discipline tags float in the lower half of the crystal cloud at ~1:1 legibility
    if (acemapTagNodes.length) {
      const frame = sightFrame(0.562, vp);
      const tagRatio = Math.min(1.15, Math.max(0.95, vp.w / 400));
      for (let i = 0; i < acemapTagNodes.length; i++) {
        const cfg = ACEMAP_TAG_COMPACT[i % ACEMAP_TAG_COMPACT.length];
        const placement = placeOnSight(
          frame,
          cfg[2],
          cfg[0],
          cfg[1],
          tagRatio,
          vp,
          cfg[0] < 0 ? 0.1 : -0.1,
          0
        );
        applyPlacement(acemapTagNodes[i], placement, [7.5, 11.0], [24.0, 32.0]);
        acemapTagNodes[i].hidden = false;
      }
    }

    // Act 05: header crowns the atrium; 12 papers hug the central golden spine
    stageBlock(researchHeaderNode, 0.635, vp, {
      ...sightOpts,
      depth: 18.5,
      budget: 0.62,
      nearFade: [6.0, 9.5],
      farFade: [24.0, 38.0],
    });

    {
      const paperFov = adaptedFov(48, vp.aspect);
      const ratio = widthRatio(330, vp, 0.82, 420);
      const scale = ratio * worldPerPx(13.6, paperFov, vp);
      for (let i = 0; i < paperNodes.length; i++) {
        const node = paperNodes[i];
        const b = node.base.pos;
        applyPlacement(
          node,
          {
            pos: [node.side * 0.2, b[1], b[2]],
            rot: [0, node.side * -0.08, 0],
            scale,
          },
          [11.2, 12.6],
          [14.8, 16.4]
        );
        node.hidden = false;
      }
    }

    // Act 06: centred header + 2x2 portal cluster on the orrery sightline
    {
      const frame = sightFrame(0.74, vp);
      const depth = 16.5;
      const headerH = measureNode(worldsHeaderNode).h || 120;
      const portalW = 176;
      const portalH = portalNodes.map((n) => measureNode(n).h || 240);
      const row1 = Math.max(portalH[0] || 0, portalH[1] || 0);
      const row2 = Math.max(portalH[2] || 0, portalH[3] || 0);
      const gapHead = 0.05;
      const gapRow = 0.035;
      const gapCol = 0.035;
      const budget = vp.portrait ? 1.58 : 1.66;

      let rH = widthRatio(340, vp, 0.84, 440);
      let rP = Math.min(1.25, (vp.w * 0.44) / portalW);
      const contentN = (2 * (headerH * rH + (row1 + row2) * rP)) / vp.h;
      const avail = budget - gapHead - gapRow;
      if (contentN > avail) {
        const k = avail / contentN;
        rH *= k;
        rP *= k;
      }

      const headNdcH = (2 * headerH * rH) / vp.h;
      const headPlacement = placeOnSight(
        frame,
        depth,
        0,
        COMPACT_TOP_NDC - headNdcH / 2,
        rH,
        vp,
        0,
        0
      );
      applyPlacement(worldsHeaderNode, headPlacement, [8.5, 12.0], [22.0, 32.0]);
      worldsHeaderNode.hidden = false;

      const wN = (2 * portalW * rP) / vp.w;
      const colX = gapCol / 2 + wN / 2;
      const row1Top = COMPACT_TOP_NDC - headNdcH - gapHead;
      const row2Top = row1Top - (2 * row1 * rP) / vp.h - gapRow;
      for (let i = 0; i < portalNodes.length; i++) {
        const isLeft = i % 2 === 0;
        const rowTop = i < 2 ? row1Top : row2Top;
        const hN = (2 * (portalH[i] || row1) * rP) / vp.h;
        const placement = placeOnSight(
          frame,
          depth,
          isLeft ? -colX : colX,
          rowTop - hN / 2,
          rP,
          vp,
          isLeft ? 0.05 : -0.05,
          0
        );
        applyPlacement(portalNodes[i], placement, [8.5, 12.0], [22.0, 32.0]);
        portalNodes[i].hidden = false;
      }
    }

    // Act 07: giant scale markers pulled to the centre line & sized to the viewport
    for (let i = 0; i < markerNodes.length; i++) {
      const node = markerNodes[i];
      const cfg = SCALE_MARKER_COMPACT[node.markerId] || SCALE_MARKER_COMPACT.m0;
      const fitRatio = Math.min(1.25, (vp.w * 0.72) / 320);
      const scale = fitRatio * worldPerPx(cfg.refDepth, adaptedFov(cfg.refFov, vp.aspect), vp);
      const b = node.base.pos;
      // Dissolve before the marker outgrows the viewport: full opacity only beyond 0.8 x refDepth
      const nearFadeC = [
        Math.max(node.base.nearFade[0], cfg.refDepth * 0.55),
        Math.max(node.base.nearFade[1], cfg.refDepth * 0.8),
      ];
      applyPlacement(
        node,
        {
          pos: [b[0] * 0.1, b[1], b[2]],
          rot: node.base.rot,
          scale,
        },
        nearFadeC,
        node.base.farFade
      );
      node.hidden = false;
    }

    // Act 08
    stageHorizon(vp);
  }

  // Slide 0: proportional safe width so Slide 1 reads like a native deck on any aspect
  function layoutSlide0(vp) {
    const safeW = Math.round(clamp(900 * vp.aspect * 0.9, 340, 1280));
    slideSheetEl.style.setProperty('--slide0-safe-w', `${safeW}px`);
  }

  let layoutDirty = true;
  let lastVpKey = '';

  function markLayoutDirty() {
    layoutDirty = true;
  }

  function relayout() {
    layoutDirty = false;
    const vp = readViewport();
    lastVpKey = `${vp.w}x${vp.h}`;
    document.body.classList.toggle('lb-compact', vp.compact);
    document.body.classList.toggle('lb-portrait', vp.compact && vp.portrait);
    layoutSlide0(vp);
    if (vp.compact) layoutCompact(vp);
    else layoutDesktop(vp);
  }

  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('resize', markLayoutDirty);
    window.addEventListener('orientationchange', markLayoutDirty);
  }
  if (typeof document !== 'undefined' && document.fonts) {
    if (document.fonts.ready && typeof document.fonts.ready.then === 'function') {
      document.fonts.ready.then(markLayoutDirty).catch(() => {});
    }
    if (typeof document.fonts.addEventListener === 'function') {
      document.fonts.addEventListener('loadingdone', markLayoutDirty);
    }
  }

  // =========================================================================
  // WHISPER-MINIMAL MARGIN CHROME (#whisper-chrome)
  // =========================================================================
  const ch = content.chrome;
  const stepPrevLabel = lang === 'zh' ? '上一幕' : 'Previous stop';
  const stepNextLabel = lang === 'zh' ? '下一幕' : 'Next stop';
  chromeRoot.classList.add('is-on-paper');
  chromeRoot.innerHTML = `
    <div class="wc-top-left">
      <a class="wc-wordmark" href="https://zhaojinghao.com/?stay=1">${escapeHtml(ch.wordmark)}</a>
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

  // =========================================================================
  // PER-FRAME ATMOSPHERIC DEPTH & CHROME UPDATE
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
    if (!layoutDirty && typeof window !== 'undefined') {
      const key = `${window.innerWidth}x${window.innerHeight}`;
      if (key !== lastVpKey) layoutDirty = true;
    }
    if (layoutDirty) relayout();

    const p = clamp(Number.isFinite(progress) ? progress : 0, 0, 1);
    const cIdx = clamp(
      Number.isFinite(chapterIndex) ? Math.floor(chapterIndex) : 0,
      0,
      CHAPTERS.length - 1
    );
    currentChapterIdx = cIdx;

    // 1. Act 00 Slide 1 slab & curtain
    updateSlide0(p, slidePhase, typedRatio);

    // 2. Whisper chrome (minimal DOM writes)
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

    if (autoPlaying !== lastAutoState) {
      lastAutoState = autoPlaying;
      wcAutoBtn.textContent = autoPlaying ? ch.autoPlaying : ch.autoPlay;
      wcAutoBtn.classList.toggle('is-active', Boolean(autoPlaying));
    }

    if (soundEnabled !== lastSoundState) {
      lastSoundState = soundEnabled;
      wcSoundBtn.textContent = soundEnabled ? ch.soundOn : ch.soundOff;
      wcSoundBtn.classList.toggle('is-active', Boolean(soundEnabled));
    }

    wcRailFill.style.transform = `scaleX(${p.toFixed(4)})`;
    const pFixed = p.toFixed(4);
    if (pFixed !== lastLangHashP) {
      lastLangHashP = pFixed;
      wcLangLink.setAttribute('href', `${content.siblingPath}#p=${pFixed}`);
      wcRailHit.setAttribute('aria-valuenow', p.toFixed(3));
    }

    // 3. Camera-space depth fading for all 3D nodes (no CSS filters: keeps preserve-3d intact)
    if (!camera || !camera.matrixWorldInverse) return;
    const invMatrix = camera.matrixWorldInverse;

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

      _camSpacePos.copy(node.posVec).applyMatrix4(invMatrix);
      const depth = -_camSpacePos.z; // forward distance in front of the lens

      const n0 = node.nearFade[0];
      const n1 = node.nearFade[1];
      const f0 = node.farFade[0];
      const f1 = node.farFade[1];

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
          node.minProgress + (node.minProgressRamp || 0.025),
          p
        );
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
  };
}
