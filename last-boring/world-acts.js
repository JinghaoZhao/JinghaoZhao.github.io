/**
 * THE LAST BORING PORTFOLIO — JINGHAO ZHAO (jz.)
 * world-acts.js — Spatial Set-Pieces, Procedural Canvas Typography & Kinetic Sculptures (Acts 0–6)
 *
 * Strictly aligned to WORLD_ANCHORS, MONOLITH_PROJECTS, PUBLICATIONS, and CAMERA_KEYFRAMES in manifest.js.
 * 100% procedural geometry, procedural <canvas> textures, and custom GLSL shaders (Three.js r169).
 */

import * as THREE from 'three';
import {
  PROFILE,
  BARE_METAL_FOCUS,
  MONOLITH_PROJECTS,
  PUBLICATIONS,
  WORLD_ANCHORS,
} from './manifest.js';
import {
  createShatterMaterial,
  createFerroCoreMaterial,
  createMicroGridMaterial,
  createHoloWaveMaterial,
  createGalaxySparkMaterial,
} from './shaders-core.js';

/* ============================================================================
 * DEFENSIVE NUMERICAL & DETERMINISTIC PRNG HELPERS
 * ========================================================================== */
function safeNum(v, fallback = 0) {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(edge0, edge1, x) {
  if (edge1 <= edge0) return x >= edge1 ? 1 : 0;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function damp(current, target, lambda, dt) {
  return THREE.MathUtils.lerp(current, target, 1 - Math.exp(-lambda * clamp(dt, 0, 0.1)));
}

function createPRNG(seed = 19990719) {
  let s = seed >>> 0;
  return function rand() {
    s += 0x6d2b79f5;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function assignSafeVec3(out, src, fx, fy, fz) {
  if (!src) {
    out.set(fx, fy, fz);
    return out;
  }
  if (Array.isArray(src)) {
    out.set(safeNum(src[0], fx), safeNum(src[1], fy), safeNum(src[2], fz));
  } else {
    out.set(safeNum(src.x, fx), safeNum(src.y, fy), safeNum(src.z, fz));
  }
  return out;
}

function makeCanvasTexture(width, height, drawFn, anisotropy = 4) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  drawFn(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = anisotropy;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function wrapCanvasText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 4) {
  const words = String(text || '').split(/\s+/);
  let line = '';
  let lineCount = 0;
  let curY = y;

  for (let i = 0; i < words.length; i++) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      lineCount++;
      if (lineCount >= maxLines) {
        ctx.fillText(`${line.slice(0, Math.max(0, line.length - 2))}…`, x, curY);
        return curY + lineHeight;
      }
      ctx.fillText(line, x, curY);
      line = words[i];
      curY += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, x, curY);
    curY += lineHeight;
  }
  return curY;
}

/* ============================================================================
 * ACT 0 — 1999 STERILE PAPER CV TEXTURE & 8,320-SHARD SHATTER PLANE
 * ========================================================================== */
function build1999ResumeTexture() {
  return makeCanvasTexture(2048, 1280, (ctx, w, h) => {
    const rand = createPRNG(1999);

    // Warm archival 1999 paper (#F5F5F2 scaled slightly so unshattered paper stays crisp below 0.76 bloom threshold)
    ctx.fillStyle = '#babab5';
    ctx.fillRect(0, 0, w, h);

    // Subtle paper fiber grain & printer margin frame
    for (let i = 0; i < 3200; i++) {
      const gx = rand() * w;
      const gy = rand() * h;
      const a = 0.02 + rand() * 0.035;
      ctx.fillStyle = rand() > 0.5 ? `rgba(255,255,252,${a})` : `rgba(40,38,34,${a})`;
      ctx.fillRect(gx, gy, 2 + rand() * 3, 1.5);
    }

    ctx.strokeStyle = 'rgba(30, 30, 32, 0.22)';
    ctx.lineWidth = 2;
    ctx.strokeRect(86, 62, w - 172, h - 124);

    const left = 160;
    const right = w - 160;
    let y = 148;

    // Sterile 1999 HTML/Word academic header
    ctx.fillStyle = '#111214';
    ctx.font = 'bold 52px "Times New Roman", Times, Georgia, serif';
    ctx.fillText('CURRICULUM VITAE — JINGHAO ZHAO', left, y);

    ctx.font = '24px "Times New Roman", Times, Georgia, serif';
    ctx.fillStyle = '#2d2f34';
    ctx.fillText('Last updated: HTML 4.01 Transitional  |  Encoding: ISO-8859-1', right - 640, y - 8);

    y += 28;
    ctx.strokeStyle = '#18191c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(left, y);
    ctx.lineTo(right, y);
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(left, y + 7);
    ctx.lineTo(right, y + 7);
    ctx.stroke();

    // Classic 1999 blue underlined hyperlinks
    y += 46;
    const navLinks = [
      '[Canonical Homepage]',
      '[Google Scholar]',
      '[GitHub Repositories]',
      '[LinkedIn Profile]',
      '[Curriculum Vitae PDF]',
    ];
    ctx.font = '26px "Times New Roman", Times, Georgia, serif';
    let lx = left;
    navLinks.forEach((lbl) => {
      ctx.fillStyle = '#0b2ca8';
      ctx.fillText(lbl, lx, y);
      const tw = ctx.measureText(lbl).width;
      ctx.strokeStyle = '#0b2ca8';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(lx, y + 4);
      ctx.lineTo(lx + tw, y + 4);
      ctx.stroke();
      lx += tw + 38;
    });

    const strikeRows = [];
    const drawSection = (heading, lines) => {
      y += 58;
      ctx.fillStyle = '#111214';
      ctx.font = 'bold 31px "Times New Roman", Times, Georgia, serif';
      ctx.fillText(heading, left, y);
      y += 12;
      ctx.strokeStyle = 'rgba(20,20,24,0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(left, y);
      ctx.lineTo(right, y);
      ctx.stroke();
      y += 38;

      ctx.font = '27px "Times New Roman", Times, Georgia, serif';
      ctx.fillStyle = '#1b1d21';
      lines.forEach((lineText) => {
        ctx.fillText(lineText, left + 18, y);
        const wText = Math.min(right - left - 30, ctx.measureText(lineText).width + 12);
        strikeRows.push({ x: left + 12, y: y - 9, w: wText });
        y += 40;
      });
    };

    drawSection('1. CURRENT POSITION & INDUSTRY INFRASTRUCTURE', [
      '• Software Engineer, Google Cloud — GCE Bare Metal Infrastructure Team.',
      '• Dedicated physical machines, automated fleet lifecycle, and deterministic low-latency cloud fabric.',
      '• Contributing on the GCE Bare Metal side to Google Cloud × CME Group ultra-low-latency platform.',
    ]);

    drawSection('2. ACADEMIC EDUCATION', [
      '• Ph.D. in Computer Science, University of California, Los Angeles (UCLA) — Advisor: Prof. Songwu Lu.',
      '• B.S. in Electronic Engineering, Shanghai Jiao Tong University (SJTU).',
    ]);

    drawSection('3. SELECTED PEER-REVIEWED PUBLICATIONS & SYSTEMS', [
      '• [ACM MobiCom 2023] Sign-to-911: Enabling 911 Service for Sign Language Users on Assistive AR Glasses.',
      '• [USENIX NSDI 2023] CellDAM: User-Space, Rootless Detection and Mitigation for 5G Data Plane.',
      '• [ACM SIGCOMM 2022] SEED: A SIM-Based Solution to 5G Failures — Hardware-Root Fault Recovery.',
      '• [ACM MobiCom 2021] SecureSIM: Rethinking Authentication and Access Control for SIM/eSIM.',
      '• [USENIX NSDI 2021] Device-Based LTE Latency Reduction at the Application Layer (Mobile VR).',
    ]);

    // Crisp red editorial strikethrough marks slashing across sterile 1999 lines
    strikeRows.forEach((row, idx) => {
      ctx.strokeStyle = idx % 2 === 0 ? 'rgba(182, 34, 28, 0.88)' : 'rgba(196, 44, 34, 0.82)';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(row.x, row.y + (idx % 3 - 1) * 2);
      ctx.lineTo(row.x + row.w, row.y - (idx % 2) * 2);
      ctx.stroke();
    });

    // Stark monospace system-override stamp across center-lower sheet
    ctx.save();
    ctx.fillStyle = 'rgba(10, 13, 19, 0.90)';
    ctx.fillRect(left + 120, h - 196, right - left - 240, 96);
    ctx.strokeStyle = '#5cabea';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(left + 120, h - 196, right - left - 240, 96);

    ctx.fillStyle = '#d9b378';
    ctx.font = 'bold 27px "SFMono-Regular", Menlo, Monaco, Consolas, monospace';
    ctx.fillText('> NO. LET’S NOT DO ANOTHER BORING PAGE. // SUBVERTING STATIC PAPER -> BARE METAL 3D', left + 154, h - 140);
    ctx.restore();
  }, 8);
}

function buildShatterPlaneAct() {
  const width = 16.0;
  const height = 10.0;
  const nx = 80;
  const ny = 52;
  // 80 * 52 * 2 = 8,320 irregular polygon-triangle shards (24,960 vertices)
  const shardCount = nx * ny * 2;
  const vertCount = shardCount * 3;
  const rand = createPRNG(20261205);

  // Build jittered lattice so shards fracture into organic irregular triangles rather than uniform grid squares
  const gridPts = new Array((nx + 1) * (ny + 1));
  const cellW = width / nx;
  const cellH = height / ny;

  for (let iy = 0; iy <= ny; iy++) {
    for (let ix = 0; ix <= nx; ix++) {
      let x = -width * 0.5 + ix * cellW;
      let y = -height * 0.5 + iy * cellH;
      if (ix > 0 && ix < nx) x += (rand() - 0.5) * cellW * 0.72;
      if (iy > 0 && iy < ny) y += (rand() - 0.5) * cellH * 0.72;
      const u = clamp((x + width * 0.5) / width, 0, 1);
      const v = clamp((y + height * 0.5) / height, 0, 1);
      gridPts[iy * (nx + 1) + ix] = { x, y, u, v };
    }
  }

  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const centroids = new Float32Array(vertCount * 3);
  const velocities = new Float32Array(vertCount * 3);
  const spins = new Float32Array(vertCount * 4);
  const barys = new Float32Array(vertCount * 3);
  const seeds = new Float32Array(vertCount);

  let ptr = 0;
  const pushTriangle = (p0, p1, p2) => {
    const cx = (p0.x + p1.x + p2.x) / 3;
    const cy = (p0.y + p1.y + p2.y) / 3;

    // Outward radial + curl velocity + deep Z scatter (-10 .. +8)
    const radLen = Math.hypot(cx, cy) + 0.001;
    const rx = cx / radLen;
    const ry = cy / radLen;
    const swirl = (rand() - 0.5) * 3.4;
    const speedXY = 2.6 + rand() * 6.8 + Math.min(radLen * 0.42, 3.5);

    const vx = rx * speedXY - ry * swirl + (rand() - 0.5) * 2.2;
    const vy = ry * speedXY + rx * swirl + (rand() - 0.5) * 2.2 - 0.45;
    // Scatter across z: -10 .. +8
    const vz = -10.0 + rand() * 18.0;

    // Random 3D spin axis + angular rate
    let ax = rand() * 2 - 1;
    let ay = rand() * 2 - 1;
    let az = rand() * 2 - 1;
    const aLen = Math.hypot(ax, ay, az) || 1;
    ax /= aLen;
    ay /= aLen;
    az /= aLen;
    const spinRate = (rand() > 0.5 ? 1 : -1) * (0.85 + rand() * 1.95);
    const seed = rand();

    const triPts = [p0, p1, p2];
    const baryCoords = [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ];

    for (let k = 0; k < 3; k++) {
      const i3 = ptr * 3;
      const i2 = ptr * 2;
      const i4 = ptr * 4;

      positions[i3] = triPts[k].x;
      positions[i3 + 1] = triPts[k].y;
      positions[i3 + 2] = 0;

      uvs[i2] = triPts[k].u;
      uvs[i2 + 1] = triPts[k].v;

      centroids[i3] = cx;
      centroids[i3 + 1] = cy;
      centroids[i3 + 2] = 0;

      velocities[i3] = vx;
      velocities[i3 + 1] = vy;
      velocities[i3 + 2] = vz;

      spins[i4] = ax;
      spins[i4 + 1] = ay;
      spins[i4 + 2] = az;
      spins[i4 + 3] = spinRate;

      barys[i3] = baryCoords[k][0];
      barys[i3 + 1] = baryCoords[k][1];
      barys[i3 + 2] = baryCoords[k][2];

      seeds[ptr] = seed;
      ptr++;
    }
  };

  for (let iy = 0; iy < ny; iy++) {
    for (let ix = 0; ix < nx; ix++) {
      const p00 = gridPts[iy * (nx + 1) + ix];
      const p10 = gridPts[iy * (nx + 1) + ix + 1];
      const p01 = gridPts[(iy + 1) * (nx + 1) + ix];
      const p11 = gridPts[(iy + 1) * (nx + 1) + ix + 1];

      if (rand() > 0.5) {
        pushTriangle(p00, p10, p11);
        pushTriangle(p00, p11, p01);
      } else {
        pushTriangle(p00, p10, p01);
        pushTriangle(p10, p11, p01);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('aCentroid', new THREE.BufferAttribute(centroids, 3));
  geo.setAttribute('aVelocity', new THREE.BufferAttribute(velocities, 3));
  geo.setAttribute('aSpin', new THREE.BufferAttribute(spins, 4));
  geo.setAttribute('aBary', new THREE.BufferAttribute(barys, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

  const cvTex = build1999ResumeTexture();
  const mat = createShatterMaterial(cvTex);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(
    WORLD_ANCHORS.shatterPlane[0],
    WORLD_ANCHORS.shatterPlane[1],
    WORLD_ANCHORS.shatterPlane[2]
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;

  return { mesh, material: mat };
}

/* ============================================================================
 * ACT 1 — FERRO-SILICON VOLUMETRIC CORE & 3 ORBITAL TELEMETRY RINGS
 * ========================================================================== */
function buildOrbitalCalloutTexture(code, org, detail, accentHex) {
  return makeCanvasTexture(768, 128, (ctx, w, h) => {
    ctx.fillStyle = 'rgba(7, 10, 15, 0.90)';
    ctx.fillRect(4, 12, w - 8, h - 24);
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 12, w - 8, h - 24);

    ctx.fillStyle = accentHex;
    ctx.fillRect(4, 12, 14, h - 24);

    ctx.font = 'bold 24px "SFMono-Regular", Menlo, Consolas, monospace';
    ctx.fillStyle = accentHex;
    ctx.fillText(`${code} // ${org.toUpperCase()}`, 34, 54);

    ctx.font = '21px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillStyle = '#dcd6cc';
    ctx.fillText(detail, 34, 90);
  });
}

function buildPrecisionTickRing(radius, tickCount, accentColor) {
  const positions = [];
  for (let i = 0; i < tickCount; i++) {
    const a = (i / tickCount) * Math.PI * 2;
    const isMajor = i % 12 === 0;
    const isMed = i % 4 === 0;
    const inner = radius - (isMajor ? 0.22 : isMed ? 0.13 : 0.065);
    const outer = radius + (isMajor ? 0.08 : 0.0);
    positions.push(
      Math.cos(a) * inner,
      Math.sin(a) * inner,
      0,
      Math.cos(a) * outer,
      Math.sin(a) * outer,
      0
    );
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const mat = new THREE.LineBasicMaterial({
    color: accentColor,
    transparent: true,
    opacity: 0.62,
  });
  return new THREE.LineSegments(geo, mat);
}

function buildFerroCoreAct() {
  const group = new THREE.Group();
  group.position.set(
    WORLD_ANCHORS.ferroCore[0],
    WORLD_ANCHORS.ferroCore[1],
    WORLD_ANCHORS.ferroCore[2]
  );

  // Monumental Ferro-Silicon Core (IcosahedronGeometry(3.2, 64))
  const coreGeo = new THREE.IcosahedronGeometry(3.2, 64);
  const coreMat = createFerroCoreMaterial();
  const coreMesh = new THREE.Mesh(coreGeo, coreMat);
  coreMesh.frustumCulled = false;
  group.add(coreMesh);

  // Subtle inner crystalline heart visible during deep tectonic strain
  const innerGeo = new THREE.IcosahedronGeometry(2.35, 2);
  const innerMat = new THREE.MeshBasicMaterial({
    color: 0x5cabea,
    wireframe: true,
    transparent: true,
    opacity: 0.22,
  });
  const innerHeart = new THREE.Mesh(innerGeo, innerMat);
  group.add(innerHeart);

  // 3 Precision Machined Orbital Telemetry Rings (SJTU -> UCLA Ph.D. -> Google Cloud)
  const ringConfigs = [
    {
      radius: 4.35,
      ticks: 96,
      code: '01 · FOUNDATIONS',
      org: 'SJTU Electronic Eng.',
      detail: PROFILE.journey[2].detailEn,
      accent: '#f2c98a',
      tilt: [0.68, -0.32, 0.18],
      speed: 0.24,
    },
    {
      radius: 5.28,
      ticks: 120,
      code: '02 · RESEARCH',
      org: 'UCLA CS Ph.D.',
      detail: 'Networked Systems & Hardware Security',
      accent: '#5cabea',
      tilt: [-0.46, 0.42, -0.28],
      speed: -0.17,
    },
    {
      radius: 6.22,
      ticks: 144,
      code: '03 · INFRASTRUCTURE',
      org: 'Google Cloud',
      detail: 'GCE Bare Metal · Deterministic Fabric',
      accent: '#f2e9dc',
      tilt: [0.24, -0.22, 0.52],
      speed: 0.12,
    },
  ];

  const rings = ringConfigs.map((cfg, idx) => {
    const pivot = new THREE.Group();
    pivot.rotation.set(cfg.tilt[0], cfg.tilt[1], cfg.tilt[2]);

    const rotor = new THREE.Group();
    pivot.add(rotor);

    // Machined brushed-metal gimbal torus
    const torusGeo = new THREE.TorusGeometry(cfg.radius, 0.028, 12, 160);
    const torusMat = new THREE.MeshStandardMaterial({
      color: 0x1c2738,
      metalness: 0.38,
      roughness: 0.54,
      emissive: new THREE.Color(cfg.accent),
      emissiveIntensity: 0.20,
    });
    rotor.add(new THREE.Mesh(torusGeo, torusMat));

    // Precision vernier degree ticks
    const tickLines = buildPrecisionTickRing(cfg.radius, cfg.ticks, cfg.accent);
    rotor.add(tickLines);

    // Orbiting telemetry node diamond
    const beaconGeo = new THREE.OctahedronGeometry(0.11, 0);
    const beaconMat = new THREE.MeshBasicMaterial({ color: cfg.accent });
    const beacon = new THREE.Mesh(beaconGeo, beaconMat);
    beacon.position.set(cfg.radius, 0, 0);
    rotor.add(beacon);

    // Tangential architectural callout badge
    const badgeTex = buildOrbitalCalloutTexture(cfg.code, cfg.org, cfg.detail, cfg.accent);
    const badgeMat = new THREE.MeshBasicMaterial({
      map: badgeTex,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const badgeMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 0.39), badgeMat);
    const angle = idx * 2.05 + 0.55;
    badgeMesh.position.set(Math.cos(angle) * (cfg.radius + 0.42), Math.sin(angle) * (cfg.radius + 0.42), 0.12);
    pivot.add(badgeMesh);

    group.add(pivot);
    return { pivot, rotor, torusMat, tickMat: tickLines.material, badgeMat, speed: cfg.speed };
  });

  const light = new THREE.PointLight(0x5cabea, 0.85, 34, 1.6);
  light.position.set(-4.5, 3.5, 6.0);
  group.add(light);

  return { group, coreMesh, coreMat, innerHeart, rings, light };
}

/* ============================================================================
 * ACT 2 — INFINITE MICRO-GRID FLOOR & 3-TIER BARE METAL COMPUTE CATHEDRAL
 * ========================================================================== */
function buildCathedralPlateTexture(indexCode, titleEn, descEn, subBanner, accentHex) {
  return makeCanvasTexture(1024, 256, (ctx, w, h) => {
    ctx.fillStyle = '#070a10';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(242, 233, 220, 0.24)';
    ctx.lineWidth = 3;
    ctx.strokeRect(8, 8, w - 16, h - 16);

    ctx.fillStyle = accentHex;
    ctx.fillRect(8, 8, 18, h - 16);

    ctx.font = 'bold 30px "SFMono-Regular", Menlo, Consolas, monospace';
    ctx.fillStyle = accentHex;
    ctx.fillText(`TIER ${indexCode} // ${subBanner}`, 46, 58);

    ctx.font = 'bold 50px -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif';
    ctx.fillStyle = '#dcd4c8';
    ctx.fillText(titleEn.toUpperCase(), 46, 124);

    ctx.font = '26px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillStyle = '#9aa8bc';
    wrapCanvasText(ctx, descEn, 46, 174, w - 92, 34, 2);
  });
}

function buildBareMetalAct() {
  const root = new THREE.Group();

  // 1) Infinite Anti-Aliased GLSL Floor (y = -4.5, spanning z = +8 .. -628)
  const floorGeo = new THREE.PlaneGeometry(190, 636, 1, 1);
  floorGeo.rotateX(-Math.PI / 2);
  const floorMat = createMicroGridMaterial();
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.position.set(0, WORLD_ANCHORS.gridFloorY, -310);
  floorMesh.frustumCulled = false;
  floorMesh.renderOrder = -1;
  root.add(floorMesh);

  // 2) 3-Tier Bare Metal Compute Cathedral at [-3.2, -0.5, -95.0]
  const cathedral = new THREE.Group();
  cathedral.position.set(
    WORLD_ANCHORS.bareMetalCathedral[0],
    WORLD_ANCHORS.bareMetalCathedral[1],
    WORLD_ANCHORS.bareMetalCathedral[2]
  );
  // Subtle architectural yaw toward approaching camera at [3.6, 3.1, -74.0] while keeping x > +0.8 flight lane clear
  cathedral.rotation.y = 0.18;
  root.add(cathedral);

  const obsidianMat = new THREE.MeshStandardMaterial({
    color: 0x131d2c,
    metalness: 0.34,
    roughness: 0.56,
    emissive: 0x0a1322,
    emissiveIntensity: 0.52,
  });
  const brushedMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1e2c42,
    metalness: 0.36,
    roughness: 0.50,
    emissive: 0x0e192b,
    emissiveIntensity: 0.55,
  });
  const copperBusMat = new THREE.MeshStandardMaterial({
    color: 0xc89b62,
    metalness: 0.48,
    roughness: 0.44,
    emissive: 0xd9a76a,
    emissiveIntensity: 0.26,
  });
  const sapphireEdgeMat = new THREE.LineBasicMaterial({
    color: 0x5cabea,
    transparent: true,
    opacity: 0.38,
  });
  const tungstenEdgeMat = new THREE.LineBasicMaterial({
    color: 0xf2c98a,
    transparent: true,
    opacity: 0.42,
  });

  const addOutlinedBox = (parent, w, h, d, fillMat, edgeMat, x, y, z) => {
    const boxGeo = new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(boxGeo, fillMat);
    mesh.position.set(x, y, z);
    parent.add(mesh);

    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(boxGeo), edgeMat);
    edges.position.set(x, y, z);
    parent.add(edges);
    return mesh;
  };

  // Grounded plinth resting directly on y = -4.5 (local y = -4.0)
  addOutlinedBox(cathedral, 10.6, 0.7, 24.0, obsidianMat, sapphireEdgeMat, -2.4, -3.65, 0);

  // TIER 01 (y_local: -3.3 .. -0.7): Host & Fabric — 42 Instanced Bare Metal Silicon Blades
  addOutlinedBox(cathedral, 9.8, 0.28, 22.4, brushedMetalMat, sapphireEdgeMat, -2.4, -0.75, 0);

  const bladeCount = 42;
  const bladeGeo = new THREE.BoxGeometry(3.8, 2.35, 0.24);
  const bladesInst = new THREE.InstancedMesh(bladeGeo, obsidianMat, bladeCount);
  const bladeFrontLines = [];
  const dummy = new THREE.Object3D();
  for (let i = 0; i < bladeCount; i++) {
    const bank = i < 21 ? 0 : 1;
    const row = i % 21;
    const bx = bank === 0 ? -0.25 : -4.55;
    const bz = -9.5 + row * 0.95;
    dummy.position.set(bx, -2.02, bz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    bladesInst.setMatrixAt(i, dummy.matrix);

    // Crisp vertical front-bevel edge line on each silicon blade
    const frontX = bx + 1.91;
    bladeFrontLines.push(frontX, -3.18, bz, frontX, -0.86, bz);
  }
  bladesInst.instanceMatrix.needsUpdate = true;
  cathedral.add(bladesInst);

  const bladeEdgeGeo = new THREE.BufferGeometry();
  bladeEdgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(bladeFrontLines, 3));
  cathedral.add(new THREE.LineSegments(bladeEdgeGeo, sapphireEdgeMat));

  // Brushed tungsten-copper power & PCIe busbars across Tier 1
  for (const bx of [1.68, -2.62]) {
    addOutlinedBox(cathedral, 0.14, 0.18, 21.6, copperBusMat, tungstenEdgeMat, bx, -1.25, 0);
  }

  // TIER 02 (y_local: -0.4 .. +2.5): Fleet Lifecycle — Cantilevered Orchestration Chassis
  addOutlinedBox(cathedral, 8.6, 0.34, 19.6, brushedMetalMat, sapphireEdgeMat, -2.5, 2.35, 0);

  for (let k = 0; k < 7; k++) {
    const podZ = -8.1 + k * 2.7;
    addOutlinedBox(cathedral, 7.2, 2.1, 1.55, obsidianMat, sapphireEdgeMat, -2.5, 0.95, podZ);
    addOutlinedBox(cathedral, 7.32, 0.08, 1.62, copperBusMat, tungstenEdgeMat, -2.5, 1.95, podZ);
  }

  // TIER 03 (y_local: +2.6 .. +6.4): End-to-End Deterministic Behavior — Optical Crossbar Spire
  addOutlinedBox(cathedral, 6.8, 0.42, 16.4, obsidianMat, tungstenEdgeMat, -2.6, 5.65, 0);

  for (let k = 0; k < 5; k++) {
    const finZ = -6.4 + k * 3.2;
    addOutlinedBox(cathedral, 5.6, 2.7, 0.36, brushedMetalMat, sapphireEdgeMat, -2.6, 4.05, finZ);
  }

  // Four corner structural columns uniting Tier 1 -> Tier 3
  for (const [cx, cz] of [[1.4, 9.6], [1.4, -9.6], [-6.2, 9.6], [-6.2, -9.6]]) {
    addOutlinedBox(cathedral, 0.34, 9.1, 0.34, brushedMetalMat, sapphireEdgeMat, cx, 1.15, cz);
  }

  // Vertical Optical Interconnect Columns linking Tier 1 -> Tier 2 -> Tier 3
  const optPositions = [];
  for (let iz = -9; iz <= 9; iz += 2.25) {
    for (const ox of [1.85, -0.4, -4.6, -6.8]) {
      optPositions.push(ox, -3.5, iz, ox, 5.85, iz);
    }
  }
  const optGeo = new THREE.BufferGeometry();
  optGeo.setAttribute('position', new THREE.Float32BufferAttribute(optPositions, 3));
  const optMat = new THREE.LineBasicMaterial({
    color: 0x5cabea,
    transparent: true,
    opacity: 0.56,
    blending: THREE.AdditiveBlending,
  });
  cathedral.add(new THREE.LineSegments(optGeo, optMat));

  // 3 Architectural Pillar Plates angled directly toward the Act 2 camera ([3.6, 3.1, -74]) on the open left viewport
  const pillars = BARE_METAL_FOCUS.pillars;
  const plateConfigs = [
    { p: pillars[0], sub: 'DEDICATED SILICON & FABRIC', accent: '#5cabea', pos: [-1.95, -1.35, 10.65] },
    { p: pillars[1], sub: 'PROVISIONING & CONTROL PLANE', accent: '#8ce0c8', pos: [-2.20, 1.25, 9.55] },
    { p: pillars[2], sub: 'GOOGLE CLOUD × CME U4 PLATFORM', accent: '#f2c98a', pos: [-2.45, 4.10, 8.35] },
  ];

  plateConfigs.forEach((cfg) => {
    const tex = buildCathedralPlateTexture(
      cfg.p.index,
      cfg.p.titleEn,
      cfg.p.descEn,
      cfg.sub,
      cfg.accent
    );
    const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 1.12), mat);
    plate.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
    plate.rotation.y = 0.16;
    cathedral.add(plate);
  });

  // Complementary Starboard Fabric Buttresses at x = +8.8 so corridor feels architectural on both sides
  const starboardGroup = new THREE.Group();
  starboardGroup.position.set(8.8, -0.5, -96.0);
  for (let i = 0; i < 6; i++) {
    const sz = -10.0 + i * 4.0;
    addOutlinedBox(starboardGroup, 0.65, 8.6, 0.65, obsidianMat, sapphireEdgeMat, 0, 0.3, sz);
  }
  root.add(starboardGroup);

  // Instanced High-Velocity Deterministic U4 Packet Pulses (160 optical packets)
  const packetCount = 160;
  const packetGeo = new THREE.BoxGeometry(0.08, 0.08, 0.85);
  const packetMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
  });
  const packetInst = new THREE.InstancedMesh(packetGeo, packetMat, packetCount);
  packetInst.frustumCulled = false;

  const rand = createPRNG(40404);
  const packetMeta = [];
  const colSapphire = new THREE.Color('#5cabea');
  const colTungsten = new THREE.Color('#f2c98a');
  const colMint = new THREE.Color('#8ce0c8');

  for (let i = 0; i < packetCount; i++) {
    // 3 deterministic bus families: 0 = horizontal Z bus, 1 = vertical optical riser, 2 = cross-aisle fabric bridge
    const kind = i < 96 ? 0 : i < 136 ? 1 : 2;
    const speed = 12.0 + Math.floor(rand() * 5) * 4.5; // quantized deterministic clock rates
    const phase = rand();
    const lane = rand();
    const tierY = [-2.05, -1.15, 0.95, 2.42, 4.08, 5.72][i % 6];

    packetMeta.push({ kind, speed, phase, lane, tierY });
    const c = i % 3 === 0 ? colTungsten : i % 3 === 1 ? colSapphire : colMint;
    packetInst.setColorAt(i, c);
  }
  if (packetInst.instanceColor) packetInst.instanceColor.needsUpdate = true;
  cathedral.add(packetInst);

  const cathedralLight = new THREE.PointLight(0x5cabea, 0.85, 38, 1.5);
  cathedralLight.position.set(3.2, 3.8, -82.0);
  root.add(cathedralLight);

  return {
    root,
    floorMesh,
    floorMat,
    cathedral,
    starboardGroup,
    packetInst,
    packetMeta,
    cathedralLight,
  };
}

/* ============================================================================
 * ACTS 3 & 4 — 7 MONUMENTAL ARCHITECTURAL SLABS & BESPOKE 3D SCULPTURES
 * ========================================================================== */
function buildMonolithHeaderTexture(proj) {
  return makeCanvasTexture(1024, 352, (ctx, w, h) => {
    ctx.fillStyle = '#06080d';
    ctx.fillRect(0, 0, w, h);

    // Brutalist architectural outer & inner rules
    ctx.strokeStyle = 'rgba(242, 233, 220, 0.28)';
    ctx.lineWidth = 3;
    ctx.strokeRect(10, 10, w - 20, h - 20);

    // Accent bar along top & left spine
    ctx.fillStyle = proj.accent;
    ctx.fillRect(10, 10, 18, h - 20);
    ctx.fillRect(10, 10, w - 20, 8);

    // Top metadata row: compact index eyebrow + right-aligned venue pill (guaranteed wide horizontal gap)
    ctx.font = 'bold 24px "SFMono-Regular", Menlo, Consolas, monospace';
    ctx.fillStyle = proj.accent;
    ctx.fillText(`${proj.index} // SYSTEM`, 50, 64);

    const venueTxt = proj.venue.toUpperCase();
    ctx.font = 'bold 23px "SFMono-Regular", Menlo, Consolas, monospace';
    const vw = ctx.measureText(venueTxt).width + 36;
    ctx.strokeStyle = proj.accent;
    ctx.lineWidth = 2;
    ctx.strokeRect(w - vw - 36, 34, vw, 44);
    ctx.fillStyle = '#eae2d6';
    ctx.fillText(venueTxt, w - vw - 18, 63);

    // Monumental project name
    ctx.font = 'bold 74px -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif';
    ctx.fillStyle = '#e5ddd0';
    ctx.fillText(proj.name, 50, 162);

    // Technical domain tag
    ctx.font = 'bold 27px "SFMono-Regular", Menlo, Consolas, monospace';
    ctx.fillStyle = proj.accent;
    ctx.fillText(proj.tagEn, 50, 214);

    // Concise summary line
    ctx.font = '25px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillStyle = '#9aa8bc';
    wrapCanvasText(ctx, proj.summaryEn, 50, 262, w - 96, 33, 2);
  }, 8);
}

function createSculptureByType(proj, sharedMats) {
  const group = new THREE.Group();
  const accentColor = new THREE.Color(proj.accent);
  const rand = createPRNG(proj.id.length * 9173 + parseInt(proj.index, 10) * 313);

  const accentWireMat = new THREE.MeshBasicMaterial({
    color: accentColor,
    wireframe: true,
    transparent: true,
    opacity: 0.55,
  });
  const accentGlowMat = new THREE.MeshBasicMaterial({
    color: accentColor,
    transparent: true,
    opacity: 0.88,
  });

  if (proj.sculptureType === 'sim-loop') {
    // 01 SEED: Etched Gold/Cyan SIM Wafer Die + Pulsing 5G Core Fault-Recovery Signal Loop
    const dieGroup = new THREE.Group();
    const wafer = new THREE.Mesh(
      new THREE.BoxGeometry(2.35, 3.05, 0.18),
      sharedMats.obsidian
    );
    dieGroup.add(wafer);

    // 8 ISO-7816 gold contact pads on SIM surface
    const padPositions = [
      [-0.62, 0.72], [-0.62, 0.22], [-0.62, -0.28], [-0.62, -0.78],
      [0.62, 0.72], [0.62, 0.22], [0.62, -0.28], [0.62, -0.78],
    ];
    padPositions.forEach(([px, py]) => {
      const pad = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.36, 0.05), sharedMats.goldMetal);
      pad.position.set(px, py, 0.11);
      dieGroup.add(pad);
    });

    // Central hardware-root security enclave crystal
    const enclave = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), accentGlowMat);
    enclave.position.set(0, 0, 0.18);
    dieGroup.add(enclave);
    group.add(dieGroup);

    // 3D Closed 5G Fault-Diagnosis & Self-Healing Signal Loop encircling SIM die
    const curvePts = [];
    const segs = 72;
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const r = 2.15 + 0.38 * Math.sin(a * 3);
      curvePts.push(
        new THREE.Vector3(
          Math.cos(a) * r,
          Math.sin(a) * (r * 1.12),
          Math.sin(a * 2) * 0.72 + 0.25
        )
      );
    }
    const loopCurve = new THREE.CatmullRomCurve3(curvePts, true);
    const tubeGeo = new THREE.TubeGeometry(loopCurve, 128, 0.032, 8, true);
    const tubeMesh = new THREE.Mesh(
      tubeGeo,
      new THREE.MeshBasicMaterial({
        color: accentColor,
        transparent: true,
        opacity: 0.42,
      })
    );
    group.add(tubeMesh);

    // Recovery signal pulses orbiting along the closed loop
    const pulses = [];
    for (let i = 0; i < 6; i++) {
      const orbMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0x5cabea : 0xf2c98a,
      });
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), orbMat);
      group.add(orb);
      pulses.push({ orb, offset: i / 6 });
    }

    return {
      group,
      update(t, focus) {
        dieGroup.rotation.y = Math.sin(t * 0.65) * 0.24;
        dieGroup.rotation.x = Math.cos(t * 0.48) * 0.08;
        enclave.rotation.z = t * 1.2;
        enclave.scale.setScalar(1 + 0.16 * Math.sin(t * 3.2) + 0.18 * focus);
        pulses.forEach((p) => {
          const u = (t * 0.24 + p.offset) % 1;
          loopCurve.getPointAt(u, p.orb.position);
          p.orb.rotation.y = t * 2.5;
        });
      },
    };
  }

  if (proj.sculptureType === 'crypto-rings') {
    // 02 SecureSIM: 4 Concentric Counter-Rotating Cryptographic Lock Rings & Laser Gate
    const rings = [];
    const radii = [0.95, 1.48, 2.02, 2.56];
    radii.forEach((r, idx) => {
      const ringHolder = new THREE.Group();
      const arcMesh = new THREE.Mesh(
        new THREE.TorusGeometry(r, 0.055, 12, 96, Math.PI * (1.58 + (idx % 2) * 0.2)),
        idx % 2 === 0 ? sharedMats.brushed : sharedMats.goldMetal
      );
      ringHolder.add(arcMesh);

      // Keyway lock teeth
      const toothCount = 8 + idx * 4;
      for (let k = 0; k < toothCount; k++) {
        const a = (k / toothCount) * Math.PI * 1.6;
        const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.07, 0.12), accentGlowMat);
        tooth.position.set(Math.cos(a) * (r - 0.11), Math.sin(a) * (r - 0.11), 0);
        tooth.rotation.z = a;
        ringHolder.add(tooth);
      }
      group.add(ringHolder);
      rings.push({ ringHolder, dir: idx % 2 === 0 ? 1 : -1, rate: 0.35 + idx * 0.14 });
    });

    const vaultCore = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 1), accentWireMat);
    group.add(vaultCore);

    // Sweeping cryptographic laser verification gate
    const laserMat = new THREE.MeshBasicMaterial({
      color: accentColor,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const laserGate = new THREE.Mesh(new THREE.PlaneGeometry(5.3, 0.09), laserMat);
    laserGate.position.z = 0.22;
    group.add(laserGate);

    return {
      group,
      update(t, focus) {
        rings.forEach((r, i) => {
          r.ringHolder.rotation.z = t * r.rate * r.dir;
          r.ringHolder.rotation.x = Math.sin(t * 0.5 + i) * 0.22;
          r.ringHolder.rotation.y = Math.cos(t * 0.4 + i) * 0.22;
        });
        vaultCore.rotation.x = t * 0.8;
        vaultCore.rotation.y = -t * 1.1;
        laserGate.position.y = Math.sin(t * 1.85) * 2.25;
        laserMat.opacity = 0.26 + 0.22 * focus;
      },
    };
  }

  if (proj.sculptureType === 'sdn-waveguide') {
    // 03 Flora: 4 Vertical Holographic Network Planes (eSIM / Radio / Core / Edge) + Wave Beams
    const layers = ['01 eSIM', '02 RADIO', '03 CORE', '04 EDGE'];
    const holoMats = [];
    const planes = [];

    layers.forEach((lbl, idx) => {
      const lx = -1.95 + idx * 1.3;
      const lz = -0.35 + idx * 0.26;
      const hMat = createHoloWaveMaterial({
        colorA: '#8ce0c8',
        colorB: '#5cabea',
        waveAmp: 0.06,
        waveFreq: 8.0,
        mode: 0.0,
        intensity: 0.92,
      });
      holoMats.push(hMat);

      const pMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.65, 3.6, 16, 24), hMat);
      pMesh.position.set(lx, 0.0, lz);
      pMesh.rotation.y = -0.34;
      group.add(pMesh);

      const tagTex = makeCanvasTexture(256, 64, (ctx, w, h) => {
        ctx.fillStyle = '#070b10';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#8ce0c8';
        ctx.lineWidth = 3;
        ctx.strokeRect(2, 2, w - 4, h - 4);
        ctx.fillStyle = '#e8e0d4';
        ctx.font = 'bold 26px "SFMono-Regular", Menlo, monospace';
        ctx.fillText(lbl, 22, 42);
      });
      const tag = new THREE.Mesh(
        new THREE.PlaneGeometry(1.25, 0.31),
        new THREE.MeshBasicMaterial({ map: tagTex, side: THREE.DoubleSide })
      );
      tag.position.set(lx, 2.05, lz + 0.05);
      group.add(tag);
      planes.push(pMesh);
    });

    // Flowing wave beams linking eSIM -> Radio -> Core -> Edge
    const beamNodes = [];
    for (let b = 0; b < 3; b++) {
      const yOff = -1.1 + b * 1.1;
      const pts = [];
      for (let s = 0; s <= 32; s++) {
        const u = s / 32;
        pts.push(
          new THREE.Vector3(
            -2.2 + u * 4.4,
            yOff + Math.sin(u * Math.PI * 3 + b) * 0.24,
            -0.35 + u * 0.8 + 0.15
          )
        );
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const beam = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 64, 0.024, 6, false),
        accentGlowMat
      );
      group.add(beam);

      const packet = new THREE.Mesh(
        new THREE.SphereGeometry(0.085, 10, 10),
        new THREE.MeshBasicMaterial({ color: 0xf2c98a })
      );
      group.add(packet);
      beamNodes.push({ curve, packet, phase: b * 0.33 });
    }

    return {
      group,
      update(t, focus) {
        holoMats.forEach((m, idx) => {
          m.uniforms.uTime.value = t + idx * 0.55;
          m.uniforms.uIntensity.value = 0.88 + 0.26 * focus;
        });
        beamNodes.forEach((bn) => {
          const u = (t * 0.38 + bn.phase) % 1;
          bn.curve.getPointAt(u, bn.packet.position);
        });
      },
    };
  }

  if (proj.sculptureType === 'nbiot-lattice') {
    // 04 Sonica: Wide-Area Cellular Hexagonal Phased-Array Wave Interference Field
    const latticeGroup = new THREE.Group();
    latticeGroup.rotation.x = -0.58;
    group.add(latticeGroup);

    const holoMat = createHoloWaveMaterial({
      colorA: '#f2c98a',
      colorB: '#5cabea',
      waveAmp: 0.28,
      waveFreq: 5.2,
      mode: 1.0,
      intensity: 0.96,
    });
    const waveField = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 4.4, 42, 36), holoMat);
    latticeGroup.add(waveField);

    // 19-cell hexagonal radio honeycomb + vertical dipole emitters
    const hexR = 0.58;
    const emitters = [];
    for (let q = -2; q <= 2; q++) {
      for (let r = -2; r <= 2; r++) {
        if (Math.abs(q + r) > 2) continue;
        const hx = hexR * 1.62 * (q + r * 0.5);
        const hy = hexR * 1.40 * r;

        const hexFrame = new THREE.Mesh(
          new THREE.RingGeometry(hexR * 0.78, hexR * 0.85, 6),
          accentGlowMat
        );
        hexFrame.position.set(hx, hy, 0.04);
        latticeGroup.add(hexFrame);

        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.55, 6), sharedMats.goldMetal);
        mast.rotation.x = Math.PI / 2;
        mast.position.set(hx, hy, 0.28);
        latticeGroup.add(mast);

        const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), accentGlowMat);
        tip.position.set(hx, hy, 0.58);
        latticeGroup.add(tip);
        emitters.push({ tip, dist: Math.hypot(hx, hy) });
      }
    }

    return {
      group,
      update(t, focus) {
        holoMat.uniforms.uTime.value = t;
        holoMat.uniforms.uIntensity.value = 0.92 + 0.28 * focus;
        latticeGroup.rotation.z = Math.sin(t * 0.35) * 0.14;
        emitters.forEach((e) => {
          const zWave = Math.sin(e.dist * 3.0 - t * 3.2) * 0.16;
          e.tip.position.z = 0.58 + zWave;
        });
      },
    };
  }

  if (proj.sculptureType === 'vr-slicer') {
    // 05 Mobile VR Latency: Dual-Channel LTE Uplink Pulse Tunnel Slicing Spikes -> Smooth Laminar Waves
    const holoMatA = createHoloWaveMaterial({
      colorA: '#f2c98a',
      colorB: '#9bb8ff',
      waveAmp: 0.26,
      waveFreq: 9.0,
      mode: 2.0,
      intensity: 0.95,
    });
    const ribbonUpper = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 1.35, 56, 14), holoMatA);
    ribbonUpper.position.set(0, 0.78, 0);
    ribbonUpper.rotation.x = -0.35;
    group.add(ribbonUpper);

    const ribbonLower = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 1.35, 56, 14), holoMatA);
    ribbonLower.position.set(0, -0.78, 0);
    ribbonLower.rotation.x = 0.35;
    group.add(ribbonLower);

    // Central proactive LTE scheduler slicer ring gate
    const slicerGate = new THREE.Group();
    const outerSlicer = new THREE.Mesh(new THREE.TorusGeometry(1.62, 0.06, 12, 72), sharedMats.brushed);
    outerSlicer.rotation.y = Math.PI / 2;
    slicerGate.add(outerSlicer);

    const innerBlade = new THREE.Mesh(new THREE.RingGeometry(1.12, 1.48, 6), accentWireMat);
    innerBlade.rotation.y = Math.PI / 2;
    slicerGate.add(innerBlade);
    group.add(slicerGate);

    // Synchronized laminar frame rings gliding cleanly out the right side
    const frameRings = [];
    for (let i = 0; i < 6; i++) {
      const fr = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.022, 8, 36), accentGlowMat);
      fr.rotation.y = Math.PI / 2;
      group.add(fr);
      frameRings.push({ mesh: fr, phase: i / 6 });
    }

    return {
      group,
      update(t, focus) {
        holoMatA.uniforms.uTime.value = t;
        holoMatA.uniforms.uIntensity.value = 0.92 + 0.26 * focus;
        innerBlade.rotation.z = t * 1.45;
        frameRings.forEach((f) => {
          const u = (t * 0.42 + f.phase) % 1;
          const x = -2.5 + u * 5.0;
          f.mesh.position.x = x;
          // Before x = 0 jittery latency spike; after x = 0 deterministic laminar alignment!
          const jitter = x < 0 ? Math.sin(t * 14 + f.phase * 31) * 0.28 * (-x / 2.5) : 0;
          f.mesh.position.y = jitter;
          f.mesh.scale.setScalar(x < 0 ? 0.85 + 0.25 * Math.abs(jitter) : 1.0);
        });
      },
    };
  }

  if (proj.sculptureType === 'ast-graph') {
    // 06 GPT-Code-Learner: 3D Branching Abstract Syntax Tree + Semantic Query Pulses
    const treeGroup = new THREE.Group();
    group.add(treeGroup);

    const nodes = [{ pos: new THREE.Vector3(0, 2.05, 0), depth: 0 }];
    const edges = [];

    // Deterministic 3-level AST hierarchy (1 -> 3 -> 9 -> 18 = 31 crystal syntax nodes)
    const level1 = [-1.55, 0.0, 1.55];
    level1.forEach((x1, i1) => {
      const p1 = new THREE.Vector3(x1, 0.82, (i1 - 1) * 0.28);
      nodes.push({ pos: p1, depth: 1 });
      edges.push([nodes[0].pos, p1]);

      for (let j = -1; j <= 1; j++) {
        const p2 = new THREE.Vector3(
          x1 + j * 0.56,
          -0.48,
          p1.z + (rand() - 0.5) * 0.72
        );
        nodes.push({ pos: p2, depth: 2 });
        edges.push([p1, p2]);

        for (let k = 0; k < 2; k++) {
          const p3 = new THREE.Vector3(
            p2.x + (k === 0 ? -0.22 : 0.22),
            -1.78 + (rand() - 0.5) * 0.24,
            p2.z + (rand() - 0.5) * 0.58
          );
          nodes.push({ pos: p3, depth: 3 });
          edges.push([p2, p3]);
        }
      }
    });

    nodes.forEach((n) => {
      const r = 0.24 - n.depth * 0.038;
      const mat = n.depth === 0 ? sharedMats.goldMetal : n.depth === 1 ? accentGlowMat : sharedMats.brushed;
      const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(r, 0), mat);
      mesh.position.copy(n.pos);
      treeGroup.add(mesh);
    });

    const linePositions = [];
    edges.forEach(([a, b]) => {
      linePositions.push(a.x, a.y, a.z, b.x, b.y, b.z);
    });
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));
    treeGroup.add(
      new THREE.LineSegments(
        lineGeo,
        new THREE.LineBasicMaterial({ color: accentColor, transparent: true, opacity: 0.58 })
      )
    );

    // Traversing semantic LLM query sparks racing along AST branches
    const sparks = [];
    for (let i = 0; i < 8; i++) {
      const sp = new THREE.Mesh(
        new THREE.SphereGeometry(0.075, 8, 8),
        new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xf2c98a : 0xc7b8ff })
      );
      treeGroup.add(sp);
      sparks.push({
        mesh: sp,
        edgeIdx: Math.floor(rand() * edges.length),
        speed: 0.8 + rand() * 0.9,
        phase: rand(),
      });
    }

    return {
      group,
      update(t) {
        treeGroup.rotation.y = Math.sin(t * 0.42) * 0.32;
        sparks.forEach((s, idx) => {
          const u = (t * s.speed + s.phase) % 1;
          const edge = edges[(s.edgeIdx + Math.floor(t * s.speed + s.phase)) % edges.length];
          s.mesh.position.lerpVectors(edge[0], edge[1], u);
          s.mesh.position.z += Math.sin(u * Math.PI) * 0.08 * (idx % 2 === 0 ? 1 : -1);
        });
      },
    };
  }

  // 07 Acemap: 19-Discipline Force-Directed Crystal Constellation (Exact 2,208 Micro-Sparks)
  const sparkCount = 2208;
  const disciplineCount = 19;
  const palette = [
    '#5cabea', '#70d6ff', '#8ce0c8', '#f2c98a', '#f2e9dc', '#9bb8ff', '#c7b8ff',
  ].map((h) => new THREE.Color(h));

  // Place 19 discipline hub crystals around an open central portal ring so camera at [0, 2.4..4.2, -375] flies cleanly through!
  const hubs = [];
  const hubGroup = new THREE.Group();
  group.add(hubGroup);

  for (let d = 0; d < disciplineCount; d++) {
    const a = (d / disciplineCount) * Math.PI * 2;
    const ringR = 1.95 + (d % 3) * 0.58;
    const hx = Math.cos(a) * ringR * 1.18;
    const hy = Math.sin(a) * ringR * 0.95 + 0.35;
    const hz = Math.sin(a * 3.0) * 1.15;
    const col = palette[d % palette.length];
    const pos = new THREE.Vector3(hx, hy, hz);
    hubs.push({ pos, col });

    const hubMesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.16, 0),
      new THREE.MeshBasicMaterial({ color: col })
    );
    hubMesh.position.copy(pos);
    hubGroup.add(hubMesh);
  }

  // Inter-discipline citation filaments
  const filPos = [];
  for (let d = 0; d < disciplineCount; d++) {
    const next1 = hubs[(d + 1) % disciplineCount].pos;
    const next3 = hubs[(d + 4) % disciplineCount].pos;
    filPos.push(
      hubs[d].pos.x, hubs[d].pos.y, hubs[d].pos.z,
      next1.x, next1.y, next1.z,
      hubs[d].pos.x, hubs[d].pos.y, hubs[d].pos.z,
      next3.x, next3.y, next3.z
    );
  }
  const filGeo = new THREE.BufferGeometry();
  filGeo.setAttribute('position', new THREE.Float32BufferAttribute(filPos, 3));
  hubGroup.add(
    new THREE.LineSegments(
      filGeo,
      new THREE.LineBasicMaterial({ color: 0xf2e9dc, transparent: true, opacity: 0.24 })
    )
  );

  // InstancedBufferGeometry for 2,208 academic topic micro-crystals
  const baseOct = new THREE.OctahedronGeometry(1.0, 0);
  const instGeo = new THREE.InstancedBufferGeometry();
  instGeo.index = baseOct.index;
  instGeo.attributes.position = baseOct.attributes.position;

  const basePositions = new Float32Array(sparkCount * 3);
  const clusterColors = new Float32Array(sparkCount * 3);
  const topicSeeds = new Float32Array(sparkCount);

  for (let i = 0; i < sparkCount; i++) {
    const dIdx = i % disciplineCount;
    const hub = hubs[dIdx];
    // Gaussian-like cluster around each of the 19 discipline hubs
    const u1 = Math.max(1e-4, rand());
    const u2 = rand() * Math.PI * 2;
    const spread = Math.sqrt(-2.0 * Math.log(u1)) * 0.36;
    const phi = (rand() - 0.5) * Math.PI;

    const px = hub.pos.x + Math.cos(u2) * Math.cos(phi) * spread;
    const py = hub.pos.y + Math.sin(u2) * Math.cos(phi) * spread;
    const pz = hub.pos.z + Math.sin(phi) * spread * 1.25;

    basePositions[i * 3] = px;
    basePositions[i * 3 + 1] = py;
    basePositions[i * 3 + 2] = pz;

    clusterColors[i * 3] = hub.col.r;
    clusterColors[i * 3 + 1] = hub.col.g;
    clusterColors[i * 3 + 2] = hub.col.b;

    topicSeeds[i] = rand();
  }

  instGeo.setAttribute('aBasePos', new THREE.InstancedBufferAttribute(basePositions, 3));
  instGeo.setAttribute('aClusterColor', new THREE.InstancedBufferAttribute(clusterColors, 3));
  instGeo.setAttribute('aTopicSeed', new THREE.InstancedBufferAttribute(topicSeeds, 1));

  const sparkMat = createGalaxySparkMaterial();
  const sparkMesh = new THREE.Mesh(instGeo, sparkMat);
  sparkMesh.frustumCulled = false;
  group.add(sparkMesh);

  return {
    group,
    update(t, focus) {
      sparkMat.uniforms.uTime.value = t;
      sparkMat.uniforms.uFocusBoost.value = focus;
      hubGroup.rotation.y = t * 0.16;
    },
  };
}

