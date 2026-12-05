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
  bakeStudioEnvironment,
  createMuseumMaterials,
  createSlideShardMaterial,
  createHorizonFloorMaterial,
  createFerroTitaniumMaterial,
  createWaveTopographyMaterial,
  createLaminarRibbonMaterial,
  createTetherHairlineMaterial,
  createOpticalWaveguideMaterial,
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
  tintArr,
  pts,
  originFade,
  phase,
  minProgress,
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
      tintArr.push(color.r, color.g, color.b, color.r, color.g, color.b);
    }
  }
}

/* ============================================================================
 * ACT 00 — 8,800 EXTRUDED 3D PORCELAIN-AND-SILICON SLIDE SHARDS (13.976 × 8.735)
 * ========================================================================== */
function buildSlideRuptureMesh(sharedUniforms) {
  const { width, height, pos } = SPATIAL_ANCHORS.slideSlab;
  const cols = 80;
  const rows = 55;
  const shardCount = cols * rows * 2; // 8,800 3D extruded prism shards!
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
  const tintArr = [];

  const targetPins = []; // { pos: [x,y,z], phase, minProgress, riseFromFloor }
  const originNodes = []; // { pos: [x,y,z], minProgress, riseFromFloor }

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
      tintArr,
      waypoints,
      originFade,
      phase,
      minProgress,
      col
    );

    targetPins.push({ pos: target, phase, minProgress, riseFromFloor });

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
        riseFromFloor,
      });
    } else {
      originNodes.push({ pos: waypoints[0], minProgress, riseFromFloor });
    }

    // Add micro-joint beads at interior inflection elbows
    for (let w = 1; w < waypoints.length - 1; w++) {
      originNodes.push({ pos: waypoints[w], minProgress, riseFromFloor });
    }
  };

  // 1. Act 01 Identity Core + 3 Milestone vertical risers (gated until progress > 0.134!)
  registerTether(
    SPATIAL_ANCHORS.identityCore.tetherOrigin,
    SPATIAL_ANCHORS.identityCore.tetherTarget,
    '#d8b98a',
    0.0,
    0.05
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

  // 2. Act 02 Bare Metal main tether + 3 tierCallouts (pos -> pin)
  registerTether(
    SPATIAL_ANCHORS.bareMetal.tetherOrigin,
    SPATIAL_ANCHORS.bareMetal.tetherTarget,
    '#7ca8d6',
    0.0,
    0.22
  );
  SPATIAL_ANCHORS.bareMetal.tierCallouts.forEach((tc, idx) => {
    registerTether(tc.pos, tc.pin, idx === 1 ? '#d8b98a' : '#7ca8d6', 1.0, 0.31 + idx * 0.19);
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
function buildAct01Identity(mats, sharedUniforms) {
  const root = new THREE.Group();
  root.name = 'act01-identity-core';

  const coreGroup = new THREE.Group();
  const sp = SPATIAL_ANCHORS.identityCore.sculpturePos;
  coreGroup.position.set(sp[0], sp[1], sp[2]);

  // Liquid ferro-titanium & iridescent silicon sphere
  const sphereGeo = new THREE.IcosahedronGeometry(1.38, 48);
  const sphereMat = createFerroTitaniumMaterial(sharedUniforms);
  const sphereMesh = new THREE.Mesh(sphereGeo, sphereMat);
  coreGroup.add(sphereMesh);

  // Outer machined 24k champagne vernier ring (R = 1.89m -> passes right through tetherTarget [1.35, 1.55, -44.6]!)
  const outerRingGroup = new THREE.Group();
  // Angle ring slightly so local [-1.85, 0, +0.4] aligns cleanly with tetherTarget
  outerRingGroup.rotation.y = Math.atan2(0.4, 1.85);
  const outerRingGeo = new THREE.TorusGeometry(1.89, 0.018, 16, 128);
  const outerRingMesh = new THREE.Mesh(outerRingGeo, mats.champagneGold);
  outerRingGroup.add(outerRingMesh);
  outerRingGroup.add(createVernierTickRing(1.89, 72, 0.035, 0.045, mats.edgeChampagne, 'xy'));
  coreGroup.add(outerRingGroup);

  // Inner counter-precessing brushed-titanium & silicon-cobalt gimbal ring
  const innerRingGroup = new THREE.Group();
  const innerRingGeo = new THREE.TorusGeometry(1.64, 0.022, 16, 112);
  const innerRingMesh = new THREE.Mesh(innerRingGeo, mats.slateTitanium);
  innerRingGroup.add(innerRingMesh);
  innerRingGroup.add(createVernierTickRing(1.64, 48, 0.025, 0.035, mats.edgeCobalt, 'xy'));

  // 4 precision counterweight jewel lugs on inner ring
  const lugGeo = new THREE.BoxGeometry(0.09, 0.05, 0.06);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const lug = new THREE.Mesh(lugGeo, mats.champagneGold);
    lug.position.set(Math.cos(a) * 1.64, Math.sin(a) * 1.64, 0);
     lug.rotation.z = a;
    innerRingGroup.add(lug);
  }
  coreGroup.add(innerRingGroup);

  // Smoked-sapphire equatorial optical collar
  const collarGroup = new THREE.Group();
  const collarGeo = new THREE.CylinderGeometry(1.54, 1.54, 0.14, 72, 1, true);
  const collarMesh = new THREE.Mesh(collarGeo, mats.smokedSapphire);
  collarGroup.add(collarMesh);
  const collarRimGeo = new THREE.TorusGeometry(1.54, 0.009, 10, 96);
  const rimTop = new THREE.Mesh(collarRimGeo, mats.beadAluminum);
  rimTop.rotation.x = Math.PI * 0.5;
  rimTop.position.y = 0.07;
  const rimBot = rimTop.clone();
  rimBot.position.y = -0.07;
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

  SPATIAL_ANCHORS.identityCore.milestones.forEach((m) => {
    const topY = m.pos[1] - 1.08;
    const h = Math.max(0.8, topY - floorY);
    const localCenterY = h * 0.5;

    const col = new THREE.Group();
    col.position.set(m.plinthPos[0], 0, m.plinthPos[2]);
    col.rotation.y = m.rot[1];

    // Inner matte brushed-titanium structural core
    const coreColGeo = new THREE.BoxGeometry(0.68, h - 0.06, 0.42);
    const coreCol = new THREE.Mesh(coreColGeo, mats.plinthMetal);
    coreCol.position.y = localCenterY;
    col.add(coreCol);
    addBevelEdges(coreCol, coreColGeo, mats.edgeCobalt);

    // Outer chamfered smoked-sapphire architectural sleeve
    const glassGeo = new THREE.BoxGeometry(0.88, h, 0.58);
    const glassSleeve = new THREE.Mesh(glassGeo, mats.smokedSapphire);
    glassSleeve.position.y = localCenterY;
    col.add(glassSleeve);
    addBevelEdges(glassSleeve, glassGeo, mats.edgeChampagne);

    // Precision 24k champagne-gold & bead-blasted aluminum top datum crown
    const capGeo = new THREE.BoxGeometry(0.96, 0.045, 0.64);
    const cap = new THREE.Mesh(capGeo, mats.champagneGold);
    cap.position.y = h;
    col.add(cap);

    // Grounded titanium base footpad on horizon floor
    const basePadGeo = new THREE.BoxGeometry(1.12, 0.05, 0.78);
    const basePad = new THREE.Mesh(basePadGeo, mats.slateTitanium);
    basePad.position.y = 0.025;
    col.add(basePad);

    plinthGroup.add(col);
    curvePoints.push(new THREE.Vector3(m.plinthPos[0], h, m.plinthPos[2]));
  });

  // Sweeping champagne trajectory filament linking SJTU -> UCLA -> Google -> Identity Core
  curvePoints.reverse();
  curvePoints.push(new THREE.Vector3(sp[0] - 1.4, sp[1] - 0.9 - floorY, sp[2] + 0.3));
  const trajCurve = new THREE.CatmullRomCurve3(curvePoints);
  const trajGeo = new THREE.TubeGeometry(trajCurve, 96, 0.011, 8, false);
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

  // 4 corner CNC-machined structural alignment columns uniting the exploded 3-tier stack
  const postGeo = new THREE.CylinderGeometry(0.032, 0.032, 3.85, 16);
  const postOffsets = [
    [-1.28, -0.92],
    [1.28, -0.92],
    [-1.28, 0.92],
    [1.28, 0.92],
  ];
  for (const [px, pz] of postOffsets) {
    const post = new THREE.Mesh(postGeo, mats.slateTitanium);
    post.position.set(px, 0.15, pz);
    root.add(post);
  }

  // --- TIER 01: HOST & DEDICATED SILICON SLED (localY = -1.55) ---
  const tier1 = new THREE.Group();
  tier1.position.y = tierY[0];

  const sledGeo = new THREE.BoxGeometry(2.85, 0.18, 2.15);
  const sled = new THREE.Mesh(sledGeo, mats.darkTitanium);
  tier1.add(sled);
  addBevelEdges(sled, sledGeo, mats.edgeChampagne);

  // Left callout docking rail reaching [-4.1, -1.35, -94.5] -> local [-1.0, 0, +1.5]
  const rail1Geo = new THREE.BoxGeometry(0.55, 0.045, 0.95);
  const rail1 = new THREE.Mesh(rail1Geo, mats.beadAluminum);
  rail1.position.set(-1.12, 0.02, 1.05);
  tier1.add(rail1);

  // Dual exposed iridescent silicon processor dies + 24k gold IHS retention frames
  const socketGeo = new THREE.BoxGeometry(0.76, 0.06, 0.76);
  const dieGeo = new THREE.BoxGeometry(0.52, 0.085, 0.52);
  for (const sx of [-0.58, 0.58]) {
    const socket = new THREE.Mesh(socketGeo, mats.champagneGold);
    socket.position.set(sx, 0.11, -0.12);
    const die = new THREE.Mesh(dieGeo, mats.siliconWafer);
    die.position.set(sx, 0.135, -0.12);
    tier1.add(socket, die);
    addBevelEdges(die, dieGeo, mats.edgeCobalt);
  }

  // 40 precision-skived aluminum/copper heatsink fins (single InstancedMesh!)
  const finGeo = new THREE.BoxGeometry(0.016, 0.26, 0.68);
  const finInst = new THREE.InstancedMesh(finGeo, mats.beadAluminum, 40);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < 40; i++) {
    const bank = i < 20 ? -0.58 : 0.58;
    const localIdx = i % 20;
    const fx = bank - 0.34 + (localIdx / 19) * 0.68;
    m4.makeTranslation(fx, 0.24, -0.72);
    finInst.setMatrixAt(i, m4);
  }
  finInst.instanceMatrix.needsUpdate = true;
  tier1.add(finInst);

  // Etched 24k gold PCIe / NVMe differential trace lanes on front I/O deck
  const laneGeo = new THREE.BoxGeometry(0.022, 0.018, 0.78);
  for (let i = 0; i < 14; i++) {
    const lane = new THREE.Mesh(laneGeo, i % 3 === 0 ? mats.champagneGold : mats.copperGold);
    lane.position.set(-0.98 + i * 0.15, 0.10, 0.62);
    tier1.add(lane);
  }
  root.add(tier1);

  // --- TIER 02: FLEET LIFECYCLE ORCHESTRATION MATRIX (localY = +0.15) ---
  const tier2 = new THREE.Group();
  tier2.position.y = tierY[1];

  const frame2Geo = new THREE.BoxGeometry(2.92, 0.09, 2.08);
  const frame2 = new THREE.Mesh(frame2Geo, mats.slateTitanium);
  tier2.add(frame2);
  addBevelEdges(frame2, frame2Geo, mats.edgeCobalt);

  // Right main tether docking bracket reaching [-1.4, 0.9, -95.4] -> local [+1.7, +0.7, +0.6]
  const rightWingGeo = new THREE.BoxGeometry(0.62, 0.06, 0.85);
  const rightWing = new THREE.Mesh(rightWingGeo, mats.champagneGold);
  rightWing.position.set(1.48, 0.55, 0.56);
  const rightStanchionGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.56, 12);
  const rightStanchion = new THREE.Mesh(rightStanchionGeo, mats.beadAluminum);
  rightStanchion.position.set(1.32, 0.28, 0.56);
  tier2.add(rightWing, rightStanchion);

  // 8 hot-swap anodized titanium compute blades that breathe subtly in update()
  const blades = [];
  const bladeBodyGeo = new THREE.BoxGeometry(0.24, 0.42, 1.66);
  const bladeWindowGeo = new THREE.BoxGeometry(0.26, 0.14, 1.24);
  const bladeLatchGeo = new THREE.BoxGeometry(0.20, 0.06, 0.08);

  for (let i = 0; i < 8; i++) {
    const bGroup = new THREE.Group();
    const bx = -1.12 + i * 0.32;
    bGroup.position.set(bx, 0.28, 0);

    const body = new THREE.Mesh(bladeBodyGeo, mats.darkTitanium);
    addBevelEdges(body, bladeBodyGeo, mats.edgeChampagne);
    const glassWin = new THREE.Mesh(bladeWindowGeo, mats.smokedSapphire);
    glassWin.position.y = 0.04;
    const latch = new THREE.Mesh(bladeLatchGeo, mats.champagneGold);
    latch.position.set(0, -0.14, 0.85);

    bGroup.add(body, glassWin, latch);
    tier2.add(bGroup);
    blades.push(bGroup);
  }
  root.add(tier2);

  // --- TIER 03: END-TO-END DETERMINISTIC FABRIC CANOPY (localY = +1.85) ---
  const tier3 = new THREE.Group();
  tier3.position.y = tierY[2];

  const canopyGlassGeo = new THREE.BoxGeometry(2.96, 0.11, 2.12);
  const canopyGlass = new THREE.Mesh(canopyGlassGeo, mats.smokedSapphire);
  tier3.add(canopyGlass);
  addBevelEdges(canopyGlass, canopyGlassGeo, mats.edgeChampagne);

  const crossbarGeo = new THREE.TorusGeometry(0.84, 0.028, 14, 72);
  const crossbar = new THREE.Mesh(crossbarGeo, mats.brushedBrass);
  crossbar.rotation.x = Math.PI * 0.5;
  crossbar.position.y = 0.12;
  tier3.add(crossbar);

  const crownHubGeo = new THREE.OctahedronGeometry(0.22, 0);
  const crownHub = new THREE.Mesh(crownHubGeo, mats.siliconWafer);
  crownHub.position.y = 0.18;
  tier3.add(crownHub);
  root.add(tier3);

  // 16 Calm Vertical Optical Risers (crystal waveguides + laminar light pulses across Tiers 01..03)
  const riserTubeGeo = new THREE.CylinderGeometry(0.012, 0.012, 3.4, 8);
  const riserInst = new THREE.InstancedMesh(riserTubeGeo, mats.clearCrystal, 16);
  const riserVerts = [];
  const riserU = [];
  const riserPhase = [];
  const riserCol = [];
  const cGold = new THREE.Color(0xd8b98a);
  const cCob = new THREE.Color(0x7ca8d6);

  for (let i = 0; i < 16; i++) {
    const col = i % 4;
    const row = Math.floor(i / 4);
    const rx = -0.96 + col * 0.64;
    const rz = -0.66 + row * 0.44;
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
  root.add(riserInst);

  const riserPulseGeo = new THREE.BufferGeometry();
  riserPulseGeo.setAttribute('position', new THREE.Float32BufferAttribute(riserVerts, 3));
  riserPulseGeo.setAttribute('aParamU', new THREE.Float32BufferAttribute(riserU, 1));
  riserPulseGeo.setAttribute('aLanePhase', new THREE.Float32BufferAttribute(riserPhase, 1));
  riserPulseGeo.setAttribute('aColor', new THREE.Float32BufferAttribute(riserCol, 3));
  const riserPulseMat = createOpticalWaveguideMaterial(sharedUniforms);
  root.add(new THREE.LineSegments(riserPulseGeo, riserPulseMat));

  return { root, blades, crownHub, crossbar };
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

  // Central Precision Gate: Smoked-Sapphire Collimator Prism + Machined-Brass Aperture
  const gateGroup = new THREE.Group();
  const prismGeo = new THREE.BoxGeometry(0.28, 1.85, 1.65);
  const prism = new THREE.Mesh(prismGeo, mats.smokedSapphire);
  gateGroup.add(prism);
  addBevelEdges(prism, prismGeo, mats.edgeChampagne);

  const gateFrameGeo = new THREE.TorusGeometry(1.18, 0.042, 18, 64);
  const gateFrame = new THREE.Mesh(gateFrameGeo, mats.brushedBrass);
  gateFrame.rotation.y = Math.PI * 0.5;
  gateGroup.add(gateFrame);

  const balanceWheel = new THREE.Group();
  balanceWheel.rotation.y = Math.PI * 0.5;
  const wheelRing = new THREE.Mesh(new THREE.TorusGeometry(0.94, 0.02, 14, 64), mats.champagneGold);
  balanceWheel.add(wheelRing);
  balanceWheel.add(createVernierTickRing(0.94, 60, 0.03, 0.04, mats.edgeChampagne, 'xy'));
  gateGroup.add(balanceWheel);
  root.add(gateGroup);

  // Input Funnel Collar at localX = -1.52 (docks with tetherTarget [1.5, 0.95, -136.5]!)
  const inputRingGeo = new THREE.TorusGeometry(0.88, 0.026, 14, 56);
  const inputRing = new THREE.Mesh(inputRingGeo, mats.slateTitanium);
  inputRing.rotation.y = Math.PI * 0.5;
  inputRing.position.set(-1.52, 0.08, 0.14);
  root.add(inputRing);

  // Output Laminar Collimator Collar at localX = +1.72
  const outRingGeo = new THREE.TorusGeometry(0.68, 0.026, 14, 56);
  const outRing = new THREE.Mesh(outRingGeo, mats.champagneGold);
  outRing.rotation.y = Math.PI * 0.5;
  outRing.position.set(1.72, 0.0, 0.0);
  root.add(outRing);

  // 4 Smoked-Sapphire & Titanium Horizontal Guide Rails spanning [-1.85 .. +1.95]
  const railGeo = new THREE.CylinderGeometry(0.018, 0.018, 3.85, 12);
  railGeo.rotateZ(Math.PI * 0.5);
  const railCoords = [
    [0.64, 0.52],
    [-0.64, 0.52],
    [0.64, -0.52],
    [-0.64, -0.52],
  ];
  for (const [ry, rz] of railCoords) {
    const rMesh = new THREE.Mesh(railGeo, mats.beadAluminum);
    rMesh.position.set(0.05, ry, rz);
    root.add(rMesh);
  }

  // 9 Optical Waveguide Channels: Turbulent market bursts (x < 0) -> Deterministic U4 pulses (x > 0)!
  const verts = [];
  const uArr = [];
  const phaseArr = [];
  const colArr = [];
  const gold = new THREE.Color(0xd8b98a);
  const ivory = new THREE.Color(0xf3efe6);

  for (let lane = 0; lane < 9; lane++) {
    const ly = ((lane % 3) - 1) * 0.34;
    const lz = (Math.floor(lane / 3) - 1) * 0.32;
    const segments = 84;
    const c = lane === 4 ? ivory : gold;
    for (let s = 0; s < segments; s++) {
      const u0 = s / segments;
      const u1 = (s + 1) / segments;
      const x0 = -2.05 + u0 * 4.2;
      const x1 = -2.05 + u1 * 4.2;
      // Funnel convergence from wider upstream spread into tight U4 parallel lanes
      const spread0 = 1.0 + 0.45 * (1.0 - smoothstep(0.0, 0.5, u0));
      const spread1 = 1.0 + 0.45 * (1.0 - smoothstep(0.0, 0.5, u1));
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

  const waveMat = createOpticalWaveguideMaterial(sharedUniforms);
  const waveLines = new THREE.LineSegments(waveGeo, waveMat);
  root.add(waveLines);

  return { root, balanceWheel };
}

/* ============================================================================
 * ACT 04 — SEVEN OPEN KINETIC MUSEUM SCULPTURES (SPATIAL_ANCHORS.projects)
 * ========================================================================== */
function buildProject01SeedWafer(proj, mats, sharedUniforms) {
  const g = new THREE.Group();
  g.position.set(proj.sculpturePos[0], proj.sculpturePos[1], proj.sculpturePos[2]);

  const tiltGroup = new THREE.Group();
  tiltGroup.rotation.set(0.24, 0.28, -0.06);

  // Precision-milled ISO-7816 Notched 3D SIM Silicon Wafer Shape (2.45m × 1.62m)
  const w = 1.22;
  const h = 0.81;
  const notch = 0.34;
  const simShape = new THREE.Shape();
  simShape.moveTo(-w, -h);
  simShape.lineTo(w - notch, -h);
  simShape.lineTo(w, -h + notch);
  simShape.lineTo(w, h);
  simShape.lineTo(-w, h);
  simShape.closePath();

  const waferGeo = new THREE.ExtrudeGeometry(simShape, {
    depth: 0.085,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.018,
    bevelSegments: 3,
  });
  waferGeo.center();
  const waferMesh = new THREE.Mesh(waferGeo, mats.siliconWafer);
  tiltGroup.add(waferMesh);
  addBevelEdges(waferMesh, waferGeo, mats.edgeChampagne);

  // 8 Sculpted 24k Champagne-Gold Contact Pads (C1..C8) hovering exploded above silicon die
  const padGeo = new THREE.BoxGeometry(0.36, 0.24, 0.028);
  const padCoords = [
    [-0.56, 0.34], [-0.56, 0.0], [-0.56, -0.34],
    [0.0, 0.34],                  [0.0, -0.34],
    [0.56, 0.34],  [0.56, 0.0],  [0.56, -0.34],
  ];
  for (const [px, py] of padCoords) {
    const pad = new THREE.Mesh(padGeo, mats.champagneGold);
    pad.position.set(px, py, 0.11);
    tiltGroup.add(pad);
    addBevelEdges(pad, padGeo, mats.edgeIvoryFaint);
  }

  // Central SIM Applet Security Die
  const dieGeo = new THREE.BoxGeometry(0.38, 0.38, 0.045);
  const die = new THREE.Mesh(dieGeo, mats.obsidianCeramic);
  die.position.set(0, 0, 0.09);
  tiltGroup.add(die);
  addBevelEdges(die, dieGeo, mats.edgeCobalt);

  g.add(tiltGroup);

  // Outer Brushed-Titanium Caliper Arc docking at tetherTarget [-1.8, 1.35, -172.6] (local [+1.7, 0, +0.4])
  const arcRing = new THREE.Mesh(new THREE.TorusGeometry(1.74, 0.018, 14, 96), mats.slateTitanium);
  arcRing.rotation.y = -0.23;
  g.add(arcRing);

  // Self-Healing 5G Optical Arc Loop overarching the SIM wafer
  const healCurvePts = [];
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    healCurvePts.push(
      new THREE.Vector3(
        Math.cos(a) * 1.48,
        Math.sin(a) * 1.05 + 0.18 * Math.sin(a * 2.0),
        Math.sin(a) * 0.55
      )
    );
  }
  const verts = [];
  const uArr = [];
  const phaseArr = [];
  const colArr = [];
  const gold = new THREE.Color(0xd8b98a);
  for (let i = 0; i < healCurvePts.length - 1; i++) {
    const p0 = healCurvePts[i];
    const p1 = healCurvePts[i + 1];
    verts.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z);
    uArr.push(0.54 + (i / 48) * 0.44, 0.54 + ((i + 1) / 48) * 0.44);
    phaseArr.push(0.1, 0.1);
    colArr.push(gold.r, gold.g, gold.b, gold.r, gold.g, gold.b);
  }
  const healGeo = new THREE.BufferGeometry();
  healGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  healGeo.setAttribute('aParamU', new THREE.Float32BufferAttribute(uArr, 1));
  healGeo.setAttribute('aLanePhase', new THREE.Float32BufferAttribute(phaseArr, 1));
  healGeo.setAttribute('aColor', new THREE.Float32BufferAttribute(colArr, 3));
  const healLoop = new THREE.LineSegments(healGeo, createOpticalWaveguideMaterial(sharedUniforms));
  g.add(healLoop);

  return { group: g, tiltGroup, healLoop };
}

function buildProject02GyroLock(proj, mats) {
  const g = new THREE.Group();
  g.position.set(proj.sculpturePos[0], proj.sculpturePos[1], proj.sculpturePos[2]);

  // Stationary graduated stator ring docking at tetherTarget [1.8, 1.45, -202.6] (local [-1.7, 0, +0.4])
  const stator = new THREE.Group();
  stator.rotation.y = Math.atan2(0.4, 1.7);
  stator.add(new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.022, 16, 108), mats.slateTitanium));
  stator.add(createVernierTickRing(1.75, 72, 0.035, 0.045, mats.edgeCobalt, 'xy'));
  g.add(stator);

  // 3 Nested Counter-Rotating Horological & Sapphire Gyroscopic Lock Rings
  const ring1 = new THREE.Group();
  ring1.add(new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.036, 18, 96), mats.darkTitanium));
  ring1.add(new THREE.Mesh(new THREE.TorusGeometry(1.37, 0.012, 12, 96), mats.champagneGold));

  const ring2 = new THREE.Group();
  ring2.add(new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.032, 18, 84), mats.beadAluminum));
  ring2.add(createVernierTickRing(1.08, 48, 0.03, 0.03, mats.edgeChampagne, 'xy'));

  const ring3 = new THREE.Group();
  const sapphRing = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.78, 0.16, 64, 1, true), mats.smokedSapphire);
  ring3.add(sapphRing);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.012, 10, 64), mats.champagneGold);
  rim.rotation.x = Math.PI * 0.5;
  ring3.add(rim);

  // Precision Laser Auth Plane + Central Cryptographic Vault Core
  const authDiscGeo = new THREE.CircleGeometry(0.74, 48);
  const authDiscMat = new THREE.MeshBasicMaterial({
    color: 0x7ca8d6,
    transparent: true,
    opacity: 0.14,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const authDisc = new THREE.Mesh(authDiscGeo, authDiscMat);
  ring3.add(authDisc);

  const vaultCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 1), mats.siliconWafer);
  addBevelEdges(vaultCore, vaultCore.geometry, mats.edgeChampagne);

  ring2.add(ring3);
  ring1.add(ring2);
  g.add(ring1, vaultCore);

  return { group: g, ring1, ring2, ring3, vaultCore };
}

