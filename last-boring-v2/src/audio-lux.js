/**
 * THE LAST BORING PORTFOLIO v2 — JINGHAO ZHAO (jz.)
 * src/audio-lux.js — Procedural Acoustic Film Score & Studio Foley Composer
 *
 * Aesthetic: Jóhannsson / Ólafur Arnalds / Nils Frahm / Apple Hardware Film
 * - 100% Web Audio API, zero external MP3/WAV assets.
 * - Zero AudioContext instantiation prior to a valid user gesture (zero console warnings).
 * - 3.2s procedural stereo concert-hall impulse response (ConvolverNode) with warm
 *   frequency-dependent high-shelf damping & early timber reflections.
 * - Felt-piano / warm Rhodes harmonic partials on chapter transitions.
 * - Warm bowed cello sub-bass (D1 / A1) opening gently with camera velocity,
 *   blossoming into an open-fifth orchestral-synth suspension (D2-A2-E3-F#3-A3)
 *   across Act 07 (0.79 -> 0.92), and resolving to a warm ivory harmonic chord
 *   in Act 08 (0.925 -> 1.00).
 * - Precision foley: projector carriage jam, felt typewriter ticks, and
 *   multi-layered porcelain/silicon crystal delamination + room sub-thud.
 */

const clamp = (v, min, max) =>
  Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : min;