function buildMonolithsActs() {
  const root = new THREE.Group();

  const sharedMats = {
    obsidian: new THREE.MeshStandardMaterial({
      color: 0x101826,
      metalness: 0.30,
      roughness: 0.68,
      emissive: 0x070d17,
      emissiveIntensity: 0.42,
    }),
    brushed: new THREE.MeshStandardMaterial({
      color: 0x1a2538,
      metalness: 0.32,
      roughness: 0.68,
      emissive: 0x0a1220,
      emissiveIntensity: 0.38,
    }),
    goldMetal: new THREE.MeshStandardMaterial({
      color: 0xc99f65,
      metalness: 0.52,
      roughness: 0.42,
      emissive: 0xd9a76a,
      emissiveIntensity: 0.16,
    }),
  };

  // Shared focus point light (softly calibrated so plinths stay free of specular bloom blobs)
  const focusLight = new THREE.PointLight(0x5cabea, 0.65, 30, 1.6);
  root.add(focusLight);

  const monolithEntries = MONOLITH_PROJECTS.map((proj) => {
    const monoGroup = new THREE.Group();
    monoGroup.position.set(proj.position[0], proj.position[1], proj.position[2]);

    const isGateway = proj.id === 'acemap';
    // Angle side monoliths 17° inward toward camera flight lane; keep central Acemap gateway straight
    if (!isGateway) {
      monoGroup.rotation.y = proj.position[0] < 0 ? 0.29 : -0.29;
    }

    // Exact ~8.5m wide × 13.0m tall × 1.4m deep monumental slab frame grounded at y = -4.5
    const totalW = isGateway ? 9.4 : 8.5;
    const totalH = 13.0;
    const depth = 1.4;
    const floorLocalY = WORLD_ANCHORS.gridFloorY - proj.position[1]; // -6.1 (or -6.7 for Acemap)
    const topLocalY = floorLocalY + totalH; // +6.9 (or +6.3 for Acemap)
    const midLocalY = (floorLocalY + topLocalY) * 0.5;
    const pierW = 1.18;
    const innerSpan = totalW - pierW * 2;

    const trimColor = new THREE.Color(proj.accent);
    const outerEdgeMat = new THREE.LineBasicMaterial({
      color: trimColor,
      transparent: true,
      opacity: 0.28,
    });

    const addFrameBlock = (w, h, d, mat, x, y, z) => {
      const g = new THREE.BoxGeometry(w, h, d);
      const m = new THREE.Mesh(g, mat);
      m.position.set(x, y, z);
      monoGroup.add(m);
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(g), outerEdgeMat);
      e.position.set(x, y, z);
      monoGroup.add(e);
    };

    // Left & Right Towering Obsidian Piers
    addFrameBlock(pierW, totalH, depth, sharedMats.obsidian, -(totalW - pierW) * 0.5, midLocalY, 0);
    addFrameBlock(pierW, totalH, depth, sharedMats.obsidian, (totalW - pierW) * 0.5, midLocalY, 0);

    // Grounded Plinth Base
    addFrameBlock(totalW + 0.5, 1.05, depth + 0.35, sharedMats.brushed, 0, floorLocalY + 0.525, 0);

    // Upper Brutalist Lintel Header Block
    const lintelH = 2.65;
    addFrameBlock(totalW, lintelH, depth + 0.14, sharedMats.obsidian, 0, topLocalY - lintelH * 0.5, 0);

    // Side monoliths get a recessed dark architectural alcove backwall; Acemap stays open as a fly-through portal gateway!
    if (!isGateway) {
      const alcoveH = totalH - lintelH - 1.05;
      const backWall = new THREE.Mesh(
        new THREE.BoxGeometry(innerSpan + 0.1, alcoveH, 0.22),
        sharedMats.obsidian
      );
      backWall.position.set(0, floorLocalY + 1.05 + alcoveH * 0.5, -depth * 0.42);
      monoGroup.add(backWall);
    }

    // Crisp Procedural <canvas> Etched Brutalist Header Plate on Upper Lintel
    const headerTex = buildMonolithHeaderTexture(proj);
    const headerMat = new THREE.MeshBasicMaterial({ map: headerTex });
    const headerPlate = new THREE.Mesh(
      new THREE.PlaneGeometry(totalW - 0.32, lintelH - 0.22),
      headerMat
    );
    headerPlate.position.set(0, topLocalY - lintelH * 0.5, (depth + 0.14) * 0.5 + 0.02);
    monoGroup.add(headerPlate);

    // Reactive Accent Edge Strips flanking the inner alcove
    const trimMat = new THREE.MeshBasicMaterial({
      color: trimColor,
      transparent: true,
      opacity: 0.42,
    });
    const alcoveClearH = totalH - lintelH - 1.05;
    const alcoveCenterY = floorLocalY + 1.05 + alcoveClearH * 0.5;

    for (const sx of [-1, 1]) {
      const vStrip = new THREE.Mesh(new THREE.BoxGeometry(0.055, alcoveClearH, 0.06), trimMat);
      vStrip.position.set(sx * (innerSpan * 0.5 - 0.03), alcoveCenterY, depth * 0.48);
      monoGroup.add(vStrip);
    }
    const hStrip = new THREE.Mesh(new THREE.BoxGeometry(innerSpan, 0.055, 0.06), trimMat);
    hStrip.position.set(0, topLocalY - lintelH - 0.03, depth * 0.48);
    monoGroup.add(hStrip);

    // Distinct Animated 3D Procedural Sculpture centered inside the alcove
    const sculpture = createSculptureByType(proj, sharedMats);
    sculpture.group.position.set(0, isGateway ? 0.15 : 0.0, isGateway ? 0 : 0.12);
    monoGroup.add(sculpture.group);

    root.add(monoGroup);

    return {
      proj,
      group: monoGroup,
      trimMat,
      outerEdgeMat,
      trimColor,
      sculpture,
      focusLevel: 0,
      worldPos: new THREE.Vector3(proj.position[0], proj.position[1], proj.position[2]),
    };
  });

  return { root, monolithEntries, focusLight };
}

