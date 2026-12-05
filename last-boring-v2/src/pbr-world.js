/**
 * THE LAST BORING PORTFOLIO v2 — JINGHAO ZHAO (jz.)
 * pbr-world.js — Museum-Grade PBR Kinetic Sculptures, Studio Softbox PMREM Lighting,
 * Act 00 8,800-Shard Porcelain-Silicon Slide Rupture & Physical 3D Tether System.
 *
 * Strictly aligned 1:1 with SPATIAL_ANCHORS & getHelixPaperTransform in choreography.js.
 * Zero external URLs, zero per-frame heap allocations, NaN/missing-input safe.
 */

import * as THREE from 'three';
import { SPATIAL_ANCHORS, getHelixPaperTransform } from './choreography.js';
import {
  createStudioEnvironmentBaker,
  createMuseumMaterials,
  createSlideShardMaterial,
  createHorizonFloorMaterial,
  createFerroTitaniumMaterial,
  createWaveTopographyMaterial,
  createLaminarRibbonMaterial,
  createTetherHairlineMaterial,
  createOpticalWaveguideMaterial,
  createFabSiliconWaferMaterial,
} from './glsl-materials.js';

/* ============================================================================
 * DETERMINISTIC PRNG & GEOMETRIC HELPERS
 * ========================================================================== */
function createSeededRandom(seed = 20261205) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0 || 1e-6), 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}

function addBevelEdges(parent, geometry, material, thresholdDeg = 24) {
  const edges = new THREE.EdgesGeometry(geometry, thresholdDeg);
  const lines = new THREE.LineSegments(edges, material);
  parent.add(lines);
  return lines;
}

function createVernierTickRing(radius, count, innerLen, outerLen, material, plane = 'xy') {
  const positions = new Float32Array(count * 6);
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const major = i % 6 === 0 ? 1.85 : i % 2 === 0 ? 1.25 : 0.75;
    const r0 = radius - innerLen * major;
    const r1 = radius + outerLen * major;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const idx = i * 6;
    if (plane === 'xz') {
      positions[idx] = c * r0;
      positions[idx + 1] = 0;
      positions[idx + 2] = s * r0;
      positions[idx + 3] = c * r1;
      positions[idx + 4] = 0;
      positions[idx + 5] = s * r1;
    } else {
      positions[idx] = c * r0;
      positions[idx + 1] = s * r0;
      positions[idx + 2] = 0;
      positions[idx + 3] = c * r1;
      positions[idx + 4] = s * r1;
      positions[idx + 5] = 0;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  return new THREE.LineSegments(geo, material);
}

function pushSegmentedPolyline(
  verts,
  uArr,
  fadeArr,
  phaseArr,
  minProgArr,
  maxProgArr,
  tintArr,
  pts,
  originFade,
  phase,
  minProgress,
  maxProgress,
  color
) {
  // Compute cumulative arc length so aArcU spans [0..1] smoothly across multi-segment leaders
  const dists = [0];
  let totalLen = 0;
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i][0] - pts[i - 1][0];
    const dy = pts[i][1] - pts[i - 1][1];
    const dz = pts[i][2] - pts[i - 1][2];
    totalLen += Math.hypot(dx, dy, dz);
    dists.push(totalLen);
  }
  const invTotal = totalLen > 1e-5 ? 1.0 / totalLen : 1.0;

  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const u0 = dists[i] * invTotal;
    const u1 = dists[i + 1] * invTotal;
    const subSteps = 6;
    for (let s = 0; s < subSteps; s++) {
      const f0 = s / subSteps;
      const f1 = (s + 1) / subSteps;
      verts.push(
        p0[0] + (p1[0] - p0[0]) * f0,
        p0[1] + (p1[1] - p0[1]) * f0,
        p0[2] + (p1[2] - p0[2]) * f0,
        p0[0] + (p1[0] - p0[0]) * f1,
        p0[1] + (p1[1] - p0[1]) * f1,
        p0[2] + (p1[2] - p0[2]) * f1
      );
      uArr.push(u0 + (u1 - u0) * f0, u0 + (u1 - u0) * f1);
      fadeArr.push(originFade, originFade);
      phaseArr.push(phase, phase);
      minProgArr.push(minProgress, minProgress);
      maxProgArr.push(maxProgress, maxProgress);
      tintArr.push(color.r, color.g, color.b, color.r, color.g, color.b);
    }
  }
}

/* ============================================================================
 * ACT 00 — EXTRUDED 3D PORCELAIN-AND-SILICON SLIDE SHARDS (13.976 × 8.735)
 * Desktop: 80×55×2 = 8,800 shards | Compact/Mobile: 52×35×2 = 3,640 shards
 * ========================================================================== */
function buildSlideRuptureMesh(sharedUniforms, isCompact = false) {
  const { width, height, pos } = SPATIAL_ANCHORS.slideSlab;
  const cols = isCompact ? 52 : 80;
  const rows = isCompact ? 35 : 55;
  const shardCount = cols * rows * 2;
  const rand = createSeededRandom(88001610);

  // Build jittered Voronoi-like lattice vertices across exact [-width/2..width/2, -height/2..height/2]
  const gridX = new Float32Array((cols + 1) * (rows + 1));
  const gridY = new Float32Array((cols + 1) * (rows + 1));
  const cellW = width / cols;
  const cellH = height / rows;

  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      const idx = r * (cols + 1) + c;
      const onEdgeX = c === 0 || c === cols;
      const onEdgeY = r === 0 || r === rows;
      const jx = onEdgeX ? 0 : (rand() - 0.5) * cellW * 0.76;
      const jy = onEdgeY ? 0 : (rand() - 0.5) * cellH * 0.76;
      gridX[idx] = -width * 0.5 + c * cellW + jx;
      gridY[idx] = -height * 0.5 + r * cellH + jy;
    }
  }

  // Unit extruded triangular prism template (24 non-indexed vertices = 8 crisp faces)
  // position.xy stores barycentric (w0, w1), w2 = 1 - w0 - w1; position.z stores +/-0.5
  const c0 = [1, 0];
  const c1 = [0, 1];
  const c2 = [0, 0];
  const basePos = [];
  const baseNorm = [];

  const pushTri = (a, az, b, bz, c, cz, nx, ny, nz) => {
    basePos.push(a[0], a[1], az, b[0], b[1], bz, c[0], c[1], cz);
    baseNorm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
  };

  // Front porcelain face (+Z) and back silicon wafer face (-Z)
  pushTri(c0, 0.5, c1, 0.5, c2, 0.5, 0, 0, 1);
  pushTri(c0, -0.5, c2, -0.5, c1, -0.5, 0, 0, -1);

  // 3 fractured bevel edges (normal.z = 0 signals side bevel in shader)
  const edges = [
    [c0, c1],
    [c1, c2],
    [c2, c0],
  ];
  for (const [ea, eb] of edges) {
    pushTri(ea, 0.5, ea, -0.5, eb, -0.5, 0, 0, 0);
    pushTri(ea, 0.5, eb, -0.5, eb, 0.5, 0, 0, 0);
  }

  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(basePos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(baseNorm, 3));
  geo.instanceCount = shardCount;

  const aCentroid = new Float32Array(shardCount * 2);
  const aCorner0 = new Float32Array(shardCount * 2);
  const aCorner1 = new Float32Array(shardCount * 2);
  const aCorner2 = new Float32Array(shardCount * 2);
  const aVelocity = new Float32Array(shardCount * 3);
  const aSpin = new Float32Array(shardCount * 4);
  const aSeed = new Float32Array(shardCount * 2);

  let ptr = 0;
  const emitShard = (x0, y0, x1, y1, x2, y2) => {
    // Ensure CCW winding in XY so front/back faces stay consistent
    const crossZ = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0);
    if (crossZ < 0) {
      const tx = x1;
      const ty = y1;
      x1 = x2;
      y1 = y2;
      x2 = tx;
      y2 = ty;
    }

    const cx = (x0 + x1 + x2) / 3;
    const cy = (y0 + y1 + y2) / 3;
    const i2 = ptr * 2;
    const i3 = ptr * 3;
    const i4 = ptr * 4;

    aCentroid[i2] = cx;
    aCentroid[i2 + 1] = cy;

    aCorner0[i2] = x0 - cx;
    aCorner0[i2 + 1] = y0 - cy;
    aCorner1[i2] = x1 - cx;
    aCorner1[i2 + 1] = y1 - cy;
    aCorner2[i2] = x2 - cx;
    aCorner2[i2 + 1] = y2 - cy;

    // Calibrated radial + deep axial corridor suspension so camera dives through 8,800 shards!
    const radLen = Math.hypot(cx, cy) + 0.55;
    const dirX = cx / radLen;
    const dirY = cy / radLen;
    const speed = 0.55 + rand() * 2.15;
    const zSpread = (rand() - 0.62) * 19.5; // -12.1m .. +7.4m along the fly-through corridor!

    aVelocity[i3] = dirX * speed + (rand() - 0.5) * 0.85;
    aVelocity[i3 + 1] = dirY * speed + (rand() - 0.48) * 0.85;
    aVelocity[i3 + 2] = zSpread;

    // Random 3D tumble axis + angular rate
    let ax = rand() * 2 - 1;
    let ay = rand() * 2 - 1;
    let az = rand() * 2 - 1;
    const al = Math.hypot(ax, ay, az) || 1;
    aSpin[i4] = ax / al;
    aSpin[i4 + 1] = ay / al;
    aSpin[i4 + 2] = az / al;
    aSpin[i4 + 3] = (rand() * 1.4 + 0.45) * (rand() < 0.5 ? -1 : 1);

    aSeed[i2] = rand();
    aSeed[i2 + 1] = rand();
    ptr++;
  };

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i00 = r * (cols + 1) + c;
      const i10 = i00 + 1;
      const i01 = i00 + (cols + 1);
      const i11 = i01 + 1;

      const x00 = gridX[i00], y00 = gridY[i00];
      const x10 = gridX[i10], y10 = gridY[i10];
      const x01 = gridX[i01], y01 = gridY[i01];
      const x11 = gridX[i11], y11 = gridY[i11];

      if (rand() < 0.5) {
        emitShard(x00, y00, x10, y10, x11, y11);
        emitShard(x00, y00, x11, y11, x01, y01);
      } else {
        emitShard(x00, y00, x10, y10, x01, y01);
        emitShard(x10, y10, x11, y11, x01, y01);
      }
    }
  }

  geo.setAttribute('aCentroid', new THREE.InstancedBufferAttribute(aCentroid, 2));
  geo.setAttribute('aCorner0', new THREE.InstancedBufferAttribute(aCorner0, 2));
  geo.setAttribute('aCorner1', new THREE.InstancedBufferAttribute(aCorner1, 2));
  geo.setAttribute('aCorner2', new THREE.InstancedBufferAttribute(aCorner2, 2));
  geo.setAttribute('aVelocity', new THREE.InstancedBufferAttribute(aVelocity, 3));
  geo.setAttribute('aSpin', new THREE.InstancedBufferAttribute(aSpin, 4));
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(aSeed, 2));

  const mat = createSlideShardMaterial(sharedUniforms);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.frustumCulled = false;
  mesh.visible = false; // Hidden while slideBreakAmount <= 0.001 so CSS3D Slide 1 holds [0,0,0] cleanly!

  return { mesh, material: mat, shardCount };
}

/* ============================================================================
 * PHYSICAL 3D TETHER HAIRLINES & MICRO-ANCHOR PINS (ALL 35 SYSTEM CONNECTORS)
 * ========================================================================== */
