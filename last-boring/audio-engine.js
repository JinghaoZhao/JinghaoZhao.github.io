/**
 * THE LAST BORING PORTFOLIO — JINGHAO ZHAO (jz.)
 * Procedural Web Audio Synthesizer & Spatial Acoustic Engine
 *
 * 100% pure Web Audio API — zero external audio files.
 * Tuned to an architectural D5 / D Lydian / Dmaj9 harmonic system:
 *   - Sub & Fifth Analog Ladder Drone (D1 36.71Hz / A1 55.00Hz / D2 73.42Hz)
 *   - 2.65s Procedural Stereo Velvet-Noise Architectural Convolver Reverb
 *   - Velocity-Reactive 24dB/oct Filter & Aerodynamic Telemetry Rush
 *   - Act 0 Mechanical Switch Key-Ticks & Visceral Silicon/Paper/Sub-Bass Shatter
 *   - Acts 0..8 Bespoke Crystalline Harmonic Swells
 *   - Act 7 (0.80 -> 0.92) Stereo-Widening Planetary Riser (D2 + A2 + E3 + F#3 + A3)
 *   - Act 8 (0.92 -> 1.00) Serene Warm Ivory Dmaj9 Horizon Resolution
 */

const MASTER_LEVEL = 0.78;

// Exact equal-temperament frequencies (A4 = 440 Hz) anchored in D
const NOTE = {
  D1: 36.7081,
  A1: 55.0,
  D2: 73.4162,
  A2: 110.0,
  D3: 146.8324,
  E3: 164.8138,
  Fs3: 184.9972,
  A3: 220.0,
  B3: 246.9417,
  Cs4: 277.1826,
  D4: 293.6648,
  E4: 329.6276,
  Fs4: 369.9944,
  Gs4: 415.3047,
  A4: 440.0,
  B4: 493.8833,
  Cs5: 554.3653,
  D5: 587.3295,
  E5: 659.2551,
  Fs5: 739.9888,
  Gs5: 830.6094,
  A5: 880.0,
  Cs6: 1108.7305,
  D6: 1174.659,
  E6: 1318.5102,
  Fs6: 1479.9777,
  Gs6: 1661.2188,
  A6: 1760.0,
  Cs7: 2217.461,
  E7: 2637.0205,
  Gs7: 3322.4376,
  A7: 3520.0,
  D8: 4698.636,
};

// Unique harmonic voicings per Act (0..8) for onActChange(actIndex)
const ACT_CHORDS = [
  // Act 0: Quiet paper/terminal reset (restrained open fifth)
  { notes: [NOTE.D4, NOTE.A4], gain: 0.032, attack: 0.04, decay: 0.9, stagger: 0.02, wave: 'sine' },
  // Act 1: Origin & Ferro-Silicon Core (deep magnetic Dsus2 bloom)
  { notes: [NOTE.D3, NOTE.A3, NOTE.E4, NOTE.A4], gain: 0.052, attack: 0.12, decay: 1.9, stagger: 0.035, wave: 'triangle' },
  // Act 2: GCE Bare Metal & Deterministic Fabric (precision clockwork fifths/ninths)
  { notes: [NOTE.A3, NOTE.D4, NOTE.E4, NOTE.A4, NOTE.E5], gain: 0.046, attack: 0.035, decay: 1.55, stagger: 0.024, wave: 'sine' },
  // Act 3: Monoliths I — Cellular & SIM Silicon (carrier-wave Dmaj7 crystal)
  { notes: [NOTE.D4, NOTE.Fs4, NOTE.A4, NOTE.Cs5, NOTE.E5], gain: 0.044, attack: 0.05, decay: 1.75, stagger: 0.03, wave: 'sine' },
  // Act 4: Monoliths II — Latency, Code & Knowledge (expansive constellation voicing)
  { notes: [NOTE.E3, NOTE.B3, NOTE.Fs4, NOTE.A4, NOTE.Cs5, NOTE.E5], gain: 0.044, attack: 0.06, decay: 2.0, stagger: 0.032, wave: 'sine' },
  // Act 5: The Research Archive Ring (obsidian sanctuary cathedral bells)
  { notes: [NOTE.Fs3, NOTE.Cs4, NOTE.E4, NOTE.A4, NOTE.D5, NOTE.A5], gain: 0.046, attack: 0.08, decay: 2.35, stagger: 0.04, wave: 'sine' },
  // Act 6: Interactive Worlds & Daily Craft (prismatic 6-note D Lydian kinetic orrery cascade)
  { notes: [NOTE.D4, NOTE.Fs4, NOTE.A4, NOTE.Cs5, NOTE.E5, NOTE.Gs5], gain: 0.042, attack: 0.025, decay: 1.85, stagger: 0.048, wave: 'sine' },
  // Act 7: The Swarm & Exponential Scale Jump (tectonic sub + cosmic open fifth)
  { notes: [NOTE.D2, NOTE.A2, NOTE.A3, NOTE.E4, NOTE.B4, NOTE.Fs5], gain: 0.054, attack: 0.18, decay: 2.6, stagger: 0.035, wave: 'triangle' },
  // Act 8: The Quiet Horizon Finale (transcendent warm ivory Dmaj9 halo)
  { notes: [NOTE.D3, NOTE.A3, NOTE.Fs4, NOTE.Cs5, NOTE.E5, NOTE.A5], gain: 0.048, attack: 0.24, decay: 3.1, stagger: 0.055, wave: 'sine' },
];

// Shard pitches for Act 0 silicon/glass fracture
const SHARD_FREQS = [
  NOTE.E6,
  NOTE.Fs6,
  NOTE.A6,
  NOTE.Cs7,
  NOTE.E7,
  NOTE.Gs7,
  NOTE.A7,
  NOTE.D8,
];

function clamp(v, min, max) {
  if (!Number.isFinite(v)) return min;
  return v < min ? min : v > max ? max : v;
}

function finiteOr(v, fallback) {
  return Number.isFinite(v) ? v : fallback;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0 || 1e-6), 0, 1);
  return t * t * (3 - 2 * t);
}

function safeTarget(param, target, now, timeConstant) {
  if (!param) return;
  const v = clamp(target, -24000, 24000);
  const tc = Math.max(0.004, finiteOr(timeConstant, 0.05));
  try {
    param.setTargetAtTime(v, now, tc);
  } catch (_) {
    // Ignore transient scheduling edge cases on suspended/closing contexts
  }
}

/**
 * Generates a warm analog soft-clipping tanh transfer curve for WaveShaperNode.
 */