/* ============================================================================
 * ACT 5 — 12-STELE RESEARCH ARCHIVE SANCTUARY RING
 * ========================================================================== */
function getPublicationAccent(venue = '', kind = 'conference') {
  const v = venue.toUpperCase();
  if (v.includes('SIGCOMM')) return { hex: '#5cabea', code: 'SIGCOMM' };
  if (v.includes('MOBICOM')) return { hex: '#70d6ff', code: 'MOBICOM' };
  if (v.includes('NSDI')) return { hex: '#8ce0c8', code: 'NSDI' };
  if (kind === 'journal' || v.includes('TON') || v.includes('TMC') || v.includes('TOSN')) {
    const shortJ = v.includes('TON') ? 'IEEE/ACM TON' : v.includes('TMC') ? 'IEEE TMC' : 'ACM TOSN';
    return { hex: '#f2c98a', code: shortJ };
  }
  const shortC = v.includes('CNS') ? 'IEEE CNS' : 'IJCNN';
  return { hex: '#c7b8ff', code: shortC };
}

function buildStelePlaqueTexture(pub, index, accentHex, shortCode) {
  return makeCanvasTexture(512, 1024, (ctx, w, h) => {
    ctx.fillStyle = '#090f19';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(242, 233, 220, 0.38)';
    ctx.lineWidth = 3;
    ctx.strokeRect(12, 12, w - 24, h - 24);

    // Top spectral header band
    ctx.fillStyle = accentHex;
    ctx.fillRect(12, 12, w - 24, 14);
    ctx.fillRect(12, 12, 12, h - 24);

    const numStr = String(index + 1).padStart(2, '0');
    const yrShort = `'${String(pub.year).slice(-2)}`;

    ctx.font = 'bold 28px "SFMono-Regular", Menlo, Consolas, monospace';
    ctx.fillStyle = '#b4c2d6';
    ctx.fillText(`ARCHIVE STELE // ${numStr}`, 40, 74);

    // Monumental Venue + Year Stamp (e.g., SIGCOMM '22)
    ctx.font = 'bold 48px -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif';
    ctx.fillStyle = accentHex;
    ctx.fillText(`${shortCode} ${yrShort}`, 40, 142);

    ctx.font = 'bold 24px "SFMono-Regular", Menlo, Consolas, monospace';
    ctx.fillStyle = '#e6dfd4';
    ctx.fillText(`${pub.year} · ${pub.kind.toUpperCase()}`, 40, 186);

    ctx.strokeStyle = 'rgba(242, 233, 220, 0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(40, 214);
    ctx.lineTo(w - 40, 214);
    ctx.stroke();

    // Crisp wrapped publication title
    ctx.font = 'bold 31px -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif';
    ctx.fillStyle = '#f0e9de';
    const nextY = wrapCanvasText(ctx, pub.title, 40, 268, w - 80, 42, 7);

    // Authors
    ctx.font = '23px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillStyle = '#aebcd0';
    wrapCanvasText(ctx, pub.authors, 40, Math.max(nextY + 28, 600), w - 80, 32, 4);

    // Bottom venue footer badge
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    ctx.fillRect(36, h - 118, w - 72, 72);
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 1.8;
    ctx.strokeRect(36, h - 118, w - 72, 72);

    ctx.font = 'bold 24px "SFMono-Regular", Menlo, Consolas, monospace';
    ctx.fillStyle = accentHex;
    ctx.fillText(pub.venue.toUpperCase(), 56, h - 73);
  }, 4);
}