function buildTetherSystem(mats, sharedUniforms) {
  const group = new THREE.Group();
  group.name = 'tether-hairline-network';

  const verts = [];
  const uArr = [];
  const fadeArr = [];
  const phaseArr = [];
  const minProgArr = [];
  const maxProgArr = [];
  const tintArr = [];

  const targetPins = []; // { pos: [x,y,z], phase, minProgress, maxProgress, riseFromFloor }
  const originNodes = []; // { pos: [x,y,z], minProgress, maxProgress, riseFromFloor }

  const registerTether = (
    origin,
    target,
    accentHex = '#d8b98a',
    originFade = 0.0,
    phase = 0.0,
    opts = {}
  ) => {
    const col = new THREE.Color(accentHex);
    const minProgress = opts.minProgress || 0.0;
    const maxProgress = opts.maxProgress != null ? opts.maxProgress : 2.0;
    const riseFromFloor = Boolean(opts.riseFromFloor);

    let waypoints = opts.waypoints;
    if (!waypoints) {
      const dx = target[0] - origin[0];
      const dy = target[1] - origin[1];
      const dz = target[2] - origin[2];
      const elbow = [
        origin[0] + dx * 0.64,
        origin[1] + dy * 0.18,
        origin[2] + dz * 0.56,
      ];
      waypoints = [origin, elbow, target];
    }

    pushSegmentedPolyline(
      verts,
      uArr,
      fadeArr,
      phaseArr,
      minProgArr,
      maxProgArr,
      tintArr,
      waypoints,
      originFade,
      phase,
      minProgress,
      maxProgress,
      col
    );

    targetPins.push({ pos: target, phase, minProgress, maxProgress, riseFromFloor });

    if (originFade > 0.5) {
      const pA = waypoints[0];
      const pB = waypoints[1];
      originNodes.push({
        pos: [
          pA[0] + (pB[0] - pA[0]) * 0.52,
          pA[1] + (pB[1] - pA[1]) * 0.52,
          pA[2] + (pB[2] - pA[2]) * 0.52,
        ],
        minProgress,
        maxProgress,
        riseFromFloor,
      });
    } else {
      originNodes.push({ pos: waypoints[0], minProgress, maxProgress, riseFromFloor });
    }

    // Add micro-joint beads at interior inflection elbows
    for (let w = 1; w < waypoints.length - 1; w++) {
      originNodes.push({ pos: waypoints[w], minProgress, maxProgress, riseFromFloor });
    }
  };

  // 1. Act 01 Identity Core (fades in lockstep with heroNode over p=0.127..0.139 -> zero orphan stub at 0.142!)
  registerTether(
    SPATIAL_ANCHORS.identityCore.tetherOrigin,
    SPATIAL_ANCHORS.identityCore.tetherTarget,
    '#d8b98a',
    0.0,
    0.05,
    { maxProgress: 0.139 }
  );
  SPATIAL_ANCHORS.identityCore.milestones.forEach((m, idx) => {
    // Plinth gold caps stay anchored below the raised milestone labels (+0.55m in choreography.js)
    const topCapY = m.pos[1] - 1.08;
    const textBottomY = m.pos[1] - 0.78;
    registerTether(
      [m.pos[0], textBottomY, m.pos[2]],
      [m.plinthPos[0], topCapY, m.plinthPos[2]],
      '#d8b98a',
      0.35,
      0.15 * idx,
      { minProgress: 0.134, riseFromFloor: true }
    );
  });

  // 2. Act 02 Bare Metal main tether + 3 tierCallouts (1:1 synced to shifted Swiss right-aligned .sp-tier-rule tips!)
  registerTether(
    SPATIAL_ANCHORS.bareMetal.tetherOrigin,
    SPATIAL_ANCHORS.bareMetal.tetherTarget,
    '#7ca8d6',
    0.0,
    0.22
  );
  const tierRuleYOff = [0.16, 0.16, -0.10];
  SPATIAL_ANCHORS.bareMetal.tierCallouts.forEach((tc, idx) => {
    const ruleTip = [
      tc.pos[0] - 1.24 + 1.29,
      tc.pos[1] + (tierRuleYOff[idx] || 0),
      tc.pos[2] - 0.37,
    ];
    registerTether(ruleTip, tc.pin, idx === 1 ? '#d8b98a' : '#7ca8d6', 0.0, 0.31 + idx * 0.19);
  });

  // 3. Act 03 CME Waveguide tether
  registerTether(
    SPATIAL_ANCHORS.cmeWaveguide.tetherOrigin,
    SPATIAL_ANCHORS.cmeWaveguide.tetherTarget,
    '#d8b98a',
    0.0,
    0.44
  );

  // 4. Act 04 All 7 Projects
  SPATIAL_ANCHORS.projects.forEach((proj, idx) => {
    registerTether(proj.tetherOrigin, proj.tetherTarget, proj.accent || '#d8b98a', 0.0, idx * 0.14);
  });

  // 5. Act 05 All 12 Research Helix Publications
  for (let i = 0; i < 12; i++) {
    const hp = getHelixPaperTransform(i);
    registerTether(hp.tetherOrigin, hp.tetherTarget, i % 2 === 0 ? '#d8b98a' : '#9bb8e8', 0.0, i * 0.09);
  }

  // 6. Act 06 All 4 Playable Orrery Portals — non-crossing perimeter bus routing!
  SPATIAL_ANCHORS.playableOrrery.portals.forEach((portal, idx) => {
    const p = portal.pos;
    const pin = portal.pin;
    if (idx === 0) {
      // Top-left ('seven-editions'): route cleanly OVER enlarged right-column 'daily-tech' at y = 13.45
      registerTether(p, pin, '#d8b98a', 0.35, 0.12, {
        waypoints: [
          [p[0] + 0.45, p[1] + 0.76, p[2] - 0.15],
          [p[0] + 0.85, 13.45, p[2] - 0.65],
          [0.35, 13.45, -495.8],
          pin,
        ],
      });
    } else if (idx === 2) {
      // Bottom-left ('devils-plan'): route cleanly UNDER enlarged right-column 'the-genius' at y = 7.95
      registerTether(p, pin, '#7ca8d6', 0.35, 0.54, {
        waypoints: [
          [p[0] + 0.45, p[1] - 0.76, p[2] - 0.15],
          [p[0] + 0.85, 7.95, p[2] - 0.65],
          [0.35, 7.95, -495.8],
          pin,
        ],
      });
    } else {
      // Right-column ('daily-tech' & 'the-genius'): emerge from right edge of 0.0132-scaled desktop plaque
      const rightEdge = [p[0] + 1.15, p[1], p[2] - 0.25];
      const elbow = [
        rightEdge[0] + (pin[0] - rightEdge[0]) * 0.58,
        rightEdge[1] + (pin[1] - rightEdge[1]) * 0.22,
        rightEdge[2] + (pin[2] - rightEdge[2]) * 0.55,
      ];
      registerTether(rightEdge, pin, idx === 1 ? '#d8b98a' : '#7ca8d6', 0.2, 0.12 + idx * 0.21, {
        waypoints: [rightEdge, elbow, pin],
      });
    }
  });

  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  lineGeo.setAttribute('aArcU', new THREE.Float32BufferAttribute(uArr, 1));
  lineGeo.setAttribute('aOriginFade', new THREE.Float32BufferAttribute(fadeArr, 1));
  lineGeo.setAttribute('aPhase', new THREE.Float32BufferAttribute(phaseArr, 1));
  lineGeo.setAttribute('aMinProgress', new THREE.Float32BufferAttribute(minProgArr, 1));
  lineGeo.setAttribute('aMaxProgress', new THREE.Float32BufferAttribute(maxProgArr, 1));
  lineGeo.setAttribute('aTint', new THREE.Float32BufferAttribute(tintArr, 3));

  const lineMat = createTetherHairlineMaterial(sharedUniforms);
  const lineMesh = new THREE.LineSegments(lineGeo, lineMat);
  lineMesh.frustumCulled = false;
  group.add(lineMesh);

  // Glowing 0.045m champagne-gold diamond contact pins at every tetherTarget!
  const pinGeo = new THREE.OctahedronGeometry(0.045, 0);
  const haloGeo = new THREE.OctahedronGeometry(0.078, 0);
  const pinInst = new THREE.InstancedMesh(pinGeo, mats.contactPinGold, targetPins.length);
  const haloInst = new THREE.InstancedMesh(haloGeo, mats.contactPinHalo, targetPins.length);
  pinInst.frustumCulled = false;
  haloInst.frustumCulled = false;

  const dummyM = new THREE.Matrix4();
  targetPins.forEach((tp, i) => {
    dummyM.makeTranslation(tp.pos[0], tp.pos[1], tp.pos[2]);
    pinInst.setMatrixAt(i, dummyM);
    haloInst.setMatrixAt(i, dummyM);
  });
  pinInst.instanceMatrix.needsUpdate = true;
  haloInst.instanceMatrix.needsUpdate = true;
  group.add(pinInst, haloInst);

  // Delicate micro-anchor spheres at tetherOrigin & chamfer elbows
  const nodeGeo = new THREE.SphereGeometry(0.021, 10, 8);
  const nodeInst = new THREE.InstancedMesh(nodeGeo, mats.originNodeIvory, originNodes.length);
  nodeInst.frustumCulled = false;
  originNodes.forEach((nd, i) => {
    dummyM.makeTranslation(nd.pos[0], nd.pos[1], nd.pos[2]);
    nodeInst.setMatrixAt(i, dummyM);
  });
  nodeInst.instanceMatrix.needsUpdate = true;
  group.add(nodeInst);

  return { group, lineMesh, pinInst, haloInst, nodeInst, targetPins, originNodes };
}

/* ============================================================================
 * ACT 01 — FERRO-TITANIUM & IRIDESCENT SILICON CORE + 3 MILESTONE PLINTHS
 * ========================================================================== */
function buildAct01Identity(mats, sharedUniforms, isCompact = false) {
  const root = new THREE.Group();
  root.name = 'act01-identity-core';

  const coreGroup = new THREE.Group();
  const sp = SPATIAL_ANCHORS.identityCore.sculpturePos;
  coreGroup.position.set(sp[0], sp[1], sp[2]);

  // Liquid ferro-titanium & iridescent silicon sphere (mirror-smooth 12.5k..16.8k tris vs 48k -> 3.5x faster!)
  const sphereGeo = new THREE.IcosahedronGeometry(1.44, isCompact ? 24 : 28);
  sphereGeo.computeBoundingSphere();
  const sphereMat = createFerroTitaniumMaterial(sharedUniforms);
  const sphereMesh = new THREE.Mesh(sphereGeo, sphereMat);
  coreGroup.add(sphereMesh);

  // Outer machined 24k champagne vernier ring (R = 1.94m -> catches Broncolor studio rim!)
  const outerRingGroup = new THREE.Group();
  outerRingGroup.rotation.y = Math.atan2(0.4, 1.85);
  const outerRingGeo = new THREE.TorusGeometry(1.94, 0.036, 20, 128);
  const outerRingMesh = new THREE.Mesh(outerRingGeo, mats.champagneGold);
  outerRingGroup.add(outerRingMesh);
  outerRingGroup.add(new THREE.Mesh(new THREE.TorusGeometry(1.88, 0.012, 12, 128), mats.beadAluminum));
  outerRingGroup.add(createVernierTickRing(1.94, 72, 0.042, 0.054, mats.edgeChampagne, 'xy'));
  coreGroup.add(outerRingGroup);

  // Inner counter-precessing brushed-titanium & silicon-cobalt gimbal ring
  const innerRingGroup = new THREE.Group();
  const innerRingGeo = new THREE.TorusGeometry(1.68, 0.044, 20, 112);
  const innerRingMesh = new THREE.Mesh(innerRingGeo, mats.slateTitanium);
  innerRingGroup.add(innerRingMesh);
  innerRingGroup.add(createVernierTickRing(1.68, 48, 0.032, 0.042, mats.edgeCobalt, 'xy'));

  // 4 sculpted 24k gold counterweight jewel lugs on inner ring
  const lugGeo = new THREE.BoxGeometry(0.14, 0.075, 0.095);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const lug = new THREE.Mesh(lugGeo, mats.champagneGold);
    lug.position.set(Math.cos(a) * 1.68, Math.sin(a) * 1.68, 0);
    lug.rotation.z = a;
    innerRingGroup.add(lug);
  }
  coreGroup.add(innerRingGroup);

  // Smoked-sapphire equatorial optical collar with twin 24k champagne rims
  const collarGroup = new THREE.Group();
  const collarGeo = new THREE.CylinderGeometry(1.58, 1.58, 0.22, 72, 1, true);
  const collarMesh = new THREE.Mesh(collarGeo, mats.smokedSapphire);
  collarGroup.add(collarMesh);
  const collarRimGeo = new THREE.TorusGeometry(1.58, 0.018, 12, 96);
  const rimTop = new THREE.Mesh(collarRimGeo, mats.champagneGold);
  rimTop.rotation.x = Math.PI * 0.5;
  rimTop.position.y = 0.11;
  const rimBot = rimTop.clone();
  rimBot.position.y = -0.11;
  collarGroup.add(rimTop, rimBot);
  collarGroup.rotation.x = 0.34;
  collarGroup.rotation.z = -0.22;
  coreGroup.add(collarGroup);

  root.add(coreGroup);

  // 3 Physical Smoked-Sapphire & Brushed-Titanium Stepped Trajectory Plinths (google, ucla, sjtu)
  // Anchored with localY = 0 at floorY so plinthGroup rises organically out of floorY over 0.134 -> 0.150!
  const floorY = SPATIAL_ANCHORS.floorY;
  const plinthGroup = new THREE.Group();
  plinthGroup.position.set(0, floorY, 0);
  plinthGroup.visible = false;
  const curvePoints = [];

  SPATIAL_ANCHORS.identityCore.milestones.forEach((m, idx) => {
    const topY = m.pos[1] - 1.08;
    const h = Math.max(0.8, topY - floorY);
    const localCenterY = h * 0.5;

    const col = new THREE.Group();
    col.position.set(m.plinthPos[0], 0, m.plinthPos[2]);
    col.rotation.y = m.rot[1];

    // Inner satin-anodized titanium structural monolith
    const coreColGeo = new THREE.BoxGeometry(0.76, h - 0.08, 0.48);
    const coreCol = new THREE.Mesh(coreColGeo, mats.plinthMetal);
    coreCol.position.y = localCenterY;
    col.add(coreCol);

    // Subtle vertical recessed brushed-gold & cobalt light flutes inside the smoked-sapphire sleeve
    const fluteGeo = new THREE.BoxGeometry(0.036, h - 0.22, 0.50);
    const fluteL = new THREE.Mesh(fluteGeo, idx === 0 ? mats.luminousGoldStrip : mats.champagneGold);
    fluteL.position.set(-0.24, localCenterY, 0.01);
    const fluteR = new THREE.Mesh(fluteGeo, idx === 0 ? mats.champagneGold : mats.luminousCobaltStrip);
    fluteR.position.set(0.24, localCenterY, 0.01);
    col.add(fluteL, fluteR);

    // Outer chamfered deep obsidian-sapphire architectural glass sleeve (rich contrast with gold crown!)
    const glassGeo = new THREE.BoxGeometry(0.98, h, 0.66);
    const glassSleeve = new THREE.Mesh(glassGeo, mats.plinthGlass);
    glassSleeve.position.y = localCenterY;
    col.add(glassSleeve);
    addBevelEdges(glassSleeve, glassGeo, mats.edgeChampagne);

    // Sculpted 2-tier 24k champagne-gold & bead-aluminum top datum crown
    const subCap = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.055, 0.70), mats.slateTitanium);
    subCap.position.y = h - 0.03;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.065, 0.74), mats.champagneGold);
    cap.position.y = h + 0.02;
    col.add(subCap, cap);

    // Stepped grounded titanium architectural pedestal footpad on horizon floor
    const basePad = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.075, 0.88), mats.slateTitanium);
    basePad.position.y = 0.038;
    const baseTrim = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.035, 0.78), mats.brushedBrass);
    baseTrim.position.y = 0.09;
    col.add(basePad, baseTrim);

    plinthGroup.add(col);
    curvePoints.push(new THREE.Vector3(m.plinthPos[0], h + 0.04, m.plinthPos[2]));
  });

  // Sweeping gleaming 24k champagne trajectory ribbon linking SJTU -> UCLA -> Google -> Identity Core
  curvePoints.reverse();
  curvePoints.push(new THREE.Vector3(sp[0] - 1.4, sp[1] - 0.9 - floorY, sp[2] + 0.3));
  const trajCurve = new THREE.CatmullRomCurve3(curvePoints);
  const trajGeo = new THREE.TubeGeometry(trajCurve, 96, 0.022, 10, false);
  const trajMesh = new THREE.Mesh(trajGeo, mats.champagneGold);
  plinthGroup.add(trajMesh);

  root.add(plinthGroup);

  return {
    root,
    plinthGroup,
    innerRingGroup,
    collarGroup,
    outerRingGroup,
  };
}

/* ============================================================================
 * ACT 02 — 3-TIER ANODIZED TITANIUM BARE-METAL SERVER BLADE ARRAY
 * ========================================================================== */
