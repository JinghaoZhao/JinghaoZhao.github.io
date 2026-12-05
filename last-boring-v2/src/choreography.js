/**
 * THE LAST BORING PORTFOLIO v2 — JINGHAO ZHAO (jz.)
 * Master 3D Spatial Choreography, Camera Spline (with Roll Banking),
 * Sculpture Anchors & World-Space CSS3D Typography Coordinates.
 *
 * ZERO 2D floating info cards: every piece of editorial information lives
 * at an exact 3D [x, y, z] & [rx, ry, rz] transform inside THREE.CSS3DRenderer,
 * physically tethered to PBR sculptures in THREE.WebGLRenderer.
 */

export const CHAPTERS = [
  { index: 0, code: '00', id: 'slide', stop: 0.0, range: [0.0, 0.085] },
  { index: 1, code: '01', id: 'identity', stop: 0.125, range: [0.085, 0.175] },
  { index: 2, code: '02', id: 'bare-metal', stop: 0.215, range: [0.175, 0.26] },
  { index: 3, code: '03', id: 'cme-fabric', stop: 0.29, range: [0.26, 0.33] },
  { index: 4, code: '04', id: 'systems-gallery', stop: 0.355, range: [0.33, 0.575] },
  { index: 5, code: '05', id: 'research-helix', stop: 0.63, range: [0.575, 0.70] },
  { index: 6, code: '06', id: 'playable-craft', stop: 0.74, range: [0.70, 0.79] },
  { index: 7, code: '07', id: 'scale-explosion', stop: 0.855, range: [0.79, 0.925] },
  { index: 8, code: '08', id: 'quiet-horizon', stop: 0.985, range: [0.925, 1.0] },
];

/**
 * Dense narrative stops for ArrowRight / ArrowLeft / Space navigation
 * (15 curated stops across the 9 chapters, including individual system installations).
 */
export const NAV_STOPS = [
  0.0,    // 00: Deadpan Slide 1
  0.125,  // 01: Identity & Ferro-Titanium Wafer Core
  0.16,   // 01B: SJTU -> UCLA -> Google Trajectory Plinths
  0.215,  // 02: GCE Bare Metal Blade Architecture
  0.29,   // 03: Google Cloud x CME Deterministic Optical Waveguide
  0.355,  // 04A: SEED (SIGCOMM '22) — SIM Silicon Wafer
  0.39,   // 04B: SecureSIM (MobiCom '21) — Titanium Gyro Lock
  0.425,  // 04C: Flora — 4-Strata Smoked Glass SDN
  0.46,   // 04D: Sonica — NB-IoT Silk Wave Topography
  0.495,  // 04E: Mobile VR Latency (NSDI '21) — Laminar Frame Ribbon
  0.53,   // 04F: GPT-Code-Learner — 3D AST Constellation
  0.562,  // 04G: Acemap — 2,208-Topic Crystal Cloud Gateway
  0.635,  // 05: 12-Paper Ascending Research Helix
  0.74,   // 06: 7-Edition Brass/Titanium Orrery & 47 Playable Games
  0.835,  // 07: Inside the 32,768-Shard Scale Jump
  0.985,  // 08: The Quiet Horizon Finale
];

/**
 * Master Camera Spline Keyframes
 * - pos: [x, y, z]
 * - look: [x, y, z]
 * - fov: vertical field of view in degrees
 * - bank: subtle aerodynamic roll angle in radians (rotates camera.up around view axis!)
 */