function buildProject03GlassStrata(proj, mats, sharedUniforms) {
  const g = new THREE.Group();
  g.position.set(proj.sculpturePos[0], proj.sculpturePos[1], proj.sculpturePos[2]);
  g.rotation.y = 0.22;

  const strataY = [-1.02, -0.34, 0.34, 1.02];
  const plateGeo = new THREE.BoxGeometry(2.35, 0.045, 1.58);
  const strataMeshes = [];

  strataY.forEach((sy, idx) => {
    const plateGroup = new THREE.Group();
    plateGroup.position.set((idx - 1.5) * 0.12, sy, 0);
    plateGroup.rotation.z = -0.05;

    const glassMat = idx % 2 === 0 ? mats.smokedSapphire : mats.smokedBeryl;
    const plate = new THREE.Mesh(plateGeo, glassMat);
    plateGroup.add(plate);
    addBevelEdges(plate, plateGeo, idx % 2 === 0 ? mats.edgeChampagne : mats.edgeCobalt);

    // Distinct micro-hardware emblem per mobile network stratum (eSIM / Radio / Core / Edge)
    const motif = new THREE.Mesh(
      idx === 0
        ? new THREE.BoxGeometry(0.42, 0.07, 0.30)
        : idx === 1
        ? new THREE.TorusGeometry(0.32, 0.016, 10, 48)
        : idx === 2
        ? new THREE.TorusGeometry(0.42, 0.02, 12, 6)
        : new THREE.OctahedronGeometry(0.18, 0),
      idx % 2 === 0 ? mats.champagneGold : mats.beadAluminum
    );
    if (idx === 1 || idx === 2) motif.rotation.x = Math.PI * 0.5;
    motif.position.y = 0.04;
    plateGroup.add(motif);

    g.add(plateGroup);
    strataMeshes.push(plateGroup);
  });

  // Right-side titanium calibration spine docking at tetherTarget [-1.8, 1.5, -232.6]
  const spineRail = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 2.55, 12), mats.slateTitanium);
  spineRail.position.set(1.62, 0, 0.32);
  const dockArm = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.035, 0.06), mats.champagneGold);
  dockArm.position.set(1.38, 0, 0.32);
  g.add(spineRail, dockArm);

  // 6 Vertical Wave Beams refracting cleanly (Snell's law lateral jog!) through all 4 glass layers
  const verts = [];
  const uArr = [];
  const phaseArr = [];
  const colArr = [];
  const jade = new THREE.Color(0x8ec5b6);
  const gold = new THREE.Color(0xd8b98a);

  for (let b = 0; b < 6; b++) {
    const bx = -0.75 + (b % 3) * 0.75;
    const bz = b < 3 ? -0.35 : 0.35;
    // Waypoints from below stratum 0 through all 4 refractive glass boundaries
    const pts = [
      [bx - 0.22, -1.55, bz],
      [bx - 0.14, strataY[0], bz],
      [bx - 0.04, strataY[1], bz + 0.05],
      [bx + 0.08, strataY[2], bz - 0.04],
      [bx + 0.18, strataY[3], bz],
      [bx + 0.26, 1.58, bz],
    ];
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

  const beamGeo = new THREE.BufferGeometry();
  beamGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  beamGeo.setAttribute('aParamU', new THREE.Float32BufferAttribute(uArr, 1));
  beamGeo.setAttribute('aLanePhase', new THREE.Float32BufferAttribute(phaseArr, 1));
  beamGeo.setAttribute('aColor', new THREE.Float32BufferAttribute(colArr, 3));
  g.add(new THREE.LineSegments(beamGeo, createOpticalWaveguideMaterial(sharedUniforms)));

  return { group: g, strataMeshes };
}