function createWarmSaturationCurve(drive = 1.8, samples = 1024) {
  const curve = new Float32Array(samples);
  const norm = Math.tanh(drive) || 1;
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    curve[i] = Math.tanh(x * drive) / norm;
  }
  return curve;
}

/**
 * Generates a 2.65-second stereo architectural impulse response combining
 * discrete early obsidian reflections + exponentially decaying velvet/air-damped diffuse tail.
 */
function createVelvetReverbImpulse(ctx, durationSec = 2.65) {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * durationSec));
  const buffer = ctx.createBuffer(2, length, sampleRate);

  // Deterministic PRNG so spatial character is repeatable & click-free
  let seed = 0x6a7a3236;
  const rand = () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return ((seed >>> 0) / 4294967296) * 2 - 1;
  };

  // Early architectural reflections (timeSec, gainL, gainR)
  const earlyTaps = [
    [0.011, 0.34, 0.12],
    [0.019, 0.14, 0.32],
    [0.029, 0.26, 0.21],
    [0.043, 0.16, 0.28],
    [0.061, 0.22, 0.15],
    [0.083, 0.13, 0.21],
  ];

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);

    // 1. Place discrete early architectural taps
    for (let t = 0; t < earlyTaps.length; t++) {
      const idx = Math.floor(earlyTaps[t][0] * sampleRate);
      if (idx < length) {
        data[idx] += earlyTaps[t][ch + 1] * (ch === 0 ? 1 : -1);
      }
    }

    // 2. Velvet-noise + progressive low-pass damped architectural tail
    let lpState = 0;
    let hpState = 0;
    // Average ~2,200 velvet impulses/sec transitioning into dense diffuse tail
    const avgPulseSpacing = Math.max(3, Math.floor(sampleRate / 2600));
    let nextPulse = Math.floor(0.006 * sampleRate);

    for (let i = 0; i < length; i++) {
      const normT = i / length;
      // Dual-slope decay: quick initial bloom + lush 2.65s tail, 6ms pre-fade
      const fadeIn = Math.min(1, i / (0.006 * sampleRate));
      const env = fadeIn * (0.68 * Math.exp(-5.4 * normT) + 0.32 * Math.exp(-2.35 * normT));

      let raw = 0;
      if (i >= nextPulse) {
        raw = rand() > 0 ? 1.0 : -1.0;
        const jitter = Math.floor(((rand() + 1) * 0.5) * avgPulseSpacing * 1.7) + 2;
        nextPulse = i + jitter;
      }
      // Blend subtle continuous air diffusion with velvet impulses
      const excitation = (raw * 0.72 + rand() * 0.24) * env;

      // Progressive air-absorption one-pole lowpass (bright early -> warm dark tail)
      const alphaLp = 0.52 - 0.38 * Math.pow(normT, 0.65);
      lpState += alphaLp * (excitation - lpState);

      // Gentle 85Hz highpass subtraction so sub-bass never muddies the reverb tail
      hpState += 0.012 * (lpState - hpState);
      data[i] += (lpState - hpState) * 0.52;
    }
  }

  return buffer;
}

/**
 * Generates a reusable 2.8s stereo pink-tilted white noise buffer for velocity rush & transients.
 */
function createSculptedNoiseBuffer(ctx, durationSec = 2.8) {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * durationSec));
  const buffer = ctx.createBuffer(2, length, sampleRate);

  let seed = 0x9e3779b9;
  const rand = () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return ((seed >>> 0) / 4294967296) * 2 - 1;
  };

  for (let ch = 0; ch < 2; ch++) {
    const out = buffer.getChannelData(ch);
    // Paul Kellet pink-noise filter state blended with crisp white noise
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const w = rand();
      b0 = 0.99765 * b0 + w * 0.099046;
      b1 = 0.963 * b1 + w * 0.2965164;
      b2 = 0.57 * b2 + w * 1.0526913;
      const pink = (b0 + b1 + b2 + w * 0.1848) * 0.22;
      // Seamless loop crossfade on final 2048 samples
      out[i] = clamp(pink * 0.65 + w * 0.35, -1, 1);
    }
    // Crossfade tail into head so loop=true never clicks
    const xfade = Math.min(2048, Math.floor(length * 0.05));
    for (let i = 0; i < xfade; i++) {
      const a = i / xfade;
      const tailIdx = length - xfade + i;
      out[tailIdx] = out[tailIdx] * (1 - a) + out[i] * a;
    }
  }

  return buffer;
}

function createPanner(ctx, pan = 0) {
  if (typeof ctx.createStereoPanner === 'function') {
    const p = ctx.createStereoPanner();
    p.pan.value = clamp(pan, -1, 1);
    return p;
  }
  const fallback = ctx.createGain();
  fallback.pan = { value: pan, setTargetAtTime() {}, setValueAtTime() {} };
  return fallback;
}