function buildResearchRingAct() {
  const group = new THREE.Group();
  const [cx, cy, cz] = WORLD_ANCHORS.researchRingCenter; // [0, 8.0, -458]
  const radius = WORLD_ANCHORS.researchRingRadius; // 16.5
  group.position.set(cx, cy, cz);

  const obsidianMat = new THREE.MeshStandardMaterial({
    color: 0x111a29,
    metalness: 0.28,
    roughness: 0.72,
    emissive: 0x08101c,
    emissiveIntensity: 0.45,
  });
  const ringMetalMat = new THREE.MeshStandardMaterial({
    color: 0x182436,
    metalness: 0.30,
    roughness: 0.74,
    emissive: 0x0a1322,
    emissiveIntensity: 0.36,
  });

  // Elevated Sanctuary Ring Dais at y_local = -4.2 (world y = 3.8) + structural piers down to floor y = -4.5
  const daisRing = new THREE.Mesh(new THREE.RingGeometry(radius - 1.4, radius + 1.4, 96), ringMetalMat);
  daisRing.rotation.x = -Math.PI / 2;
  daisRing.position.y = -4.2;
  group.add(daisRing);

  const outerHalo = new THREE.Mesh(
    new THREE.TorusGeometry(radius + 1.4, 0.036, 10, 128),
    new THREE.MeshBasicMaterial({ color: 0x5cabea, transparent: true, opacity: 0.38 })
  );
  outerHalo.rotation.x = Math.PI / 2;
  outerHalo.position.y = -4.16;
  group.add(outerHalo);

  const innerHalo = new THREE.Mesh(
    new THREE.TorusGeometry(radius - 1.38, 0.045, 10, 128),
    new THREE.MeshBasicMaterial({ color: 0x5cabea, transparent: true, opacity: 0.45 })
  );
  innerHalo.rotation.x = Math.PI / 2;
  innerHalo.position.y = -4.16;
  group.add(innerHalo);

  // 12 Steles arranged across a 230° forward arc (-115° .. +115°) split into two 6-stele wings
  // leaving a ceremonial central portal aisle so camera exits cleanly into Act 6
  const steles = PUBLICATIONS.map((pub, i) => {
    const isLeftWing = i < 6;
    const wingIdx = isLeftWing ? i : i - 6; // 0..5
    const deg = isLeftWing
      ? THREE.MathUtils.lerp(-115, -19, wingIdx / 5)
      : THREE.MathUtils.lerp(19, 115, wingIdx / 5);
    const theta = THREE.MathUtils.degToRad(deg);

    const sx = Math.sin(theta) * radius;
    const sz = -Math.cos(theta) * radius; // forward arc around z = -449 .. -474.5

    const steleHolder = new THREE.Group();
    steleHolder.position.set(sx, 0, sz);
    // Face directly inward toward camera / sanctuary center (0, 0, +16)
    steleHolder.lookAt(0, 0.2, 16.0);
    group.add(steleHolder);

    // Structural column grounding sanctuary ring down to world y = -4.5 (local y = -12.5)
    if (i % 2 === 0) {
      const colMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 8.3, 8), obsidianMat);
      colMesh.position.set(sx, -8.35, sz);
      group.add(colMesh);
    }

    const { hex, code } = getPublicationAccent(pub.venue, pub.kind);
    const accentColor = new THREE.Color(hex);

    const steleMeshGroup = new THREE.Group();
    steleHolder.add(steleMeshGroup);

    // Slender Obsidian-Crystal Obelisk Slab (1.52m × 8.2m × 0.38m) + crisp perimeter EdgesGeometry
    const bodyGeo = new THREE.BoxGeometry(1.52, 8.2, 0.38);
    const body = new THREE.Mesh(bodyGeo, obsidianMat);
    steleMeshGroup.add(body);

    const outlineMat = new THREE.LineBasicMaterial({
      color: accentColor,
      transparent: true,
      opacity: 0.34,
    });
    steleMeshGroup.add(new THREE.LineSegments(new THREE.EdgesGeometry(bodyGeo), outlineMat));

    // Crystalline pyramidal apex cap
    const apexGeo = new THREE.ConeGeometry(0.92, 0.85, 4);
    const apex = new THREE.Mesh(apexGeo, ringMetalMat);
    apex.rotation.y = Math.PI / 4;
    apex.position.y = 4.52;
    steleMeshGroup.add(apex);

    const apexEdges = new THREE.LineSegments(new THREE.EdgesGeometry(apexGeo), outlineMat);
    apexEdges.rotation.y = Math.PI / 4;
    apexEdges.position.y = 4.52;
    steleMeshGroup.add(apexEdges);

    // Procedural <canvas> Inscription Plaque on front face
    const plaqueTex = buildStelePlaqueTexture(pub, i, hex, code);
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(1.36, 2.72),
      new THREE.MeshBasicMaterial({ map: plaqueTex })
    );
    plaque.position.set(0, 0.35, 0.205);
    steleMeshGroup.add(plaque);

    // Venue-coded Spectral Edge Light Strips + Apex Beacon
    const edgeMat = new THREE.MeshBasicMaterial({
      color: accentColor,
      transparent: true,
      opacity: 0.42,
    });
    for (const ex of [-0.77, 0.77]) {
      const edgeBar = new THREE.Mesh(new THREE.BoxGeometry(0.045, 8.24, 0.41), edgeMat);
      edgeBar.position.set(ex, 0, 0);
      steleMeshGroup.add(edgeBar);
    }

    const crownOrb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.18, 0),
      new THREE.MeshBasicMaterial({ color: accentColor })
    );
    crownOrb.position.set(0, 5.25, 0);
    steleMeshGroup.add(crownOrb);

    // Floor radial light beam connecting center sanctuary to stele when active
    const beamLen = radius - 1.5;
    const floorRay = new THREE.Mesh(
      new THREE.PlaneGeometry(0.14, beamLen),
      new THREE.MeshBasicMaterial({
        color: accentColor,
        transparent: true,
        opacity: 0.08,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    floorRay.rotation.x = -Math.PI / 2;
    floorRay.rotation.z = -theta;
    floorRay.position.set(Math.sin(theta) * (beamLen * 0.5), -4.14, -Math.cos(theta) * (beamLen * 0.5));
    group.add(floorRay);

    return {
      steleMeshGroup,
      edgeMat,
      outlineMat,
      crownOrb,
      floorRayMat: floorRay.material,
      accentColor,
      focus: 0,
      baseY: 0,
    };
  });

  const ringLight = new THREE.PointLight(0x70d6ff, 0.65, 42, 1.5);
  ringLight.position.set(0, 6.5, 6.0);
  group.add(ringLight);

  return { group, steles, ringLight };
}