export const CAMERA_WAYPOINTS = [
  // Act 00: Locked dead-on onto the 16:10 flat white slide at [0, 0, 0], then pulls off-axis & flies through!
  { t: 0.000, pos: [0.0, 0.0, 12.0], look: [0.0, 0.0, 0.0], fov: 40, bank: 0.0 },
  { t: 0.028, pos: [-3.4, 1.35, 15.2], look: [0.0, 0.0, 0.0], fov: 43, bank: -0.055 },
  { t: 0.058, pos: [-0.6, 0.5, 3.2], look: [0.2, 0.4, -22.0], fov: 52, bank: 0.035 },
  { t: 0.088, pos: [-2.2, 1.4, -22.0], look: [1.6, 1.4, -44.0], fov: 44, bank: 0.02 },

  // Act 01: Identity & Ferro-Titanium Core + Stepped Trajectory Markers
  { t: 0.125, pos: [-2.6, 1.5, -30.5], look: [1.5, 1.45, -45.0], fov: 42, bank: -0.025 },
  { t: 0.160, pos: [1.5, 1.9, -46.2], look: [-1.85, 0.85, -62.0], fov: 46, bank: 0.032 },

  // Act 02: GCE Bare Metal Titanium Blade Array (closer monumental framing + continuous transition to CME!)
  { t: 0.215, pos: [3.4, 2.18, -80.4], look: [-1.45, 0.65, -96.0], fov: 42, bank: -0.036 },
  { t: 0.250, pos: [0.4, 1.72, -102.5], look: [1.1, 0.92, -135.0], fov: 43, bank: -0.014 },

  // Act 03: Google Cloud x CME Deterministic Optical Waveguide
  { t: 0.290, pos: [-3.15, 1.78, -120.4], look: [1.35, 0.96, -137.0], fov: 42, bank: 0.038 },
  { t: 0.322, pos: [-0.85, 1.65, -137.5], look: [-1.85, 1.4, -168.0], fov: 43, bank: 0.018 },

  // Act 04: The Seven Systems Open Sculptural Gallery (closer 15.2m museum framing + graceful banking!)
  { t: 0.355, pos: [2.6, 1.65, -157.8], look: [-2.15, 1.48, -173.0], fov: 41.5, bank: -0.034 }, // SEED
  { t: 0.390, pos: [-2.6, 1.75, -187.8], look: [2.15, 1.52, -203.0], fov: 41.5, bank: 0.034 }, // SecureSIM
  { t: 0.425, pos: [2.6, 1.80, -217.8], look: [-2.15, 1.58, -233.0], fov: 41.5, bank: -0.034 }, // Flora
  { t: 0.460, pos: [-2.6, 1.85, -247.8], look: [2.15, 1.48, -263.0], fov: 41.5, bank: 0.034 }, // Sonica
  { t: 0.495, pos: [2.6, 1.85, -277.8], look: [-2.15, 1.58, -293.0], fov: 41.5, bank: -0.034 }, // Mobile VR
  { t: 0.530, pos: [-2.6, 1.95, -307.8], look: [2.15, 1.68, -323.0], fov: 41.5, bank: 0.034 }, // GPT-Code-Learner
  { t: 0.562, pos: [0.0, 2.10, -338.0], look: [0.0, 2.16, -358.0], fov: 45, bank: 0.008 }, // Acemap Cloud

  // Act 05: Ascending 12-Publication Helical Sanctuary
  { t: 0.600, pos: [-3.2, 4.4, -388.0], look: [1.8, 5.6, -412.0], fov: 46, bank: 0.03 },
  { t: 0.635, pos: [0.0, 6.8, -404.0], look: [0.0, 7.2, -430.0], fov: 48, bank: -0.015 },
  { t: 0.680, pos: [2.8, 9.4, -424.0], look: [-1.6, 9.8, -452.0], fov: 46, bank: -0.03 },

  // Act 06: 7-Edition Mechanical Orrery & 47 Mind-Game Portals
  { t: 0.740, pos: [-2.1, 11.4, -476.8], look: [0.95, 11.25, -498.0], fov: 43, bank: 0.022 },
  { t: 0.782, pos: [0.0, 12.6, -514.0], look: [0.0, 13.8, -578.0], fov: 48, bank: 0.0 },

  // Act 07: 32,768-Shard Micro-Lattice -> 4-Order-of-Magnitude Planetary Pull-Back
  { t: 0.810, pos: [0.0, 14.0, -582.0], look: [0.0, 14.0, -598.0], fov: 56, bank: 0.02 },
  { t: 0.842, pos: [0.0, 38.0, -705.0], look: [0.0, 12.0, -1420.0], fov: 62, bank: -0.025 },
  { t: 0.885, pos: [0.0, 195.0, -1660.0], look: [0.0, -50.0, -3700.0], fov: 50, bank: 0.01 },
  { t: 0.925, pos: [0.0, 345.0, -2740.0], look: [0.0, 95.0, -4200.0], fov: 41, bank: 0.0 },

  // Act 08: The Quiet Horizon — Serene Stillness
  { t: 0.970, pos: [0.0, 376.0, -3060.0], look: [0.0, 140.0, -4200.0], fov: 37, bank: 0.0 },
  { t: 1.000, pos: [0.0, 380.0, -3100.0], look: [0.0, 146.0, -4200.0], fov: 36.5, bank: 0.0 },
];

/**
 * Exact 3D Sculpture & Tether Coordinates shared by WebGL (`pbr-world.js` / `scale-horizon.js`)
 * and CSS3D World-Space Typography (`spatial-dom.js`).
 *
 * `cssScale`: world units per CSS pixel (typically 0.010 to 0.014 for crisp editorial scale).
 * `textPos` & `textRot`: exact 3D placement of the CSS3DObject in world space.
 * `tetherOrigin`: exact 3D point on the CSS3D typography hairline anchor.
 * `tetherTarget`: exact 3D point on the physical WebGL sculpture!
 */