function buildAct02BareMetal(mats, sharedUniforms) {
  const root = new THREE.Group();
  root.name = 'act02-bare-metal-array';
  const sp = SPATIAL_ANCHORS.bareMetal.sculpturePos; // [-3.1, 0.2, -96.0]
  root.position.set(sp[0], sp[1], sp[2]);

  // World Y of tierCallouts: [-1.35, 0.35, 2.05] -> localY: [-1.55, +0.15, +1.85]
  const tierY = [-1.55, 0.15, 1.85];

  // 4 corner CNC-machined structural alignment columns + 12 brass joint collars (instanced: 16 -> 2 draws!)
  const postGeo = new THREE.CylinderGeometry(0.052, 0.052, 3.95, 18);
  const postCollarGeo = new THREE.CylinderGeometry(0.082, 0.082, 0.09, 18);
  const postOffsets = [
    [-1.44, -1.02],
    [1.44, -1.02],
    [-1.44, 1.02],
    [1.44, 1.02],
  ];
  const m4 = new THREE.Matrix4();
  const postInst = new THREE.InstancedMesh(postGeo, mats.slateTitanium, 4);
  const postCollarInst = new THREE.InstancedMesh(postCollarGeo, mats.champagneGold, 12);
  let collarIdx = 0;
  for (let p = 0; p < postOffsets.length; p++) {
    const [px, pz] = postOffsets[p];
    m4.makeTranslation(px, 0.15, pz);
    postInst.setMatrixAt(p, m4);
    for (let t = 0; t < tierY.length; t++) {
      m4.makeTranslation(px, tierY[t], pz);
      postCollarInst.setMatrixAt(collarIdx++, m4);
    }
  }
  postInst.instanceMatrix.needsUpdate = true;
  postCollarInst.instanceMatrix.needsUpdate = true;
  postInst.frustumCulled = false;
  postCollarInst.frustumCulled = false;
  root.add(postInst, postCollarInst);

  // --- TIER 01: HOST & DEDICATED SILICON SLED (localY = -1.55) ---
  const tier1 = new THREE.Group();
  tier1.position.y = tierY[0];

  const sledGeo = new THREE.BoxGeometry(3.22, 0.24, 2.34);
  const sled = new THREE.Mesh(sledGeo, mats.darkTitanium);
  tier1.add(sled);
  const sledFrontTrim = new THREE.Mesh(new THREE.BoxGeometry(3.26, 0.05, 0.06), mats.beadAluminum);
  sledFrontTrim.position.set(0, 0.04, 1.16);
  const sledGlowRail = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.018, 0.04), mats.champagneGold);
  sledGlowRail.position.set(0, -0.04, 1.17);
  tier1.add(sledFrontTrim, sledGlowRail);
  addBevelEdges(sled, sledGeo, mats.edgeChampagne);

  // Left callout docking rail reaching [-4.1, -1.35, -94.5] -> local [-1.0, 0, +1.5]
  const rail1Geo = new THREE.BoxGeometry(0.62, 0.065, 1.02);
  const rail1 = new THREE.Mesh(rail1Geo, mats.beadAluminum);
  rail1.position.set(-1.12, 0.02, 1.08);
  tier1.add(rail1);

  // Dual exposed iridescent silicon processor dies + sculpted 24k gold IHS retention frames
  const socketGeo = new THREE.BoxGeometry(0.90, 0.09, 0.90);
  const dieGeo = new THREE.BoxGeometry(0.62, 0.12, 0.62);
  for (const sx of [-0.66, 0.66]) {
    const socket = new THREE.Mesh(socketGeo, mats.champagneGold);
    socket.position.set(sx, 0.15, -0.10);
    const die = new THREE.Mesh(dieGeo, mats.siliconWafer);
    die.position.set(sx, 0.18, -0.10);
    tier1.add(socket, die);
    addBevelEdges(die, dieGeo, mats.edgeCobalt);
  }

  // 40 precision-skived aluminum heatsink fins (catching bright Broncolor studio key!)
  const finGeo = new THREE.BoxGeometry(0.022, 0.34, 0.78);
  const finInst = new THREE.InstancedMesh(finGeo, mats.beadAluminum, 40);
  for (let i = 0; i < 40; i++) {
    const bank = i < 20 ? -0.66 : 0.66;
    const localIdx = i % 20;
    const fx = bank - 0.38 + (localIdx / 19) * 0.76;
    m4.makeTranslation(fx, 0.30, -0.76);
    finInst.setMatrixAt(i, m4);
  }
  finInst.instanceMatrix.needsUpdate = true;
  tier1.add(finInst);

  // Etched 24k gold & copper PCIe / NVMe differential trace busbars (instanced: 14 -> 2 draws!)
  const laneGeo = new THREE.BoxGeometry(0.034, 0.028, 0.86);
  const laneGoldInst = new THREE.InstancedMesh(laneGeo, mats.champagneGold, 5);
  const laneCopperInst = new THREE.InstancedMesh(laneGeo, mats.copperGold, 9);
  let gIdx = 0;
  let cIdx = 0;
  for (let i = 0; i < 14; i++) {
    m4.makeTranslation(-1.10 + i * 0.17, 0.135, 0.66);
    if (i % 3 === 0) laneGoldInst.setMatrixAt(gIdx++, m4);
    else laneCopperInst.setMatrixAt(cIdx++, m4);
  }
  laneGoldInst.instanceMatrix.needsUpdate = true;
  laneCopperInst.instanceMatrix.needsUpdate = true;
  laneGoldInst.frustumCulled = false;
  laneCopperInst.frustumCulled = false;
  tier1.add(laneGoldInst, laneCopperInst);
  root.add(tier1);

  // --- TIER 02: FLEET LIFECYCLE ORCHESTRATION MATRIX (localY = +0.15) ---
  const tier2 = new THREE.Group();
  tier2.position.y = tierY[1];

  const frame2Geo = new THREE.BoxGeometry(3.26, 0.13, 2.26);
  const frame2 = new THREE.Mesh(frame2Geo, mats.slateTitanium);
  tier2.add(frame2);
  addBevelEdges(frame2, frame2Geo, mats.edgeCobalt);

  // Right main tether docking bracket reaching [-1.4, 0.9, -95.4] -> local [+1.7, +0.7, +0.6]
  const rightWingGeo = new THREE.BoxGeometry(0.68, 0.075, 0.90);
  const rightWing = new THREE.Mesh(rightWingGeo, mats.champagneGold);
  rightWing.position.set(1.52, 0.55, 0.56);
  const rightStanchionGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.58, 14);
  const rightStanchion = new THREE.Mesh(rightStanchionGeo, mats.beadAluminum);
  rightStanchion.position.set(1.36, 0.28, 0.56);
  tier2.add(rightWing, rightStanchion);

  // 8 substantial hot-swap CNC anodized-titanium compute blades (instanced: 40 -> 6 draws!)
  const bladeBodyGeo = new THREE.BoxGeometry(0.28, 0.54, 1.84);
  const bladeFaceGeo = new THREE.BoxGeometry(0.24, 0.48, 0.045);
  const bladeWindowGeo = new THREE.BoxGeometry(0.30, 0.17, 1.32);
  const bladeSlitGeo = new THREE.BoxGeometry(0.16, 0.022, 0.05);
  const bladeLatchGeo = new THREE.BoxGeometry(0.22, 0.07, 0.10);

  const bladeBodyInst = new THREE.InstancedMesh(bladeBodyGeo, mats.darkTitanium, 8);
  const bladeFaceInst = new THREE.InstancedMesh(bladeFaceGeo, mats.slateTitanium, 8);
  const bladeWindowInst = new THREE.InstancedMesh(bladeWindowGeo, mats.smokedSapphire, 8);
  const bladeLatchInst = new THREE.InstancedMesh(bladeLatchGeo, mats.champagneGold, 8);
  const bladeGoldSlitInst = new THREE.InstancedMesh(bladeSlitGeo, mats.luminousGoldStrip, 3);
  const bladeCobaltSlitInst = new THREE.InstancedMesh(bladeSlitGeo, mats.luminousCobaltStrip, 5);

  bladeBodyInst.frustumCulled = false;
  bladeFaceInst.frustumCulled = false;
  bladeWindowInst.frustumCulled = false;
  bladeLatchInst.frustumCulled = false;
  bladeGoldSlitInst.frustumCulled = false;
  bladeCobaltSlitInst.frustumCulled = false;

  const bladeXs = new Float32Array(8);
  let gsIdx = 0;
  let csIdx = 0;
  for (let i = 0; i < 8; i++) {
    const bx = -1.26 + i * 0.36;
    bladeXs[i] = bx;
    m4.makeTranslation(bx, 0.34, 0);
    bladeBodyInst.setMatrixAt(i, m4);
    m4.makeTranslation(bx, 0.34, 0.92);
    bladeFaceInst.setMatrixAt(i, m4);
    m4.makeTranslation(bx, 0.39, 0);
    bladeWindowInst.setMatrixAt(i, m4);
    m4.makeTranslation(bx, 0.17, 0.95);
    bladeLatchInst.setMatrixAt(i, m4);
    m4.makeTranslation(bx, 0.50, 0.94);
    if (i % 3 === 0) bladeGoldSlitInst.setMatrixAt(gsIdx++, m4);
    else bladeCobaltSlitInst.setMatrixAt(csIdx++, m4);
  }
  bladeBodyInst.instanceMatrix.needsUpdate = true;
  bladeFaceInst.instanceMatrix.needsUpdate = true;
  bladeWindowInst.instanceMatrix.needsUpdate = true;
  bladeLatchInst.instanceMatrix.needsUpdate = true;
  bladeGoldSlitInst.instanceMatrix.needsUpdate = true;
  bladeCobaltSlitInst.instanceMatrix.needsUpdate = true;

  tier2.add(
    bladeBodyInst,
    bladeFaceInst,
    bladeWindowInst,
    bladeLatchInst,
    bladeGoldSlitInst,
    bladeCobaltSlitInst
  );
  root.add(tier2);

  // --- TIER 03: END-TO-END DETERMINISTIC FABRIC CANOPY (localY = +1.85) ---
  const tier3 = new THREE.Group();
  tier3.position.y = tierY[2];

  const canopyGlassGeo = new THREE.BoxGeometry(3.30, 0.15, 2.30);
  const canopyGlass = new THREE.Mesh(canopyGlassGeo, mats.smokedSapphire);
  tier3.add(canopyGlass);
  const canopyBezel = new THREE.Mesh(new THREE.BoxGeometry(3.34, 0.045, 0.05), mats.champagneGold);
  canopyBezel.position.set(0, 0, 1.15);
  tier3.add(canopyBezel);
  addBevelEdges(canopyGlass, canopyGlassGeo, mats.edgeChampagne);

  const crossbarGeo = new THREE.TorusGeometry(0.98, 0.046, 16, 72);
  const crossbar = new THREE.Mesh(crossbarGeo, mats.brushedBrass);
  crossbar.rotation.x = Math.PI * 0.5;
  crossbar.position.y = 0.14;
  tier3.add(crossbar);

  const crownHubGeo = new THREE.OctahedronGeometry(0.30, 0);
  const crownHub = new THREE.Mesh(crownHubGeo, mats.siliconWafer);
  crownHub.position.y = 0.24;
  addBevelEdges(crownHub, crownHubGeo, mats.edgeChampagne);
  tier3.add(crownHub);
  root.add(tier3);

  // 16 Calm Vertical Optical Risers + physical glowing golden pulse beads climbing Tiers 01..03
  const riserTubeGeo = new THREE.CylinderGeometry(0.019, 0.019, 3.4, 10);
  const riserInst = new THREE.InstancedMesh(riserTubeGeo, mats.clearCrystal, 16);
  const riserPacketGeo = new THREE.SphereGeometry(0.036, 10, 8);
  const riserPacketInst = new THREE.InstancedMesh(riserPacketGeo, mats.luminousGoldStrip, 16);
  riserPacketInst.frustumCulled = false;
  const riserCoords = [];
  const riserVerts = [];
  const riserU = [];
  const riserPhase = [];
  const riserCol = [];
  const cGold = new THREE.Color(0xe6c894);
  const cCob = new THREE.Color(0x7ca8d6);

  for (let i = 0; i < 16; i++) {
    const col = i % 4;
    const row = Math.floor(i / 4);
    const rx = -1.08 + col * 0.72;
    const rz = -0.72 + row * 0.48;
    riserCoords.push([rx, rz]);
    m4.makeTranslation(rx, 0.15, rz);
    riserInst.setMatrixAt(i, m4);

    // Subdivided vertical optical pulse filament (downstream half u in 0.52..1.0 so it stays laminar!)
    const steps = 16;
    const tint = (col + row) % 2 === 0 ? cGold : cCob;
    for (let s = 0; s < steps; s++) {
      const f0 = s / steps;
      const f1 = (s + 1) / steps;
      const y0 = tierY[0] + 0.1 + f0 * 3.35;
      const y1 = tierY[0] + 0.1 + f1 * 3.35;
      riserVerts.push(rx, y0, rz, rx, y1, rz);
      riserU.push(0.55 + f0 * 0.43, 0.55 + f1 * 0.43);
      riserPhase.push(i * 0.17, i * 0.17);
      riserCol.push(tint.r, tint.g, tint.b, tint.r, tint.g, tint.b);
    }
  }
  riserInst.instanceMatrix.needsUpdate = true;
  root.add(riserInst, riserPacketInst);

  const riserPulseGeo = new THREE.BufferGeometry();
  riserPulseGeo.setAttribute('position', new THREE.Float32BufferAttribute(riserVerts, 3));
  riserPulseGeo.setAttribute('aParamU', new THREE.Float32BufferAttribute(riserU, 1));
  riserPulseGeo.setAttribute('aLanePhase', new THREE.Float32BufferAttribute(riserPhase, 1));
  riserPulseGeo.setAttribute('aColor', new THREE.Float32BufferAttribute(riserCol, 3));
  root.add(new THREE.LineSegments(riserPulseGeo, mats.opticalWaveguide));

  return {
    root,
    bladeXs,
    bladeBodyInst,
    bladeFaceInst,
    bladeWindowInst,
    bladeLatchInst,
    bladeGoldSlitInst,
    bladeCobaltSlitInst,
    crownHub,
    crossbar,
    riserPacketInst,
    riserCoords,
    tierY,
  };
}

/* ============================================================================
 * ACT 03 — GOOGLE CLOUD × CME DETERMINISTIC OPTICAL WAVEGUIDE
 * ========================================================================== */
function buildAct03Waveguide(mats, sharedUniforms) {
  const root = new THREE.Group();
  root.name = 'act03-cme-waveguide';
  const sp = SPATIAL_ANCHORS.cmeWaveguide.sculpturePos; // [3.0, 0.85, -137.0]
  root.position.set(sp[0], sp[1], sp[2]);
  root.rotation.y = -0.22; // Angled gracefully toward camera at [-3.5, 1.9, -118]

  // Central Precision Gate: Monumental Smoked-Sapphire Collimator Prism + Machined-Brass Aperture
  const gateGroup = new THREE.Group();
  const prismGeo = new THREE.BoxGeometry(0.46, 2.22, 1.98);
  const prism = new THREE.Mesh(prismGeo, mats.smokedSapphire);
  gateGroup.add(prism);
  const prismCoreSlit = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.88, 1.68), mats.luminousGoldStrip);
  gateGroup.add(prismCoreSlit);
  addBevelEdges(prism, prismGeo, mats.edgeChampagne);

  const gateFrameGeo = new THREE.TorusGeometry(1.42, 0.068, 22, 72);
  const gateFrame = new THREE.Mesh(gateFrameGeo, mats.brushedBrass);
  gateFrame.rotation.y = Math.PI * 0.5;
  gateGroup.add(gateFrame);

  const gateSleeve = new THREE.Mesh(new THREE.TorusGeometry(1.30, 0.028, 16, 72), mats.slateTitanium);
  gateSleeve.rotation.y = Math.PI * 0.5;
  gateGroup.add(gateSleeve);

  const balanceWheel = new THREE.Group();
  balanceWheel.rotation.y = Math.PI * 0.5;
  const wheelRing = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.034, 16, 64), mats.champagneGold);
  balanceWheel.add(wheelRing);
  balanceWheel.add(createVernierTickRing(1.12, 60, 0.04, 0.055, mats.edgeChampagne, 'xy'));
  gateGroup.add(balanceWheel);
  root.add(gateGroup);

  // Input Funnel Collar at localX = -1.62 (docks with tetherTarget [1.5, 0.95, -136.5]!)
  const inputRing = new THREE.Mesh(new THREE.TorusGeometry(1.06, 0.048, 18, 64), mats.slateTitanium);
  inputRing.rotation.y = Math.PI * 0.5;
  inputRing.position.set(-1.64, 0.06, 0.10);
  const inputTrim = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.018, 12, 64), mats.luminousCobaltStrip);
  inputTrim.rotation.y = Math.PI * 0.5;
  inputTrim.position.set(-1.64, 0.06, 0.10);
  root.add(inputRing, inputTrim);

  // Output Laminar Collimator Collar at localX = +1.96
  const outRing = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.052, 18, 64), mats.champagneGold);
  outRing.rotation.y = Math.PI * 0.5;
  outRing.position.set(1.96, 0.0, 0.0);
  const outTrim = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.018, 12, 64), mats.beadAluminum);
  outTrim.rotation.y = Math.PI * 0.5;
  outTrim.position.set(1.96, 0.0, 0.0);
  root.add(outRing, outTrim);

  // 4 Solid CNC Brushed-Aluminum Guide Rails + champagne flange collars spanning [-2.1 .. +2.25]
  const railGeo = new THREE.CylinderGeometry(0.034, 0.034, 4.45, 14);
  railGeo.rotateZ(Math.PI * 0.5);
  const railClampGeo = new THREE.CylinderGeometry(0.058, 0.058, 0.14, 14);
  railClampGeo.rotateZ(Math.PI * 0.5);
  const railCoords = [
    [0.78, 0.64],
    [-0.78, 0.64],
    [0.78, -0.64],
    [-0.78, -0.64],
  ];
  for (const [ry, rz] of railCoords) {
    const rMesh = new THREE.Mesh(railGeo, mats.beadAluminum);
    rMesh.position.set(0.08, ry, rz);
    const clampIn = new THREE.Mesh(railClampGeo, mats.champagneGold);
    clampIn.position.set(-1.64, ry, rz);
    const clampOut = new THREE.Mesh(railClampGeo, mats.champagneGold);
    clampOut.position.set(1.96, ry, rz);
    root.add(rMesh, clampIn, clampOut);
  }

  // 9 Optical Waveguide Channels + 27 physical animated U4 golden photon beads!
  const verts = [];
  const uArr = [];
  const phaseArr = [];
  const colArr = [];
  const gold = new THREE.Color(0xe6c894);
  const ivory = new THREE.Color(0xf7f2e8);

  for (let lane = 0; lane < 9; lane++) {
    const ly = ((lane % 3) - 1) * 0.42;
    const lz = (Math.floor(lane / 3) - 1) * 0.38;
    const segments = 84;
    const c = lane === 4 ? ivory : gold;
    for (let s = 0; s < segments; s++) {
      const u0 = s / segments;
      const u1 = (s + 1) / segments;
      const x0 = -2.35 + u0 * 4.85;
      const x1 = -2.35 + u1 * 4.85;
      const spread0 = 1.0 + 0.46 * (1.0 - smoothstep(0.0, 0.5, u0));
      const spread1 = 1.0 + 0.46 * (1.0 - smoothstep(0.0, 0.5, u1));
      verts.push(x0, ly * spread0, lz * spread0, x1, ly * spread1, lz * spread1);
      uArr.push(u0, u1);
      phaseArr.push(lane * 0.27, lane * 0.27);
      colArr.push(c.r, c.g, c.b, c.r, c.g, c.b);
    }
  }

  const waveGeo = new THREE.BufferGeometry();
  waveGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  waveGeo.setAttribute('aParamU', new THREE.Float32BufferAttribute(uArr, 1));
  waveGeo.setAttribute('aLanePhase', new THREE.Float32BufferAttribute(phaseArr, 1));
  waveGeo.setAttribute('aColor', new THREE.Float32BufferAttribute(colArr, 3));

  const waveLines = new THREE.LineSegments(waveGeo, mats.opticalWaveguide);
  root.add(waveLines);

  // 27 physical glowing golden photon capsules streaming through the collimator gate
  const photonGeo = new THREE.CapsuleGeometry(0.028, 0.14, 6, 10);
  photonGeo.rotateZ(Math.PI * 0.5);
  const photonInst = new THREE.InstancedMesh(photonGeo, mats.luminousGoldStrip, 27);
  photonInst.frustumCulled = false;
  root.add(photonInst);

  return { root, balanceWheel, photonInst };
}