/* ============================================================================
 * ACT 6 — 7-EDITION KINETIC PRISMATIC ORRERY & GAME-THEORY POLYHEDRA
 * ========================================================================== */
function buildEditionTagTexture(index, label, accentHex) {
  return makeCanvasTexture(288, 64, (ctx, w, h) => {
    ctx.fillStyle = 'rgba(7, 10, 16, 0.90)';
    ctx.fillRect(2, 4, w - 4, h - 8);
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(2, 4, w - 4, h - 8);
    ctx.fillStyle = accentHex;
    ctx.font = 'bold 23px "SFMono-Regular", Menlo, Consolas, monospace';
    ctx.fillText(`0${index + 1} · ${label.toUpperCase()}`, 18, 40);
  });
}

function createTesseractArtifact(accentColor) {
  const g = new THREE.Group();
  const pts = [];
  const inner = 0.28;
  const outer = 0.56;
  const verts = [];
  for (let i = 0; i < 16; i++) {
    const s = i < 8 ? inner : outer;
    const x = (i & 1 ? 1 : -1) * s;
    const y = (i & 2 ? 1 : -1) * s;
    const z = (i & 4 ? 1 : -1) * s;
    verts.push(new THREE.Vector3(x, y, z));
  }
  for (let i = 0; i < 16; i++) {
    for (let bit = 0; bit < 4; bit++) {
      const j = i ^ (1 << bit);
      if (i < j) {
        pts.push(verts[i].x, verts[i].y, verts[i].z, verts[j].x, verts[j].y, verts[j].z);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  g.add(new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: accentColor })));
  return g;
}