function buildProject04WaveTopography(proj, mats, sharedUniforms) {
  const g = new THREE.Group();
  g.position.set(proj.sculpturePos[0], proj.sculpturePos[1], proj.sculpturePos[2]);
  g.rotation.y = -0.22;

  // Sculptural GLSL Silk Radio-Wave Interference Surface hovering at localY = +0.36
  const silkGeo = new THREE.PlaneGeometry(3.45, 2.55, 128, 96);
  const silkMat = createWaveTopographyMaterial(sharedUniforms);
  const silkMesh = new THREE.Mesh(silkGeo, silkMat);
  silkMesh.rotation.x = -Math.PI * 0.42;
  silkMesh.position.y = 0.36;
  g.add(silkMesh);

  // Open titanium datum frame beneath the interference surface (docking at [1.7, 1.15, -262.6])
  const baseFrameGeo = new THREE.BoxGeometry(3.35, 0.05, 2.25);
  const baseFrame = new THREE.Mesh(baseFrameGeo, mats.plinthMetal);
  baseFrame.position.y = -0.78;
  g.add(baseFrame);
  addBevelEdges(baseFrame, baseFrameGeo, mats.edgeChampagne);

  const dockBracket = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.04, 0.45), mats.champagneGold);
  dockBracket.position.set(-1.68, -0.10, 0.35);
  const dockPost = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.68, 10), mats.slateTitanium);
  dockPost.position.set(-1.68, -0.44, 0.35);
  g.add(dockBracket, dockPost);

  // 4 Physical NB-IoT Cellular Transceiver Nodes below the silk field
  const emitterCoords = [
    [-1.05, -0.62],
    [1.05, -0.62],
    [-0.85, 0.68],
    [0.95, 0.58],
  ];
  for (const [ex, ez] of emitterCoords) {
    const node = new THREE.Group();
    node.position.set(ex, -0.74, ez);
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.20, 0.14, 24), mats.darkTitanium);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.85, 12), mats.brushedBrass);
    mast.position.y = 0.44;
    const haloRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.01, 10, 36), mats.champagneGold);
    haloRing.rotation.x = Math.PI * 0.5;
    haloRing.position.y = 0.28;
    node.add(pod, mast, haloRing);
    g.add(node);
  }

  return { group: g, silkMesh };
}