/* ============================================================================
 * ACT 04 — SEVEN OPEN KINETIC MUSEUM SCULPTURES (SPATIAL_ANCHORS.projects)
 * ========================================================================== */
function buildProject01SeedWafer(proj, mats, sharedUniforms) {
  const g = new THREE.Group();
  g.position.set(proj.sculpturePos[0], proj.sculpturePos[1], proj.sculpturePos[2]);

  const tiltGroup = new THREE.Group();
  // Angled directly into front-left Broncolor key softbox so 24k gold pads & silicon wafer gleam!
  tiltGroup.rotation.set(0.18, 0.36, -0.05);

  // Monumental Precision-Milled ISO-7816 Notched 3D SIM Silicon Wafer (3.00m × 2.00m × 0.14m)
  const w = 1.50;
  const h = 1.00;
  const notch = 0.42;
  const simShape = new THREE.Shape();
  simShape.moveTo(-w, -h);
  simShape.lineTo(w - notch, -h);
  simShape.lineTo(w, -h + notch);
  simShape.lineTo(w, h);
  simShape.lineTo(-w, h);
  simShape.closePath();

  const waferGeo = new THREE.ExtrudeGeometry(simShape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.032,
    bevelSize: 0.032,
    bevelSegments: 4,
  });
  waferGeo.center();
  const fabWaferMat = createFabSiliconWaferMaterial(sharedUniforms);
  const waferMesh = new THREE.Mesh(waferGeo, fabWaferMat);
  tiltGroup.add(waferMesh);

  // Sculpted machined-titanium recessed bezel frame cradling the wafer
  const backPlateGeo = new THREE.ExtrudeGeometry(simShape, {
    depth: 0.05,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.045,
    bevelSegments: 2,
  });
  backPlateGeo.center();
  const backPlate = new THREE.Mesh(backPlateGeo, mats.slateTitanium);
  backPlate.position.z = -0.085;
  tiltGroup.add(backPlate);

  // 8 Sculpted Beveled 24k Champagne-Gold Contact Pads (C1..C8) catching direct specular sheen!
  const padShape = new THREE.Shape();
  const pw = 0.22;
  const ph = 0.145;
  const pr = 0.025;
  padShape.moveTo(-pw + pr, -ph);
  padShape.lineTo(pw - pr, -ph);
  padShape.quadraticCurveTo(pw, -ph, pw, -ph + pr);
  padShape.lineTo(pw, ph - pr);
  padShape.quadraticCurveTo(pw, ph, pw - pr, ph);
  padShape.lineTo(-pw + pr, ph);
  padShape.quadraticCurveTo(-pw, ph, -pw, ph - pr);
  padShape.lineTo(-pw, -ph + pr);
  padShape.quadraticCurveTo(-pw, -ph, -pw + pr, -ph);

  const padGeo = new THREE.ExtrudeGeometry(padShape, {
    depth: 0.042,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.014,
    bevelSegments: 3,
  });
  padGeo.center();

  const padCoords = [
    [-0.68, 0.42], [-0.68, 0.0], [-0.68, -0.42],
    [0.0, 0.42],                 [0.0, -0.42],
    [0.68, 0.42],  [0.68, 0.0],  [0.68, -0.42],
  ];
  for (const [px, py] of padCoords) {
    const pad = new THREE.Mesh(padGeo, mats.champagneGold);
    pad.position.set(px, py, 0.135);
    tiltGroup.add(pad);

    // Physical radial gold bond-wire trace linking central crypto die to each contact pad
    const dist = Math.hypot(px, py);
    const traceGeo = new THREE.BoxGeometry(Math.max(0.05, dist - 0.30), 0.018, 0.016);
    const trace = new THREE.Mesh(traceGeo, mats.brushedBrass);
    trace.position.set(px * 0.5, py * 0.5, 0.102);
    trace.rotation.z = Math.atan2(py, px);
    tiltGroup.add(trace);
  }

  // Central Recessed Obsidian-Ceramic & Luminous-Gold SIM Applet Security Die
  const dieFrame = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.52, 0.052), mats.champagneGold);
  dieFrame.position.set(0, 0, 0.112);
  const die = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.44, 0.068), mats.obsidianCeramic);
  die.position.set(0, 0, 0.122);
  const dieCoreGlow = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.075), mats.luminousCobaltStrip);
  dieCoreGlow.position.set(0, 0, 0.126);
  const dieCrown = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.014, 12, 36), mats.luminousGoldStrip);
  dieCrown.position.set(0, 0, 0.164);
  tiltGroup.add(dieFrame, die, dieCoreGlow, dieCrown);

  g.add(tiltGroup);

  // Outer Machined Brushed-Titanium Caliper Ring docking cleanly at tetherTarget
  const arcRing = new THREE.Mesh(new THREE.TorusGeometry(2.04, 0.036, 18, 108), mats.slateTitanium);
  arcRing.rotation.y = -0.22;
  const arcTicks = createVernierTickRing(2.04, 60, 0.035, 0.048, mats.edgeChampagne, 'xy');
  arcTicks.rotation.y = -0.22;
  g.add(arcRing, arcTicks);

  // Self-Healing 5G Optical Arc Loop + orbiting luminous recovery jewel overarching the SIM wafer
  const healCurvePts = [];
  for (let i = 0; i <= 56; i++) {
    const a = (i / 56) * Math.PI * 2;
    healCurvePts.push(
      new THREE.Vector3(
        Math.cos(a) * 1.82,
        Math.sin(a) * 1.28 + 0.20 * Math.sin(a * 2.0),
        Math.sin(a) * 0.68
      )
    );
  }
  const healCurve = new THREE.CatmullRomCurve3(healCurvePts, true);
  const healTube = new THREE.Mesh(new THREE.TubeGeometry(healCurve, 96, 0.016, 8, true), mats.champagneGold);
  const healJewel = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), mats.luminousGoldStrip);
  const healLoop = new THREE.Group();
  healLoop.add(healTube, healJewel);

  const verts = [];
  const uArr = [];
  const phaseArr = [];
  const colArr = [];
  const gold = new THREE.Color(0xefd19c);
  for (let i = 0; i < healCurvePts.length - 1; i++) {
    const p0 = healCurvePts[i];
    const p1 = healCurvePts[i + 1];
    verts.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z);
    uArr.push(0.54 + (i / 56) * 0.44, 0.54 + ((i + 1) / 56) * 0.44);
    phaseArr.push(0.1, 0.1);
    colArr.push(gold.r, gold.g, gold.b, gold.r, gold.g, gold.b);
  }
  const healGeo = new THREE.BufferGeometry();
  healGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  healGeo.setAttribute('aParamU', new THREE.Float32BufferAttribute(uArr, 1));
  healGeo.setAttribute('aLanePhase', new THREE.Float32BufferAttribute(phaseArr, 1));
  healGeo.setAttribute('aColor', new THREE.Float32BufferAttribute(colArr, 3));
  healLoop.add(new THREE.LineSegments(healGeo, mats.opticalWaveguide));
  g.add(healLoop);

  return { group: g, tiltGroup, healLoop, healCurve, healJewel };
}

function buildProject02GyroLock(proj, mats) {
  const g = new THREE.Group();
  g.position.set(proj.sculpturePos[0], proj.sculpturePos[1], proj.sculpturePos[2]);

  // Stationary graduated horological stator ring with 4 sculpted champagne clamping lugs
  const stator = new THREE.Group();
  stator.rotation.y = Math.atan2(0.4, 1.7);
  stator.add(new THREE.Mesh(new THREE.TorusGeometry(2.02, 0.044, 20, 112), mats.slateTitanium));
  stator.add(new THREE.Mesh(new THREE.TorusGeometry(1.94, 0.015, 12, 112), mats.brushedBrass));
  stator.add(createVernierTickRing(2.02, 72, 0.042, 0.055, mats.edgeCobalt, 'xy'));
  const clampGeo = new THREE.BoxGeometry(0.16, 0.10, 0.12);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const cl = new THREE.Mesh(clampGeo, mats.champagneGold);
    cl.position.set(Math.cos(a) * 2.02, Math.sin(a) * 2.02, 0);
    cl.rotation.z = a;
    stator.add(cl);
  }
  g.add(stator);

  // 3 Sculpted Counter-Rotating Horological & Luminous Sapphire Gyroscopic Lock Rings
  const ring1 = new THREE.Group();
  ring1.add(new THREE.Mesh(new THREE.TorusGeometry(1.64, 0.062, 22, 96), mats.darkTitanium));
  ring1.add(new THREE.Mesh(new THREE.TorusGeometry(1.56, 0.024, 14, 96), mats.champagneGold));

  const ring2 = new THREE.Group();
  ring2.add(new THREE.Mesh(new THREE.TorusGeometry(1.26, 0.054, 20, 88), mats.beadAluminum));
  ring2.add(createVernierTickRing(1.26, 48, 0.036, 0.044, mats.edgeChampagne, 'xy'));
  const counterweightGeo = new THREE.BoxGeometry(0.13, 0.08, 0.10);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const cw = new THREE.Mesh(counterweightGeo, mats.champagneGold);
    cw.position.set(Math.cos(a) * 1.26, Math.sin(a) * 1.26, 0);
    cw.rotation.z = a;
    ring2.add(cw);
  }

  const ring3 = new THREE.Group();
  const sapphRing = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 0.28, 64, 1, true), mats.smokedSapphire);
  ring3.add(sapphRing);
  const rimTop = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.024, 14, 64), mats.champagneGold);
  rimTop.rotation.x = Math.PI * 0.5;
  rimTop.position.y = 0.14;
  const rimBot = rimTop.clone();
  rimBot.position.y = -0.14;
  const authRing = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.014, 10, 64), mats.luminousCobaltStrip);
  authRing.rotation.x = Math.PI * 0.5;
  ring3.add(rimTop, rimBot, authRing);

  // Precision Smoked-Sapphire Auth Lens + Multi-Layered Cryptographic Vault Core
  const authDisc = new THREE.Mesh(new THREE.CircleGeometry(0.86, 48), mats.smokedSapphire);
  ring3.add(authDisc);

  const vaultCore = new THREE.Group();
  const outerVault = new THREE.Mesh(new THREE.OctahedronGeometry(0.48, 1), mats.siliconWafer);
  addBevelEdges(outerVault, outerVault.geometry, mats.edgeChampagne);
  const innerCrown = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.022, 12, 48), mats.champagneGold);
  const innerHeart = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), mats.luminousGoldStrip);
  vaultCore.add(outerVault, innerCrown, innerHeart);

  ring2.add(ring3);
  ring1.add(ring2);
  g.add(ring1, vaultCore);

  return { group: g, ring1, ring2, ring3, vaultCore };
}