function buildCreativeOrreryAct() {
  const group = new THREE.Group();
  group.position.set(
    WORLD_ANCHORS.creativeOrreryCenter[0],
    WORLD_ANCHORS.creativeOrreryCenter[1],
    WORLD_ANCHORS.creativeOrreryCenter[2]
  );

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xd9ad6f,
    metalness: 0.92,
    roughness: 0.18,
    emissive: 0xf2c98a,
    emissiveIntensity: 0.22,
  });
  const obsidianMat = new THREE.MeshStandardMaterial({
    color: 0x090c13,
    metalness: 0.86,
    roughness: 0.24,
  });

  // 1) Central Interlocking Game-Theory Polyhedra Core (Devil's Plan S3 [27] + The Genius [20] = 47 Mind Games)
  const coreGroup = new THREE.Group();
  group.add(coreGroup);

  // Outer golden wireframe/strut Icosahedron (Devil's Plan S3)
  const devilsIco = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.78, 0),
    new THREE.MeshBasicMaterial({ color: 0xf2c98a, wireframe: true, transparent: true, opacity: 0.78 })
  );
  coreGroup.add(devilsIco);

  // Inner faceted obsidian Dodecahedron + glowing sapphire edge cage (The Genius Death Matches)
  const geniusDod = new THREE.Mesh(new THREE.DodecahedronGeometry(1.22, 0), obsidianMat);
  coreGroup.add(geniusDod);

  const geniusEdges = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.DodecahedronGeometry(1.25, 0)),
    new THREE.LineBasicMaterial({ color: 0x5cabea, transparent: true, opacity: 0.85 })
  );
  coreGroup.add(geniusEdges);

  // 47 Orbiting Game-Theory Micro-Tokens (27 Devil's Plan gold + 20 Genius sapphire)
  const gameCount = 47;
  const tokenInst = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(0.068, 0),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
    gameCount
  );
  const cGold = new THREE.Color('#f2c98a');
  const cBlue = new THREE.Color('#5cabea');
  for (let i = 0; i < gameCount; i++) {
    tokenInst.setColorAt(i, i < 27 ? cGold : cBlue);
  }
  if (tokenInst.instanceColor) tokenInst.instanceColor.needsUpdate = true;
  coreGroup.add(tokenInst);

  // 2) 7 Orbiting Weekday Edition Geometric Artifacts
  const editionSpecs = [
    { name: 'Classic', accent: '#f2e9dc', radius: 3.45, tilt: [0.22, 0.1, -0.18], speed: 0.30 },
    { name: 'Prism', accent: '#70d6ff', radius: 4.05, tilt: [-0.36, 0.25, 0.22], speed: -0.25 },
    { name: 'Monolith', accent: '#f2c98a', radius: 4.65, tilt: [0.45, -0.18, 0.12], speed: 0.21 },
    { name: 'Scope', accent: '#8ce0c8', radius: 5.25, tilt: [-0.24, -0.35, -0.28], speed: -0.18 },
    { name: 'Cinema', accent: '#f2c98a', radius: 5.85, tilt: [0.16, 0.42, -0.14], speed: 0.15 },
    { name: 'Orbital', accent: '#5cabea', radius: 6.45, tilt: [-0.42, 0.14, 0.32], speed: -0.13 },
    { name: 'Spatial', accent: '#c7b8ff', radius: 7.05, tilt: [0.30, -0.28, -0.22], speed: 0.11 },
  ];

  const editions = editionSpecs.map((ed, idx) => {
    const planePivot = new THREE.Group();
    planePivot.rotation.set(ed.tilt[0], ed.tilt[1], ed.tilt[2]);
    group.add(planePivot);

    // Fine armillary track ring
    const track = new THREE.Mesh(
      new THREE.TorusGeometry(ed.radius, 0.014, 8, 128),
      new THREE.MeshBasicMaterial({
        color: ed.accent,
        transparent: true,
        opacity: 0.26,
      })
    );
    planePivot.add(track);

    const carrier = new THREE.Group();
    planePivot.add(carrier);

    const artifactHolder = new THREE.Group();
    artifactHolder.position.set(ed.radius, 0, 0);
    carrier.add(artifactHolder);

    const col = new THREE.Color(ed.accent);
    let artifact;
    if (idx === 0) {
      // Classic: Golden-ratio architectural frame
      artifact = new THREE.Mesh(
        new THREE.BoxGeometry(0.72, 0.45, 0.45),
        new THREE.MeshBasicMaterial({ color: col, wireframe: true })
      );
    } else if (idx === 1) {
      // Prism: Dispersive triangular optical prism
      artifact = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.78, 3), goldMat);
    } else if (idx === 2) {
      // Monolith: Chiseled neo-brutalist black slab + tungsten core slit
      artifact = new THREE.Group();
      artifact.add(new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.96, 0.18), obsidianMat));
      artifact.add(
        new THREE.Mesh(
          new THREE.BoxGeometry(0.06, 0.82, 0.22),
          new THREE.MeshBasicMaterial({ color: col })
        )
      );
    } else if (idx === 3) {
      // Scope: Phosphor Lissajous harmonic knot
      artifact = new THREE.Mesh(
        new THREE.TorusKnotGeometry(0.36, 0.065, 64, 8, 2, 3),
        new THREE.MeshBasicMaterial({ color: col, wireframe: true })
      );
    } else if (idx === 4) {
      // Cinema: Anamorphic 2.39:1 dual lens gate
      artifact = new THREE.Group();
      artifact.add(new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.04, 10, 48), goldMat));
      const gate = new THREE.Mesh(
        new THREE.BoxGeometry(0.66, 0.28, 0.04),
        new THREE.MeshBasicMaterial({ color: col, wireframe: true })
      );
      artifact.add(gate);
    } else if (idx === 5) {
      // Orbital: Nested 3-axis gyroscope sphere
      artifact = new THREE.Group();
      for (let r = 0; r < 3; r++) {
        const gRing = new THREE.Mesh(
          new THREE.TorusGeometry(0.42 - r * 0.08, 0.025, 8, 36),
          new THREE.MeshBasicMaterial({ color: col })
        );
        gRing.rotation.set(r * 1.1, r * 0.8, 0);
        artifact.add(gRing);
      }
    } else {
      // Spatial: 4D Tesseract hypercube projection
      artifact = createTesseractArtifact(col);
    }
    artifactHolder.add(artifact);

    const tagTex = buildEditionTagTexture(idx, ed.name, ed.accent);
    const tag = new THREE.Mesh(
      new THREE.PlaneGeometry(1.32, 0.29),
      new THREE.MeshBasicMaterial({ map: tagTex, transparent: true, side: THREE.DoubleSide })
    );
    tag.position.set(0, 0.78, 0);
    artifactHolder.add(tag);

    return {
      carrier,
      artifact,
      speed: ed.speed,
      phase: (idx / 7) * Math.PI * 2,
    };
  });

  const orreryLight = new THREE.PointLight(0xf2c98a, 2.4, 38, 1.5);
  orreryLight.position.set(-2.5, 2.0, 5.0);
  group.add(orreryLight);

  return {
    group,
    devilsIco,
    geniusDod,
    geniusEdges,
    tokenInst,
    editions,
    orreryLight,
  };
}

