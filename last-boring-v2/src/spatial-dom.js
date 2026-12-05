/**
 * THE LAST BORING PORTFOLIO v2 — JINGHAO ZHAO (jz.)
 * 100% Diegetic THREE.CSS3DRenderer World-Space Typography & Whisper Chrome.
 *
 * Every narrative element lives at an exact [x, y, z] & [rx, ry, rz] coordinate
 * in `cssScene` from `SPATIAL_ANCHORS` and `getHelixPaperTransform(i)`,
 * physically tethered to PBR sculptures in `WebGLRenderer`.
 */

import * as THREE from 'three';
import { CSS3DObject } from 'three/addons/renderers/CSS3DRenderer.js';
import {
  CHAPTERS,
  SPATIAL_ANCHORS,
  getHelixPaperTransform,
} from './choreography.js';

const SLIDE_CSS_SCALE = 8.7353 / 900; // Exact 16:10 frustum fill at z=12, fov=40

const ACEMAP_TAG_TRANSFORMS = [
  { pos: [2.35, 3.55, -354.2], rot: [0.0, -0.16, 0.0] },
  { pos: [3.85, 1.95, -356.8], rot: [0.0, -0.22, 0.0] },
  { pos: [1.65, 0.55, -355.4], rot: [0.0, -0.12, 0.0] },
  { pos: [-0.65, 3.95, -357.6], rot: [0.0, 0.08, 0.0] },
  { pos: [2.95, 3.10, -361.2], rot: [0.0, -0.18, 0.0] },
  { pos: [-1.45, 0.65, -360.4], rot: [0.0, 0.14, 0.0] },
];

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