function buildProject05LaminarRibbon(proj, mats, sharedUniforms) {
  const g = new THREE.Group();
  g.position.set(proj.sculpturePos[0], proj.sculpturePos[1], proj.sculpturePos[2]);
  g.rotation.y = 0.20;

  // Dual flowing metallic-silk ribbons (jagged LTE uplink spikes -> calm scheduled VR wave!)
  const ribGeo = new THREE.PlaneGeometry(3.75, 0.46, 160, 18);
  const ribPrimary = new THREE.Mesh(ribGeo, createLaminarRibbonMaterial(sharedUniforms, 0xd8b98a, 0.0));
  ribPrimary.position.set(0, 0.16, 0.08);
  ribPrimary.rotation.x = 0.25;

  const ribSecondary = new THREE.Mesh(ribGeo, createLaminarRibbonMaterial(sharedUniforms, 0x9bb8e8, 1.8));
  ribSecondary.position.set(0, -0.18, -0.10);
  ribSecondary.rotation.x = -0.22;

  g.add(ribPrimary, ribSecondary);

  // Central CNC-Machined Titanium & Smoked-Sapphire Scheduling Gate Ring (at localX = 0)
  const gateRingGroup = new THREE.Group();
  gateRingGroup.rotation.y = Math.PI * 0.5;
  gateRingGroup.add(new THREE.Mesh(new THREE.TorusGeometry(0.96, 0.036, 18, 84), mats.slateTitanium));
  gateRingGroup.add(new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.014, 12, 84), mats.champagneGold));
  gateRingGroup.add(createVernierTickRing(0.96, 60, 0.03, 0.04, mats.edgeCobalt, 'xy'));

  const sapphLens = new THREE.Mesh(new THREE.CircleGeometry(0.86, 48), mats.smokedSapphire);
  gateRingGroup.add(sapphLens);
  g.add(gateRingGroup);

  // Caliper arm docking cleanly with tetherTarget [-1.8, 1.55, -292.6] (local [+1.7, 0, +0.4])
  const armCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.96, 0),
    new THREE.Vector3(0.95, -0.62, 0.22),
    new THREE.Vector3(1.68, 0.0, 0.34),
  ]);
  const armMesh = new THREE.Mesh(new THREE.TubeGeometry(armCurve, 32, 0.022, 10, false), mats.beadAluminum);
  g.add(armMesh);

  return { group: g, gateRingGroup };
}