/* ============================================================================
 * MASTER WORLD FACTORY — createWorldActs(scene)
 * ========================================================================== */
export function createWorldActs(scene) {
  const group = new THREE.Group();
  group.name = 'last-boring-world-acts';
  if (scene && typeof scene.add === 'function') {
    scene.add(group);
  }

  // Architectural Studio Lighting Rig (restrained intensities calibrated for UnrealBloomPass 0.76)
  const hemiLight = new THREE.HemisphereLight(0x7ca2cf, 0x07090e, 0.55);
  group.add(hemiLight);

  const keyDirLight = new THREE.DirectionalLight(0xeef3fa, 0.65);
  keyDirLight.position.set(-8, 16, 12);
  group.add(keyDirLight);

  const rimDirLight = new THREE.DirectionalLight(0xf2c98a, 0.25);
  rimDirLight.position.set(10, 7, -24);
  group.add(rimDirLight);

  // Build All 6 Spatial Act Architectures (Acts 0–6)
  const act0 = buildShatterPlaneAct();
  group.add(act0.mesh);

  const act1 = buildFerroCoreAct();
  group.add(act1.group);

  const act2 = buildBareMetalAct();
  group.add(act2.root);

  const acts34 = buildMonolithsActs();
  group.add(acts34.root);

  const act5 = buildResearchRingAct();
  group.add(act5.group);

  const act6 = buildCreativeOrreryAct();
  group.add(act6.group);

  // Reusable scratch objects (zero per-frame heap allocations)
  const rayOriginVec = new THREE.Vector3(0, 0, 11.5);
  const rayDirVec = new THREE.Vector3(0, 0, -1);
  const camPosVec = new THREE.Vector3(0, 0, 11.5);
  const tempDummy = new THREE.Object3D();

  // Internal shatter state for triggerShatter() / resetShatter()
  let shatterTriggered = false;
  let internalShatter = 0.0;

  function triggerShatter() {
    shatterTriggered = true;
    if (internalShatter < 0.02) {
      internalShatter = 0.02;
    }
  }

  function resetShatter() {
    shatterTriggered = false;
    internalShatter = 0.0;
    act0.material.uniforms.uShatter.value = 0.0;
    act0.material.uniforms.uFade.value = 1.0;
    act0.mesh.visible = true;
  }

  function update(state = {}) {
    const t = safeNum(state.time, 0);
    const dt = clamp(safeNum(state.dt, 0.016), 0.0, 0.1);
    const p = clamp(safeNum(state.progress, 0), 0.0, 1.0);
    const extShatter = clamp(safeNum(state.shatterAmount, 0), 0.0, 1.0);

    assignSafeVec3(rayOriginVec, state.mouseRayOrigin, 0, 0, 11.5);
    assignSafeVec3(rayDirVec, state.mouseRayDir, 0, 0, -1);
    if (rayDirVec.lengthSq() < 1e-6) rayDirVec.set(0, 0, -1);
    else rayDirVec.normalize();

    assignSafeVec3(camPosVec, state.cameraPos, 0, 0, 11.5 - p * 600.0);

    // Global cosmic pull-back envelope (dim/hide Acts 1–6 cleanly past p > 0.86 so Act 8 horizon is serene)
    const worldFade = 1.0 - smoothstep(0.83, 0.90, p);

    /* ---- ACT 0: 3D SHATTERING 1999 CV PLANE ---- */
    if (shatterTriggered) {
      internalShatter = clamp(internalShatter + dt * 0.88, 0.0, 1.0);
    }
    const effectiveShatter = Math.max(
      extShatter,
      internalShatter,
      smoothstep(0.002, 0.085, p)
    );
    const shatterFade = 1.0 - smoothstep(0.112, 0.146, p);
    act0.mesh.visible = shatterFade > 0.003;
    if (act0.mesh.visible) {
      act0.material.uniforms.uTime.value = t;
      act0.material.uniforms.uProgress.value = p;
      act0.material.uniforms.uShatter.value = effectiveShatter;
      act0.material.uniforms.uFade.value = shatterFade;
      act0.material.uniforms.uMouseRayOrigin.value.copy(rayOriginVec);
      act0.material.uniforms.uMouseRayDir.value.copy(rayDirVec);
      act0.material.depthWrite = shatterFade > 0.65;
    }

    /* ---- ACT 1: FERRO-SILICON VOLUMETRIC CORE ---- */
    const ferroVis = smoothstep(0.02, 0.09, p) * (1.0 - smoothstep(0.28, 0.35, p)) * worldFade;
    act1.group.visible = ferroVis > 0.004 && camPosVec.z > WORLD_ANCHORS.ferroCore[2] - 18.0;
    if (act1.group.visible) {
      // Keep dead-on at [2.8, 1.5, -42] throughout Act 1; part gracefully rightward during fly-past into Act 2
      const flyPastShift = smoothstep(0.195, 0.24, p) * 4.4;
      act1.group.position.x = WORLD_ANCHORS.ferroCore[0] + flyPastShift;
      act1.group.position.y = WORLD_ANCHORS.ferroCore[1] + Math.sin(t * 0.7) * 0.12;

      act1.coreMat.uniforms.uTime.value = t;
      act1.coreMat.uniforms.uProgress.value = p;
      act1.coreMat.uniforms.uVisibility.value = ferroVis;
      act1.coreMat.uniforms.uMouseRayOrigin.value.copy(rayOriginVec);
      act1.coreMat.uniforms.uMouseRayDir.value.copy(rayDirVec);

      act1.innerHeart.rotation.x = t * 0.35;
      act1.innerHeart.rotation.y = -t * 0.48;

      act1.rings.forEach((r) => {
        r.rotor.rotation.z = t * r.speed;
        r.badgeMat.opacity = ferroVis * 0.92;
        r.tickMat.opacity = ferroVis * 0.62;
      });
      act1.light.intensity = 0.85 * ferroVis;
    }

    /* ---- ACT 2: INFINITE MICRO-GRID FLOOR & BARE METAL CATHEDRAL ---- */
    const gridVis = smoothstep(0.05, 0.14, p) * (1.0 - smoothstep(0.76, 0.84, p));
    act2.floorMesh.visible = gridVis > 0.004;
    if (act2.floorMesh.visible) {
      act2.floorMat.uniforms.uTime.value = t;
      act2.floorMat.uniforms.uProgress.value = p;
      act2.floorMat.uniforms.uCameraPos.value.copy(camPosVec);
      act2.floorMat.uniforms.uVisibility.value = gridVis;
    }

    const cathedralActive = p > 0.08 && p < 0.50 && camPosVec.z > -135.0;
    act2.cathedral.visible = cathedralActive;
    act2.starboardGroup.visible = cathedralActive;
    act2.cathedralLight.visible = cathedralActive;
    if (cathedralActive) {
      const mList = act2.packetMeta;
      for (let i = 0; i < mList.length; i++) {
        const m = mList[i];
        const u = (t * m.speed * 0.06 + m.phase) % 1;
        if (m.kind === 0) {
          // Horizontal Z bus packet
          const px = 1.75 - Math.floor(m.lane * 4) * 2.1;
          const pz = 10.8 - u * 21.6;
          tempDummy.position.set(px, m.tierY, pz);
          tempDummy.rotation.set(0, 0, 0);
          tempDummy.scale.set(1, 1, 1.35);
        } else if (m.kind === 1) {
          // Vertical optical interconnect packet
          const ox = [1.85, -0.4, -4.6, -6.8][i % 4];
          const oz = -9.0 + Math.floor(m.lane * 9) * 2.25;
          const oy = -3.4 + u * 9.1;
          tempDummy.position.set(ox, oy, oz);
          tempDummy.rotation.set(Math.PI / 2, 0, 0);
          tempDummy.scale.set(0.85, 0.85, 1.1);
        } else {
          // Cross-chassis deterministic crossbar pulse
          const cx = -6.6 + u * 8.4;
          const cz = -7.5 + Math.floor(m.lane * 6) * 3.0;
          tempDummy.position.set(cx, m.tierY, cz);
          tempDummy.rotation.set(0, Math.PI / 2, 0);
          tempDummy.scale.set(0.9, 0.9, 1.2);
        }
        tempDummy.updateMatrix();
        act2.packetInst.setMatrixAt(i, tempDummy.matrix);
      }
      act2.packetInst.instanceMatrix.needsUpdate = true;
    }

    /* ---- ACTS 3 & 4: 7 MONUMENTAL ARCHITECTURAL SLABS ---- */
    acts34.root.visible = worldFade > 0.01 && p > 0.14 && p < 0.78;
    if (acts34.root.visible) {
      let bestMono = null;
      let bestScore = -1;

      acts34.monolithEntries.forEach((entry) => {
        const dist = camPosVec.distanceTo(entry.worldPos);
        const behindCull = camPosVec.z < entry.worldPos.z - 22.0;
        entry.group.visible = !behindCull && dist < 195.0;
        if (!entry.group.visible) return;

        const isSelected = Boolean(
          state.activeMonolithId && state.activeMonolithId === entry.proj.id
        );
        const proxBoost = 1.0 - smoothstep(14.0, 30.0, dist);
        const targetFocus = clamp(Math.max(isSelected ? 1.0 : 0.0, proxBoost), 0.0, 1.0);
        entry.focusLevel = damp(entry.focusLevel, targetFocus, 7.0, dt);

        // Subtle architectural trim elevation (never blown out)
        entry.trimMat.opacity = 0.36 + 0.50 * entry.focusLevel;
        entry.outerEdgeMat.opacity = 0.24 + 0.30 * entry.focusLevel;
        entry.sculpture.update(t, entry.focusLevel);

        if (entry.focusLevel > bestScore) {
          bestScore = entry.focusLevel;
          bestMono = entry;
        }
      });

      if (bestMono) {
        acts34.focusLight.position.set(
          bestMono.worldPos.x * 0.55,
          bestMono.worldPos.y + 3.0,
          bestMono.worldPos.z + 8.5
        );
        acts34.focusLight.color.copy(bestMono.trimColor);
        acts34.focusLight.intensity = (0.42 + 0.32 * bestMono.focusLevel) * worldFade;
      }
    }

    /* ---- ACT 5: 12-STELE RESEARCH ARCHIVE SANCTUARY ---- */
    act5.group.visible = worldFade > 0.01 && p > 0.44 && p < 0.84;
    if (act5.group.visible) {
      const activeIdx =
        typeof state.activePubIndex === 'number' &&
        Number.isInteger(state.activePubIndex) &&
        state.activePubIndex >= 0 &&
        state.activePubIndex < act5.steles.length
          ? state.activePubIndex
          : -1;

      act5.steles.forEach((st, idx) => {
        // Gentle ambient wave when no specific paper is hovered/selected; dramatic illumination when activePubIndex === i
        const ambientWave = activeIdx === -1 ? Math.pow(0.5 + 0.5 * Math.sin(t * 1.4 - idx * 0.52), 4) * 0.35 : 0.0;
        const target = idx === activeIdx ? 1.0 : ambientWave;
        st.focus = damp(st.focus, target, 8.5, dt);

        st.steleMeshGroup.position.y = st.baseY + st.focus * 0.58;
        st.edgeMat.opacity = 0.34 + st.focus * 0.58;
        st.outlineMat.opacity = 0.30 + st.focus * 0.48;
        st.floorRayMat.opacity = 0.06 + st.focus * 0.52;

        st.crownOrb.rotation.y = t * (1.0 + st.focus * 2.2) + idx;
        st.crownOrb.scale.setScalar(1.0 + st.focus * 0.65);
      });
      act5.ringLight.intensity = 0.65 * worldFade;
    }

    /* ---- ACT 6: 7-EDITION KINETIC ORRERY & GAME-THEORY POLYHEDRA ---- */
    act6.group.visible = worldFade > 0.01 && p > 0.56 && p < 0.88;
    if (act6.group.visible) {
      // Hold exact [3.0, 11.0, -540] during Act 6; glide gracefully starboard past p > 0.768 as camera enters Act 7
      const orreryShift = smoothstep(0.768, 0.805, p) * 4.2;
      act6.group.position.x = WORLD_ANCHORS.creativeOrreryCenter[0] + orreryShift;
      act6.group.position.y = WORLD_ANCHORS.creativeOrreryCenter[1] + Math.sin(t * 0.6) * 0.16;

      act6.devilsIco.rotation.x = t * 0.28;
      act6.devilsIco.rotation.y = t * 0.36;
      act6.geniusDod.rotation.x = -t * 0.32;
      act6.geniusDod.rotation.y = -t * 0.44;
      act6.geniusEdges.rotation.copy(act6.geniusDod.rotation);

      // Animate 47 game-theory micro-tokens in two inclined belts (27 + 20)
      for (let i = 0; i < 47; i++) {
        const isDevils = i < 27;
        const beltCount = isDevils ? 27 : 20;
        const k = isDevils ? i : i - 27;
        const a = (k / beltCount) * Math.PI * 2 + t * (isDevils ? 0.52 : -0.68);
        const r = isDevils ? 2.52 : 2.15;
        const tilt = isDevils ? 0.48 : -0.56;

        const tx = Math.cos(a) * r;
        const ty = Math.sin(a) * Math.sin(tilt) * r;
        const tz = Math.sin(a) * Math.cos(tilt) * r;
        tempDummy.position.set(tx, ty, tz);
        tempDummy.rotation.set(t + i, t * 0.7, 0);
        tempDummy.scale.setScalar(1.0);
        tempDummy.updateMatrix();
        act6.tokenInst.setMatrixAt(i, tempDummy.matrix);
      }
      act6.tokenInst.instanceMatrix.needsUpdate = true;

      // Orbit the 7 Weekday Edition geometric artifacts
      act6.editions.forEach((ed, idx) => {
        ed.carrier.rotation.z = t * ed.speed + ed.phase;
        ed.artifact.rotation.x = t * 0.75 + idx;
        ed.artifact.rotation.y = t * 0.95;
      });
      act6.orreryLight.intensity = 2.4 * worldFade;
    }
  }

  return {
    group,
    update,
    triggerShatter,
    resetShatter,
  };
}