const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / Math.max(1e-6, e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

// Curated chapter voicings in D Lydian / Dadd9 / Bm11 / Gmaj9 (Hz, A4 = 440)
const CHAPTER_CHORDS = [
  // 00: Slide — delicate muted harmonic whisper
  [220.0, 293.66],
  // 01: Origin / Identity — Warm Dadd9 felt upright
  [146.83, 220.0, 329.63, 369.99],
  // 02: GCE Bare Metal — Grounded architectural Bm11
  [123.47, 185.0, 220.0, 329.63, 369.99],
  // 03: CME Velocity — Crystalline F#m7 / Aadd9
  [110.0, 164.81, 277.18, 329.63, 440.0],
  // 04: Seven Systems Gallery — Luminous Gmaj9(#11)
  [98.0, 146.83, 220.0, 246.94, 369.99, 440.0],
  // 05: 12-Paper Research Helix — Ascending sanctuary Em9 -> A13sus
  [164.81, 246.94, 293.66, 369.99, 493.88],
  // 06: Playable Craft Orrery — Watchmaker Dmaj7(#11) celesta-felt
  [146.83, 220.0, 369.99, 415.3, 440.0, 587.33],
  // 07: Scale Explosion — Grand open-fifth Dsus2 launch
  [73.42, 110.0, 164.81, 220.0, 329.63, 440.0],
  // 08: Quiet Horizon — Warm ivory Dmaj9 resolution chord
  [146.83, 220.0, 293.66, 369.99, 440.0, 659.25],
];

// Act 07 open-fifth orchestral-synth suspension: D2 - A2 - E3 - F#3 - A3
const ACT07_SUSPENSION_VOICES = [
  { freq: 73.416, pan: -0.35, gain: 0.24, typeA: 'sawtooth', typeB: 'triangle' }, // D2
  { freq: 110.0, pan: 0.32, gain: 0.21, typeA: 'sawtooth', typeB: 'sine' },       // A2
  { freq: 164.814, pan: -0.46, gain: 0.17, typeA: 'sawtooth', typeB: 'triangle' },// E3
  { freq: 184.997, pan: 0.44, gain: 0.14, typeA: 'triangle', typeB: 'sine' },     // F#3
  { freq: 220.0, pan: 0.0, gain: 0.16, typeA: 'sawtooth', typeB: 'sine' },        // A3
];

// Act 08 warm ivory sustained halo: D3 - A3 - F#4 - A4
const ACT08_IVORY_VOICES = [
  { freq: 146.832, pan: -0.28, gain: 0.26 }, // D3
  { freq: 220.0, pan: 0.28, gain: 0.22 },    // A3
  { freq: 369.994, pan: -0.18, gain: 0.13 }, // F#4
  { freq: 440.0, pan: 0.18, gain: 0.11 },    // A4
];

function canCreateAudioContext() {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator && window.navigator.userActivation;
  if (ua && !ua.isActive && !ua.hasBeenActive) {
    return false;
  }
  return Boolean(window.AudioContext || window.webkitAudioContext);
}

const isWebKitSafari =
  typeof navigator !== 'undefined' &&
  /AppleWebKit/.test(navigator.userAgent) &&
  !/Chrome|Chromium|CriOS|Edg|FxiOS/.test(navigator.userAgent);

/**
 * Generates stereo concert-hall impulse response PCM arrays using exact multiplicative
 * exponential decay & block-stepped HF damping (~12x faster than per-sample Math.exp/pow,
 * pure JS so it can be pre-computed during Slide 0 idle with zero AudioContext instantiation).
 */
function buildConcertHallImpulseArrays(sr, durationSec = 1.45) {
  const length = Math.max(1, Math.floor(sr * durationSec));
  const left = new Float32Array(length);
  const right = new Float32Array(length);

  // Discrete early reflections (studio timber / stone sidewalls, 11ms..82ms)
  const earlyTapsMs = [
    [11.3, 0.34, 0.16],
    [17.9, 0.15, 0.32],
    [24.7, 0.27, -0.21],
    [33.1, -0.19, 0.26],
    [43.6, 0.22, 0.14],
    [54.8, -0.16, -0.22],
    [68.4, 0.14, 0.18],
    [81.9, 0.12, -0.13],
  ];
  for (let k = 0; k < earlyTapsMs.length; k++) {
    const [ms, ampL, ampR] = earlyTapsMs[k];
    const idx = Math.floor(ms * 0.001 * sr);
    if (idx < length) {
      left[idx] += ampL;
      right[idx] += ampR;
    }
  }

  let seedL = 0x51f3a91d;
  let seedR = 0x2c8b74e3;
  const invU32 = 2.0 / 4294967296.0;
  const invSr = 1.0 / sr;
  const invLen = 1.0 / length;

  // Exact multiplicative exponential decay factors (eliminates 2x Math.exp per sample)
  const decay1 = Math.exp(-2.85 * invSr);
  const decay2 = Math.exp(-5.15 * invSr);
  let e1 = 1.0;
  let e2 = 1.0;

  let lpL1 = 0;
  let lpL2 = 0;
  let lpR1 = 0;
  let lpR2 = 0;

  let alpha = 0.34;
  for (let i = 0; i < length; i++) {
    const norm = i * invLen;
    if ((i & 63) === 0) {
      alpha = 0.34 * (1 - 0.68 * Math.pow(norm, 0.65));
    }

    const t = i * invSr;
    let preBloom = 1.0;
    if (t < 0.042) {
      const u = t <= 0.004 ? 0.0 : (t - 0.004) / 0.038;
      preBloom = u * u * (3 - 2 * u);
    }

    // Silky cosine-like end-tail fade over final 12% so zero truncation click
    let endFade = 1.0;
    if (norm > 0.88) {
      const f = (1.0 - norm) / 0.12;
      endFade = f * f * (3 - 2 * f);
    }

    const env = preBloom * (0.72 * e1 + 0.28 * e2) * (1 - norm * norm * 0.82) * endFade;
    e1 *= decay1;
    e2 *= decay2;

    seedL ^= seedL << 13;
    seedL ^= seedL >>> 17;
    seedL ^= seedL << 5;
    const rL = (seedL >>> 0) * invU32 - 1.0;

    seedR ^= seedR << 13;
    seedR ^= seedR >>> 17;
    seedR ^= seedR << 5;
    const rR = (seedR >>> 0) * invU32 - 1.0;

    const rawL = rL * env + left[i];
    const rawR = rR * env + right[i];

    lpL1 += alpha * (rawL - lpL1);
    lpL2 += alpha * (lpL1 - lpL2);
    lpR1 += alpha * (rawR - lpR1);
    lpR2 += alpha * (lpR1 - lpR2);

    left[i] = (lpL2 * 0.92 + lpR2 * 0.08) * 0.48;
    right[i] = (lpR2 * 0.92 + lpL2 * 0.08) * 0.48;
  }

  return { sampleRate: sr, left, right };
}

function buildConcertHallImpulse(ctx, cachedIR = null, durationSec = 1.45) {
  const sr = ctx.sampleRate;
  const ir =
    cachedIR && cachedIR.sampleRate === sr
      ? cachedIR
      : buildConcertHallImpulseArrays(sr, durationSec);
  const buffer = ctx.createBuffer(2, ir.left.length, sr);
  buffer.copyToChannel(ir.left, 0);
  buffer.copyToChannel(ir.right, 1);
  return buffer;
}

/**
 * Generates a short shared noise buffer for organic felt-hammer & ceramic transients.
 */
function buildNoiseBuffer(ctx, durationSec = 0.6) {
  const sr = ctx.sampleRate;
  const len = Math.max(1, Math.floor(sr * durationSec));
  const buf = ctx.createBuffer(1, len, sr);
  const data = buf.getChannelData(0);
  let s = 0x7f4a7c15;
  for (let i = 0; i < len; i++) {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    data[i] = ((s >>> 0) / 4294967296) * 2 - 1;
  }
  return buf;
}

export function createAudioLux() {
  let ctx = null;
  let graph = null;
  let wantEnabled = false;
  let explicitlyMuted = false;
  let deferredGestureBound = false;
  let coreInitScheduled = false;
  let celloInitScheduled = false;
  let reverbInitScheduled = false;
  let act0708Built = false;
  let prewarmedIR = null;
  let pendingSlideJam = false;
  let pendingPorcelainShatter = false;

  let lastChapterIdx = -1;
  let lastChapterAudioTime = -10;
  let lastTickAudioTime = -10;
  let currentProgress = 0;
  let currentChapter = 0;

  function prewarmImpulse(sampleRate = 48000) {
    if (!prewarmedIR) {
      prewarmedIR = buildConcertHallImpulseArrays(sampleRate, 1.45);
    }
  }

  function bindDeferredGestureUnlock() {
    if (deferredGestureBound || typeof window === 'undefined') return;
    deferredGestureBound = true;
    const onGesture = () => {
      if (!canCreateAudioContext()) return;
      deferredGestureBound = false;
      window.removeEventListener('pointerdown', onGesture, true);
      window.removeEventListener('keydown', onGesture, true);
      window.removeEventListener('touchend', onGesture, true);
      window.removeEventListener('click', onGesture, true);
      if (wantEnabled) {
        scheduleOrInitAudioGraph();
      }
    };
    window.addEventListener('pointerdown', onGesture, { capture: true, passive: true });
    window.addEventListener('keydown', onGesture, { capture: true, passive: true });
    window.addEventListener('touchend', onGesture, { capture: true, passive: true });
    window.addEventListener('click', onGesture, { capture: true, passive: true });
  }

  function initCelloLayer() {
    if (!ctx || !graph || graph.celloGain) return;
    const now = ctx.currentTime;

    const celloFilter1 = ctx.createBiquadFilter();
    celloFilter1.type = 'lowpass';
    celloFilter1.frequency.setValueAtTime(138, now);
    celloFilter1.Q.setValueAtTime(0.85, now);

    const celloFilter2 = ctx.createBiquadFilter();
    celloFilter2.type = 'lowpass';
    celloFilter2.frequency.setValueAtTime(210, now);
    celloFilter2.Q.setValueAtTime(0.55, now);

    const celloGain = ctx.createGain();
    celloGain.gain.setValueAtTime(0.0001, now);
    celloGain.gain.setTargetAtTime(0.04, now, 0.18);

    const celloReverbSend = ctx.createGain();
    celloReverbSend.gain.setValueAtTime(0.22, now);

    celloFilter1.connect(celloFilter2);
    celloFilter2.connect(celloGain);
    celloGain.connect(graph.dryBus);
    celloGain.connect(celloReverbSend);
    celloReverbSend.connect(graph.reverbPreHP);

    const subOsc = ctx.createOscillator();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(36.708, now);
    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.52, now);
    subOsc.connect(subGain);
    subGain.connect(celloFilter2);
    subOsc.start(now);

    const bowSpecs = [
      { freq: 55.0, detune: -3.5, type: 'sawtooth', gain: 0.24 },
      { freq: 55.0, detune: 3.8, type: 'triangle', gain: 0.22 },
      { freq: 73.416, detune: -2.8, type: 'sawtooth', gain: 0.18 },
      { freq: 73.416, detune: 3.1, type: 'sine', gain: 0.20 },
    ];

    const bowLfo = ctx.createOscillator();
    bowLfo.type = 'sine';
    bowLfo.frequency.setValueAtTime(0.17, now);
    const bowLfoDepth = ctx.createGain();
    bowLfoDepth.gain.setValueAtTime(16, now);
    bowLfo.connect(bowLfoDepth);
    bowLfoDepth.connect(celloFilter1.frequency);
    bowLfo.start(now);

    const vibratoLfo = ctx.createOscillator();
    vibratoLfo.type = 'sine';
    vibratoLfo.frequency.setValueAtTime(4.3, now);
    const vibratoDepth = ctx.createGain();
    vibratoDepth.gain.setValueAtTime(2.6, now);
    vibratoLfo.connect(vibratoDepth);
    vibratoLfo.start(now);

    for (let i = 0; i < bowSpecs.length; i++) {
      const sp = bowSpecs[i];
      const osc = ctx.createOscillator();
      osc.type = sp.type;
      osc.frequency.setValueAtTime(sp.freq, now);
      osc.detune.setValueAtTime(sp.detune, now);
      vibratoDepth.connect(osc.detune);
      const vg = ctx.createGain();
      vg.gain.setValueAtTime(sp.gain, now);
      osc.connect(vg);
      vg.connect(celloFilter1);
      osc.start(now);
    }

    graph.celloFilter1 = celloFilter1;
    graph.celloFilter2 = celloFilter2;
    graph.celloGain = celloGain;
  }

  function initReverbLayer() {
    if (!ctx || !graph || graph.convolver) return;
    const now = ctx.currentTime;
    const convolver = ctx.createConvolver();
    convolver.buffer = buildConcertHallImpulse(ctx, prewarmedIR, 1.45);

    const reverbWet = ctx.createGain();
    reverbWet.gain.setValueAtTime(0.0001, now);
    reverbWet.gain.setTargetAtTime(0.54, now, 0.08);

    graph.reverbPreHP.connect(convolver);
    convolver.connect(reverbWet);
    reverbWet.connect(graph.masterGain);
    graph.convolver = convolver;
    graph.reverbWet = reverbWet;
  }

  function ensureAct0708Layers() {
    if (!ctx || !graph || act0708Built) return;
    act0708Built = true;
    const now = ctx.currentTime;

    // LAYER 2: Act 07 Open-Fifth Orchestral-Synth Suspension (D2-A2-E3-F#3-A3)
    const suspFilter = ctx.createBiquadFilter();
    suspFilter.type = 'lowpass';
    suspFilter.frequency.setValueAtTime(260, now);
    suspFilter.Q.setValueAtTime(0.75, now);

    const suspGain = ctx.createGain();
    suspGain.gain.setValueAtTime(0.0001, now);

    const suspWet = ctx.createGain();
    suspWet.gain.setValueAtTime(0.78, now);

    suspFilter.connect(suspGain);
    suspGain.connect(graph.dryBus);
    suspGain.connect(suspWet);
    suspWet.connect(graph.reverbPreHP);

    for (let i = 0; i < ACT07_SUSPENSION_VOICES.length; i++) {
      const v = ACT07_SUSPENSION_VOICES[i];
      const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      if (panner) {
        panner.pan.setValueAtTime(v.pan, now);
        panner.connect(suspFilter);
      }
      const targetNode = panner || suspFilter;

      const oscA = ctx.createOscillator();
      oscA.type = v.typeA;
      oscA.frequency.setValueAtTime(v.freq, now);
      oscA.detune.setValueAtTime(-4.5 + i * 0.7, now);

      const oscB = ctx.createOscillator();
      oscB.type = v.typeB;
      oscB.frequency.setValueAtTime(v.freq, now);
      oscB.detune.setValueAtTime(4.8 - i * 0.5, now);

      const vg = ctx.createGain();
      vg.gain.setValueAtTime(v.gain * 0.5, now);
      oscA.connect(vg);
      oscB.connect(vg);
      vg.connect(targetNode);

      oscA.start(now);
      oscB.start(now);
    }

    // LAYER 3: Act 08 Warm Ivory Harmonic Resolution Halo (D3-A3-F#4-A4)
    const ivoryFilter = ctx.createBiquadFilter();
    ivoryFilter.type = 'lowpass';
    ivoryFilter.frequency.setValueAtTime(620, now);
    ivoryFilter.Q.setValueAtTime(0.5, now);

    const ivoryGain = ctx.createGain();
    ivoryGain.gain.setValueAtTime(0.0001, now);

    const ivoryWet = ctx.createGain();
    ivoryWet.gain.setValueAtTime(0.85, now);

    ivoryFilter.connect(ivoryGain);
    ivoryGain.connect(graph.dryBus);
    ivoryGain.connect(ivoryWet);
    ivoryWet.connect(graph.reverbPreHP);

    for (let i = 0; i < ACT08_IVORY_VOICES.length; i++) {
      const v = ACT08_IVORY_VOICES[i];
      const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      if (panner) {
        panner.pan.setValueAtTime(v.pan, now);
        panner.connect(ivoryFilter);
      }
      const targetNode = panner || ivoryFilter;

      const osc1 = ctx.createOscillator();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(v.freq, now);
      osc1.detune.setValueAtTime(-1.8, now);

      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(v.freq, now);
      osc2.detune.setValueAtTime(1.8, now);

      const g1 = ctx.createGain();
      g1.gain.setValueAtTime(v.gain * 0.72, now);
      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(v.gain * 0.24, now);

      osc1.connect(g1);
      osc2.connect(g2);
      g1.connect(targetNode);
      g2.connect(targetNode);

      osc1.start(now);
      osc2.start(now);
    }

    graph.suspFilter = suspFilter;
    graph.suspGain = suspGain;
    graph.ivoryFilter = ivoryFilter;
    graph.ivoryGain = ivoryGain;
  }

  function initAudioGraph() {
    if (!canCreateAudioContext()) {
      bindDeferredGestureUnlock();
      return false;
    }

    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;
      try {
        ctx = new AudioCtx({ latencyHint: 'interactive' });
      } catch (_) {
        return false;
      }
    }

    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    if (graph) {
      const now = ctx.currentTime;
      graph.masterGain.gain.cancelScheduledValues(now);
      graph.masterGain.gain.setTargetAtTime(wantEnabled ? 0.88 : 0.0001, now, 0.16);
      return true;
    }

    const now = ctx.currentTime;

    // Minimal ultra-fast core bus (< 1ms): dryBus + reverbPreHP + noiseBuf
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, now);

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-15, now);
    compressor.knee.setValueAtTime(18, now);
    compressor.ratio.setValueAtTime(2.6, now);
    compressor.attack.setValueAtTime(0.018, now);
    compressor.release.setValueAtTime(0.28, now);

    masterGain.connect(compressor);
    compressor.connect(ctx.destination);

    const dryBus = ctx.createGain();
    dryBus.gain.setValueAtTime(0.86, now);
    dryBus.connect(masterGain);

    const reverbPreHP = ctx.createBiquadFilter();
    reverbPreHP.type = 'highpass';
    reverbPreHP.frequency.setValueAtTime(135, now);
    reverbPreHP.Q.setValueAtTime(0.6, now);

    const noiseBuf = buildNoiseBuffer(ctx, 0.45);

    if (wantEnabled) {
      masterGain.gain.setTargetAtTime(0.88, now, 0.25);
    }

    graph = {
      masterGain,
      dryBus,
      reverbPreHP,
      noiseBuf,
      convolver: null,
      reverbWet: null,
      celloFilter1: null,
      celloFilter2: null,
      celloGain: null,
      suspFilter: null,
      suspGain: null,
      ivoryFilter: null,
      ivoryGain: null,
    };

    // Fire any queued foley triggered on the exact click that woke audio
    if (pendingSlideJam) {
      pendingSlideJam = false;
      playSlideJam();
    }
    if (pendingPorcelainShatter) {
      pendingPorcelainShatter = false;
      playPorcelainShatter();
    }

    // Stagger cello drone & concert-hall convolver FFT across separate calm ticks (0 collision with early jam!)
    if (!celloInitScheduled) {
      celloInitScheduled = true;
      setTimeout(() => {
        initCelloLayer();
        onChapter(currentChapter, true);
      }, 140);
    }
    if (!reverbInitScheduled) {
      reverbInitScheduled = true;
      setTimeout(() => {
        initReverbLayer();
      }, 320);
    }

    return true;
  }

  function scheduleOrInitAudioGraph() {
    if (!canCreateAudioContext()) {
      bindDeferredGestureUnlock();
      return false;
    }
    if (graph) {
      return initAudioGraph();
    }
    // Safari/iOS requires synchronous AudioContext creation inside gesture;
    // Chrome/Firefox allow non-blocking staggered init so pointerdown & jam Frame 1-2 stay <2ms!
    if (isWebKitSafari) {
      return initAudioGraph();
    }
    if (!coreInitScheduled) {
      coreInitScheduled = true;
      setTimeout(() => {
        coreInitScheduled = false;
        if (wantEnabled) {
          initAudioGraph();
        }
      }, 110);
    }
    return true;
  }

  /**
   * Synthesizes a warm Nils Frahm / Ólafur Arnalds felt-piano + Rhodes voice:
   * - Soft wool-hammer transient puff
   * - Fundamental + 2nd + 3rd harmonic partials with natural stretch tuning
   * - Gentle hammer-felt lowpass filter envelope into the 3.2s concert hall
   */
  function playFeltNote(
    freq,
    {
      delay = 0,
      gain = 0.085,
      duration = 3.1,
      pan = 0,
      brightness = 1280,
      wetSend = 0.72,
    } = {}
  ) {
    if (!ctx || !graph || !wantEnabled || ctx.state !== 'running') return;
    if (!Number.isFinite(freq) || freq <= 20) return;

    const t0 = ctx.currentTime + Math.max(0, delay);
    const tEnd = t0 + duration;

    const noteFilter = ctx.createBiquadFilter();
    noteFilter.type = 'lowpass';
    noteFilter.frequency.setValueAtTime(brightness, t0);
    noteFilter.frequency.exponentialRampToValueAtTime(
      Math.max(220, freq * 1.65),
      t0 + duration * 0.72
    );
    noteFilter.Q.setValueAtTime(0.65, t0);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(gain, t0 + 0.022);
    env.gain.exponentialRampToValueAtTime(gain * 0.42, t0 + 0.38);
    env.gain.exponentialRampToValueAtTime(0.0001, tEnd);

    const outNode = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain();
    if (outNode.pan) {
      outNode.pan.setValueAtTime(clamp(pan, -0.85, 0.85), t0);
    }

    const dryTap = ctx.createGain();
    dryTap.gain.setValueAtTime(0.62, t0);
    const wetTap = ctx.createGain();
    wetTap.gain.setValueAtTime(wetSend, t0);

    noteFilter.connect(env);
    env.connect(outNode);
    outNode.connect(dryTap);
    outNode.connect(wetTap);
    dryTap.connect(graph.dryBus);
    wetTap.connect(graph.reverbPreHP);

    // Partial 1: Warm fundamental (triangle/sine blend)
    const osc1 = ctx.createOscillator();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, t0);
    const g1 = ctx.createGain();
    g1.gain.setValueAtTime(0.74, t0);
    osc1.connect(g1);
    g1.connect(noteFilter);

    // Partial 2: Soft octave harmonic (+1.3 cents piano stretch)
    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2.0, t0);
    osc2.detune.setValueAtTime(1.3, t0);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.26, t0);
    g2.gain.exponentialRampToValueAtTime(0.03, t0 + duration * 0.55);
    osc2.connect(g2);
    g2.connect(noteFilter);

    // Partial 3: Warm Rhodes 3rd harmonic (+2.9 cents, gentle bell kiss)
    const osc3 = ctx.createOscillator();
    osc3.type = 'sine';
    osc3.frequency.setValueAtTime(freq * 3.0, t0);
    osc3.detune.setValueAtTime(2.9, t0);
    const g3 = ctx.createGain();
    g3.gain.setValueAtTime(0.085, t0);
    g3.gain.exponentialRampToValueAtTime(0.004, t0 + duration * 0.34);
    osc3.connect(g3);
    g3.connect(noteFilter);

    // Soft wool-felt hammer contact transient (20ms)
    const hammerSrc = ctx.createBufferSource();
    hammerSrc.buffer = graph.noiseBuf;
    const hammerBP = ctx.createBiquadFilter();
    hammerBP.type = 'bandpass';
    hammerBP.frequency.setValueAtTime(640, t0);
    hammerBP.Q.setValueAtTime(1.3, t0);
    const hammerGain = ctx.createGain();
    hammerGain.gain.setValueAtTime(0.11, t0);
    hammerGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.026);
    hammerSrc.connect(hammerBP);
    hammerBP.connect(hammerGain);
    hammerGain.connect(noteFilter);

    osc1.start(t0);
    osc2.start(t0);
    osc3.start(t0);
    hammerSrc.start(t0, 0, 0.04);

    osc1.stop(tEnd + 0.03);
    osc2.stop(tEnd + 0.03);
    osc3.stop(tEnd + 0.03);

    osc1.onended = () => {
      try {
        dryTap.disconnect();
        wetTap.disconnect();
      } catch (_) {}
    };
  }

  function unlock() {
    if (!explicitlyMuted) {
      wantEnabled = true;
    }
    if (wantEnabled) {
      scheduleOrInitAudioGraph();
    }
    return isEnabled();
  }

  function setEnabled(flag) {
    const next = Boolean(flag);
    wantEnabled = next;
    explicitlyMuted = !next;

    if (next) {
      scheduleOrInitAudioGraph();
      if (ctx && graph) {
        const now = ctx.currentTime;
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
        graph.masterGain.gain.cancelScheduledValues(now);
        graph.masterGain.gain.setTargetAtTime(0.88, now, 0.16);
      }
    } else if (ctx && graph) {
      const now = ctx.currentTime;
      graph.masterGain.gain.cancelScheduledValues(now);
      graph.masterGain.gain.setTargetAtTime(0.0001, now, 0.14);
    }
    return isEnabled();
  }

  function toggle() {
    return setEnabled(!wantEnabled);
  }

  function isEnabled() {
    return Boolean(wantEnabled);
  }

  /**
   * Delicate mechanical felt typewriter key tick during Slide 0 override typing.
   */
  function playKeyTick() {
    if (!ctx || !graph || !wantEnabled || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (now - lastTickAudioTime < 0.038) return;
    lastTickAudioTime = now;

    const jitter = 0.94 + Math.random() * 0.12;

    // Subtle wooden/felt keybed click
    const noise = ctx.createBufferSource();
    noise.buffer = graph.noiseBuf;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1680 * jitter, now);
    bp.Q.setValueAtTime(2.4, now);

    const clickGain = ctx.createGain();
    clickGain.gain.setValueAtTime(0.052, now);
    clickGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.022);

    // Warm key-bottom felt thud
    const bodyOsc = ctx.createOscillator();
    bodyOsc.type = 'triangle';
    bodyOsc.frequency.setValueAtTime(340 * jitter, now);
    bodyOsc.frequency.exponentialRampToValueAtTime(120, now + 0.024);

    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(0.036, now);
    bodyGain.gain.exponentialRampToValueAtTime(0.0005, now + 0.026);

    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    const dest = pan || graph.dryBus;
    if (pan) {
      pan.pan.setValueAtTime((Math.random() - 0.5) * 0.22, now);
      pan.connect(graph.dryBus);
    }

    noise.connect(bp);
    bp.connect(clickGain);
    clickGain.connect(dest);

    bodyOsc.connect(bodyGain);
    bodyGain.connect(dest);

    const offset = Math.random() * 0.25;
    noise.start(now, offset, 0.035);
    bodyOsc.start(now);
    bodyOsc.stop(now + 0.032);
    bodyOsc.onended = () => {
      try {
        if (pan) pan.disconnect();
      } catch (_) {}
    };
  }

  /**
   * Crisp two-beat Kodak/Leica mechanical slide-projector carriage jam click
   * as perspective lock disengages in Act 00.
   */
  function playSlideJam() {
    if (!wantEnabled) return;
    if (!ctx || !graph || ctx.state !== 'running') {
      if (coreInitScheduled) pendingSlideJam = true;
      return;
    }
    const now = ctx.currentTime;

    const triggerMechClick = (delay, freqHi, freqLo, amp) => {
      const t = now + delay;
      const noise = ctx.createBufferSource();
      noise.buffer = graph.noiseBuf;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(freqHi, t);
      bp.Q.setValueAtTime(3.1, t);

      const ng = ctx.createGain();
      ng.gain.setValueAtTime(amp, t);
      ng.gain.exponentialRampToValueAtTime(0.0006, t + 0.042);

      const thump = ctx.createOscillator();
      thump.type = 'sine';
      thump.frequency.setValueAtTime(freqLo, t);
      thump.frequency.exponentialRampToValueAtTime(48, t + 0.065);

      const tg = ctx.createGain();
      tg.gain.setValueAtTime(amp * 1.15, t);
      tg.gain.exponentialRampToValueAtTime(0.0005, t + 0.072);

      const wet = ctx.createGain();
      wet.gain.setValueAtTime(0.28, t);

      noise.connect(bp);
      bp.connect(ng);
      ng.connect(graph.dryBus);
      ng.connect(wet);
      wet.connect(graph.reverbPreHP);

      thump.connect(tg);
      tg.connect(graph.dryBus);

      noise.start(t, 0.05, 0.06);
      thump.start(t);
      thump.stop(t + 0.08);
      thump.onended = () => {
        try {
          wet.disconnect();
          tg.disconnect();
        } catch (_) {}
      };
    };

    // Solenoid advance latch -> jammed spring rebound
    triggerMechClick(0.0, 1240, 175, 0.13);
    triggerMechClick(0.074, 890, 128, 0.105);

    // Subtle suspended tension interval (A2 + E3) blooming into hall
    playFeltNote(110.0, { delay: 0.09, gain: 0.055, duration: 2.6, pan: -0.2, brightness: 820 });
    playFeltNote(164.81, { delay: 0.14, gain: 0.045, duration: 2.8, pan: 0.22, brightness: 940 });
  }

  /**
   * Cinema-grade porcelain & etched silicon delamination + sub-bass room thud
   * + tuned Dadd9 crystal shard shimmer across the concert hall.
   */
  function playPorcelainShatter() {
    if (!wantEnabled) return;
    if (!ctx || !graph || ctx.state !== 'running') {
      if (coreInitScheduled) pendingPorcelainShatter = true;
      return;
    }
    const now = ctx.currentTime;

    // 1. Sub-bass architectural room pressure release (72 Hz -> 31 Hz)
    const subOsc = ctx.createOscillator();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(72, now);
    subOsc.frequency.exponentialRampToValueAtTime(31, now + 0.68);

    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.32, now + 0.012);
    subGain.gain.exponentialRampToValueAtTime(0.0005, now + 0.78);

    subOsc.connect(subGain);
    subGain.connect(graph.dryBus);
    subOsc.start(now);
    subOsc.stop(now + 0.82);

    // 2. Crisp ceramic / porcelain fracture snap
    const crackSrc = ctx.createBufferSource();
    crackSrc.buffer = graph.noiseBuf;

    const crackBP = ctx.createBiquadFilter();
    crackBP.type = 'bandpass';
    crackBP.frequency.setValueAtTime(1850, now);
    crackBP.frequency.exponentialRampToValueAtTime(680, now + 0.14);
    crackBP.Q.setValueAtTime(1.6, now);

    const crackGain = ctx.createGain();
    crackGain.gain.setValueAtTime(0.18, now);
    crackGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.16);

    const crackWet = ctx.createGain();
    crackWet.gain.setValueAtTime(0.55, now);

    crackSrc.connect(crackBP);
    crackBP.connect(crackGain);
    crackGain.connect(graph.dryBus);
    crackGain.connect(crackWet);
    crackWet.connect(graph.reverbPreHP);
    crackSrc.start(now, 0, 0.18);

    // 3. Multi-layered silicon/porcelain modal crystal shards (tuned to Dadd9 harmonics)
    const crystalPartials = [
      { f: 1174.66, d: 0.012, dur: 0.55, pan: -0.62, amp: 0.046 }, // D6
      { f: 1318.51, d: 0.028, dur: 0.62, pan: 0.54, amp: 0.042 },  // E6
      { f: 1479.98, d: 0.045, dur: 0.50, pan: -0.35, amp: 0.038 }, // F#6
      { f: 1760.0, d: 0.068, dur: 0.68, pan: 0.42, amp: 0.036 },   // A6
      { f: 2217.46, d: 0.095, dur: 0.48, pan: -0.72, amp: 0.028 }, // C#7
      { f: 2349.32, d: 0.130, dur: 0.58, pan: 0.68, amp: 0.026 },  // D7
      { f: 2637.02, d: 0.175, dur: 0.52, pan: -0.25, amp: 0.022 }, // E7
      { f: 2959.96, d: 0.225, dur: 0.64, pan: 0.30, amp: 0.020 },  // F#7
      { f: 3520.0, d: 0.285, dur: 0.56, pan: -0.48, amp: 0.016 },  // A7
    ];

    for (let i = 0; i < crystalPartials.length; i++) {
      const p = crystalPartials[i];
      const tStart = now + p.d;
      const tStop = tStart + p.dur;

      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(p.f * (0.996 + Math.random() * 0.008), tStart);

      const overtone = ctx.createOscillator();
      overtone.type = 'sine';
      overtone.frequency.setValueAtTime(p.f * 2.756, tStart); // porcelain bar modal ratio

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, tStart);
      g.gain.linearRampToValueAtTime(p.amp, tStart + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, tStop);

      const og = ctx.createGain();
      og.gain.setValueAtTime(0.28, tStart);

      const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      const wet = ctx.createGain();
      wet.gain.setValueAtTime(0.75, tStart);

      osc.connect(g);
      overtone.connect(og);
      og.connect(g);

      if (panner) {
        panner.pan.setValueAtTime(p.pan, tStart);
        g.connect(panner);
        panner.connect(graph.dryBus);
        panner.connect(wet);
      } else {
        g.connect(graph.dryBus);
        g.connect(wet);
      }
      wet.connect(graph.reverbPreHP);

      osc.start(tStart);
      overtone.start(tStart);
      osc.stop(tStop + 0.02);
      overtone.stop(tStop + 0.02);
      osc.onended = () => {
        try {
          wet.disconnect();
          if (panner) panner.disconnect();
        } catch (_) {}
      };
    }

    // Warm low-register D2 + A2 piano bloom anchoring the reveal into Act 01
    playFeltNote(73.42, { delay: 0.05, gain: 0.095, duration: 3.6, pan: -0.15, brightness: 1150 });
    playFeltNote(146.83, { delay: 0.12, gain: 0.08, duration: 3.4, pan: 0.18, brightness: 1320 });
  }

  /**
   * Plays an expressive felt-piano / warm Rhodes harmonic voicing on chapter entry.
   */
  function onChapter(idx, force = false) {
    const safeIdx = clamp(Math.round(Number(idx) || 0), 0, CHAPTER_CHORDS.length - 1);
    currentChapter = safeIdx;

    if (!ctx || !graph || !wantEnabled || ctx.state !== 'running') {
      lastChapterIdx = safeIdx;
      return;
    }

    const now = ctx.currentTime;
    if (!force && (safeIdx === lastChapterIdx || now - lastChapterAudioTime < 0.42)) {
      lastChapterIdx = safeIdx;
      return;
    }

    lastChapterIdx = safeIdx;
    lastChapterAudioTime = now;

    const chord = CHAPTER_CHORDS[safeIdx];
    const isHorizonFinale = safeIdx === 8;
    const isSlide = safeIdx === 0;
    const baseGain = isSlide ? 0.036 : isHorizonFinale ? 0.072 : 0.064;
    const rollStep = isHorizonFinale ? 0.072 : 0.052;
    const dur = isHorizonFinale ? 4.4 : 3.2;

    for (let i = 0; i < chord.length; i++) {
      const spread = chord.length > 1 ? (i / (chord.length - 1)) * 2 - 1 : 0;
      playFeltNote(chord[i], {
        delay: i * rollStep,
        gain: baseGain * (1 - i * 0.07),
        duration: dur,
        pan: spread * 0.42,
        brightness: isHorizonFinale ? 1180 : 1380 - i * 55,
        wetSend: isHorizonFinale ? 0.88 : 0.72,
      });
    }
  }

  /**
   * Continuous score modulation driven by camera progress & flight velocity.
   */
  function update({ progress = 0, velocity = 0, chapterIndex = 0 } = {}) {
    const p = clamp(progress, 0, 1);
    const speed = clamp(Math.abs(velocity), 0, 2);
    const ch = clamp(Math.round(Number(chapterIndex) || 0), 0, CHAPTER_CHORDS.length - 1);

    currentProgress = p;
    if (ch !== currentChapter) {
      onChapter(ch);
    }

    if (!ctx || !graph || !wantEnabled || ctx.state !== 'running') return;

    const now = ctx.currentTime;

    // 1. Bowed cello drone: whisper-quiet on Slide 0, rich in gallery, gently serene in Act 08
    const slideGate = smoothstep(0.008, 0.045, p);
    const horizonSettle = 1 - 0.45 * smoothstep(0.92, 0.98, p);
    const velBoost = clamp(speed * 22, 0, 1);

    if (graph.celloGain && graph.celloFilter1 && graph.celloFilter2) {
      const targetCelloGain = (0.025 + 0.095 * slideGate + 0.045 * velBoost) * horizonSettle;
      const targetCelloCutoff = 128 + slideGate * 52 + velBoost * 310 + smoothstep(0.76, 0.88, p) * 140;

      graph.celloGain.gain.setTargetAtTime(targetCelloGain, now, 0.14);
      graph.celloFilter1.frequency.setTargetAtTime(clamp(targetCelloCutoff, 90, 900), now, 0.12);
      graph.celloFilter2.frequency.setTargetAtTime(clamp(targetCelloCutoff * 1.45, 140, 1300), now, 0.14);
    }

    // Lazily attach Act 07 / Act 08 layers ONLY when approaching Act 07 (zero idle audio oscillators in Acts 00-06!)
    if (p > 0.70 && !act0708Built) {
      ensureAct0708Layers();
    }

    if (graph.suspGain && graph.suspFilter) {
      // 2. Act 07 (0.79 -> 0.92): Open-fifth orchestral-synth suspension (D2-A2-E3-F#3-A3)
      const act07Rise = smoothstep(0.765, 0.835, p);
      const act07ResolveOut = 1 - smoothstep(0.905, 0.948, p);
      const suspEnv = act07Rise * act07ResolveOut;

      const targetSuspGain = Math.max(0.0001, suspEnv * (0.165 + velBoost * 0.045));
      const targetSuspCutoff = 250 + suspEnv * 1280 + velBoost * 280;

      graph.suspGain.gain.setTargetAtTime(targetSuspGain, now, 0.18);
      graph.suspFilter.frequency.setTargetAtTime(clamp(targetSuspCutoff, 220, 2200), now, 0.18);
    }

    if (graph.ivoryGain && graph.ivoryFilter) {
      // 3. Act 08 (0.925 -> 1.00): Delicate warm ivory harmonic chord sustain
      const act08Env = smoothstep(0.918, 0.968, p);
      const targetIvoryGain = Math.max(0.0001, act08Env * 0.115);
      const targetIvoryCutoff = 480 + act08Env * 360;

      graph.ivoryGain.gain.setTargetAtTime(targetIvoryGain, now, 0.25);
      graph.ivoryFilter.frequency.setTargetAtTime(clamp(targetIvoryCutoff, 360, 1200), now, 0.25);
    }
  }

  return {
    unlock,
    prewarmImpulse,
    toggle,
    setEnabled,
    isEnabled,
    playKeyTick,
    playSlideJam,
    playPorcelainShatter,
    onChapter,
    update,
  };
}