function buildProject06SyntaxConstellation(proj, mats, sharedUniforms) {
  const g = new THREE.Group();
  g.position.set(proj.sculpturePos[0], proj.sculpturePos[1], proj.sculpturePos[2]);

  const rand = createSeededRandom(4062026);
  const constellation = new THREE.Group();

  // Root AST Polyhedron
  const rootNode = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 0), mats.siliconWafer);
  addBevelEdges(rootNode, rootNode.geometry, mats.edgeChampagne);
  constellation.add(rootNode);

  // 7 Module Octahedra + 24 Leaf Tetrahedra/Dodecahedra
  const nodes = [[0, 0, 0]];
  const edges = [];

  // Node 1 explicitly placed near local [-1.7, 0, +0.4] so tetherTarget [1.8, 1.65, -322.6] docks cleanly!
  for (let m = 0; m < 7; m++) {
    let mx, my, mz;
    if (m === 0) {
      mx = -1.70;
      my = 0.0;
      mz = 0.40;
    } else {
      const phi = (m / 6) * Math.PI * 2 + 0.4;
      const yBias = ((m % 3) - 1) * 0.68;
      mx = Math.cos(phi) * 1.12;
      my = yBias;
      mz = Math.sin(phi) * 0.95;
    }
    const modMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), mats.champagneGold);
    modMesh.position.set(mx, my, mz);
    constellation.add(modMesh);

    const mIdx = nodes.length;
    nodes.push([mx, my, mz]);
    edges.push([0, mIdx]);

    // 3..4 leaf AST nodes per module
    const leafCount = m === 0 ? 3 : 4;
    for (let l = 0; l < leafCount; l++) {
      const a = rand() * Math.PI * 2;
      const el = (rand() - 0.5) * 1.8;
      const r = 0.45 + rand() * 0.36;
      const lx = mx + Math.cos(a) * Math.cos(el) * r;
      const ly = my + Math.sin(el) * r;
      const lz = mz + Math.sin(a) * Math.cos(el) * r;

      const leafMesh = new THREE.Mesh(
        l % 2 === 0 ? new THREE.TetrahedronGeometry(0.085, 0) : new THREE.DodecahedronGeometry(0.075, 0),
        l % 3 === 0 ? mats.smokedSapphire : mats.beadAluminum
      );
      leafMesh.position.set(lx, ly, lz);
      constellation.add(leafMesh);

      const lIdx = nodes.length;
      nodes.push([lx, ly, lz]);
      edges.push([mIdx, lIdx]);
    }
  }

  // Cross-module call-graph edges
  edges.push([1, 2], [2, 4], [3, 5], [4, 6], [5, 7]);

  const verts = [];
  const uArr = [];
  const phaseArr = [];
  const colArr = [];
  const ameth = new THREE.Color(0xc8bfe8);
  const gold = new THREE.Color(0xd8b98a);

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
  constellation.add(new THREE.LineSegments(edgeGeo, createOpticalWaveguideMaterial(sharedUniforms)));

  g.add(constellation);
  return { group: g, constellation, rootNode };
}