export function createSpatialDOM({
  cssScene,
  chromeRoot,
  content,
  lang = 'en',
  callbacks = {},
}) {
  const spatialNodes = [];
  const _camSpacePos = new THREE.Vector3();

  // Mount seamless paper-white backdrop curtain behind #css3d-layer ONLY for Slide 0 idle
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

  /**
   * Helper to mount a world-space CSS3DObject at exact coordinates & rotation.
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
    layoutRole = 'gallery',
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
      basePos: [pos[0], pos[1], pos[2]],
      baseScale: scale,
      layoutRole,
      posVec: new THREE.Vector3(pos[0], pos[1], pos[2]),
      nearFade,
      farFade,
      minProgress,
      minProgressRamp,
      maxProgress,
      interactive,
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
          <span>16:10  ·  40° PERSP</span>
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
          <span>${escapeHtml(s0.footerPrompt)}</span>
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

  addSpatialNode({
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

  for (let i = 0; i < idAnchor.milestones.length; i++) {
    const mAnchor = idAnchor.milestones[i];
    const mData = idContent.milestones[mAnchor.id];
    if (!mData) continue;

    addSpatialNode({
      pos: mAnchor.pos,
      rot: mAnchor.rot,
      scale: 0.0096,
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
    });
  }

  // =========================================================================
  // ACT 02: GCE BARE METAL + 3 TIER CALLOUTS
  // =========================================================================
  const bmContent = content.bareMetal;
  const bmAnchor = SPATIAL_ANCHORS.bareMetal;

  addSpatialNode({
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

  for (let i = 0; i < bmAnchor.tierCallouts.length; i++) {
    const tAnchor = bmAnchor.tierCallouts[i];
    const tData = bmContent.tiers[i];
    if (!tData) continue;

    addSpatialNode({
      pos: tAnchor.pos,
      rot: tAnchor.rot,
      scale: 0.0098,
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
    });
  }

  // =========================================================================
  // ACT 03: GOOGLE CLOUD x CME WAVEGUIDE
  // =========================================================================
  const cmeContent = content.cmeWaveguide;
  const cmeAnchor = SPATIAL_ANCHORS.cmeWaveguide;

  addSpatialNode({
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
  for (let i = 0; i < SPATIAL_ANCHORS.projects.length; i++) {
    const pAnchor = SPATIAL_ANCHORS.projects[i];
    const pData = content.projects[pAnchor.id];
    if (!pData) continue;

    const sculptureOnLeft = pAnchor.sculpturePos[0] < pAnchor.textPos[0];
    const hairlineMod = sculptureOnLeft
      ? 'sp-hairline--to-left'
      : 'sp-hairline--to-right';

    addSpatialNode({
      pos: pAnchor.textPos,
      rot: pAnchor.textRot,
      scale: 0.0112,
      nearFade: [2.0, 5.2],
      farFade: [21.0, 31.0],
      interactive: true,
      html: `
        <article class="sp-project" style="--proj-accent: ${escapeHtml(pAnchor.accent)};">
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
  }

  // Acemap 6 floating 3D discipline tags inside the 2,208-crystal cloud
  const acemapDisciplines =
    (content.projects.acemap && content.projects.acemap.disciplines) || [];
  for (let i = 0; i < acemapDisciplines.length && i < ACEMAP_TAG_TRANSFORMS.length; i++) {
    const tagTf = ACEMAP_TAG_TRANSFORMS[i];
    addSpatialNode({
      pos: tagTf.pos,
      rot: tagTf.rot,
      scale: 0.0095,
      nearFade: [1.6, 4.2],
      farFade: [21.0, 31.0],
      html: `<span class="sp-discipline-tag">${escapeHtml(acemapDisciplines[i])}</span>`,
    });
  }

  // =========================================================================
  // ACT 05: ASCENDING 12-PUBLICATION RESEARCH HELIX
  // =========================================================================
  const resContent = content.research;
  const resAnchor = SPATIAL_ANCHORS.researchHelix;

  addSpatialNode({
    pos: resAnchor.headerPos,
    rot: resAnchor.headerRot,
    scale: 0.0112,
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

  const papers = resContent.papers || [];
  for (let i = 0; i < papers.length; i++) {
    const paper = papers[i];
    const tf = getHelixPaperTransform(i);
    const sideClass = i % 2 === 0 ? 'is-left-plate' : 'is-right-plate';

    addSpatialNode({
      pos: tf.pos,
      rot: tf.rot,
      scale: tf.cssScale,
      nearFade: [6.4, 10.2],
      farFade: [21.0, 34.0],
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
  }

  // =========================================================================
  // ACT 06: PLAYABLE ORRERY & 4 MIND-GAME PORTALS
  // =========================================================================
  const worldsContent = content.worlds;
  const worldsAnchor = SPATIAL_ANCHORS.playableOrrery;

  addSpatialNode({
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

  for (let i = 0; i < worldsAnchor.portals.length; i++) {
    const portalAnchor = worldsAnchor.portals[i];
    const portalData = worldsContent.portals[portalAnchor.id];
    if (!portalData) continue;

    addSpatialNode({
      pos: portalAnchor.pos,
      rot: portalAnchor.rot,
      scale: 0.0088,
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
    });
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

  for (let i = 0; i < SPATIAL_ANCHORS.scaleExplosion.scaleMarkers.length; i++) {
    const marker = SPATIAL_ANCHORS.scaleExplosion.scaleMarkers[i];
    const mText = content.scaleMarkers[marker.id];
    if (!mText) continue;
    const cfg = scaleFadeTable[marker.id] || scaleFadeTable.m0;

    addSpatialNode({
      pos: marker.pos,
      rot: marker.rot,
      scale: marker.cssScale,
      nearFade: cfg.nearFade,
      farFade: cfg.farFade,
      minProgress: cfg.minProgress,
      maxProgress: 0.965,
      layoutRole: 'scaleMarker',
      html: `
        <div class="sp-scale-marker">
          <div class="sp-scale-exp">${escapeHtml(marker.exponent)}</div>
          <div class="sp-scale-rule"></div>
          <p class="sp-scale-label">${escapeHtml(mText.label)}</p>
          <p class="sp-scale-sub">${escapeHtml(mText.sub)}</p>
        </div>
      `,
    });
  }

  // =========================================================================
  // ACT 08: THE QUIET HORIZON FINALE ([0, 365.2, -3215.0])
  // =========================================================================
  const fin = content.finale;
  const qhAnchor = SPATIAL_ANCHORS.quietHorizon;

  const horizonNode = addSpatialNode({
    pos: qhAnchor.textPos,
    rot: qhAnchor.textRot,
    scale: qhAnchor.cssScale,
    nearFade: [25.0, 62.0],
    farFade: [190.0, 380.0],
    minProgress: 0.90,
    maxProgress: 1.01,
    interactive: true,
    layoutRole: 'horizon',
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
  // WHISPER-MINIMAL MARGIN CHROME (#whisper-chrome)
  // =========================================================================
  const ch = content.chrome;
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
  let lastNarrowMode = null;

  function applyResponsiveSpatialLayout() {
    const viewportW =
      typeof window !== 'undefined' && window.innerWidth ? window.innerWidth : 1440;
    const isNarrow = viewportW < 768;
    if (isNarrow === lastNarrowMode) return;
    lastNarrowMode = isNarrow;

    for (let i = 0; i < spatialNodes.length; i++) {
      const node = spatialNodes[i];
      if (node.layoutRole === 'gallery') {
        const nx = isNarrow ? node.basePos[0] * 0.46 : node.basePos[0];
        const ns = isNarrow ? node.baseScale * 0.68 : node.baseScale;
        node.obj.position.set(nx, node.basePos[1], node.basePos[2]);
        node.posVec.set(nx, node.basePos[1], node.basePos[2]);
        node.obj.scale.setScalar(ns);
      } else if (node.layoutRole === 'horizon') {
        const ns = isNarrow ? node.baseScale * 0.76 : node.baseScale;
        node.obj.position.set(node.basePos[0], node.basePos[1], node.basePos[2]);
        node.posVec.set(node.basePos[0], node.basePos[1], node.basePos[2]);
        node.obj.scale.setScalar(ns);
      }
    }
  }

  applyResponsiveSpatialLayout();
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('resize', applyResponsiveSpatialLayout);
  }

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
    applyResponsiveSpatialLayout();

    const p = clamp(Number.isFinite(progress) ? progress : 0, 0, 1);
    const cIdx = clamp(
      Number.isFinite(chapterIndex) ? Math.floor(chapterIndex) : 0,
      0,
      CHAPTERS.length - 1
    );

    // 1. Update Act 00 Slide 1 slab & curtain
    updateSlide0(p, slidePhase, typedRatio);

    // 2. Update Whisper Chrome states with minimal DOM writes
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

    // 3. Camera-space depth fading & close-up pass-through blur for all 3D nodes
    if (!camera || !camera.matrixWorldInverse) return;
    const invMatrix = camera.matrixWorldInverse;

    for (let i = 0; i < spatialNodes.length; i++) {
      const node = spatialNodes[i];

      if (p < node.minProgress || p > node.maxProgress) {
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
      const depth = -_camSpacePos.z; // Forward distance in front of camera lens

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