function buildProject03GlassStrata(proj, mats, sharedUniforms) {
  const g = new THREE.Group();
  g.position.set(proj.sculpturePos[0], proj.sculpturePos[1], proj.sculpturePos[2]);
  g.rotation.y = 0.24;

  const strataY = [-1.18, -0.39, 0.39, 1.18];
  const plateGeo = new THREE.BoxGeometry(2.78, 0.11, 1.86);
  const strataMeshes = [];

  // 4 CNC-machined titanium structural standoff pillars uniting the 4 glass strata
  const standoffGeo = new THREE.CylinderGeometry(0.028, 0.028, 2.75, 12);
  const standoffOffsets = [
    [-1.24, -0.78],
    [1.24, -0.78],
    [-1.24, 0.78],
    [1.24, 0.78],
  ];
  for (const [sx, sz] of standoffOffsets) {
    const pillar = new THREE.Mesh(standoffGeo, mats.slateTitanium);
    pillar.position.set(sx, 0, sz);
    g.add(pillar);
  }

  strataY.forEach((sy, idx) => {
    const plateGroup = new THREE.Group();
    plateGroup.position.set((idx - 1.5) * 0.10, sy, 0);
    plateGroup.rotation.z = -0.04;

    const glassMat = idx % 2 === 0 ? mats.smokedSapphire : mats.smokedBeryl;
    const plate = new THREE.Mesh(plateGeo, glassMat);
    plateGroup.add(plate);
    // Luminous front chamfer trim strip so every glass slab reads with physical thickness!
    const frontRim = new THREE.Mesh(
      new THREE.BoxGeometry(2.80, 0.026, 0.032),
      idx % 2 === 0 ? mats.champagneGold : mats.beadAluminum
    );
    frontRim.position.set(0, 0, 0.93);
    plateGroup.add(frontRim);
    addBevelEdges(plate, plateGeo, idx % 2 === 0 ? mats.edgeChampagne : mats.edgeCobalt);

    // Bold sculptural hardware emblem per mobile network stratum (eSIM / Radio / Core / Edge)
    const motif = new THREE.Mesh(
      idx === 0
        ? new THREE.BoxGeometry(0.68, 0.12, 0.46)
        : idx === 1
        ? new THREE.TorusGeometry(0.48, 0.036, 14, 48)
        : idx === 2
        ? new THREE.TorusGeometry(0.58, 0.042, 14, 6)
        : new THREE.OctahedronGeometry(0.28, 0),
      idx % 2 === 0 ? mats.champagneGold : mats.beadAluminum
    );
    if (idx === 1 || idx === 2) motif.rotation.x = Math.PI * 0.5;
    motif.position.y = 0.08;
    plateGroup.add(motif);

    if (idx === 1) {
      const innerAnt = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.022, 12, 36), mats.luminousCobaltStrip);
      innerAnt.rotation.x = Math.PI * 0.5;
      innerAnt.position.y = 0.08;
      plateGroup.add(innerAnt);
    } else if (idx === 3) {
      const edgeHalo = new THREE.Mesh(new THREE.TorusGeometry(0.40, 0.018, 12, 48), mats.luminousGoldStrip);
      edgeHalo.rotation.x = Math.PI * 0.5;
      edgeHalo.position.y = 0.08;
      plateGroup.add(edgeHalo);
    }

    g.add(plateGroup);
    strataMeshes.push(plateGroup);
  });

  // Right-side titanium calibration spine docking at tetherTarget
  const spineRail = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 2.85, 14), mats.slateTitanium);
  spineRail.position.set(1.74, 0, 0.34);
  const dockArm = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.055, 0.08), mats.champagneGold);
  dockArm.position.set(1.48, 0, 0.34);
  g.add(spineRail, dockArm);

  // 6 Vertical Wave Beams refracting cleanly + 24 glowing refraction jewel nodes at glass interfaces!
  const verts = [];
  const uArr = [];
  const phaseArr = [];
  const colArr = [];
  const jade = new THREE.Color(0x9be0cc);
  const gold = new THREE.Color(0xedd09a);
  const nodeGeo = new THREE.SphereGeometry(0.044, 10, 8);
  const nodeInst = new THREE.InstancedMesh(nodeGeo, mats.luminousGoldStrip, 24);
  const tmpM = new THREE.Matrix4();
  let nodeIdx = 0;

  for (let b = 0; b < 6; b++) {
    const bx = -0.88 + (b % 3) * 0.88;
    const bz = b < 3 ? -0.42 : 0.42;
    const pts = [
      [bx - 0.24, -1.78, bz],
      [bx - 0.14, strataY[0], bz],
      [bx - 0.04, strataY[1], bz + 0.06],
      [bx + 0.08, strataY[2], bz - 0.05],
      [bx + 0.18, strataY[3], bz],
      [bx + 0.28, 1.82, bz],
    ];
    for (let k = 1; k <= 4; k++) {
      tmpM.makeTranslation(pts[k][0], pts[k][1], pts[k][2]);
      nodeInst.setMatrixAt(nodeIdx++, tmpM);
    }
    const tint = b % 2 === 0 ? jade : gold;
    for (let s = 0; s < pts.length - 1; s++) {
      const sub = 8;
      for (let k = 0; k < sub; k++) {
        const f0 = k / sub;
        const f1 = (k + 1) / sub;
        const u0 = 0.52 + ((s + f0) / (pts.length - 1)) * 0.46;
        const u1 = 0.52 + ((s + f1) / (pts.length - 1)) * 0.46;
        verts.push(
          pts[s][0] + (pts[s + 1][0] - pts[s][0]) * f0,
          pts[s][1] + (pts[s + 1][1] - pts[s][1]) * f0,
          pts[s][2] + (pts[s + 1][2] - pts[s][2]) * f0,
          pts[s][0] + (pts[s + 1][0] - pts[s][0]) * f1,
          pts[s][1] + (pts[s + 1][1] - pts[s][1]) * f1,
          pts[s][2] + (pts[s + 1][2] - pts[s][2]) * f1
        );
        uArr.push(u0, u1);
        phaseArr.push(b * 0.21, b * 0.21);
        colArr.push(tint.r, tint.g, tint.b, tint.r, tint.g, tint.b);
      }
    }
  }
  nodeInst.instanceMatrix.needsUpdate = true;
  g.add(nodeInst);

  const beamGeo = new THREE.BufferGeometry();
  beamGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  beamGeo.setAttribute('aParamU', new THREE.Float32BufferAttribute(uArr, 1));
  beamGeo.setAttribute('aLanePhase', new THREE.Float32BufferAttribute(phaseArr, 1));
  beamGeo.setAttribute('aColor', new THREE.Float32BufferAttribute(colArr, 3));
  g.add(new THREE.LineSegments(beamGeo, mats.opticalWaveguide));

  return { group: g, strataMeshes };
}

function buildProject04WaveTopography(proj, mats, sharedUniforms, isCompact = false) {
  const g = new THREE.Group();
  g.position.set(proj.sculpturePos[0], proj.sculpturePos[1], proj.sculpturePos[2]);
  g.rotation.y = -0.22;

  // Sculptural GLSL Liquid-Champagne Silk Radio-Wave Interference Surface hovering at localY = +0.44
  const silkGeo = new THREE.PlaneGeometry(3.95, 2.88, isCompact ? 72 : 112, isCompact ? 54 : 84);
  const silkMat = createWaveTopographyMaterial(sharedUniforms);
  const silkMesh = new THREE.Mesh(silkGeo, silkMat);
  silkMesh.rotation.x = -Math.PI * 0.40;
  silkMesh.position.y = 0.44;
  g.add(silkMesh);

  // Monumental CNC-beveled brushed-titanium datum plinth beneath the interference surface
  const baseFrameGeo = new THREE.BoxGeometry(3.85, 0.14, 2.55);
  const baseFrame = new THREE.Mesh(baseFrameGeo, mats.plinthMetal);
  baseFrame.position.y = -0.84;
  const baseTrim = new THREE.Mesh(new THREE.BoxGeometry(3.90, 0.036, 2.60), mats.champagneGold);
  baseTrim.position.y = -0.76;
  g.add(baseFrame, baseTrim);
  addBevelEdges(baseFrame, baseFrameGeo, mats.edgeChampagne);

  const dockBracket = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.06, 0.50), mats.champagneGold);
  dockBracket.position.set(-1.82, -0.06, 0.36);
  const dockPost = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.78, 12), mats.slateTitanium);
  dockPost.position.set(-1.82, -0.45, 0.36);
  g.add(dockBracket, dockPost);

  // 4 Sculpted NB-IoT Cellular Transceiver Towers (shared geometries -> 15 fewer VBOs!)
  const emitterCoords = [
    [-1.18, -0.68],
    [1.18, -0.68],
    [-0.96, 0.74],
    [1.06, 0.64],
  ];
  const podGeo = new THREE.CylinderGeometry(0.21, 0.26, 0.18, 24);
  const mastGeo = new THREE.CylinderGeometry(0.028, 0.036, 0.94, 14);
  const beaconGeo = new THREE.SphereGeometry(0.065, 14, 10);
  const haloRingGeo = new THREE.TorusGeometry(0.32, 0.018, 12, 36);
  const rippleGeo = new THREE.TorusGeometry(0.46, 0.012, 10, 40);
  for (const [ex, ez] of emitterCoords) {
    const node = new THREE.Group();
    node.position.set(ex, -0.74, ez);
    const pod = new THREE.Mesh(podGeo, mats.darkTitanium);
    const mast = new THREE.Mesh(mastGeo, mats.brushedBrass);
    mast.position.y = 0.48;
    const beacon = new THREE.Mesh(beaconGeo, mats.luminousGoldStrip);
    beacon.position.y = 0.96;
    const haloRing = new THREE.Mesh(haloRingGeo, mats.champagneGold);
    haloRing.rotation.x = Math.PI * 0.5;
    haloRing.position.y = 0.32;
    const groundRipple = new THREE.Mesh(rippleGeo, mats.luminousCobaltStrip);
    groundRipple.rotation.x = Math.PI * 0.5;
    groundRipple.position.y = 0.02;
    node.add(pod, mast, beacon, haloRing, groundRipple);
    g.add(node);
  }

  return { group: g, silkMesh };
}

function buildProject05LaminarRibbon(proj, mats, sharedUniforms) {
  const g = new THREE.Group();
  g.position.set(proj.sculpturePos[0], proj.sculpturePos[1], proj.sculpturePos[2]);
  g.rotation.y = 0.22;

  // Dual monumental flowing metallic-silk ribbons (cobalt turbulent spikes -> 24k champagne 90Hz laminar flow!)
  const ribGeo = new THREE.PlaneGeometry(4.35, 0.62, 160, 20);
  const ribPrimary = new THREE.Mesh(ribGeo, createLaminarRibbonMaterial(sharedUniforms, 0xe8cb9a, 0.0));
  ribPrimary.position.set(0, 0.22, 0.10);
  ribPrimary.rotation.x = 0.26;

  const ribSecondary = new THREE.Mesh(ribGeo, createLaminarRibbonMaterial(sharedUniforms, 0x7ca8d6, 1.8));
  ribSecondary.position.set(0, -0.22, -0.12);
  ribSecondary.rotation.x = -0.24;

  g.add(ribPrimary, ribSecondary);

  // Bold CNC-Machined Titanium & Smoked-Sapphire Scheduling Gate Ring (at localX = 0)
  const gateRingGroup = new THREE.Group();
  gateRingGroup.rotation.y = Math.PI * 0.5;
  gateRingGroup.add(new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.064, 22, 88), mats.slateTitanium));
  gateRingGroup.add(new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.026, 14, 88), mats.champagneGold));
  gateRingGroup.add(new THREE.Mesh(new THREE.TorusGeometry(1.01, 0.014, 12, 88), mats.luminousCobaltStrip));
  gateRingGroup.add(createVernierTickRing(1.18, 60, 0.042, 0.055, mats.edgeCobalt, 'xy'));

  const sapphLens = new THREE.Mesh(new THREE.CircleGeometry(1.02, 56), mats.smokedSapphire);
  gateRingGroup.add(sapphLens);
  g.add(gateRingGroup);

  // Sculpted caliper arm docking cleanly with tetherTarget
  const armCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -1.18, 0),
    new THREE.Vector3(1.05, -0.74, 0.24),
    new THREE.Vector3(1.82, 0.0, 0.36),
  ]);
  const armMesh = new THREE.Mesh(new THREE.TubeGeometry(armCurve, 32, 0.036, 12, false), mats.beadAluminum);
  g.add(armMesh);

  return { group: g, gateRingGroup };
}

function buildProject06SyntaxConstellation(proj, mats, sharedUniforms) {
  const g = new THREE.Group();
  g.position.set(proj.sculpturePos[0], proj.sculpturePos[1], proj.sculpturePos[2]);

  const rand = createSeededRandom(4062026);
  const constellation = new THREE.Group();

  // Twin calibrated astrolabe enclosure rings giving monumental museum silhouette
  const astroOuter = new THREE.Mesh(new THREE.TorusGeometry(2.04, 0.026, 16, 96), mats.slateTitanium);
  astroOuter.rotation.set(0.28, -0.35, 0.14);
  const astroInner = new THREE.Mesh(new THREE.TorusGeometry(1.74, 0.020, 14, 84), mats.brushedBrass);
  astroInner.rotation.set(-0.42, 0.52, -0.22);
  g.add(astroOuter, astroInner);

  // Oversized Iridescent-Silicon & Luminous-Gold Root AST Polyhedron
  const rootNode = new THREE.Group();
  const rootShell = new THREE.Mesh(new THREE.IcosahedronGeometry(0.44, 0), mats.siliconWafer);
  addBevelEdges(rootShell, rootShell.geometry, mats.edgeChampagne);
  const rootCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), mats.luminousGoldStrip);
  const rootRing = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.020, 12, 48), mats.champagneGold);
  rootRing.rotation.x = Math.PI * 0.38;
  rootNode.add(rootShell, rootCore, rootRing);
  constellation.add(rootNode);

  // 7 Gleaming Module Octahedra + 24 Faceted Crystal Leaf Nodes (shared geometries!)
  const nodes = [[0, 0, 0]];
  const edges = [];
  const modOctGeo = new THREE.OctahedronGeometry(0.23, 0);
  const leafOctGeo = new THREE.OctahedronGeometry(0.115, 0);
  const leafDodecGeo = new THREE.DodecahedronGeometry(0.10, 0);

  for (let m = 0; m < 7; m++) {
    let mx, my, mz;
    if (m === 0) {
      mx = -1.78;
      my = 0.0;
      mz = 0.42;
    } else {
      const phi = (m / 6) * Math.PI * 2 + 0.4;
      const yBias = ((m % 3) - 1) * 0.88;
      mx = Math.cos(phi) * 1.42;
      my = yBias;
      mz = Math.sin(phi) * 1.18;
    }
    const modMesh = new THREE.Mesh(
      modOctGeo,
      m % 2 === 0 ? mats.champagneGold : mats.smokedSapphire
    );
    modMesh.position.set(mx, my, mz);
    constellation.add(modMesh);

    const mIdx = nodes.length;
    nodes.push([mx, my, mz]);
    edges.push([0, mIdx]);

    const leafCount = m === 0 ? 3 : 4;
    for (let l = 0; l < leafCount; l++) {
      const a = rand() * Math.PI * 2;
      const el = (rand() - 0.5) * 1.8;
      const r = 0.56 + rand() * 0.44;
      const lx = mx + Math.cos(a) * Math.cos(el) * r;
      const ly = my + Math.sin(el) * r;
      const lz = mz + Math.sin(a) * Math.cos(el) * r;

      const leafMesh = new THREE.Mesh(
        l % 2 === 0 ? leafOctGeo : leafDodecGeo,
        l % 3 === 0 ? mats.smokedSapphire : l % 3 === 1 ? mats.beadAluminum : mats.brushedBrass
      );
      leafMesh.position.set(lx, ly, lz);
      constellation.add(leafMesh);

      const lIdx = nodes.length;
      nodes.push([lx, ly, lz]);
      edges.push([mIdx, lIdx]);
    }
  }

  edges.push([1, 2], [2, 4], [3, 5], [4, 6], [5, 7]);

  // Physical tapered brushed-aluminum AST struts for primary module backbone
  const primaryStrutCount = 12;
  for (let e = 0; e < Math.min(primaryStrutCount, edges.length); e++) {
    const [ia, ib] = edges[e];
    const a = nodes[ia];
    const b = nodes[ib];
    const strutCurve = new THREE.LineCurve3(
      new THREE.Vector3(a[0], a[1], a[2]),
      new THREE.Vector3(b[0], b[1], b[2])
    );
    constellation.add(
      new THREE.Mesh(new THREE.TubeGeometry(strutCurve, 4, 0.015, 6, false), mats.slateTitanium)
    );
  }

  const verts = [];
  const uArr = [];
  const phaseArr = [];
  const colArr = [];
  const ameth = new THREE.Color(0xd2c7f2);
  const gold = new THREE.Color(0xedd09a);

  edges.forEach(([ia, ib], idx) => {
    const a = nodes[ia];
    const b = nodes[ib];
    const sub = 8;
    const tint = idx % 2 === 0 ? gold : ameth;
    for (let s = 0; s < sub; s++) {
      const f0 = s / sub;
      const f1 = (s + 1) / sub;
      verts.push(
        a[0] + (b[0] - a[0]) * f0,
        a[1] + (b[1] - a[1]) * f0,
        a[2] + (b[2] - a[2]) * f0,
        a[0] + (b[0] - a[0]) * f1,
        a[1] + (b[1] - a[1]) * f1,
        a[2] + (b[2] - a[2]) * f1
      );
      uArr.push(0.52 + f0 * 0.46, 0.52 + f1 * 0.46);
      phaseArr.push(idx * 0.19, idx * 0.19);
      colArr.push(tint.r, tint.g, tint.b, tint.r, tint.g, tint.b);
    }
  });

  const edgeGeo = new THREE.BufferGeometry();
  edgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  edgeGeo.setAttribute('aParamU', new THREE.Float32BufferAttribute(uArr, 1));
  edgeGeo.setAttribute('aLanePhase', new THREE.Float32BufferAttribute(phaseArr, 1));
  edgeGeo.setAttribute('aColor', new THREE.Float32BufferAttribute(colArr, 3));
  constellation.add(new THREE.LineSegments(edgeGeo, mats.opticalWaveguide));

  g.add(constellation);
  return { group: g, constellation, rootNode, astroOuter, astroInner };
}