function buildProject07AcemapCloud(proj, mats) {
  const g = new THREE.Group();
  g.position.set(proj.sculpturePos[0], proj.sculpturePos[1], proj.sculpturePos[2]); // [0, 2.2, -358]

  const CRYSTAL_COUNT = 2208;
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

  const hubGeo = new THREE.OctahedronGeometry(0.14, 1);
  for (let c = 0; c < CLUSTER_COUNT; c++) {
    const angle = (c / CLUSTER_COUNT) * Math.PI * 2 * 1.618;
    const ringR = 2.45 + (c % 4) * 1.55; // >= 2.45m from center so camera flies right through!
    const cx = Math.cos(angle) * ringR;
    const cy = Math.sin(angle) * (ringR * 0.62);
    const cz = ((c / (CLUSTER_COUNT - 1)) - 0.5) * 17.5;
    clusters.push({ x: cx, y: cy, z: cz, color: palette[c % palette.length] });

    const hub = new THREE.Mesh(hubGeo, mats.champagneGold);
    hub.position.set(cx, cy, cz);
    g.add(hub);
  }

  // Dedicated anchor crystal at tetherTarget [-0.2, 2.2, -356.8] -> local [-0.2, 0.0, +1.2]
  const anchorCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), mats.champagneGold);
  anchorCrystal.position.set(-0.2, 0.0, 1.2);
  g.add(anchorCrystal);

  // 2,208 Instanced Faceted Knowledge Crystals
  const crystalGeo = new THREE.OctahedronGeometry(1.0, 0);
  const crystalMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    metalness: 0.72,
    roughness: 0.20,
    envMap: mats.champagneGold.envMap,
    envMapIntensity: 1.05,
  });
  const crystalInst = new THREE.InstancedMesh(crystalGeo, crystalMat, CRYSTAL_COUNT);
  crystalInst.frustumCulled = false;

  const dummy = new THREE.Object3D();
  const samplePts = [];

  for (let i = 0; i < CRYSTAL_COUNT; i++) {
    const cl = clusters[i % CLUSTER_COUNT];
    // Gaussian-like cluster dispersion
    const u = rand() * Math.PI * 2;
    const v = (rand() - 0.5) * Math.PI;
    const spread = Math.pow(rand(), 0.65) * 2.35;
    let px = cl.x + Math.cos(u) * Math.cos(v) * spread;
    let py = cl.y + Math.sin(v) * spread * 0.85;
    let pz = cl.z + Math.sin(u) * Math.cos(v) * spread;

    // Part central camera glide corridor around (0, -0.1) so nothing clips into the lens
    const radialXY = Math.hypot(px, py + 0.1);
    if (radialXY < 1.65) {
      const push = 1.65 / Math.max(radialXY, 0.08);
      px *= push;
      py = (py + 0.1) * push - 0.1;
    }

    const s = 0.026 + Math.pow(rand(), 2.2) * 0.075;
    dummy.position.set(px, py, pz);
    dummy.rotation.set(rand() * 6.28, rand() * 6.28, rand() * 6.28);
    dummy.scale.set(s, s * (1.25 + rand() * 0.7), s);
    dummy.updateMatrix();
    crystalInst.setMatrixAt(i, dummy.matrix);
    crystalInst.setColorAt(i, cl.color);

    if (i % 7 === 0) samplePts.push([px, py, pz, i % CLUSTER_COUNT]);
  }
  crystalInst.instanceMatrix.needsUpdate = true;
  if (crystalInst.instanceColor) crystalInst.instanceColor.needsUpdate = true;
  g.add(crystalInst);

  // Delicate inter-cluster & intra-cluster citation filaments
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
  g.add(new THREE.LineSegments(filGeo, mats.edgeIvoryFaint));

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

  const strandAGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(strandAPts), 140, 0.024, 10, false);
  const strandBGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(strandBPts), 140, 0.020, 10, false);
  const coreGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(corePts), 96, 0.032, 12, false);

  root.add(new THREE.Mesh(strandAGeo, mats.brushedBrass));
  root.add(new THREE.Mesh(strandBGeo, mats.beadAluminum));
  root.add(new THREE.Mesh(coreGeo, mats.clearCrystal));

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
  const collarGeo = new THREE.TorusGeometry(0.16, 0.022, 12, 32);
  const guyVerts = [];

  for (let i = 0; i < 12; i++) {
    const hp = getHelixPaperTransform(i);
    const pin = hp.tetherTarget;     // [0, y - 0.15, z - 0.8]
    const orig = hp.tetherOrigin;    // [+/-2.3..2.8, y, z]

    // Machined titanium hub collar on central spine
    const collar = new THREE.Mesh(collarGeo, mats.champagneGold);
    collar.position.set(pin[0], pin[1], pin[2]);
    root.add(collar);

    // Structural cantilevered tapered strut reaching 55% toward the floating CSS3D plate
    const midX = pin[0] + (orig[0] - pin[0]) * 0.52;
    const midY = pin[1] + (orig[1] - pin[1]) * 0.52;
    const midZ = pin[2] + (orig[2] - pin[2]) * 0.52;
    const armCurve = new THREE.LineCurve3(
      new THREE.Vector3(pin[0], pin[1], pin[2]),
      new THREE.Vector3(midX, midY, midZ)
    );
    const strut = new THREE.Mesh(new THREE.TubeGeometry(armCurve, 4, 0.014, 8, false), mats.slateTitanium);
    root.add(strut);

    // Diagonal architectural suspension guy-wires from spine above/below to cantilever tip & tetherOrigin
    guyVerts.push(
      0, pin[1] + 0.42, pin[2], midX, midY, midZ,
      0, pin[1] - 0.36, pin[2], midX, midY, midZ,
      midX, midY, midZ, orig[0], orig[1], orig[2]
    );
  }

  const guyGeo = new THREE.BufferGeometry();
  guyGeo.setAttribute('position', new THREE.Float32BufferAttribute(guyVerts, 3));
  root.add(new THREE.LineSegments(guyGeo, mats.edgeCobalt));

  return { root };
}

/* ============================================================================
 * ACT 06 — WATCHMAKER-GRADE BRASS, OBSIDIAN & SAPPHIRE ARMILLARY ORRERY
 * ========================================================================== */
function buildAct06Orrery(mats) {
  const root = new THREE.Group();
  root.name = 'act06-playable-orrery';
  const sp = SPATIAL_ANCHORS.playableOrrery.sculpturePos; // [3.2, 11.2, -498.0]
  root.position.set(sp[0], sp[1], sp[2]);

  // Stationary Outer Meridian Caliper Ring + 4 Physical Jewel Bearings at exact portals[i].pin
  const meridian = new THREE.Mesh(new THREE.TorusGeometry(2.32, 0.028, 18, 128), mats.brushedBrass);
  meridian.rotation.y = -0.44;
  root.add(meridian);
  const meridianTicks = createVernierTickRing(2.32, 96, 0.04, 0.05, mats.edgeChampagne, 'xy');
  meridianTicks.rotation.y = -0.44;
  root.add(meridianTicks);

  // Place jewel bearing brackets at exact local offsets of portals[0..3].pin
  const bearingGeo = new THREE.TorusGeometry(0.085, 0.016, 12, 28);
  for (const portal of SPATIAL_ANCHORS.playableOrrery.portals) {
    const lx = portal.pin[0] - sp[0];
    const ly = portal.pin[1] - sp[1];
    const lz = portal.pin[2] - sp[2];
    const bearing = new THREE.Mesh(bearingGeo, mats.champagneGold);
    bearing.position.set(lx, ly, lz);
    bearing.lookAt(0, 0, 0);
    root.add(bearing);

    // Fine radial spoke from central axis frame to each jewel bearing
    const spokeCurve = new THREE.LineCurve3(
      new THREE.Vector3(lx * 0.55, ly * 0.55, lz * 0.55),
      new THREE.Vector3(lx, ly, lz)
    );
    root.add(new THREE.Mesh(new THREE.TubeGeometry(spokeCurve, 4, 0.008, 6, false), mats.slateTitanium));
  }

  // 3 Inclined Rotating Armillary Rings (Brass, Titanium, Smoked Sapphire)
  const armillaryA = new THREE.Group();
  armillaryA.add(new THREE.Mesh(new THREE.TorusGeometry(1.92, 0.032, 18, 108), mats.champagneGold));

  const armillaryB = new THREE.Group();
  armillaryB.add(new THREE.Mesh(new THREE.TorusGeometry(1.52, 0.026, 16, 96), mats.darkTitanium));
  armillaryB.add(createVernierTickRing(1.52, 60, 0.03, 0.03, mats.edgeCobalt, 'xy'));

  const armillaryC = new THREE.Group();
  const sapphBand = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.18, 0.18, 72, 1, true), mats.smokedSapphire);
  armillaryC.add(sapphBand);
  root.add(armillaryA, armillaryB, armillaryC);

  // 7 Orbiting Geometric Edition Facets (Classic, Prism, Monolith, Scope, Cinema, Orbital, Spatial)
  const orbitGroup = new THREE.Group();
  orbitGroup.rotation.set(0.32, 0.0, -0.18);
  const track = new THREE.Mesh(new THREE.TorusGeometry(1.74, 0.009, 10, 108), mats.beadAluminum);
  track.rotation.x = Math.PI * 0.5;
  orbitGroup.add(track);

  const editionGeos = [
    new THREE.SphereGeometry(0.11, 24, 18),        // Classic
    new THREE.ConeGeometry(0.12, 0.22, 3),         // Prism
    new THREE.BoxGeometry(0.11, 0.24, 0.05),       // Monolith
    new THREE.TorusGeometry(0.11, 0.022, 12, 32),  // Scope
    new THREE.BoxGeometry(0.22, 0.12, 0.04),       // Cinema
    new THREE.OctahedronGeometry(0.12, 0),         // Orbital
    new THREE.IcosahedronGeometry(0.12, 0),        // Spatial
  ];
  const editionMats = [
    mats.champagneGold,
    mats.smokedSapphire,
    mats.obsidianCeramic,
    mats.beadAluminum,
    mats.brushedBrass,
    mats.siliconWafer,
    mats.champagneGold,
  ];
  const editionFacets = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const fMesh = new THREE.Mesh(editionGeos[i], editionMats[i]);
    fMesh.position.set(Math.cos(a) * 1.74, 0, Math.sin(a) * 1.74);
    orbitGroup.add(fMesh);
    editionFacets.push(fMesh);
  }
  root.add(orbitGroup);

  // Interlocking Polyhedral Game-Theory Core (47 Playable Mind Games: Devil's Plan & The Genius)
  const coreOuter = new THREE.Mesh(new THREE.DodecahedronGeometry(0.56, 0), mats.obsidianCeramic);
  addBevelEdges(coreOuter, coreOuter.geometry, mats.edgeChampagne);

  const coreMid = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 0), mats.champagneGold);
  coreMid.material = mats.champagneGold.clone();
  coreMid.material.wireframe = true;

  const coreHeart = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), mats.smokedSapphire);
  addBevelEdges(coreHeart, coreHeart.geometry, mats.edgeCobalt);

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
 * MASTER WORLD FACTORY — createPBRWorld(scene, renderer)
 * ========================================================================== */