export function createAudioEngine() {
  let ctx = null;
  let enabled = true; // Desired unmuted state (true by default per acoustic spec)
  let unlocked = false;
  let graphReady = false;

  // Master & Spatial Bus Nodes
  let masterGain = null;
  let limiter = null;
  let dryBus = null;
  let reverbSend = null;
  let reverbNode = null;
  let reverbReturn = null;
  let noiseBuffer = null;
  let softClipCurve = null;
  let shatterClipCurve = null;

  // Continuous Spatial Soundscape Nodes
  let soundscapeBus = null;
  let droneFilter1 = null;
  let droneFilter2 = null;
  let subGain = null;
  let warmDroneGain = null;
  let fifthGain = null;

  let shimmerBus = null;
  let shimmerFilter = null;

  let windFilter = null;
  let windGain = null;

  // Act 7 Exponential Scale Jump Riser (D2 + A2 + E3 + F#3 + A3 + E4 crown)
  let riserBus = null;
  let riserFilter1 = null;
  let riserFilter2 = null;
  let riserVoices = [];

  // Act 8 Quiet Horizon Warm Ivory Dmaj9 Sustain
  let horizonBus = null;
  let horizonSubGain = null;

  // Continuous Tracking & Debounce State
  let prevProgress = null;
  let smoothedMotion = 0;
  let lastSeenAct = null;
  let lastChimedAct = -1;
  let lastActChimeAt = -10;
  let lastHoverAt = -10;
  let lastTypeAt = -10;
  let lastShatterAt = -10;
  let gestureListenersAttached = false;

  function hasUserActivation() {
    if (typeof navigator !== 'undefined' && navigator.userActivation) {
      return Boolean(
        navigator.userActivation.isActive || navigator.userActivation.hasBeenActive
      );
    }
    return true;
  }

  function syncMasterGain(fast = false) {
    if (!ctx || !masterGain) return;
    const now = ctx.currentTime;
    const target = unlocked && enabled ? MASTER_LEVEL : 0.0;
    try {
      masterGain.gain.cancelScheduledValues(now);
      const tc = target > 0 ? (fast ? 0.018 : 0.09) : 0.055;
      masterGain.gain.setTargetAtTime(target, now, tc);
    } catch (_) {
      // Safe no-op
    }
  }

  function buildAudioGraph() {
    if (graphReady || !ctx) return;
    const now = ctx.currentTime;

    softClipCurve = createWarmSaturationCurve(1.65, 1024);
    shatterClipCurve = createWarmSaturationCurve(2.85, 1024);
    noiseBuffer = createSculptedNoiseBuffer(ctx, 2.8);

    // -------------------------------------------------------------------------
    // 1. MASTER BUS: Infrasonic HPF -> Gentle Limiter -> Click-Free Master Gain
    // -------------------------------------------------------------------------
    const dcBlocker = ctx.createBiquadFilter();
    dcBlocker.type = 'highpass';
    dcBlocker.frequency.value = 20;
    dcBlocker.Q.value = 0.707;

    limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -8.5;
    limiter.knee.value = 10.0;
    limiter.ratio.value = 6.0;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.18;

    masterGain = ctx.createGain();
    masterGain.gain.value = 0.0001;

    dryBus = ctx.createGain();
    dryBus.gain.value = 1.0;

    // Procedural 2.65s Stereo Velvet-Noise Architectural Convolver Reverb
    reverbSend = ctx.createGain();
    reverbSend.gain.value = 1.0;

    reverbNode = ctx.createConvolver();
    reverbNode.buffer = createVelvetReverbImpulse(ctx, 2.65);

    reverbReturn = ctx.createGain();
    reverbReturn.gain.value = 0.44;

    dryBus.connect(dcBlocker);
    reverbSend.connect(reverbNode);
    reverbNode.connect(reverbReturn);
    reverbReturn.connect(dcBlocker);

    dcBlocker.connect(limiter);
    limiter.connect(masterGain);
    masterGain.connect(ctx.destination);

    // Continuous soundscape master fader (fades in gently over ~0.7s on unlock)
    soundscapeBus = ctx.createGain();
    soundscapeBus.gain.setValueAtTime(0.0001, now);
    soundscapeBus.gain.setTargetAtTime(1.0, now, 0.26);
    soundscapeBus.connect(dryBus);

    const soundscapeReverbTap = ctx.createGain();
    soundscapeReverbTap.gain.value = 0.28;
    soundscapeBus.connect(soundscapeReverbTap);
    soundscapeReverbTap.connect(reverbSend);

    // -------------------------------------------------------------------------
    // 2. WARM ANALOG-MODELED SUB-BASS & FIFTH DRONE (D1 / A1 / D2)
    //    Cascaded 2x 12dB BiquadFilterNode = true 24dB/oct warm ladder lowpass
    // -------------------------------------------------------------------------
    subGain = ctx.createGain();
    subGain.gain.value = 0.035;

    const subOsc = ctx.createOscillator();
    subOsc.type = 'sine';
    subOsc.frequency.value = NOTE.D1;
    subOsc.connect(subGain);
    subGain.connect(soundscapeBus);
    subOsc.start(now);

    droneFilter1 = ctx.createBiquadFilter();
    droneFilter1.type = 'lowpass';
    droneFilter1.frequency.value = 135;
    droneFilter1.Q.value = 1.25;

    const droneDrive = ctx.createWaveShaper();
    droneDrive.curve = softClipCurve;
    droneDrive.oversample = '2x';

    droneFilter2 = ctx.createBiquadFilter();
    droneFilter2.type = 'lowpass';
    droneFilter2.frequency.value = 135;
    droneFilter2.Q.value = 0.8;

    warmDroneGain = ctx.createGain();
    warmDroneGain.gain.value = 0.045;

    const warmSaw = ctx.createOscillator();
    warmSaw.type = 'sawtooth';
    warmSaw.frequency.value = NOTE.D2;
    warmSaw.detune.value = -6.5;

    const warmSawLevel = ctx.createGain();
    warmSawLevel.gain.value = 0.48;
    warmSaw.connect(warmSawLevel);
    warmSawLevel.connect(droneFilter1);

    const warmTri = ctx.createOscillator();
    warmTri.type = 'triangle';
    warmTri.frequency.value = NOTE.D2;
    warmTri.detune.value = 6.5;

    const warmTriLevel = ctx.createGain();
    warmTriLevel.gain.value = 0.65;
    warmTri.connect(warmTriLevel);
    warmTriLevel.connect(droneFilter1);

    fifthGain = ctx.createGain();
    fifthGain.gain.value = 0.34;

    const fifthOsc = ctx.createOscillator();
    fifthOsc.type = 'triangle';
    fifthOsc.frequency.value = NOTE.A1;
    fifthOsc.detune.value = 3.0;
    fifthOsc.connect(fifthGain);
    fifthGain.connect(droneFilter1);

    droneFilter1.connect(droneDrive);
    droneDrive.connect(droneFilter2);
    droneFilter2.connect(warmDroneGain);
    warmDroneGain.connect(soundscapeBus);

    warmSaw.start(now);
    warmTri.start(now);
    fifthOsc.start(now);

    // -------------------------------------------------------------------------
    // 3. AIRY HIGH-REGISTER SHIMMER PAD (Stereo A3 / E4 / F#4 Halo)
    // -------------------------------------------------------------------------
    shimmerFilter = ctx.createBiquadFilter();
    shimmerFilter.type = 'lowpass';
    shimmerFilter.frequency.value = 920;
    shimmerFilter.Q.value = 0.7;

    shimmerBus = ctx.createGain();
    shimmerBus.gain.value = 0.008;

    const shimmerConfigs = [
      { freq: NOTE.A3, detune: -5, pan: -0.45, level: 0.42, type: 'sine' },
      { freq: NOTE.E4, detune: 5, pan: 0.45, level: 0.38, type: 'sine' },
      { freq: NOTE.Fs4, detune: -3, pan: -0.18, level: 0.24, type: 'triangle' },
      { freq: NOTE.A4, detune: 4, pan: 0.22, level: 0.16, type: 'sine' },
    ];

    for (let i = 0; i < shimmerConfigs.length; i++) {
      const cfg = shimmerConfigs[i];
      const osc = ctx.createOscillator();
      osc.type = cfg.type;
      osc.frequency.value = cfg.freq;
      osc.detune.value = cfg.detune;
      const g = ctx.createGain();
      g.gain.value = cfg.level;
      const pan = createPanner(ctx, cfg.pan);
      osc.connect(g);
      g.connect(pan);
      pan.connect(shimmerFilter);
      osc.start(now);
    }

    shimmerFilter.connect(shimmerBus);
    shimmerBus.connect(soundscapeBus);

    const shimmerWet = ctx.createGain();
    shimmerWet.gain.value = 0.85;
    shimmerBus.connect(shimmerWet);
    shimmerWet.connect(reverbSend);

    // -------------------------------------------------------------------------
    // 4. VELOCITY-REACTIVE AERODYNAMIC TELEMETRY / AIR RUSH
    // -------------------------------------------------------------------------
    const windSource = ctx.createBufferSource();
    windSource.buffer = noiseBuffer;
    windSource.loop = true;

    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 440;
    windFilter.Q.value = 1.75;

    const windSoftener = ctx.createBiquadFilter();
    windSoftener.type = 'lowpass';
    windSoftener.frequency.value = 2600;
    windSoftener.Q.value = 0.6;

    windGain = ctx.createGain();
    windGain.gain.value = 0.0001;

    windSource.connect(windFilter);
    windFilter.connect(windSoftener);
    windSoftener.connect(windGain);
    windGain.connect(soundscapeBus);
    windSource.start(now);

    // -------------------------------------------------------------------------
    // 5. ACT 7 (0.80 -> 0.92) EXPONENTIAL SCALE JUMP HARMONIC RISER
    //    Majestic D2 + A2 + E3 + F#3 + A3 (+ E4 shimmer) widening in stereo
    // -------------------------------------------------------------------------
    riserFilter1 = ctx.createBiquadFilter();
    riserFilter1.type = 'lowpass';
    riserFilter1.frequency.value = 280;
    riserFilter1.Q.value = 1.15;

    riserFilter2 = ctx.createBiquadFilter();
    riserFilter2.type = 'lowpass';
    riserFilter2.frequency.value = 320;
    riserFilter2.Q.value = 0.75;

    riserBus = ctx.createGain();
    riserBus.gain.value = 0.0001;

    const riserSpec = [
      { freq: NOTE.D2, type: 'sawtooth', detune: -4, maxPan: 0.0, level: 0.34 },
      { freq: NOTE.A2, type: 'sawtooth', detune: 5, maxPan: -0.32, level: 0.30 },
      { freq: NOTE.E3, type: 'triangle', detune: -6, maxPan: 0.56, level: 0.28 },
      { freq: NOTE.Fs3, type: 'sawtooth', detune: 4, maxPan: -0.76, level: 0.22 },
      { freq: NOTE.A3, type: 'triangle', detune: 7, maxPan: 0.92, level: 0.26 },
      { freq: NOTE.E4, type: 'sine', detune: -3, maxPan: -0.48, level: 0.16 },
    ];

    riserVoices = riserSpec.map((spec) => {
      const osc = ctx.createOscillator();
      osc.type = spec.type;
      osc.frequency.value = spec.freq;
      osc.detune.value = spec.detune;

      const vGain = ctx.createGain();
      vGain.gain.value = spec.level;

      const panner = createPanner(ctx, spec.maxPan * 0.15);
      osc.connect(vGain);
      vGain.connect(panner);
      panner.connect(riserFilter1);
      osc.start(now);

      return { osc, panner, baseDetune: spec.detune, maxPan: spec.maxPan };
    });

    riserFilter1.connect(riserFilter2);
    riserFilter2.connect(riserBus);
    riserBus.connect(soundscapeBus);

    const riserReverbTap = ctx.createGain();
    riserReverbTap.gain.value = 0.72;
    riserBus.connect(riserReverbTap);
    riserReverbTap.connect(reverbSend);

    // -------------------------------------------------------------------------
    // 6. ACT 8 (0.92 -> 1.00) QUIET HORIZON — WARM IVORY Dmaj9 SUSTAIN
    // -------------------------------------------------------------------------
    horizonBus = ctx.createGain();
    horizonBus.gain.value = 0.0001;

    horizonSubGain = ctx.createGain();
    horizonSubGain.gain.value = 0.42;

    const horizonSub = ctx.createOscillator();
    horizonSub.type = 'sine';
    horizonSub.frequency.value = NOTE.D2;
    horizonSub.connect(horizonSubGain);
    horizonSubGain.connect(horizonBus);
    horizonSub.start(now);

    const dmaj9Choir = [
      { freq: NOTE.A2, pan: -0.22, level: 0.30, detune: -2 },
      { freq: NOTE.Fs3, pan: -0.46, level: 0.25, detune: 3 },
      { freq: NOTE.Cs4, pan: 0.44, level: 0.22, detune: -3 },
      { freq: NOTE.E4, pan: 0.24, level: 0.24, detune: 4 },
      { freq: NOTE.A4, pan: 0.0, level: 0.11, detune: -2 },
    ];

    for (let i = 0; i < dmaj9Choir.length; i++) {
      const voice = dmaj9Choir[i];
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = voice.freq;
      osc.detune.value = voice.detune;
      const g = ctx.createGain();
      g.gain.value = voice.level;
      const p = createPanner(ctx, voice.pan);
      osc.connect(g);
      g.connect(p);
      p.connect(horizonBus);
      osc.start(now);
    }

    horizonBus.connect(soundscapeBus);
    const horizonWet = ctx.createGain();
    horizonWet.gain.value = 0.68;
    horizonBus.connect(horizonWet);
    horizonWet.connect(reverbSend);

    graphReady = true;
  }

  function removeGestureListeners() {
    if (!gestureListenersAttached || typeof window === 'undefined') return;
    window.removeEventListener('pointerdown', onFirstGesture, true);
    window.removeEventListener('keydown', onFirstGesture, true);
    window.removeEventListener('touchstart', onFirstGesture, true);
    window.removeEventListener('mousedown', onFirstGesture, true);
    gestureListenersAttached = false;
  }

  function onFirstGesture() {
    unlock(true);
    if (ctx && ctx.state === 'running') {
      removeGestureListeners();
    }
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('pointerdown', onFirstGesture, { capture: true, passive: true });
    window.addEventListener('keydown', onFirstGesture, { capture: true, passive: true });
    window.addEventListener('touchstart', onFirstGesture, { capture: true, passive: true });
    window.addEventListener('mousedown', onFirstGesture, { capture: true, passive: true });
    gestureListenersAttached = true;
  }

  /**
   * Creates and/or resumes the AudioContext cleanly.
   * Safe to call repeatedly on click/wheel/keydown/touchstart or timers.
   */
  function unlock(fromGesture = false) {
    if (typeof window === 'undefined') return false;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;

    // Avoid instantiating a blocked AudioContext before user gesture (prevents console warnings)
    if (!ctx && !fromGesture && !hasUserActivation()) {
      return false;
    }

    try {
      if (!ctx) {
        ctx = new AudioCtx({ latencyHint: 'interactive' });
        buildAudioGraph();
        ctx.onstatechange = () => {
          if (ctx && ctx.state === 'running') {
            unlocked = true;
            syncMasterGain(false);
            removeGestureListeners();
          }
        };
      }

      if (ctx.state === 'suspended') {
        const resumePromise = ctx.resume();
        if (resumePromise && typeof resumePromise.then === 'function') {
          resumePromise
            .then(() => {
              unlocked = true;
              syncMasterGain(false);
              removeGestureListeners();
            })
            .catch(() => {});
        }
      }

      if (ctx.state === 'running' || fromGesture || hasUserActivation()) {
        const justUnlocked = !unlocked;
        unlocked = true;
        syncMasterGain(justUnlocked);
      }
    } catch (_) {
      return false;
    }

    return Boolean(unlocked && enabled);
  }

  function setEnabled(nextEnabled) {
    enabled = Boolean(nextEnabled);
    if (enabled && (!ctx || ctx.state === 'suspended') && hasUserActivation()) {
      unlock(true);
    }
    syncMasterGain(false);
    return enabled;
  }

  function toggleMute() {
    return setEnabled(!enabled);
  }

  function isEnabled() {
    return Boolean(unlocked && enabled && ctx && ctx.state !== 'closed');
  }

  /**
   * Crisp mechanical terminal key-tick for Act 0 self-editing cursor.
   */
  function playTypeTick(accent = false) {
    if (!unlocked || !enabled || !ctx || !graphReady) return;
    const now = ctx.currentTime;
    if (now - lastTypeAt < 0.014) return;
    lastTypeAt = now;

    try {
      const t0 = now + 0.002;
      const isAccent = Boolean(accent);
      const jitter = 0.94 + Math.random() * 0.12;
      const panVal = (Math.random() - 0.5) * 0.22;

      const panner = createPanner(ctx, panVal);
      panner.connect(dryBus);

      // 1. Tactile key-switch click burst (bandpass sculpted noise)
      const clickSrc = ctx.createBufferSource();
      clickSrc.buffer = noiseBuffer;
      const offset = Math.random() * 1.8;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime((isAccent ? 3350 : 2550) * jitter, t0);
      bp.Q.setValueAtTime(3.6, t0);

      const clickGain = ctx.createGain();
      const peakClick = isAccent ? 0.13 : 0.085;
      clickGain.gain.setValueAtTime(0.0001, t0);
      clickGain.gain.linearRampToValueAtTime(peakClick, t0 + 0.0015);
      clickGain.gain.exponentialRampToValueAtTime(0.0001, t0 + (isAccent ? 0.018 : 0.012));

      clickSrc.connect(bp);
      bp.connect(clickGain);
      clickGain.connect(panner);

      clickSrc.start(t0, offset, 0.028);
      clickSrc.stop(t0 + 0.03);

      // 2. Keycap housing thock (micro pitch-drop sine/triangle impulse)
      const bodyOsc = ctx.createOscillator();
      bodyOsc.type = isAccent ? 'triangle' : 'sine';
      bodyOsc.frequency.setValueAtTime((isAccent ? 590 : 410) * jitter, t0);
      bodyOsc.frequency.exponentialRampToValueAtTime((isAccent ? 185 : 142) * jitter, t0 + 0.024);

      const bodyGain = ctx.createGain();
      bodyGain.gain.setValueAtTime(0.0001, t0);
      bodyGain.gain.linearRampToValueAtTime(isAccent ? 0.095 : 0.06, t0 + 0.002);
      bodyGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.028);

      bodyOsc.connect(bodyGain);
      bodyGain.connect(panner);

      bodyOsc.start(t0);
      bodyOsc.stop(t0 + 0.032);
      bodyOsc.onended = () => {
        try {
          panner.disconnect();
        } catch (_) {}
      };
    } catch (_) {
      // Safe fallback
    }
  }

  /**
   * Tactile Act 0 Shatter:
   * (a) Sub-bass seismic drop (55Hz -> 24Hz sine with warm soft saturation)
   * (b) Paper-rip + bandpass-swept fracture crack
   * (c) 8 randomized micro-delayed high-Q crystalline glass/silicon shard pings across L/R into reverb
   */
  function playShatter() {
    if (!ctx && hasUserActivation()) {
      unlock(true);
    }
    if (!unlocked || !enabled || !ctx || !graphReady) return;

    const now = ctx.currentTime;
    if (now - lastShatterAt < 0.15) return;
    lastShatterAt = now;

    // Ensure master gain reaches full tactile authority cleanly on immediate click-break
    syncMasterGain(true);

    try {
      const t0 = now + 0.004;

      // -----------------------------------------------------------------------
      // (a) SUB-BASS SEISMIC DROP (55Hz -> 24Hz + 118Hz chest transient + soft saturation)
      // -----------------------------------------------------------------------
      const subDropOsc = ctx.createOscillator();
      subDropOsc.type = 'sine';
      subDropOsc.frequency.setValueAtTime(55.0, t0);
      subDropOsc.frequency.exponentialRampToValueAtTime(52.0, t0 + 0.06);
      subDropOsc.frequency.exponentialRampToValueAtTime(26.0, t0 + 0.88);
      subDropOsc.frequency.exponentialRampToValueAtTime(24.0, t0 + 1.38);

      const punchOsc = ctx.createOscillator();
      punchOsc.type = 'sine';
      punchOsc.frequency.setValueAtTime(124.0, t0);
      punchOsc.frequency.exponentialRampToValueAtTime(48.0, t0 + 0.055);

      const punchGain = ctx.createGain();
      punchGain.gain.setValueAtTime(0.0001, t0);
      punchGain.gain.linearRampToValueAtTime(0.32, t0 + 0.004);
      punchGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.095);

      const subDropEnv = ctx.createGain();
      subDropEnv.gain.setValueAtTime(0.0001, t0);
      subDropEnv.gain.linearRampToValueAtTime(0.46, t0 + 0.016);
      subDropEnv.gain.setValueAtTime(0.44, t0 + 0.14);
      subDropEnv.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.42);

      const subSat = ctx.createWaveShaper();
      subSat.curve = shatterClipCurve;
      subSat.oversample = '2x';

      const subLp = ctx.createBiquadFilter();
      subLp.type = 'lowpass';
      subLp.frequency.setValueAtTime(195, t0);
      subLp.frequency.exponentialRampToValueAtTime(78, t0 + 1.2);

      subDropOsc.connect(subDropEnv);
      punchOsc.connect(punchGain);
      subDropEnv.connect(subSat);
      punchGain.connect(subSat);
      subSat.connect(subLp);
      subLp.connect(dryBus);

      subDropOsc.start(t0);
      subDropOsc.stop(t0 + 1.46);
      punchOsc.start(t0);
      punchOsc.stop(t0 + 0.11);
      subDropOsc.onended = () => {
        try {
          subLp.disconnect();
        } catch (_) {}
      };

      // -----------------------------------------------------------------------
      // (b) PAPER-RIP + BANDPASS-SWEPT FRACTURE CRACK
      // -----------------------------------------------------------------------
      // b1. High-voltage brittle initial snap (0 -> 65ms)
      const crackSrc = ctx.createBufferSource();
      crackSrc.buffer = noiseBuffer;

      const crackHp = ctx.createBiquadFilter();
      crackHp.type = 'highpass';
      crackHp.frequency.setValueAtTime(1450, t0);

      const crackPeak = ctx.createBiquadFilter();
      crackPeak.type = 'peaking';
      crackPeak.frequency.setValueAtTime(3400, t0);
      crackPeak.Q.setValueAtTime(2.2, t0);
      crackPeak.gain.setValueAtTime(7.5, t0);

      const crackGain = ctx.createGain();
      crackGain.gain.setValueAtTime(0.0001, t0);
      crackGain.gain.linearRampToValueAtTime(0.28, t0 + 0.003);
      crackGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.068);

      crackSrc.connect(crackHp);
      crackHp.connect(crackPeak);
      crackPeak.connect(crackGain);
      crackGain.connect(dryBus);

      const crackRev = ctx.createGain();
      crackRev.gain.value = 0.42;
      crackGain.connect(crackRev);
      crackRev.connect(reverbSend);

      crackSrc.start(t0, 0.15, 0.08);
      crackSrc.stop(t0 + 0.085);

      // b2. Fibrous 1999 paper-rip & bandpass downward fracture sweep (8ms -> 340ms)
      const ripSrc = ctx.createBufferSource();
      ripSrc.buffer = noiseBuffer;
      ripSrc.playbackRate.setValueAtTime(1.18, t0 + 0.006);
      ripSrc.playbackRate.exponentialRampToValueAtTime(0.68, t0 + 0.34);

      const ripBp = ctx.createBiquadFilter();
      ripBp.type = 'bandpass';
      ripBp.frequency.setValueAtTime(2950, t0 + 0.006);
      ripBp.frequency.exponentialRampToValueAtTime(420, t0 + 0.33);
      ripBp.Q.setValueAtTime(2.65, t0 + 0.006);

      const ripGain = ctx.createGain();
      ripGain.gain.setValueAtTime(0.0001, t0 + 0.006);
      ripGain.gain.linearRampToValueAtTime(0.22, t0 + 0.022);
      ripGain.gain.linearRampToValueAtTime(0.12, t0 + 0.048);
      ripGain.gain.linearRampToValueAtTime(0.24, t0 + 0.072); // Secondary fibrous tear crest
      ripGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.35);

      ripSrc.connect(ripBp);
      ripBp.connect(ripGain);
      ripGain.connect(dryBus);

      const ripRev = ctx.createGain();
      ripRev.gain.value = 0.55;
      ripGain.connect(ripRev);
      ripRev.connect(reverbSend);

      ripSrc.start(t0 + 0.006, 0.6, 0.36);
      ripSrc.stop(t0 + 0.37);
      ripSrc.onended = () => {
        try {
          crackGain.disconnect();
          crackRev.disconnect();
          ripGain.disconnect();
          ripRev.disconnect();
        } catch (_) {}
      };

      // -----------------------------------------------------------------------
      // (c) 8 RANDOMIZED MICRO-DELAYED HIGH-Q CRYSTALLINE SILICON SHARD PINGS
      // -----------------------------------------------------------------------
      const shardCount = 8;
      for (let i = 0; i < shardCount; i++) {
        // Stagger from 12ms out to ~410ms with organic scatter
        const norm = i / (shardCount - 1);
        const delay = 0.012 + Math.pow(norm, 1.25) * 0.36 + Math.random() * 0.038;
        const ts = t0 + delay;

        // Wide alternating L/R stereo field (-0.92 .. +0.92)
        const side = i % 2 === 0 ? -1 : 1;
        const panPos = clamp(side * (0.28 + 0.64 * Math.random()), -0.94, 0.94);

        const baseFreq =
          SHARD_FREQS[i % SHARD_FREQS.length] * (0.985 + Math.random() * 0.03);
        const decayDur = 0.28 + Math.random() * 0.36;
        const amp = (0.075 - norm * 0.028) * (0.85 + Math.random() * 0.3);

        const shardPan = createPanner(ctx, panPos);
        const shardDry = ctx.createGain();
        shardDry.gain.value = 0.62;
        const shardWet = ctx.createGain();
        shardWet.gain.value = 0.92;

        shardPan.connect(shardDry);
        shardDry.connect(dryBus);
        shardPan.connect(shardWet);
        shardWet.connect(reverbSend);

        // High-Q resonant noise excitation ping (glass edge fracture)
        const pingNoise = ctx.createBufferSource();
        pingNoise.buffer = noiseBuffer;
        const pingFilter = ctx.createBiquadFilter();
        pingFilter.type = 'bandpass';
        pingFilter.frequency.setValueAtTime(Math.min(baseFreq, 9500), ts);
        pingFilter.Q.setValueAtTime(15.0, ts);

        const pingEnv = ctx.createGain();
        pingEnv.gain.setValueAtTime(0.0001, ts);
        pingEnv.gain.linearRampToValueAtTime(amp * 1.35, ts + 0.002);
        pingEnv.gain.exponentialRampToValueAtTime(0.0001, ts + 0.045);

        pingNoise.connect(pingFilter);
        pingFilter.connect(pingEnv);
        pingEnv.connect(shardPan);
        pingNoise.start(ts, (i * 0.27) % 2.0, 0.055);
        pingNoise.stop(ts + 0.06);

        // Fundamental crystalline bell partial + inharmonic silicon partial (2.756x)
        const osc1 = ctx.createOscillator();
        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(baseFreq, ts);

        const osc2 = ctx.createOscillator();
        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(Math.min(baseFreq * 2.756, 14000), ts);

        const env1 = ctx.createGain();
        env1.gain.setValueAtTime(0.0001, ts);
        env1.gain.linearRampToValueAtTime(amp, ts + 0.0025);
        env1.gain.exponentialRampToValueAtTime(0.0001, ts + decayDur);

        const env2 = ctx.createGain();
        env2.gain.setValueAtTime(0.0001, ts);
        env2.gain.linearRampToValueAtTime(amp * 0.38, ts + 0.0018);
        env2.gain.exponentialRampToValueAtTime(0.0001, ts + decayDur * 0.42);

        osc1.connect(env1);
        env1.connect(shardPan);
        osc2.connect(env2);
        env2.connect(shardPan);

        osc1.start(ts);
        osc1.stop(ts + decayDur + 0.02);
        osc2.start(ts);
        osc2.stop(ts + decayDur * 0.45 + 0.02);

        osc1.onended = () => {
          try {
            shardPan.disconnect();
            shardDry.disconnect();
            shardWet.disconnect();
          } catch (_) {}
        };
      }
    } catch (_) {
      // Safe fallback
    }
  }

  /**
   * Subtle, cinematic crystalline harmonic swell tuned uniquely for Acts 0..8.
   */
  function onActChange(actIndex) {
    const idx = clamp(Math.round(finiteOr(actIndex, 0)), 0, ACT_CHORDS.length - 1);
    if (!unlocked || !enabled || !ctx || !graphReady) {
      lastChimedAct = idx;
      return;
    }

    const now = ctx.currentTime;
    // Prevent duplicate triggers if called from both main.js & update() in the same transition
    if (idx === lastChimedAct && now - lastActChimeAt < 0.3) return;
    // Throttle amplitude slightly during rapid multi-act scrubbing
    const rapidFactor = now - lastActChimeAt < 0.22 ? 0.55 : 1.0;

    lastChimedAct = idx;
    lastActChimeAt = now;

    try {
      const preset = ACT_CHORDS[idx];
      const notes = preset.notes;
      const chordBus = ctx.createGain();
      chordBus.gain.value = 1.0;

      const drySend = ctx.createGain();
      drySend.gain.value = 0.46;
      const wetSend = ctx.createGain();
      wetSend.gain.value = 0.88;

      chordBus.connect(drySend);
      drySend.connect(dryBus);
      chordBus.connect(wetSend);
      wetSend.connect(reverbSend);

      const count = notes.length;
      for (let i = 0; i < count; i++) {
        const freq = notes[i];
        const tStart = now + 0.008 + i * preset.stagger;
        const attack = preset.attack;
        const decay = preset.decay;
        const panPos = count > 1 ? ((i / (count - 1)) * 2 - 1) * 0.62 : 0;
        const voicePeak = (preset.gain / Math.sqrt(count)) * rapidFactor;

        const osc = ctx.createOscillator();
        osc.type = preset.wave;
        osc.frequency.setValueAtTime(freq, tStart);
        osc.detune.setValueAtTime((i % 2 === 0 ? -1 : 1) * 2.5, tStart);

        // Soft upper crystalline harmonic bell shimmer (2x octave kiss on attack)
        const harmonicOsc = ctx.createOscillator();
        harmonicOsc.type = 'sine';
        harmonicOsc.frequency.setValueAtTime(freq * 2, tStart);

        const vEnv = ctx.createGain();
        vEnv.gain.setValueAtTime(0.0001, tStart);
        vEnv.gain.linearRampToValueAtTime(voicePeak, tStart + attack);
        vEnv.gain.exponentialRampToValueAtTime(0.0001, tStart + attack + decay);

        const hEnv = ctx.createGain();
        hEnv.gain.setValueAtTime(0.0001, tStart);
        hEnv.gain.linearRampToValueAtTime(voicePeak * 0.22, tStart + attack * 0.5);
        hEnv.gain.exponentialRampToValueAtTime(0.0001, tStart + attack + decay * 0.38);

        const pan = createPanner(ctx, panPos);
        osc.connect(vEnv);
        harmonicOsc.connect(hEnv);
        vEnv.connect(pan);
        hEnv.connect(pan);
        pan.connect(chordBus);

        osc.start(tStart);
        osc.stop(tStart + attack + decay + 0.04);
        harmonicOsc.start(tStart);
        harmonicOsc.stop(tStart + attack + decay * 0.42 + 0.04);

        if (i === count - 1) {
          osc.onended = () => {
            try {
              chordBus.disconnect();
              drySend.disconnect();
              wetSend.disconnect();
            } catch (_) {}
          };
        }
      }
    } catch (_) {
      // Safe fallback
    }
  }

  /**
   * Delicate Swiss-instrument micro-impulse for HUD hover / button interactions.
   */
  function playHoverTick() {
    if (!unlocked || !enabled || !ctx || !graphReady) return;
    const now = ctx.currentTime;
    if (now - lastHoverAt < 0.038) return;
    lastHoverAt = now;

    try {
      const t0 = now + 0.002;
      const pan = createPanner(ctx, (Math.random() - 0.5) * 0.3);

      const osc = ctx.createOscillator();
      osc.type = 'sine';
      // Subtle D-Lydian crystal interval alternation (A6 / E6)
      const startFreq = Math.random() > 0.45 ? NOTE.A6 : NOTE.E6;
      osc.frequency.setValueAtTime(startFreq, t0);
      osc.frequency.exponentialRampToValueAtTime(startFreq * 0.5, t0 + 0.019);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(0.026, t0 + 0.0018);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.024);

      const wet = ctx.createGain();
      wet.gain.value = 0.25;

      osc.connect(env);
      env.connect(pan);
      pan.connect(dryBus);
      pan.connect(wet);
      wet.connect(reverbSend);

      osc.start(t0);
      osc.stop(t0 + 0.028);
      osc.onended = () => {
        try {
          pan.disconnect();
          wet.disconnect();
        } catch (_) {}
      };
    } catch (_) {
      // Safe fallback
    }
  }

  /**
   * Continuously sculpts spatial drone cutoff, velocity rush, Act 7 scale-jump riser,
   * and Act 8 warm ivory Dmaj9 horizon sustain.
   */
  function update(state = {}) {
    const t = finiteOr(state.time, 0);
    const dt = clamp(finiteOr(state.dt, 0.016), 0.001, 0.25);
    const p = clamp(finiteOr(state.progress, 0), 0, 1);
    const rawVel = finiteOr(state.velocity, 0);
    const hasAct = Number.isFinite(state.actIndex);
    const actIdx = hasAct ? clamp(Math.round(state.actIndex), 0, 8) : null;

    // Normalize camera motion across either progress-rate or world-unit velocity scales
    let dpDt = 0;
    if (prevProgress !== null) {
      const dp = Math.abs(p - prevProgress);
      // Guard single-frame snap teleports from spiking wind noise
      dpDt = dp > 0.22 ? 0.14 : dp / Math.max(dt, 0.004);
    }
    prevProgress = p;

    const absVel = Math.abs(rawVel);
    const velNorm = absVel <= 2.5 ? absVel / 0.24 : Math.min(1, absVel / 140);
    const instantMotion = clamp(Math.max(dpDt / 0.2, velNorm * 0.85), 0, 1);
    const followAlpha = 1 - Math.exp(-dt * 7.5);
    smoothedMotion += (instantMotion - smoothedMotion) * followAlpha;

    // Track act transitions gracefully if actIndex is supplied
    if (actIdx !== null) {
      if (lastSeenAct === null) {
        lastSeenAct = actIdx;
        lastChimedAct = actIdx;
      } else if (actIdx !== lastSeenAct) {
        lastSeenAct = actIdx;
        // Avoid overlapping Act 0 reset chime during initial shatter break
        if (actIdx > 0) {
          onActChange(actIdx);
        }
      }
    }

    if (!ctx || !graphReady || ctx.state === 'closed') return;

    const now = ctx.currentTime;
    const tc = 0.075;

    // Envelope weights across the 9-act spatial journey
    const postBreak = smoothstep(0.018, 0.085, p); // Quiet on 1999 paper -> blooms into 3D space
    const riserRise = smoothstep(0.775, 0.895, p); // Act 7 Scale Jump climb
    const riserResolve = 1 - smoothstep(0.905, 0.955, p); // Crossfade out into Quiet Horizon
    const riserAmt = riserRise * riserResolve;
    const horizonAmt = smoothstep(0.905, 0.96, p); // Act 8 Warm Ivory Dmaj9 sustain

    // Slow organic breathing modulations
    const breathA = Math.sin(t * 0.23) * 0.5 + 0.5;
    const breathB = Math.cos(t * 0.17) * 0.5 + 0.5;

    // 1. Sub-Bass & 24dB/oct Analog Ladder Drone
    const baseSub = 0.018 + 0.078 * postBreak * (1 - 0.22 * horizonAmt) + 0.022 * riserAmt;
    const baseWarm = 0.012 + 0.056 * postBreak * (1 - 0.52 * horizonAmt) + 0.016 * smoothedMotion;
    const fifthPresence = 0.28 + 0.24 * smoothedMotion + 0.22 * riserAmt;

    // Base cutoff evolves across acts + opens dynamically with scroll/camera velocity
    const journeyBrightness = smoothstep(0.12, 0.76, p) * 75;
    const rawCutoff =
      88 +
      postBreak * (82 + journeyBrightness + breathA * 24) +
      smoothedMotion * 390 +
      riserAmt * 260 -
      horizonAmt * 115;
    const droneCutoff = clamp(rawCutoff, 75, 1450);

    safeTarget(subGain.gain, baseSub, now, tc);
    safeTarget(warmDroneGain.gain, baseWarm, now, tc);
    safeTarget(fifthGain.gain, fifthPresence, now, tc);
    safeTarget(droneFilter1.frequency, droneCutoff, now, tc);
    safeTarget(droneFilter2.frequency, droneCutoff * 1.08, now, tc);

    // 2. High-Register Airy Shimmer Pad
    const shimmerLevel =
      0.002 +
      postBreak * (0.013 + 0.008 * breathB + 0.014 * smoothedMotion) * (1 - 0.45 * horizonAmt) +
      riserAmt * 0.016;
    const shimmerCutoff = clamp(720 + postBreak * 480 + smoothedMotion * 950 + riserAmt * 900, 400, 3800);
    safeTarget(shimmerBus.gain, shimmerLevel, now, 0.09);
    safeTarget(shimmerFilter.frequency, shimmerCutoff, now, 0.09);

    // 3. Velocity Telemetry / Aerodynamic Air Rush
    const windLevel = postBreak * Math.pow(smoothedMotion, 1.35) * (0.036 + 0.018 * riserAmt) * (1 - 0.65 * horizonAmt);
    const windFreq = clamp(360 + smoothedMotion * 1550 + riserAmt * 520, 280, 3200);
    safeTarget(windGain.gain, Math.max(0.00005, windLevel), now, 0.06);
    safeTarget(windFilter.frequency, windFreq, now, 0.06);

    // 4. Act 7 (0.80 -> 0.92) Exponential Scale Jump Harmonic Riser
    //    Stereo width expands from tight micro-lattice (0.15) to vast planetary limb (1.0)
    const riserLevel = Math.max(0.00005, riserAmt * 0.088);
    const riserCutoff = clamp(240 * Math.pow(12.2, riserRise), 220, 3100);
    const stereoSpread = 0.15 + 0.85 * smoothstep(0.79, 0.91, p);
    const tensionLiftCents = riserRise * 4.5 * (1 - horizonAmt);

    safeTarget(riserBus.gain, riserLevel, now, 0.08);
    safeTarget(riserFilter1.frequency, riserCutoff, now, 0.08);
    safeTarget(riserFilter2.frequency, riserCutoff * 1.12, now, 0.08);

    for (let i = 0; i < riserVoices.length; i++) {
      const rv = riserVoices[i];
      safeTarget(rv.panner.pan, clamp(rv.maxPan * stereoSpread, -1, 1), now, 0.1);
      safeTarget(rv.osc.detune, rv.baseDetune + tensionLiftCents, now, 0.12);
    }

    // 5. Act 8 (0.92 -> 1.00) The Quiet Horizon — Serene Warm Ivory Dmaj9 Sustain
    const horizonBreathing = 0.93 + 0.07 * Math.sin(t * 0.31);
    const horizonLevel = Math.max(0.00005, horizonAmt * 0.082 * horizonBreathing);
    safeTarget(horizonBus.gain, horizonLevel, now, 0.14);
    safeTarget(horizonSubGain.gain, 0.38 + 0.08 * breathA, now, 0.16);
  }

  return {
    unlock,
    toggleMute,
    setEnabled,
    isEnabled,
    playTypeTick,
    playShatter,
    onActChange,
    playHoverTick,
    update,
  };
}