function buildProject07AcemapCloud(proj, mats, isCompact = false) {
  const g = new THREE.Group();
  g.position.set(proj.sculpturePos[0], proj.sculpturePos[1], proj.sculpturePos[2]); // [0, 2.2, -358]

  const CRYSTAL_COUNT = isCompact ? 1200 : 2208;
  const scaleBoost = isCompact ? 1.14 : 1.0;
  const CLUSTER_COUNT = 19;
  const rand = createSeededRandom(220819);

  // 19 Scholarly Discipline Cluster Hubs parted around the [0, -0.1, 0] camera fly-through tunnel!
  const clusters = [];
  const palette = [
    new THREE.Color(0xf3efe6),
    new THREE.Color(0xd8b98a),
    new THREE.Color(0x7ca8d6),
    new THREE.Color(0x8ec5b6),
    new THREE.Color(0xc8bfe8),
  ];

  const hubGeo = new THREE.OctahedronGeometry(0.20, 1);
  const hubRingGeo = new THREE.TorusGeometry(0.28, 0.014, 10, 32);
  for (let c = 0; c < CLUSTER_COUNT; c++) {
    const angle = (c / CLUSTER_COUNT) * Math.PI * 2 * 1.618;
    const ringR = 2.55 + (c % 4) * 1.55; // >= 2.55m from center so camera flies right through!
    let cx = Math.cos(angle) * ringR;
    let cy = Math.sin(angle) * (ringR * 0.62);
    let cz = ((c / (CLUSTER_COUNT - 1)) - 0.5) * 17.5;
    // Gently shift hubs clear of Desktop Acemap editorial headline/body box at local [-3.6, +0.15, +5.5]
    const dxT = cx - (-3.6);
    const dyT = cy - 0.15;
    const dzT = cz - 5.5;
    if (Math.hypot(dxT, dyT, dzT) < 3.0) {
      cx += 2.2;
      cz -= 2.4;
    }
    clusters.push({ x: cx, y: cy, z: cz, color: palette[c % palette.length] });

    const hub = new THREE.Mesh(hubGeo, mats.champagneGold);
    hub.position.set(cx, cy, cz);
    const hubRing = new THREE.Mesh(hubRingGeo, mats.smokedSapphire);
    hubRing.position.set(cx, cy, cz);
    hubRing.rotation.set(c * 0.7, c * 0.5, 0);
    g.add(hub, hubRing);
  }

  // Dedicated anchor crystal at tetherTarget [-0.2, 2.2, -356.8] -> local [-0.2, 0.0, +1.2]
  const anchorCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), mats.champagneGold);
  anchorCrystal.position.set(-0.2, 0.0, 1.2);
  g.add(anchorCrystal);

  // 2,208 Instanced Faceted Knowledge Crystals
  const crystalGeo = new THREE.OctahedronGeometry(1.0, 0);
  const crystalMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    metalness: 0.76,
    roughness: 0.19,
    envMap: mats.champagneGold.envMap,
    envMapIntensity: 1.28,
  });
  const crystalInst = new THREE.InstancedMesh(crystalGeo, crystalMat, CRYSTAL_COUNT);
  crystalInst.frustumCulled = false;

  const dummy = new THREE.Object3D();
  const samplePts = [];

  for (let i = 0; i < CRYSTAL_COUNT; i++) {
    const cl = clusters[i % CLUSTER_COUNT];
    const u = rand() * Math.PI * 2;
    const v = (rand() - 0.5) * Math.PI;
    const spread = Math.pow(rand(), 0.65) * 2.35;
    let px = cl.x + Math.cos(u) * Math.cos(v) * spread;
    let py = cl.y + Math.sin(v) * spread * 0.85;
    let pz = cl.z + Math.sin(u) * Math.cos(v) * spread;

    // Part central camera glide corridor around (0, -0.1) so nothing clips into the lens
    const radialXY = Math.hypot(px, py + 0.1);
    if (radialXY < 1.75) {
      const push = 1.75 / Math.max(radialXY, 0.08);
      px *= push;
      py = (py + 0.1) * push - 0.1;
    }

    // Part quiet reading mist right behind Desktop Acemap headline/body at local [-3.6, 0.15, +5.5]
    const dTxt = Math.hypot(px + 3.6, py - 0.15, (pz - 5.5) * 0.85);
    if (dTxt < 2.65) {
      const pTxt = 2.65 / Math.max(dTxt, 0.12);
      px = -3.6 + (px + 3.6) * pTxt;
      py = 0.15 + (py - 0.15) * pTxt;
      pz = 5.5 + (pz - 5.5) * pTxt;
    }

    const s = (0.028 + Math.pow(rand(), 2.2) * 0.072) * scaleBoost;
    dummy.position.set(px, py, pz);
    dummy.rotation.set(rand() * 6.28, rand() * 6.28, rand() * 6.28);
    dummy.scale.set(s, s * (1.25 + rand() * 0.7), s);
    dummy.updateMatrix();
    crystalInst.setMatrixAt(i, dummy.matrix);
    crystalInst.setColorAt(i, cl.color);

    if (i % 12 === 0) samplePts.push([px, py, pz, i % CLUSTER_COUNT]);
  }
  crystalInst.instanceMatrix.needsUpdate = true;
  if (crystalInst.instanceColor) crystalInst.instanceColor.needsUpdate = true;
  g.add(crystalInst);

  // Delicate gossamer warm-champagne citation webs (never harsh spiky white lines!)
  const filPos = [];
  for (let c = 0; c < CLUSTER_COUNT; c++) {
    const a = clusters[c];
    const b = clusters[(c + 1) % CLUSTER_COUNT];
    const d = clusters[(c + 3) % CLUSTER_COUNT];
    filPos.push(a.x, a.y, a.z, b.x, b.y, b.z);
    if (c % 2 === 0) filPos.push(a.x, a.y, a.z, d.x, d.y, d.z);
  }
  for (const [px, py, pz, cIdx] of samplePts) {
    const hub = clusters[cIdx];
    filPos.push(px, py, pz, hub.x, hub.y, hub.z);
  }
  const filGeo = new THREE.BufferGeometry();
  filGeo.setAttribute('position', new THREE.Float32BufferAttribute(filPos, 3));
  const gossamerMat = new THREE.LineBasicMaterial({
    color: 0xd8be96,
    transparent: true,
    opacity: 0.11,
  });
  g.add(new THREE.LineSegments(filGeo, gossamerMat));

  return { group: g, crystalInst };
}

/* ============================================================================
 * ACT 05 — ASCENDING CENTRAL CRYSTAL & BRUSHED-BRASS RESEARCH HELIX SPINE
 * ========================================================================== */
function buildAct05ResearchHelix(mats) {
  const root = new THREE.Group();
  root.name = 'act05-research-helix';

  // Spine ascends smoothly from z = -404 to z = -456 tracking getHelixPaperTransform(0..11)
  const pFirst = getHelixPaperTransform(0).tetherTarget;  // [0, 3.65, -406.8]
  const pLast = getHelixPaperTransform(11).tetherTarget;  // [0, 10.47, -451.9]
  const slopeY = (pLast[1] - pFirst[1]) / (pLast[2] - pFirst[2]);
  const spineYAtZ = (z) => pFirst[1] + (z - pFirst[2]) * slopeY;

  const strandAPts = [];
  const strandBPts = [];
  const corePts = [];
  const steps = 96;
  const zStart = -404.0;
  const zEnd = -456.0;
  const helixR = 0.36;

  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const z = zStart + (zEnd - zStart) * f;
    const y = spineYAtZ(z);
    const theta = f * Math.PI * 7.5;
    strandAPts.push(new THREE.Vector3(Math.cos(theta) * helixR, y + Math.sin(theta) * helixR * 0.45, z));
    strandBPts.push(
      new THREE.Vector3(Math.cos(theta + Math.PI) * helixR, y + Math.sin(theta + Math.PI) * helixR * 0.45, z)
    );
    corePts.push(new THREE.Vector3(0, y, z));
  }

  const strandAGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(strandAPts), 140, 0.044, 12, false);
  const strandBGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(strandBPts), 140, 0.036, 12, false);
  const coreGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(corePts), 96, 0.062, 14, false);
  const coreLightGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(corePts), 96, 0.016, 8, false);

  root.add(new THREE.Mesh(strandAGeo, mats.champagneGold));
  root.add(new THREE.Mesh(strandBGeo, mats.beadAluminum));
  root.add(new THREE.Mesh(coreGeo, mats.smokedSapphire));
  root.add(new THREE.Mesh(coreLightGeo, mats.luminousGoldStrip));

  // 36 Crystal Base-Pair Cross Rungs along the ascending helix
  const rungVerts = [];
  for (let i = 2; i < steps; i += 3) {
    const a = strandAPts[i];
    const b = strandBPts[i];
    rungVerts.push(a.x, a.y, a.z, b.x, b.y, b.z);
  }
  const rungGeo = new THREE.BufferGeometry();
  rungGeo.setAttribute('position', new THREE.Float32BufferAttribute(rungVerts, 3));
  root.add(new THREE.LineSegments(rungGeo, mats.edgeChampagne));

  // 12 Horizontal Cantilevered Tension Arms reaching out to each getHelixPaperTransform(i)!
  const collarGeo = new THREE.TorusGeometry(0.19, 0.032, 14, 36);
  const collars = [];
  const guyVerts = [];

  for (let i = 0; i < 12; i++) {
    const hp = getHelixPaperTransform(i);
    const pin = hp.tetherTarget;     // [0, y - 0.15, z - 0.8]
    const orig = hp.tetherOrigin;    // [+/-2.3..2.8, y, z]

    // Machined 24k gold hub collar on central spine (near-culled in update() so bottom bar stays clean!)
    const collar = new THREE.Mesh(collarGeo, mats.champagneGold);
    collar.position.set(pin[0], pin[1], pin[2]);
    root.add(collar);
    collars.push(collar);

    // Structural cantilevered tapered strut reaching 52% toward the floating CSS3D plate
    const midX = pin[0] + (orig[0] - pin[0]) * 0.52;
    const midY = pin[1] + (orig[1] - pin[1]) * 0.52;
    const midZ = pin[2] + (orig[2] - pin[2]) * 0.52;
    const armCurve = new THREE.LineCurve3(
      new THREE.Vector3(pin[0], pin[1], pin[2]),
      new THREE.Vector3(midX, midY, midZ)
    );
    const strut = new THREE.Mesh(new THREE.TubeGeometry(armCurve, 4, 0.022, 8, false), mats.slateTitanium);
    root.add(strut);

    guyVerts.push(
      0, pin[1] + 0.42, pin[2], midX, midY, midZ,
      0, pin[1] - 0.36, pin[2], midX, midY, midZ,
      midX, midY, midZ, orig[0], orig[1], orig[2]
    );
  }

  const guyGeo = new THREE.BufferGeometry();
  guyGeo.setAttribute('position', new THREE.Float32BufferAttribute(guyVerts, 3));
  root.add(new THREE.LineSegments(guyGeo, mats.edgeCobalt));

  return { root, collars };
}

/* ============================================================================
 * ACT 06 — WATCHMAKER-GRADE BRASS, OBSIDIAN & SAPPHIRE ARMILLARY ORRERY
 * ========================================================================== */
function buildAct06Orrery(mats) {
  const root = new THREE.Group();
  root.name = 'act06-playable-orrery';
  const sp = SPATIAL_ANCHORS.playableOrrery.sculpturePos; // [3.2, 11.2, -498.0]
  root.position.set(sp[0], sp[1], sp[2]);

  // Monumental Stationary Outer Meridian Caliper Ring + 4 Physical Jewel Bearings at portals[i].pin
  const meridian = new THREE.Mesh(new THREE.TorusGeometry(2.58, 0.058, 22, 128), mats.brushedBrass);
  meridian.rotation.y = -0.44;
  root.add(meridian);
  const meridianInner = new THREE.Mesh(new THREE.TorusGeometry(2.47, 0.020, 14, 128), mats.champagneGold);
  meridianInner.rotation.y = -0.44;
  root.add(meridianInner);
  const meridianTicks = createVernierTickRing(2.58, 96, 0.052, 0.068, mats.edgeChampagne, 'xy');
  meridianTicks.rotation.y = -0.44;
  root.add(meridianTicks);

  // Place jewel bearing brackets at exact local offsets of portals[0..3].pin
  const bearingGeo = new THREE.TorusGeometry(0.115, 0.024, 14, 32);
  for (const portal of SPATIAL_ANCHORS.playableOrrery.portals) {
    const lx = portal.pin[0] - sp[0];
    const ly = portal.pin[1] - sp[1];
    const lz = portal.pin[2] - sp[2];
    const bearing = new THREE.Mesh(bearingGeo, mats.champagneGold);
    bearing.position.set(lx, ly, lz);
    bearing.lookAt(0, 0, 0);
    root.add(bearing);

    const spokeCurve = new THREE.LineCurve3(
      new THREE.Vector3(lx * 0.55, ly * 0.55, lz * 0.55),
      new THREE.Vector3(lx, ly, lz)
    );
    root.add(new THREE.Mesh(new THREE.TubeGeometry(spokeCurve, 4, 0.015, 8, false), mats.slateTitanium));
  }

  // 3 Sculpted Inclined Rotating Armillary Rings (24k Champagne Gold, Satin Titanium, Luminous Sapphire)
  const armillaryA = new THREE.Group();
  armillaryA.add(new THREE.Mesh(new THREE.TorusGeometry(2.14, 0.054, 22, 112), mats.champagneGold));
  armillaryA.add(new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.018, 12, 112), mats.beadAluminum));

  const armillaryB = new THREE.Group();
  armillaryB.add(new THREE.Mesh(new THREE.TorusGeometry(1.70, 0.048, 20, 100), mats.slateTitanium));
  armillaryB.add(createVernierTickRing(1.70, 60, 0.038, 0.046, mats.edgeCobalt, 'xy'));
  const armLugGeo = new THREE.BoxGeometry(0.14, 0.08, 0.09);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const lug = new THREE.Mesh(armLugGeo, mats.champagneGold);
    lug.position.set(Math.cos(a) * 1.70, Math.sin(a) * 1.70, 0);
    lug.rotation.z = a;
    armillaryB.add(lug);
  }

  const armillaryC = new THREE.Group();
  const sapphBand = new THREE.Mesh(new THREE.CylinderGeometry(1.32, 1.32, 0.28, 72, 1, true), mats.smokedSapphire);
  const sapphTop = new THREE.Mesh(new THREE.TorusGeometry(1.32, 0.022, 14, 72), mats.champagneGold);
  sapphTop.rotation.x = Math.PI * 0.5;
  sapphTop.position.y = 0.14;
  const sapphBot = sapphTop.clone();
  sapphBot.position.y = -0.14;
  armillaryC.add(sapphBand, sapphTop, sapphBot);
  root.add(armillaryA, armillaryB, armillaryC);

  // 7 Orbiting Sculpted Edition Facets (Classic, Prism, Monolith, Scope, Cinema, Orbital, Spatial)
  const orbitGroup = new THREE.Group();
  orbitGroup.rotation.set(0.32, 0.0, -0.18);
  const track = new THREE.Mesh(new THREE.TorusGeometry(1.94, 0.020, 14, 108), mats.beadAluminum);
  track.rotation.x = Math.PI * 0.5;
  orbitGroup.add(track);

  const editionGeos = [
    new THREE.SphereGeometry(0.16, 24, 18),        // Classic
    new THREE.ConeGeometry(0.17, 0.30, 3),         // Prism
    new THREE.BoxGeometry(0.16, 0.32, 0.08),       // Monolith
    new THREE.TorusGeometry(0.15, 0.036, 14, 32),  // Scope
    new THREE.BoxGeometry(0.30, 0.17, 0.07),       // Cinema
    new THREE.OctahedronGeometry(0.17, 0),         // Orbital
    new THREE.IcosahedronGeometry(0.17, 0),        // Spatial
  ];
  const editionMats = [
    mats.champagneGold,
    mats.smokedSapphire,
    mats.slateTitanium,
    mats.beadAluminum,
    mats.brushedBrass,
    mats.siliconWafer,
    mats.luminousGoldStrip,
  ];
  const editionFacets = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const fMesh = new THREE.Mesh(editionGeos[i], editionMats[i]);
    fMesh.position.set(Math.cos(a) * 1.94, 0, Math.sin(a) * 1.94);
    orbitGroup.add(fMesh);
    editionFacets.push(fMesh);
  }
  root.add(orbitGroup);

  // Jewel-Like Interlocking Game-Theory Core (ZERO cheap wireframe — solid sapphire, 24k gold & luminous heart!)
  const coreOuter = new THREE.Mesh(new THREE.DodecahedronGeometry(0.72, 0), mats.smokedSapphire);
  addBevelEdges(coreOuter, coreOuter.geometry, mats.edgeChampagne);

  const coreMid = new THREE.Mesh(new THREE.IcosahedronGeometry(0.48, 0), mats.champagneGold);

  const coreHeart = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), mats.luminousGoldStrip);

  root.add(coreOuter, coreMid, coreHeart);

  return {
    root,
    armillaryA,
    armillaryB,
    armillaryC,
    orbitGroup,
    editionFacets,
    coreOuter,
    coreMid,
    coreHeart,
  };
}