export const SPATIAL_ANCHORS = {
  floorY: -3.6,

  slideSlab: {
    pos: [0.0, 0.0, 0.0],
    width: 13.976,
    height: 8.735,
  },

  identityCore: {
    sculpturePos: [3.2, 1.55, -45.0],
    heroTextPos: [-2.6, 1.85, -42.5],
    heroTextRot: [0.0, 0.22, 0.0],
    cssScale: 0.0115,
    tetherOrigin: [0.54, 1.94, -43.20],
    tetherTarget: [1.30, 1.55, -44.59],
    milestones: [
      { id: 'google', pos: [-3.4, 0.75, -55.5], rot: [0.0, 0.24, 0.0], plinthPos: [-3.4, -2.1, -55.5] },
      { id: 'ucla', pos: [-1.2, 1.30, -61.0], rot: [0.0, 0.16, 0.0], plinthPos: [-1.2, -1.8, -61.0] },
      { id: 'sjtu', pos: [1.3, 1.85, -66.5], rot: [0.0, -0.14, 0.0], plinthPos: [1.3, -1.5, -66.5] },
    ],
  },

  bareMetal: {
    sculpturePos: [-3.1, 0.2, -96.0],
    mainTextPos: [2.7, 1.55, -93.0],
    mainTextRot: [0.0, -0.24, 0.0],
    cssScale: 0.0115,
    tetherOrigin: [-0.52, 1.15, -93.78],
    tetherTarget: [-1.40, 0.90, -95.40],
    tierCallouts: [
      { index: '01', pos: [-6.15, -1.35, -92.5], rot: [0.0, 0.28, 0.0], pin: [-4.1, -1.35, -94.5] },
      { index: '02', pos: [-6.15, 0.35, -95.0], rot: [0.0, 0.28, 0.0], pin: [-4.1, 0.35, -95.8] },
      { index: '03', pos: [-6.15, 2.05, -97.5], rot: [0.0, 0.28, 0.0], pin: [-4.1, 2.05, -97.2] },
    ],
  },

  cmeWaveguide: {
    sculpturePos: [3.0, 0.85, -137.0],
    textPos: [-2.5, 1.55, -134.0],
    textRot: [0.0, 0.24, 0.0],
    cssScale: 0.0115,
    tetherOrigin: [0.58, 1.38, -134.77],
    tetherTarget: [1.42, 0.91, -136.55],
  },

  projects: [
    {
      id: 'seed',
      stopT: 0.355,
      sculpturePos: [-3.5, 1.35, -173.0],
      textPos: [2.35, 1.55, -170.5],
      textRot: [0.0, -0.25, 0.0],
      tetherOrigin: [-0.60, 1.85, -171.25],
      tetherTarget: [-1.51, 1.35, -172.56],
      sculptureKind: 'sim-wafer',
      accent: '#d8b98a',
    },
    {
      id: 'securesim',
      stopT: 0.390,
      sculpturePos: [3.5, 1.45, -203.0],
      textPos: [-2.35, 1.6, -200.5],
      textRot: [0.0, 0.25, 0.0],
      tetherOrigin: [0.60, 1.90, -201.25],
      tetherTarget: [1.53, 1.45, -202.55],
      sculptureKind: 'titanium-gyro',
      accent: '#7ca8d6',
    },
    {
      id: 'flora',
      stopT: 0.425,
      sculpturePos: [-3.5, 1.5, -233.0],
      textPos: [2.35, 1.65, -230.5],
      textRot: [0.0, -0.25, 0.0],
      tetherOrigin: [-0.60, 1.95, -231.25],
      tetherTarget: [-1.73, 1.5, -233.08],
      sculptureKind: 'glass-strata',
      accent: '#8ec5b6',
    },
    {
      id: 'sonica',
      stopT: 0.460,
      sculpturePos: [3.5, 1.25, -263.0],
      textPos: [-2.35, 1.65, -260.5],
      textRot: [0.0, 0.25, 0.0],
      tetherOrigin: [0.60, 1.95, -261.25],
      tetherTarget: [1.65, 1.19, -263.05],
      sculptureKind: 'wave-topography',
      accent: '#d8b98a',
    },
    {
      id: 'mobile-vr',
      stopT: 0.495,
      sculpturePos: [-3.5, 1.55, -293.0],
      textPos: [2.35, 1.7, -290.5],
      textRot: [0.0, -0.25, 0.0],
      tetherOrigin: [-0.60, 2.00, -291.25],
      tetherTarget: [-1.65, 1.55, -293.05],
      sculptureKind: 'laminar-ribbon',
      accent: '#9bb8e8',
    },
    {
      id: 'gpt-code-learner',
      stopT: 0.530,
      sculpturePos: [3.5, 1.65, -323.0],
      textPos: [-2.35, 1.75, -320.5],
      textRot: [0.0, 0.25, 0.0],
      tetherOrigin: [0.60, 2.05, -321.25],
      tetherTarget: [1.72, 1.65, -322.58],
      sculptureKind: 'syntax-constellation',
      accent: '#c8bfe8',
    },
    {
      id: 'acemap',
      stopT: 0.562,
      sculpturePos: [0.0, 2.2, -358.0],
      textPos: [-3.6, 2.35, -352.5],
      textRot: [0.0, 0.22, 0.0],
      tetherOrigin: [-0.63, 2.65, -353.16],
      tetherTarget: [-0.2, 2.2, -356.8],
      sculptureKind: 'acemap-cloud',
      accent: '#f3efe6',
    },
  ],

  researchHelix: {
    spineX: 0.0,
    startZ: -406.0,
    stepZ: -4.1,
    startY: 3.8,
    stepY: 0.62,
    headerPos: [0.0, 9.6, -422.0],
    headerRot: [0.0, 0.0, 0.0],
  },

  playableOrrery: {
    sculpturePos: [3.2, 11.2, -498.0],
    headerPos: [-3.0, 14.35, -493.5],
    headerRot: [0.0, 0.20, 0.0],
    portals: [
      { id: 'seven-editions', pos: [-4.65, 11.95, -492.5], rot: [0.0, 0.24, 0.0], pin: [1.2, 11.7, -497.0] },
      { id: 'daily-tech', pos: [-1.35, 11.95, -494.0], rot: [0.0, 0.14, 0.0], pin: [1.8, 11.5, -497.5] },
      { id: 'devils-plan', pos: [-4.65, 9.35, -492.5], rot: [0.0, 0.24, 0.0], pin: [1.2, 10.6, -497.0] },
      { id: 'the-genius', pos: [-1.35, 9.35, -494.0], rot: [0.0, 0.14, 0.0], pin: [1.8, 10.5, -497.5] },
    ],
  },

  scaleExplosion: {
    microCenter: [0.0, 14.0, -590.0],
    planetCenter: [0.0, -1040.0, -4200.0],
    planetRadius: 1180.0,
    shardCount: 32768,
    scaleMarkers: [
      { id: 'm0', exponent: '10⁰ m', pos: [-3.6, 14.8, -594.0], rot: [0.0, 0.18, 0.0], cssScale: 0.014 },
      { id: 'm2', exponent: '10² m', pos: [14.0, 28.0, -680.0], rot: [0.0, -0.15, 0.0], cssScale: 0.065 },
      { id: 'm4', exponent: '10⁴ m', pos: [-68.0, 115.0, -1280.0], rot: [0.0, 0.12, 0.0], cssScale: 0.34 },
      { id: 'm7', exponent: '10⁷ m', pos: [185.0, 275.0, -2420.0], rot: [0.0, -0.08, 0.0], cssScale: 0.92 },
    ],
  },

  quietHorizon: {
    textPos: [0.0, 369.5, -3215.0],
    textRot: [-0.06, 0.0, 0.0],
    cssScale: 0.096,
  },
};

/**
 * Deterministic 3D placement for each of the 12 peer-reviewed publications (i = 0..11)
 * along the ascending spatial atrium corridor so WebGL mounting hardware and CSS3D plates fuse 1:1.
 */
export function getHelixPaperTransform(index) {
  const side = index % 2 === 0 ? -1 : 1;
  const x = side * (4.15 + 0.55 * Math.sin(index * 0.75));
  const y = SPATIAL_ANCHORS.researchHelix.startY + index * SPATIAL_ANCHORS.researchHelix.stepY;
  const z = SPATIAL_ANCHORS.researchHelix.startZ + index * SPATIAL_ANCHORS.researchHelix.stepZ;
  const rotY = side < 0 ? 0.26 : -0.26;
  const spinePin = [0.0, y - 0.15, z - 0.8];
  const tetherOrigin = [side < 0 ? x + 1.85 : x - 1.85, y, z];
  return {
    pos: [x, y, z],
    rot: [0.0, rotY, 0.0],
    cssScale: 0.0105,
    tetherOrigin,
    tetherTarget: spinePin,
  };
}