export function createPBRWorld(scene, renderer) {
  const group = new THREE.Group();
  group.name = 'last-boring-v2-pbr-world';
  if (scene) scene.add(group);

  // 1. Bake procedural Broncolor-style Studio Softbox HDRI via PMREMGenerator
  const { envMap } = bakeStudioEnvironment(renderer);
  if (scene) scene.environment = envMap;

  // Subtle calibrated directional/hemisphere studio lights for crisp normal/bump sculpting
  const hemiLight = new THREE.HemisphereLight(0xf3efe6, 0x080a0f, 0.34);
  const keyLight = new THREE.DirectionalLight(0xfff1dc, 0.78);
  keyLight.position.set(-8, 18, 12);
  const rimLight = new THREE.DirectionalLight(0x7ca8d6, 0.48);
  rimLight.position.set(14, 7, -12);
  const champagneGrazing = new THREE.DirectionalLight(0xd8b98a, 0.28);
  champagneGrazing.position.set(-4, -6, 10);
  group.add(hemiLight, keyLight, rimLight, champagneGrazing);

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

  const mats = createMuseumMaterials(envMap);

  // 2. Subtle Architectural Brushed-Graphite Horizon Floor (y = -3.6, z = -15 .. -530)
  const poolCoords = [
    new THREE.Vector4(3.2, -45.0, 4.2, 0.8),   // Act 01 Identity Core
    new THREE.Vector4(-3.4, -55.5, 2.4, 0.6),  // Milestone Google
    new THREE.Vector4(-1.2, -61.0, 2.4, 0.5),  // Milestone UCLA
    new THREE.Vector4(1.3, -66.5, 2.4, 0.7),   // Milestone SJTU
    new THREE.Vector4(-3.1, -96.0, 4.6, 0.35), // Act 02 Bare Metal
    new THREE.Vector4(3.0, -137.0, 4.4, 0.85), // Act 03 CME Waveguide
    ...SPATIAL_ANCHORS.projects.map(
      (p, idx) => new THREE.Vector4(p.sculpturePos[0], p.sculpturePos[2], idx === 6 ? 6.5 : 4.0, idx % 2 === 0 ? 0.75 : 0.3)
    ),
    new THREE.Vector4(0.0, -418.0, 5.2, 0.65), // Act 05 Helix Entry
    new THREE.Vector4(0.0, -444.0, 5.2, 0.55), // Act 05 Helix Upper
    new THREE.Vector4(3.2, -498.0, 5.0, 0.8),  // Act 06 Orrery Ground Projection
  ];
  const floorGeo = new THREE.PlaneGeometry(56, 530, 1, 1);
  floorGeo.rotateX(-Math.PI * 0.5);
  const floorMat = createHorizonFloorMaterial(sharedUniforms, poolCoords);
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.position.set(0, SPATIAL_ANCHORS.floorY, -272);
  floorMesh.renderOrder = -2;
  group.add(floorMesh);

  // 3. Act 00 Fractured 8,800-Shard Porcelain & Silicon Slide Rupture
  const slideRupture = buildSlideRuptureMesh(sharedUniforms);
  group.add(slideRupture.mesh);

  // 4. Acts 01–06 Open Frameless Museum Kinetic Sculptures
  const act01 = buildAct01Identity(mats, sharedUniforms);
  const act02 = buildAct02BareMetal(mats, sharedUniforms);
  const act03 = buildAct03Waveguide(mats, sharedUniforms);

  const act04Group = new THREE.Group();
  act04Group.name = 'act04-seven-systems-gallery';
  const p01Seed = buildProject01SeedWafer(SPATIAL_ANCHORS.projects[0], mats, sharedUniforms);
  const p02Gyro = buildProject02GyroLock(SPATIAL_ANCHORS.projects[1], mats);
  const p03Flora = buildProject03GlassStrata(SPATIAL_ANCHORS.projects[2], mats, sharedUniforms);
  const p04Sonica = buildProject04WaveTopography(SPATIAL_ANCHORS.projects[3], mats, sharedUniforms);
  const p05Vr = buildProject05LaminarRibbon(SPATIAL_ANCHORS.projects[4], mats, sharedUniforms);
  const p06Ast = buildProject06SyntaxConstellation(SPATIAL_ANCHORS.projects[5], mats, sharedUniforms);
  const p07Acemap = buildProject07AcemapCloud(SPATIAL_ANCHORS.projects[6], mats);

  act04Group.add(
    p01Seed.group,
    p02Gyro.group,
    p03Flora.group,
    p04Sonica.group,
    p05Vr.group,
    p06Ast.group,
    p07Acemap.group
  );

  const act05 = buildAct05ResearchHelix(mats);
  const act06 = buildAct06Orrery(mats);

  group.add(act01.root, act02.root, act03.root, act04Group, act05.root, act06.root);

  // 5. Physical 3D Tether Hairlines & Glowing 0.045m Champagne Contact Pins
  const tethers = buildTetherSystem(mats, sharedUniforms);
  group.add(tethers.group);

  // Slide Break State & Pre-allocated Scratch Math Objects (ZERO per-frame allocations!)
  let breakTriggered = false;
  let internalBreakElapsed = 0.0;
  let currentTime = 0.0;
  let tetherFade = 1.0;
  let tetherFadeInitialized = false;

  // Portrait / compact viewports restage CSS3D typography above sculptures (spatial-dom.js),
  // so lateral hairlines & origin beads would point into empty air: fade them out, keep pins.
  function isPortraitOrCompactViewport() {
    if (typeof window === 'undefined') return false;
    const vw = Number(window.innerWidth) || 0;
    const vh = Number(window.innerHeight) || 0;
    if (vw <= 0 || vh <= 0) return false;
    return vw < 960 || vw / vh < 1.15;
  }

  const scratchMat = new THREE.Matrix4();
  const scratchPos = new THREE.Vector3();
  const scratchQuat = new THREE.Quaternion();
  const scratchScale = new THREE.Vector3(1, 1, 1);
  const scratchEuler = new THREE.Euler();

  const zZones = [
    { obj: act01.root, zMin: -72, zMax: -28, canEaseScale: false },
    { obj: act02.root, zMin: -105, zMax: -84, canEaseScale: true },
    { obj: act03.root, zMin: -146, zMax: -126, canEaseScale: true },
    { obj: p01Seed.group, zMin: -180, zMax: -165, canEaseScale: true },
    { obj: p02Gyro.group, zMin: -210, zMax: -195, canEaseScale: true },
    { obj: p03Flora.group, zMin: -240, zMax: -225, canEaseScale: true },
    { obj: p04Sonica.group, zMin: -270, zMax: -255, canEaseScale: true },
    { obj: p05Vr.group, zMin: -300, zMax: -285, canEaseScale: true },
    { obj: p06Ast.group, zMin: -330, zMax: -315, canEaseScale: true },
    { obj: p07Acemap.group, zMin: -372, zMax: -344, canEaseScale: true },
    { obj: act05.root, zMin: -462, zMax: -398, canEaseScale: false },
    { obj: act06.root, zMin: -508, zMax: -488, canEaseScale: true },
  ];

  function triggerSlideBreak() {
    if (!breakTriggered) {
      breakTriggered = true;
      if (internalBreakElapsed < 0.004) internalBreakElapsed = 0.004;
    }
  }

  function resetSlideBreak() {
    breakTriggered = false;
    internalBreakElapsed = 0.0;
    slideRupture.material.uniforms.uBreak.value = 0.0;
    slideRupture.material.uniforms.uFade.value = 1.0;
    slideRupture.mesh.visible = false;
  }

  function update(state = {}) {
    const dtRaw = Number.isFinite(state.dt) ? state.dt : 0.016;
    const safeDt = clamp(dtRaw, 0.0, 0.1);
    if (Number.isFinite(state.time)) {
      currentTime = state.time;
    } else {
      currentTime += safeDt;
    }

    const safeProgress = Number.isFinite(state.progress) ? clamp(state.progress, 0.0, 1.0) : 0.0;
    const extBreak = Number.isFinite(state.slideBreakAmount) ? Math.max(0.0, state.slideBreakAmount) : 0.0;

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

    if (effectiveBreak <= 0.001 || safeProgress > 0.12) {
      slideRupture.mesh.visible = false;
    } else {
      const fade = 1.0 - smoothstep(0.086, 0.114, safeProgress);
      slideRupture.material.uniforms.uBreak.value = clamp(effectiveBreak, 0.0, 1.0);
      slideRupture.material.uniforms.uFade.value = fade;
      slideRupture.mesh.visible = fade > 0.003;
    }

    // Distance-based gallery culling (tight +33m forward lookahead eliminates downstream photobombing!)
    const camX = state.cameraPos && Number.isFinite(state.cameraPos.x) ? state.cameraPos.x : 0.0;
    const camY = state.cameraPos && Number.isFinite(state.cameraPos.y) ? state.cameraPos.y : 1.5;
    const camZ =
      state.cameraPos && Number.isFinite(state.cameraPos.z) ? state.cameraPos.z : 12.0 - safeProgress * 650.0;
    const inGalleryRange = safeProgress < 0.855;
    floorMesh.visible = inGalleryRange;
    tethers.group.visible = inGalleryRange;

    // Smoothly fade lateral tether hairlines + origin beads in portrait/compact mode (~0.25s)
    const tetherTarget = isPortraitOrCompactViewport() ? 0.0 : 1.0;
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
      const vis = inGalleryRange && camZ > zItem.zMin - 42 && camZ < zItem.zMax + 33;
      zItem.obj.visible = vis;
      if (vis && zItem.canEaseScale) {
        const reveal = smoothstep(zItem.zMax + 33, zItem.zMax + 24, camZ);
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
    if (act01.root.visible) {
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

    // Act 02 Bare Metal harmonic blade breathing & fabric hub
    if (act02.root.visible) {
      for (let i = 0; i < act02.blades.length; i++) {
        act02.blades[i].position.z = Math.sin(t * 1.1 + i * 0.65) * 0.045;
      }
      act02.crownHub.rotation.y = t * 0.45;
      act02.crossbar.rotation.z = t * 0.16;
    }

    // Act 03 CME U4 timing balance wheel
    if (act03.root.visible) {
      act03.balanceWheel.rotation.z = Math.sin(t * 1.8) * 0.28 + t * 0.25;
    }

    // Act 04 Seven Systems Kinetic Motion
    if (p01Seed.group.visible) {
      p01Seed.tiltGroup.rotation.y = 0.28 + Math.sin(t * 0.45) * 0.09;
      p01Seed.healLoop.rotation.z = t * 0.18;
    }
    if (p02Gyro.group.visible) {
      p02Gyro.ring1.rotation.x = t * 0.36;
      p02Gyro.ring1.rotation.y = Math.sin(t * 0.28) * 0.35;
      p02Gyro.ring2.rotation.y = -t * 0.52;
      p02Gyro.ring3.rotation.x = t * 0.68;
      p02Gyro.vaultCore.rotation.y = -t * 0.42;
      p02Gyro.vaultCore.rotation.z = t * 0.31;
    }
    if (p03Flora.group.visible) {
      for (let i = 0; i < p03Flora.strataMeshes.length; i++) {
        p03Flora.strataMeshes[i].position.y =
          (-1.02 + i * 0.68) + Math.sin(t * 0.85 + i * 0.9) * 0.032;
      }
    }
    if (p05Vr.group.visible) {
      p05Vr.gateRingGroup.rotation.z = t * 0.34;
    }
    if (p06Ast.group.visible) {
      p06Ast.rootNode.rotation.y = t * 0.4;
      p06Ast.rootNode.rotation.x = t * 0.25;
      p06Ast.constellation.rotation.y = Math.sin(t * 0.25) * 0.08;
    }
    if (p07Acemap.group.visible) {
      p07Acemap.crystalInst.rotation.z = Math.sin(t * 0.14) * 0.035;
    }

    // Act 06 Watchmaker Armillary Orrery & 7 Edition Facets
    if (act06.root.visible) {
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

    // Subtle jewel-pin breathing, distance culling & milestone-rise gating across all tether pins/nodes
    for (let i = 0; i < tethers.targetPins.length; i++) {
      const tp = tethers.targetPins[i];
      const progVis = tp.minProgress > 0 ? smoothstep(tp.minProgress, tp.minProgress + 0.016, safeProgress) : 1.0;
      const py = tp.riseFromFloor ? floorY + (tp.pos[1] - floorY) * plinthRise : tp.pos[1];
      const dist = Math.hypot(tp.pos[0] - camX, py - camY, tp.pos[2] - camZ);
      const distVis = 1.0 - smoothstep(25.0, 33.5, dist);
      const gate = progVis * distVis;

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

    for (let i = 0; i < tethers.originNodes.length; i++) {
      const nd = tethers.originNodes[i];
      const progVis = nd.minProgress > 0 ? smoothstep(nd.minProgress, nd.minProgress + 0.016, safeProgress) : 1.0;
      const ny = nd.riseFromFloor ? floorY + (nd.pos[1] - floorY) * plinthRise : nd.pos[1];
      const dist = Math.hypot(nd.pos[0] - camX, ny - camY, nd.pos[2] - camZ);
      const gate = tetherFade * progVis * (1.0 - smoothstep(25.0, 33.5, dist));

      scratchPos.set(nd.pos[0], ny, nd.pos[2]);
      scratchQuat.identity();
      scratchScale.set(gate, gate, gate);
      scratchMat.compose(scratchPos, scratchQuat, scratchScale);
      tethers.nodeInst.setMatrixAt(i, scratchMat);
    }
    tethers.nodeInst.instanceMatrix.needsUpdate = true;
  }

  return {
    group,
    envMap,
    update,
    triggerSlideBreak,
    resetSlideBreak,
  };
}