/* ============================================================================
 * MASTER WORLD FACTORY — createPBRWorld(scene, renderer, options)
 * Supports time-sliced incremental construction (deferBuild: true) behind
 * opaque Slide 0 curtain + GPU pre-warm batches + zero layout-flushing reads.
 * ========================================================================== */
export function createPBRWorld(scene, renderer, options = {}) {
  const isCompactInitial = Boolean(options.isCompact);
  const deferBuild = Boolean(options.deferBuild);

  const group = new THREE.Group();
  group.name = 'last-boring-v2-pbr-world';
  if (scene) scene.add(group);

  // Physical Broncolor Studio Lighting Rig (calibrated for Three.js r169 physical light units!)
  const hemiLight = new THREE.HemisphereLight(0xf6f0e4, 0x161f30, 0.88);
  const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.45);
  keyLight.position.set(-9, 16, 16);
  const fillLight = new THREE.DirectionalLight(0xd6e6fa, 1.22);
  fillLight.position.set(13, 7, 15);
  const rimLight = new THREE.DirectionalLight(0x7ca8d6, 1.55);
  rimLight.position.set(12, 8, -14);
  const champagneGrazing = new THREE.DirectionalLight(0xe4c594, 0.95);
  champagneGrazing.position.set(-6, -5, 13);
  group.add(hemiLight, keyLight, fillLight, rimLight, champagneGrazing);

  // Shared GPU uniforms updated with zero heap allocations each frame
  const sharedUniforms = {
    uTime: { value: 0.0 },
    uProgress: { value: 0.0 },
    uTetherFade: { value: 1.0 }, // 1 = desktop lateral hairlines, 0 = portrait/compact (pins only)
    uFogColor: { value: new THREE.Color(0x060709) },
    uFogDensity: { value: 0.011 },
    uMouseRayOrigin: { value: new THREE.Vector3(0, 9999, 0) },
    uMouseRayDir: { value: new THREE.Vector3(0, 0, -1) },
  };

  let envMap = null;
  let mats = null;
  let floorMesh = null;
  let tethers = null;
  let slideRupture = null;
  let act01 = null;
  let act02 = null;
  let act03 = null;
  let act04Group = null;
  let p01Seed = null;
  let p02Gyro = null;
  let p03Flora = null;
  let p04Sonica = null;
  let p05Vr = null;
  let p06Ast = null;
  let p07Acemap = null;
  let act05 = null;
  let act06 = null;

  const zZones = [];
  let envBaker = null;

  function initEnvPrepare() {
    if (envMap || envBaker) return;
    envBaker = createStudioEnvironmentBaker(renderer);
    envBaker.prepare();
  }

  function initEnvTexture() {
    if (envMap) return;
    if (!envBaker) {
      envBaker = createStudioEnvironmentBaker(renderer);
      envBaker.prepare();
    }
    envBaker.buildTexture();
  }

  function initEnv() {
    if (envMap) return;
    if (!envBaker) {
      envBaker = createStudioEnvironmentBaker(renderer);
      envBaker.prepare();
    }
    const baked = envBaker.bake();
    envMap = baked.envMap;
    envBaker = null;
    if (scene) scene.environment = envMap;
  }

  function initMaterials() {
    initEnv();
    if (mats) return;
    mats = createMuseumMaterials(envMap);
    mats.opticalWaveguide = createOpticalWaveguideMaterial(sharedUniforms);
  }

  function initCore() {
    initMaterials();
    if (floorMesh && tethers) return;

    // Subtle Architectural Brushed-Graphite Horizon Floor (y = -3.6, z = -15 .. -530)
    const poolCoords = [
      new THREE.Vector4(3.2, -45.0, 4.2, 0.8),
      new THREE.Vector4(-3.4, -55.5, 2.4, 0.6),
      new THREE.Vector4(-1.2, -61.0, 2.4, 0.5),
      new THREE.Vector4(1.3, -66.5, 2.4, 0.7),
      new THREE.Vector4(-3.1, -96.0, 4.6, 0.35),
      new THREE.Vector4(3.0, -137.0, 4.4, 0.85),
      ...SPATIAL_ANCHORS.projects.map(
        (p, idx) => new THREE.Vector4(p.sculpturePos[0], p.sculpturePos[2], idx === 6 ? 6.5 : 4.0, idx % 2 === 0 ? 0.75 : 0.3)
      ),
      new THREE.Vector4(0.0, -418.0, 5.2, 0.65),
      new THREE.Vector4(0.0, -444.0, 5.2, 0.55),
      new THREE.Vector4(3.2, -498.0, 5.0, 0.8),
    ];
    const floorGeo = new THREE.PlaneGeometry(56, 530, 1, 1);
    floorGeo.rotateX(-Math.PI * 0.5);
    const floorMat = createHorizonFloorMaterial(sharedUniforms, poolCoords);
    floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.position.set(0, SPATIAL_ANCHORS.floorY, -272);
    floorMesh.renderOrder = -2;
    group.add(floorMesh);

    tethers = buildTetherSystem(mats, sharedUniforms);
    group.add(tethers.group);
  }

  function initAct00() {
    initCore();
    if (!slideRupture) {
      slideRupture = buildSlideRuptureMesh(sharedUniforms, isCompactInitial);
      group.add(slideRupture.mesh);
    }
  }

  function initAct01() {
    initCore();
    if (!act01) {
      act01 = buildAct01Identity(mats, sharedUniforms, isCompactInitial);
      act01.root.visible = false;
      group.add(act01.root);
      zZones.push({ obj: act01.root, zMin: -72, zMax: -28, canEaseScale: false });
    }
  }

  function initAct00And01() {
    initAct00();
    initAct01();
  }

  function initAct02And03() {
    initCore();
    if (!act02) {
      act02 = buildAct02BareMetal(mats, sharedUniforms);
      act02.root.visible = false;
      group.add(act02.root);
      zZones.push({ obj: act02.root, zMin: -105, zMax: -84, canEaseScale: true });
    }
    if (!act03) {
      act03 = buildAct03Waveguide(mats, sharedUniforms);
      act03.root.visible = false;
      group.add(act03.root);
      zZones.push({ obj: act03.root, zMin: -146, zMax: -126, canEaseScale: true });
    }
  }

  function ensureAct04Group() {
    if (!act04Group) {
      act04Group = new THREE.Group();
      act04Group.name = 'act04-seven-systems-gallery';
      group.add(act04Group);
    }
  }

  function initAct04SeedGyro() {
    initCore();
    ensureAct04Group();
    if (!p01Seed) {
      p01Seed = buildProject01SeedWafer(SPATIAL_ANCHORS.projects[0], mats, sharedUniforms);
      p01Seed.group.visible = false;
      act04Group.add(p01Seed.group);
      zZones.push({ obj: p01Seed.group, zMin: -180, zMax: -165, canEaseScale: true });
    }
    if (!p02Gyro) {
      p02Gyro = buildProject02GyroLock(SPATIAL_ANCHORS.projects[1], mats);
      p02Gyro.group.visible = false;
      act04Group.add(p02Gyro.group);
      zZones.push({ obj: p02Gyro.group, zMin: -210, zMax: -195, canEaseScale: true });
    }
  }

  function initAct04FloraSonica() {
    initCore();
    ensureAct04Group();
    if (!p03Flora) {
      p03Flora = buildProject03GlassStrata(SPATIAL_ANCHORS.projects[2], mats, sharedUniforms);
      p03Flora.group.visible = false;
      act04Group.add(p03Flora.group);
      zZones.push({ obj: p03Flora.group, zMin: -240, zMax: -225, canEaseScale: true });
    }
    if (!p04Sonica) {
      p04Sonica = buildProject04WaveTopography(SPATIAL_ANCHORS.projects[3], mats, sharedUniforms, isCompactInitial);
      p04Sonica.group.visible = false;
      act04Group.add(p04Sonica.group);
      zZones.push({ obj: p04Sonica.group, zMin: -270, zMax: -255, canEaseScale: true });
    }
  }

  function initAct04A() {
    initAct04SeedGyro();
    initAct04FloraSonica();
  }

  function initAct04VrAst() {
    initCore();
    ensureAct04Group();
    if (!p05Vr) {
      p05Vr = buildProject05LaminarRibbon(SPATIAL_ANCHORS.projects[4], mats, sharedUniforms);
      p05Vr.group.visible = false;
      act04Group.add(p05Vr.group);
      zZones.push({ obj: p05Vr.group, zMin: -300, zMax: -285, canEaseScale: true });
    }
    if (!p06Ast) {
      p06Ast = buildProject06SyntaxConstellation(SPATIAL_ANCHORS.projects[5], mats, sharedUniforms);
      p06Ast.group.visible = false;
      act04Group.add(p06Ast.group);
      zZones.push({ obj: p06Ast.group, zMin: -330, zMax: -315, canEaseScale: true });
    }
  }

  function initAct04Acemap() {
    initCore();
    ensureAct04Group();
    if (!p07Acemap) {
      p07Acemap = buildProject07AcemapCloud(SPATIAL_ANCHORS.projects[6], mats, isCompactInitial);
      p07Acemap.group.visible = false;
      act04Group.add(p07Acemap.group);
      zZones.push({ obj: p07Acemap.group, zMin: -372, zMax: -344, canEaseScale: true });
    }
  }

  function initAct05And06() {
    initCore();
    if (!act05) {
      act05 = buildAct05ResearchHelix(mats);
      act05.root.visible = false;
      group.add(act05.root);
      zZones.push({ obj: act05.root, zMin: -462, zMax: -398, canEaseScale: false });
    }
    if (!act06) {
      act06 = buildAct06Orrery(mats);
      act06.root.visible = false;
      group.add(act06.root);
      zZones.push({ obj: act06.root, zMin: -508, zMax: -488, canEaseScale: true });
    }
  }

  function initAct04BAnd0506() {
    initAct04VrAst();
    initAct04Acemap();
    initAct05And06();
  }

  function ensureAllBuilt() {
    initCore();
    initAct00And01();
    initAct02And03();
    initAct04A();
    initAct04BAnd0506();
  }

  if (!deferBuild) {
    ensureAllBuilt();
  }

  // Slide Break State & Pre-allocated Scratch Math Objects (ZERO per-frame allocations!)
  let breakTriggered = false;
  let internalBreakElapsed = 0.0;
  let currentTime = 0.0;
  let tetherFade = isCompactInitial ? 0.0 : 1.0;
  let tetherFadeInitialized = false;
  let cachedCompact = isCompactInitial;

  const scratchMat = new THREE.Matrix4();
  const scratchPos = new THREE.Vector3();
  const scratchQuat = new THREE.Quaternion();
  const scratchScale = new THREE.Vector3(1, 1, 1);
  const scratchEuler = new THREE.Euler();

  function triggerSlideBreak() {
    if (!breakTriggered) {
      breakTriggered = true;
      if (internalBreakElapsed < 0.004) internalBreakElapsed = 0.004;
    }
  }

  function resetSlideBreak() {
    breakTriggered = false;
    internalBreakElapsed = 0.0;
    if (slideRupture) {
      slideRupture.material.uniforms.uBreak.value = 0.0;
      slideRupture.material.uniforms.uFade.value = 1.0;
      slideRupture.mesh.visible = false;
    }
  }

  function getWarmupBatch(stageName) {
    if (stageName === 'act00') {
      initAct00();
      const targets = [floorMesh, tethers.group, slideRupture.mesh].filter(Boolean);
      let savedBreak = 0;
      let savedFade = 1;
      return {
        targets,
        prepare() {
          savedBreak = slideRupture.material.uniforms.uBreak.value;
          savedFade = slideRupture.material.uniforms.uFade.value;
          slideRupture.material.uniforms.uBreak.value = 0.25;
          slideRupture.material.uniforms.uFade.value = 1.0;
        },
        restore() {
          slideRupture.material.uniforms.uBreak.value = savedBreak;
          slideRupture.material.uniforms.uFade.value = savedFade;
        },
      };
    }
    if (stageName === 'act01') {
      initAct01();
      let savedPlinthScaleY = 1;
      return {
        targets: [act01.root].filter(Boolean),
        prepare() {
          savedPlinthScaleY = act01.plinthGroup.scale.y;
          act01.plinthGroup.scale.set(1, 1, 1);
        },
        restore() {
          act01.plinthGroup.scale.set(1, savedPlinthScaleY, 1);
        },
      };
    }
    if (stageName === 'act02_03') {
      initAct02And03();
      return { targets: [act02.root, act03.root].filter(Boolean) };
    }
    if (stageName === 'act04a') {
      initAct04A();
      return { targets: [p01Seed.group, p02Gyro.group, p03Flora.group, p04Sonica.group].filter(Boolean) };
    }
    if (stageName === 'act04b_06') {
      initAct04BAnd0506();
      return { targets: [p05Vr.group, p06Ast.group, p07Acemap.group, act05.root, act06.root].filter(Boolean) };
    }
    return { targets: [] };
  }

  function update(state = {}) {
    if (!mats) return;

    const dtRaw = Number.isFinite(state.dt) ? state.dt : 0.016;
    const safeDt = clamp(dtRaw, 0.0, 0.1);
    if (Number.isFinite(state.time)) {
      currentTime = state.time;
    } else {
      currentTime += safeDt;
    }

    const safeProgress = Number.isFinite(state.progress) ? clamp(state.progress, 0.0, 1.0) : 0.0;
    const extBreak = Number.isFinite(state.slideBreakAmount) ? Math.max(0.0, state.slideBreakAmount) : 0.0;

    if (typeof state.isCompact === 'boolean') {
      cachedCompact = state.isCompact;
    }

    sharedUniforms.uTime.value = currentTime;
    sharedUniforms.uProgress.value = safeProgress;

    // Sync scene exponential fog seamlessly if present
    if (scene && scene.fog) {
      if (Number.isFinite(scene.fog.density)) {
        sharedUniforms.uFogDensity.value = scene.fog.density;
      }
      if (scene.fog.color) {
        sharedUniforms.uFogColor.value.copy(scene.fog.color);
      }
    }

    // Safe 3D pointer ray update
    const ro = state.mouseRayOrigin;
    const rd = state.mouseRayDir;
    if (ro && Number.isFinite(ro.x) && Number.isFinite(ro.y) && Number.isFinite(ro.z)) {
      sharedUniforms.uMouseRayOrigin.value.set(ro.x, ro.y, ro.z);
    }
    if (rd && Number.isFinite(rd.x) && Number.isFinite(rd.y) && Number.isFinite(rd.z)) {
      const lenSq = rd.x * rd.x + rd.y * rd.y + rd.z * rd.z;
      if (lenSq > 1e-8) {
        const inv = 1.0 / Math.sqrt(lenSq);
        sharedUniforms.uMouseRayDir.value.set(rd.x * inv, rd.y * inv, rd.z * inv);
      }
    }

    // --- Act 00 Slide Rupture State Machine ---
    if (breakTriggered) {
      internalBreakElapsed += safeDt;
    }
    const animBreak = breakTriggered ? clamp(0.003 + internalBreakElapsed * 0.56, 0.0, 1.0) : 0.0;
    const effectiveBreak = Math.max(extBreak, animBreak);

    if (slideRupture) {
      if (effectiveBreak <= 0.001 || safeProgress > 0.12) {
        slideRupture.mesh.visible = false;
      } else {
        const fade = 1.0 - smoothstep(0.086, 0.114, safeProgress);
        slideRupture.material.uniforms.uBreak.value = clamp(effectiveBreak, 0.0, 1.0);
        slideRupture.material.uniforms.uFade.value = fade;
        slideRupture.mesh.visible = fade > 0.003;
      }
    }

    // Distance-based gallery culling (tight +30m forward lookahead eliminates downstream photobombing!)
    const camX = state.cameraPos && Number.isFinite(state.cameraPos.x) ? state.cameraPos.x : 0.0;
    const camY = state.cameraPos && Number.isFinite(state.cameraPos.y) ? state.cameraPos.y : 1.5;
    const camZ =
      state.cameraPos && Number.isFinite(state.cameraPos.z) ? state.cameraPos.z : 12.0 - safeProgress * 650.0;
    const inGalleryRange = safeProgress < 0.855;
    floorMesh.visible = inGalleryRange;
    tethers.group.visible = inGalleryRange;

    // Smoothly fade lateral tether hairlines + origin beads in portrait/compact mode (~0.25s)
    const tetherTarget = cachedCompact ? 0.0 : 1.0;
    if (!tetherFadeInitialized) {
      tetherFade = tetherTarget;
      tetherFadeInitialized = true;
    } else {
      tetherFade += (tetherTarget - tetherFade) * (1.0 - Math.exp(-12.0 * safeDt));
      if (Math.abs(tetherTarget - tetherFade) < 0.002) tetherFade = tetherTarget;
    }
    sharedUniforms.uTetherFade.value = tetherFade;
    tethers.lineMesh.visible = tetherFade > 0.002;
    tethers.nodeInst.visible = tetherFade > 0.002;

    for (let i = 0; i < zZones.length; i++) {
      const zItem = zZones[i];
      const vis = inGalleryRange && camZ > zItem.zMin - 42 && camZ < zItem.zMax + 30;
      zItem.obj.visible = vis;
      if (vis && zItem.canEaseScale) {
        const reveal = smoothstep(zItem.zMax + 30, zItem.zMax + 22, camZ);
        const s = 0.86 + 0.14 * reveal;
        zItem.obj.scale.set(s, s, s);
      }
    }

    if (!inGalleryRange) return;

    // --- Kinetic Horological Animations (Zero Heap Allocations) ---
    const t = currentTime;
    const floorY = SPATIAL_ANCHORS.floorY;

    // Act 01 Core rings + Milestone Plinth Hydraulic Rise (0.134 -> 0.150)
    const plinthRise = smoothstep(0.134, 0.150, safeProgress);
    if (act01 && act01.root.visible) {
      act01.innerRingGroup.rotation.x = 0.42 + Math.sin(t * 0.35) * 0.18;
      act01.innerRingGroup.rotation.y = t * 0.24;
      act01.collarGroup.rotation.y = -t * 0.18;
      act01.outerRingGroup.rotation.z = Math.sin(t * 0.22) * 0.05;

      if (plinthRise <= 0.001) {
        act01.plinthGroup.visible = false;
      } else {
        act01.plinthGroup.visible = true;
        act01.plinthGroup.scale.set(1.0, plinthRise, 1.0);
      }
    }

    // Act 02 Bare Metal harmonic instanced blade breathing, fabric hub & rising optical packet beads
    if (act02 && act02.root.visible) {
      let gsIdx = 0;
      let csIdx = 0;
      for (let i = 0; i < 8; i++) {
        const bx = act02.bladeXs[i];
        const bz = Math.sin(t * 1.1 + i * 0.65) * 0.048;
        scratchMat.makeTranslation(bx, 0.34, bz);
        act02.bladeBodyInst.setMatrixAt(i, scratchMat);
        scratchMat.makeTranslation(bx, 0.34, bz + 0.92);
        act02.bladeFaceInst.setMatrixAt(i, scratchMat);
        scratchMat.makeTranslation(bx, 0.39, bz);
        act02.bladeWindowInst.setMatrixAt(i, scratchMat);
        scratchMat.makeTranslation(bx, 0.17, bz + 0.95);
        act02.bladeLatchInst.setMatrixAt(i, scratchMat);
        scratchMat.makeTranslation(bx, 0.50, bz + 0.94);
        if (i % 3 === 0) act02.bladeGoldSlitInst.setMatrixAt(gsIdx++, scratchMat);
        else act02.bladeCobaltSlitInst.setMatrixAt(csIdx++, scratchMat);
      }
      act02.bladeBodyInst.instanceMatrix.needsUpdate = true;
      act02.bladeFaceInst.instanceMatrix.needsUpdate = true;
      act02.bladeWindowInst.instanceMatrix.needsUpdate = true;
      act02.bladeLatchInst.instanceMatrix.needsUpdate = true;
      act02.bladeGoldSlitInst.instanceMatrix.needsUpdate = true;
      act02.bladeCobaltSlitInst.instanceMatrix.needsUpdate = true;

      act02.crownHub.rotation.y = t * 0.45;
      act02.crossbar.rotation.z = t * 0.16;
      for (let i = 0; i < 16; i++) {
        const [rx, rz] = act02.riserCoords[i];
        const frac = ((t * 0.42 + i * 0.19) % 1.0 + 1.0) % 1.0;
        const py = act02.tierY[0] + 0.15 + frac * 3.30;
        scratchMat.makeTranslation(rx, py, rz);
        act02.riserPacketInst.setMatrixAt(i, scratchMat);
      }
      act02.riserPacketInst.instanceMatrix.needsUpdate = true;
    }

    // Act 03 CME U4 timing balance wheel & 27 turbulent->laminar physical golden photon beads
    if (act03 && act03.root.visible) {
      act03.balanceWheel.rotation.z = Math.sin(t * 1.8) * 0.28 + t * 0.25;
      for (let pIdx = 0; pIdx < 27; pIdx++) {
        const lane = pIdx % 9;
        const slot = Math.floor(pIdx / 9);
        const ly = ((lane % 3) - 1) * 0.42;
        const lz = (Math.floor(lane / 3) - 1) * 0.38;
        const u = ((t * 0.28 + slot / 3.0 + (lane % 3) * 0.08) % 1.0 + 1.0) % 1.0;
        const px = -2.35 + u * 4.85;
        const spread = 1.0 + 0.46 * (1.0 - smoothstep(0.0, 0.5, u));
        const turb = smoothstep(0.50, 0.12, u);
        const jy = Math.sin(u * 36.0 - t * 5.2 + lane * 1.7) * 0.13 * turb;
        const jz = Math.cos(u * 28.0 - t * 4.4 + lane * 2.1) * 0.08 * turb;
        scratchPos.set(px, ly * spread + jy, lz * spread + jz);
        scratchQuat.identity();
        const sc = smoothstep(0.0, 0.06, u) * smoothstep(1.0, 0.94, u);
        scratchScale.set(sc, sc, sc);
        scratchMat.compose(scratchPos, scratchQuat, scratchScale);
        act03.photonInst.setMatrixAt(pIdx, scratchMat);
      }
      act03.photonInst.instanceMatrix.needsUpdate = true;
    }

    // Act 04 Seven Systems Kinetic Motion
    if (p01Seed && p01Seed.group.visible) {
      p01Seed.tiltGroup.rotation.y = 0.36 + Math.sin(t * 0.45) * 0.08;
      p01Seed.healLoop.rotation.z = t * 0.16;
      const uJewel = ((t * 0.22) % 1.0 + 1.0) % 1.0;
      p01Seed.healCurve.getPointAt(uJewel, p01Seed.healJewel.position);
      p01Seed.healJewel.rotation.y = t * 1.6;
    }
    if (p02Gyro && p02Gyro.group.visible) {
      p02Gyro.ring1.rotation.x = t * 0.36;
      p02Gyro.ring1.rotation.y = Math.sin(t * 0.28) * 0.35;
      p02Gyro.ring2.rotation.y = -t * 0.52;
      p02Gyro.ring3.rotation.x = t * 0.68;
      p02Gyro.vaultCore.rotation.y = -t * 0.42;
      p02Gyro.vaultCore.rotation.z = t * 0.31;
    }
    if (p03Flora && p03Flora.group.visible) {
      for (let i = 0; i < p03Flora.strataMeshes.length; i++) {
        p03Flora.strataMeshes[i].position.y =
          (-1.18 + i * 0.786) + Math.sin(t * 0.85 + i * 0.9) * 0.032;
      }
    }
    if (p05Vr && p05Vr.group.visible) {
      p05Vr.gateRingGroup.rotation.z = t * 0.34;
    }
    if (p06Ast && p06Ast.group.visible) {
      p06Ast.rootNode.rotation.y = t * 0.4;
      p06Ast.rootNode.rotation.x = t * 0.25;
      p06Ast.constellation.rotation.y = Math.sin(t * 0.25) * 0.08;
      p06Ast.astroOuter.rotation.z = t * 0.12;
      p06Ast.astroInner.rotation.y = -t * 0.16;
    }
    if (p07Acemap && p07Acemap.group.visible) {
      p07Acemap.crystalInst.rotation.z = Math.sin(t * 0.14) * 0.035;
    }

    // Act 05 Research Helix near-camera collar cull so bottom bar stays spotless
    if (act05 && act05.root.visible && act05.collars) {
      for (let i = 0; i < act05.collars.length; i++) {
        const col = act05.collars[i];
        const dz = camZ - col.position.z;
        col.visible = dz > 8.8;
      }
    }

    // Act 06 Watchmaker Armillary Orrery & 7 Edition Facets
    if (act06 && act06.root.visible) {
      act06.armillaryA.rotation.x = 0.48 + Math.sin(t * 0.24) * 0.15;
      act06.armillaryA.rotation.y = t * 0.18;
      act06.armillaryB.rotation.y = -t * 0.28;
      act06.armillaryB.rotation.z = 0.36 + Math.cos(t * 0.21) * 0.14;
      act06.armillaryC.rotation.x = -0.35 + t * 0.22;

      act06.orbitGroup.rotation.y = t * 0.26;
      for (let i = 0; i < act06.editionFacets.length; i++) {
        const f = act06.editionFacets[i];
        f.rotation.y = t * 0.75 + i;
        f.rotation.x = t * 0.45 + i * 0.5;
      }

      act06.coreOuter.rotation.y = -t * 0.32;
      act06.coreOuter.rotation.x = t * 0.21;
      act06.coreMid.rotation.y = t * 0.48;
      act06.coreMid.rotation.z = -t * 0.35;
      act06.coreHeart.rotation.y = -t * 0.65;
    }

    // Subtle jewel-pin breathing, near- & far-distance culling & lockstep maxProgress fade!
    for (let i = 0; i < tethers.targetPins.length; i++) {
      const tp = tethers.targetPins[i];
      let progVis = tp.minProgress > 0 ? smoothstep(tp.minProgress, tp.minProgress + 0.016, safeProgress) : 1.0;
      if (tp.maxProgress < 1.5) {
        progVis *= 1.0 - smoothstep(tp.maxProgress - 0.012, tp.maxProgress, safeProgress);
      }
      const py = tp.riseFromFloor ? floorY + (tp.pos[1] - floorY) * plinthRise : tp.pos[1];
      const dz = camZ - tp.pos[2];
      const dist = Math.hypot(tp.pos[0] - camX, py - camY, dz);
      const nearVis = smoothstep(4.8, 9.2, dist) * smoothstep(2.8, 6.5, dz);
      const farVis = 1.0 - smoothstep(25.0, 34.0, dist);
      const gate = progVis * nearVis * farVis;

      scratchPos.set(tp.pos[0], py, tp.pos[2]);
      scratchEuler.set(0.35, t * 0.9 + tp.phase * 6.28, 0.25);
      scratchQuat.setFromEuler(scratchEuler);

      const pulse = gate * (1.0 + 0.14 * Math.sin(t * 2.4 + tp.phase * 6.28));
      scratchScale.set(pulse, pulse, pulse);
      scratchMat.compose(scratchPos, scratchQuat, scratchScale);
      tethers.pinInst.setMatrixAt(i, scratchMat);

      const haloPulse = gate * (1.0 + 0.22 * Math.sin(t * 2.4 + tp.phase * 6.28));
      scratchScale.set(haloPulse, haloPulse, haloPulse);
      scratchMat.compose(scratchPos, scratchQuat, scratchScale);
      tethers.haloInst.setMatrixAt(i, scratchMat);
    }
    tethers.pinInst.instanceMatrix.needsUpdate = true;
    tethers.haloInst.instanceMatrix.needsUpdate = true;

    if (tethers.nodeInst.visible) {
      for (let i = 0; i < tethers.originNodes.length; i++) {
        const nd = tethers.originNodes[i];
        let progVis = nd.minProgress > 0 ? smoothstep(nd.minProgress, nd.minProgress + 0.016, safeProgress) : 1.0;
        if (nd.maxProgress < 1.5) {
          progVis *= 1.0 - smoothstep(nd.maxProgress - 0.012, nd.maxProgress, safeProgress);
        }
        const ny = nd.riseFromFloor ? floorY + (nd.pos[1] - floorY) * plinthRise : nd.pos[1];
        const dz = camZ - nd.pos[2];
        const dist = Math.hypot(nd.pos[0] - camX, ny - camY, dz);
        const nearVis = smoothstep(4.8, 9.2, dist) * smoothstep(2.8, 6.5, dz);
        const gate = tetherFade * progVis * nearVis * (1.0 - smoothstep(25.0, 34.0, dist));

        scratchPos.set(nd.pos[0], ny, nd.pos[2]);
        scratchQuat.identity();
        scratchScale.set(gate, gate, gate);
        scratchMat.compose(scratchPos, scratchQuat, scratchScale);
        tethers.nodeInst.setMatrixAt(i, scratchMat);
      }
      tethers.nodeInst.instanceMatrix.needsUpdate = true;
    }
  }

  return {
    group,
    get envMap() {
      return envMap;
    },
    initEnvPrepare,
    initEnvTexture,
    initEnv,
    initMaterials,
    initCore,
    initAct00,
    initAct01,
    initAct00And01,
    initAct02And03,
    initAct04SeedGyro,
    initAct04FloraSonica,
    initAct04A,
    initAct04VrAst,
    initAct04Acemap,
    initAct05And06,
    initAct04BAnd0506,
    ensureAllBuilt,
    getWarmupBatch,
    update,
    triggerSlideBreak,
    resetSlideBreak,
  };
}
