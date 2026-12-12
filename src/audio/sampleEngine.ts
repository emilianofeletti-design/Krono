import {
  DrumKitId,
  DrumTrackId,
  MetronomeKitId,
  RoomImpulseId,
  StepVelocity,
} from '../types/audio';
import {
  REAL_KIT_MANIFESTS,
  REAL_STUDIO_ROOM_IR_PATH,
  ROOM_IMPULSE_CATALOG,
  RealSampleFlavor,
  resolveSampleUrls,
} from './realSampleManifest';

type BufferMap = Map<string, AudioBuffer>;

type BiquadType = 'lowpass' | 'highpass' | 'bandpass' | 'peaking' | 'lowshelf' | 'highshelf';

/**
 * RBJ Audio EQ Cookbook 2nd-order Biquad filter applied synchronously to Float32Array PCM buffers.
 * Allows independent per-layer filtering (shell vs wires vs stick vs bronze wash) before summing.
 */
function applyBiquad(
  data: Float32Array,
  sr: number,
  type: BiquadType,
  freq: number,
  q: number,
  gainDb = 0
) {
  const clampedFreq = Math.max(20, Math.min(freq, sr * 0.45));
  const w0 = (2 * Math.PI * clampedFreq) / sr;
  const cosw0 = Math.cos(w0);
  const sinw0 = Math.sin(w0);
  const alpha = sinw0 / (2 * Math.max(0.1, q));
  const A = Math.pow(10, gainDb / 40);

  let b0 = 1;
  let b1 = 0;
  let b2 = 0;
  let a0 = 1;
  let a1 = 0;
  let a2 = 0;

  if (type === 'lowpass') {
    b0 = (1 - cosw0) / 2;
    b1 = 1 - cosw0;
    b2 = (1 - cosw0) / 2;
    a0 = 1 + alpha;
    a1 = -2 * cosw0;
    a2 = 1 - alpha;
  } else if (type === 'highpass') {
    b0 = (1 + cosw0) / 2;
    b1 = -(1 + cosw0);
    b2 = (1 + cosw0) / 2;
    a0 = 1 + alpha;
    a1 = -2 * cosw0;
    a2 = 1 - alpha;
  } else if (type === 'bandpass') {
    b0 = alpha;
    b1 = 0;
    b2 = -alpha;
    a0 = 1 + alpha;
    a1 = -2 * cosw0;
    a2 = 1 - alpha;
  } else if (type === 'peaking') {
    b0 = 1 + alpha * A;
    b1 = -2 * cosw0;
    b2 = 1 - alpha * A;
    a0 = 1 + alpha / A;
    a1 = -2 * cosw0;
    a2 = 1 - alpha / A;
  } else if (type === 'lowshelf') {
    const sqA = Math.sqrt(A);
    b0 = A * (A + 1 - (A - 1) * cosw0 + 2 * sqA * alpha);
    b1 = 2 * A * (A - 1 - (A + 1) * cosw0);
    b2 = A * (A + 1 - (A - 1) * cosw0 - 2 * sqA * alpha);
    a0 = A + 1 + (A - 1) * cosw0 + 2 * sqA * alpha;
    a1 = -2 * (A - 1 + (A + 1) * cosw0);
    a2 = A + 1 + (A - 1) * cosw0 - 2 * sqA * alpha;
  } else if (type === 'highshelf') {
    const sqA = Math.sqrt(A);
    b0 = A * (A + 1 + (A - 1) * cosw0 + 2 * sqA * alpha);
    b1 = -2 * A * (A - 1 + (A + 1) * cosw0);
    b2 = A * (A + 1 + (A - 1) * cosw0 - 2 * sqA * alpha);
    a0 = A + 1 - (A - 1) * cosw0 + 2 * sqA * alpha;
    a1 = 2 * (A - 1 - (A + 1) * cosw0);
    a2 = A + 1 - (A - 1) * cosw0 - 2 * sqA * alpha;
  }

  const nb0 = b0 / a0;
  const nb1 = b1 / a0;
  const nb2 = b2 / a0;
  const na1 = a1 / a0;
  const na2 = a2 / a0;

  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < data.length; i++) {
    const x0 = data[i];
    const y0 = nb0 * x0 + nb1 * x1 + nb2 * x2 - na1 * y1 - na2 * y2;
    x2 = x1;
    x1 = x0;
    y2 = y1;
    y1 = y0;
    data[i] = y0;
  }
}

function normalizePeak(data: Float32Array, targetPeak = 0.88) {
  let maxAbs = 0;
  for (let i = 0; i < data.length; i++) {
    const v = Math.abs(data[i]);
    if (v > maxAbs) maxAbs = v;
  }
  if (maxAbs > 0.0001) {
    const scale = targetPeak / maxAbs;
    for (let i = 0; i < data.length; i++) {
      data[i] *= scale;
    }
  }
}

function applyFadeOut(data: Float32Array, sr: number, fadeMs = 12) {
  const fadeSamples = Math.min(data.length, Math.floor((sr * fadeMs) / 1000));
  const start = data.length - fadeSamples;
  for (let i = 0; i < fadeSamples; i++) {
    data[start + i] *= 1 - i / fadeSamples;
  }
}

/**
 * Trims leading silence from recorded WAV samples for microsecond-tight timing,
 * preserves full stereo overhead image, and applies authentic kit-specific studio mastering.
 */
function trimAndProcessRealBuffer(
  ctx: AudioContext,
  decoded: AudioBuffer,
  flavor: RealSampleFlavor,
  voice: DrumTrackId
): AudioBuffer {
  const numChannels = decoded.numberOfChannels;
  const sr = decoded.sampleRate;
  const origLen = decoded.length;

  // Find true acoustic transient onset across all channels
  let onset = 0;
  const threshold = 0.0055;
  outer: for (let i = 0; i < origLen; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      if (Math.abs(decoded.getChannelData(ch)[i]) > threshold) {
        onset = Math.max(0, i - 10);
        break outer;
      }
    }
  }

  // Cap overly long decay tails cleanly so polyphony stays crisp and memory-light
  const maxSec = voice === 'ride' ? 3.2 : voice === 'hihat_open' ? 1.8 : 1.5;
  const trimmedLen = Math.max(1, Math.min(origLen - onset, Math.floor(sr * maxSec)));
  const out = ctx.createBuffer(numChannels, trimmedLen, sr);

  let globalPeak = 0;
  for (let ch = 0; ch < numChannels; ch++) {
    const src = decoded.getChannelData(ch);
    const dst = out.getChannelData(ch);
    for (let i = 0; i < trimmedLen; i++) {
      dst[i] = src[onset + i];
    }

    // Smooth 0.25ms micro fade-in to prevent click on trimmed start
    const ramp = Math.min(trimmedLen, 12);
    for (let i = 0; i < ramp; i++) {
      dst[i] *= i / ramp;
    }

    // Apply subtle studio kit-specific console shaping
    if (flavor === 'open_studio') {
      if (voice === 'kick') {
        applyBiquad(dst, sr, 'lowshelf', 68, 0.707, 2.5);
        applyBiquad(dst, sr, 'peaking', 320, 1.0, -3.5);
      } else if (voice === 'snare') {
        applyBiquad(dst, sr, 'peaking', 200, 1.3, 1.8);
      }
      for (let i = 0; i < trimmedLen; i++) {
        dst[i] = Math.tanh(dst[i] * 1.15);
      }
    } else if (flavor === 'grunge_tape') {
      if (voice === 'kick' || voice === 'snare' || voice === 'tom_low') {
        applyBiquad(dst, sr, 'lowshelf', 110, 0.707, 3.8);
      }
      for (let i = 0; i < trimmedLen; i++) {
        dst[i] = Math.tanh(dst[i] * 1.48);
      }
    } else if (flavor === 'arena_80s') {
      if (voice === 'kick') {
        applyBiquad(dst, sr, 'peaking', 320, 1.1, -6.5);
        applyBiquad(dst, sr, 'peaking', 3800, 1.3, 4.5);
      } else if (voice === 'snare') {
        applyBiquad(dst, sr, 'peaking', 210, 1.2, 2.5);
        applyBiquad(dst, sr, 'highshelf', 4500, 0.707, 3.5);
      }
      for (let i = 0; i < trimmedLen; i++) {
        dst[i] = Math.tanh(dst[i] * 1.32);
      }
    } else if (flavor === 'reggae_tight') {
      if (voice === 'snare') {
        applyBiquad(dst, sr, 'highpass', 155, 0.707);
        applyBiquad(dst, sr, 'peaking', 3200, 1.2, 3.0);
      }
    } else if (flavor === 'jazz_warm') {
      applyBiquad(dst, sr, 'lowpass', voice === 'ride' ? 11500 : 9800, 0.707);
      if (voice === 'ride' || voice === 'snare') {
        applyBiquad(dst, sr, 'lowshelf', 240, 0.707, 2.0);
      }
    } else if (flavor === 'vinyl_70s') {
      applyBiquad(dst, sr, 'highpass', 55, 0.707);
      applyBiquad(dst, sr, 'peaking', 1650, 1.0, 2.5);
      applyBiquad(dst, sr, 'lowpass', 8800, 0.707);
      for (let i = 0; i < trimmedLen; i++) {
        dst[i] = Math.tanh(dst[i] * 1.65);
      }
    } else if (flavor === 'tr909_punch') {
      if (voice === 'kick') {
        applyBiquad(dst, sr, 'lowshelf', 60, 0.707, 3.5);
        applyBiquad(dst, sr, 'peaking', 2600, 1.2, 2.5);
      }
      for (let i = 0; i < trimmedLen; i++) {
        dst[i] = Math.tanh(dst[i] * 1.28);
      }
    } else if (flavor === 'cr78_warm' || flavor === 'mrk2_retro') {
      applyBiquad(dst, sr, 'lowpass', 10500, 0.707);
      applyBiquad(dst, sr, 'lowshelf', 180, 0.707, 2.2);
    } else if (flavor === 'industrial') {
      if (voice === 'kick' || voice === 'tom_low') {
        applyBiquad(dst, sr, 'lowshelf', 90, 0.707, 5.5);
      }
      applyBiquad(dst, sr, 'peaking', 2800, 1.1, 4.5);
      for (let i = 0; i < trimmedLen; i++) {
        dst[i] = Math.tanh(dst[i] * 3.1);
      }
    }

    applyFadeOut(dst, sr, 18);
    for (let i = 0; i < trimmedLen; i++) {
      const a = Math.abs(dst[i]);
      if (a > globalPeak) globalPeak = a;
    }
  }

  // Normalize stereo channels together to preserve L/R overhead balance
  if (globalPeak > 0.0005) {
    const target = voice === 'ride' || voice === 'hihat_open' ? 0.82 : 0.9;
    const scale = target / globalPeak;
    for (let ch = 0; ch < numChannels; ch++) {
      const dst = out.getChannelData(ch);
      for (let i = 0; i < trimmedLen; i++) {
        dst[i] *= scale;
      }
    }
  }

  return out;
}

interface KitProfile {
  mode: 'acoustic' | 'tr808' | 'industrial';
  // Kick
  kickDur: number;
  kickStartF: number;
  kickEndF: number;
  kickPitchDecay: number;
  kickDecay: number;
  kickClickFreq: number;
  kickClickAmp: number;
  kickBeaterAmp: number;
  kickScoopDb: number;
  kickLowBoostDb: number;
  kickDrive: number;
  kickLp: number;
  // Snare
  snareDur: number;
  snareFundF: number;
  snareShellDecay: number;
  snareShellMix: number;
  snareWireDecay: number;
  snareWireMix: number;
  snareWireHp: number;
  snareWirePeakF: number;
  snareWireLp: number;
  snareStickMix: number;
  snareGatedTail: boolean;
  snareRoomBleed: number;
  snareDrive: number;
  snareVinylCut: boolean;
  // Hi-hat
  hatClosedDur: number;
  hatOpenDur: number;
  hatClosedDecay: number;
  hatOpenDecay: number;
  hatHp: number;
  hatPeak1: number;
  hatPeak2: number;
  hatLp: number;
  hatStickFreq: number;
  hatMetalMix: number;
  // Clap / Cross-stick
  clapStyle: 'cross_stick' | 'studio_clap' | 'clap_808' | 'industrial_slam';
  crossStickFreq: number;
  // Toms
  tomLowStart: number;
  tomLowEnd: number;
  tomLowDecay: number;
  tomMidStart: number;
  tomMidEnd: number;
  tomMidDecay: number;
  tomDurScale: number;
  // Ride cymbal
  rideDur: number;
  rideBaseF: number; // Inharmonic plate cluster base (1650..2350 Hz, NEVER wooden low freq!)
  rideWashHp: number;
  rideWashDecay: number;
  rideWashMix: number;
  ridePingMix: number;
  rideBellMix: number;
  rideBrightness: number; // dB shelf/peak
  rideLp: number;
  // Room send multipliers
  roomSnareSend: number;
  roomKitSend: number;
  roomKickSend: number;
}

const KIT_PROFILES: Record<DrumKitId, KitProfile> = {
  // Warm 80s LA Studio Maple Kit (punchy, balanced, realistic studio session)
  session_rock: {
    mode: 'acoustic',
    kickDur: 0.34,
    kickStartF: 148,
    kickEndF: 53,
    kickPitchDecay: 86,
    kickDecay: 10.5,
    kickClickFreq: 2800,
    kickClickAmp: 0.48,
    kickBeaterAmp: 0.72,
    kickScoopDb: -7.5,
    kickLowBoostDb: 4.5,
    kickDrive: 1.22,
    kickLp: 7800,
    snareDur: 0.34,
    snareFundF: 196,
    snareShellDecay: 21,
    snareShellMix: 0.56,
    snareWireDecay: 13.5,
    snareWireMix: 0.92,
    snareWireHp: 1350,
    snareWirePeakF: 3200,
    snareWireLp: 12200,
    snareStickMix: 0.78,
    snareGatedTail: false,
    snareRoomBleed: 0.24,
    snareDrive: 1.18,
    snareVinylCut: false,
    hatClosedDur: 0.072,
    hatOpenDur: 0.44,
    hatClosedDecay: 58,
    hatOpenDecay: 5.8,
    hatHp: 4600,
    hatPeak1: 7200,
    hatPeak2: 10800,
    hatLp: 15500,
    hatStickFreq: 4200,
    hatMetalMix: 0.22,
    clapStyle: 'cross_stick',
    crossStickFreq: 530,
    tomLowStart: 132,
    tomLowEnd: 74,
    tomLowDecay: 6.8,
    tomMidStart: 204,
    tomMidEnd: 122,
    tomMidDecay: 8.6,
    tomDurScale: 1.0,
    rideDur: 1.75,
    rideBaseF: 1940,
    rideWashHp: 3400,
    rideWashDecay: 2.1,
    rideWashMix: 0.78,
    ridePingMix: 0.72,
    rideBellMix: 0.75,
    rideBrightness: 4.0,
    rideLp: 15500,
    roomSnareSend: 1.05,
    roomKitSend: 0.85,
    roomKickSend: 0.18,
  },

  // Seattle 90s Grunge: HUGE deep 24" kick, low loose 14x8 snare, sloshy heavy hats, roaring 22" crash-ride
  grunge_90s: {
    mode: 'acoustic',
    kickDur: 0.46,
    kickStartF: 162,
    kickEndF: 43,
    kickPitchDecay: 68,
    kickDecay: 7.4,
    kickClickFreq: 2300,
    kickClickAmp: 0.62,
    kickBeaterAmp: 0.95,
    kickScoopDb: -5.5,
    kickLowBoostDb: 7.5,
    kickDrive: 1.55,
    kickLp: 6400,
    snareDur: 0.48,
    snareFundF: 142,
    snareShellDecay: 13.5,
    snareShellMix: 0.78,
    snareWireDecay: 8.2,
    snareWireMix: 1.08,
    snareWireHp: 950,
    snareWirePeakF: 2350,
    snareWireLp: 10500,
    snareStickMix: 0.86,
    snareGatedTail: false,
    snareRoomBleed: 0.56,
    snareDrive: 1.52,
    snareVinylCut: false,
    hatClosedDur: 0.12,
    hatOpenDur: 0.72,
    hatClosedDecay: 30,
    hatOpenDecay: 3.4,
    hatHp: 3100,
    hatPeak1: 5400,
    hatPeak2: 8600,
    hatLp: 13500,
    hatStickFreq: 3400,
    hatMetalMix: 0.3,
    clapStyle: 'studio_clap',
    crossStickFreq: 460,
    tomLowStart: 112,
    tomLowEnd: 54,
    tomLowDecay: 4.8,
    tomMidStart: 168,
    tomMidEnd: 88,
    tomMidDecay: 6.0,
    tomDurScale: 1.35,
    rideDur: 2.15,
    rideBaseF: 1720,
    rideWashHp: 2700,
    rideWashDecay: 1.45,
    rideWashMix: 1.05,
    ridePingMix: 0.55,
    rideBellMix: 0.68,
    rideBrightness: 2.5,
    rideLp: 14000,
    roomSnareSend: 1.65,
    roomKitSend: 1.35,
    roomKickSend: 0.42,
  },

  // 80s Sunset Strip Arena Rock: Clicky scooped kick, iconic GATED REVERB stadium snare, bright heavy ping ride
  hard_rock_80s: {
    mode: 'acoustic',
    kickDur: 0.36,
    kickStartF: 180,
    kickEndF: 55,
    kickPitchDecay: 105,
    kickDecay: 9.8,
    kickClickFreq: 4300,
    kickClickAmp: 0.92,
    kickBeaterAmp: 1.0,
    kickScoopDb: -11.0,
    kickLowBoostDb: 6.0,
    kickDrive: 1.38,
    kickLp: 9800,
    snareDur: 0.46,
    snareFundF: 186,
    snareShellDecay: 19,
    snareShellMix: 0.64,
    snareWireDecay: 12.0,
    snareWireMix: 0.96,
    snareWireHp: 1450,
    snareWirePeakF: 4100,
    snareWireLp: 13800,
    snareStickMix: 0.95,
    snareGatedTail: true,
    snareRoomBleed: 0.35,
    snareDrive: 1.35,
    snareVinylCut: false,
    hatClosedDur: 0.08,
    hatOpenDur: 0.52,
    hatClosedDecay: 52,
    hatOpenDecay: 5.0,
    hatHp: 5000,
    hatPeak1: 7900,
    hatPeak2: 11800,
    hatLp: 16200,
    hatStickFreq: 4800,
    hatMetalMix: 0.28,
    clapStyle: 'studio_clap',
    crossStickFreq: 570,
    tomLowStart: 158,
    tomLowEnd: 68,
    tomLowDecay: 5.5,
    tomMidStart: 242,
    tomMidEnd: 112,
    tomMidDecay: 7.0,
    tomDurScale: 1.2,
    rideDur: 1.85,
    rideBaseF: 2240,
    rideWashHp: 3900,
    rideWashDecay: 2.2,
    rideWashMix: 0.68,
    ridePingMix: 1.05,
    rideBellMix: 1.15,
    rideBrightness: 6.0,
    rideLp: 16500,
    roomSnareSend: 1.48,
    roomKitSend: 1.18,
    roomKickSend: 0.25,
  },

  // New Wave / Reggae-Rock: Cranked 285Hz 13" piccolo snare, tight short kick, high concert toms, crisp bright hats
  new_wave_reggae: {
    mode: 'acoustic',
    kickDur: 0.24,
    kickStartF: 155,
    kickEndF: 68,
    kickPitchDecay: 115,
    kickDecay: 15.5,
    kickClickFreq: 3200,
    kickClickAmp: 0.45,
    kickBeaterAmp: 0.65,
    kickScoopDb: -6.0,
    kickLowBoostDb: 2.5,
    kickDrive: 1.18,
    kickLp: 8200,
    snareDur: 0.24,
    snareFundF: 285,
    snareShellDecay: 23,
    snareShellMix: 0.72,
    snareWireDecay: 23.0,
    snareWireMix: 0.86,
    snareWireHp: 2100,
    snareWirePeakF: 4400,
    snareWireLp: 14000,
    snareStickMix: 0.92,
    snareGatedTail: false,
    snareRoomBleed: 0.14,
    snareDrive: 1.24,
    snareVinylCut: false,
    hatClosedDur: 0.052,
    hatOpenDur: 0.28,
    hatClosedDecay: 86,
    hatOpenDecay: 10.2,
    hatHp: 5800,
    hatPeak1: 8800,
    hatPeak2: 12600,
    hatLp: 16500,
    hatStickFreq: 5400,
    hatMetalMix: 0.34,
    clapStyle: 'cross_stick',
    crossStickFreq: 690,
    tomLowStart: 192,
    tomLowEnd: 124,
    tomLowDecay: 10.5,
    tomMidStart: 290,
    tomMidEnd: 192,
    tomMidDecay: 12.5,
    tomDurScale: 0.76,
    rideDur: 1.35,
    rideBaseF: 2360,
    rideWashHp: 4400,
    rideWashDecay: 3.2,
    rideWashMix: 0.62,
    ridePingMix: 0.92,
    rideBellMix: 0.95,
    rideBrightness: 5.5,
    rideLp: 16200,
    roomSnareSend: 0.55,
    roomKitSend: 0.45,
    roomKickSend: 0.1,
  },

  // Warm Vintage Jazz / Dry Acoustic: Open resonant 18" bop kick, airy papery vintage snare, DARK SMOKY 22" Turkish ride
  acoustic: {
    mode: 'acoustic',
    kickDur: 0.38,
    kickStartF: 118,
    kickEndF: 63,
    kickPitchDecay: 52,
    kickDecay: 8.2,
    kickClickFreq: 1600,
    kickClickAmp: 0.12,
    kickBeaterAmp: 0.38,
    kickScoopDb: -2.0,
    kickLowBoostDb: 2.0,
    kickDrive: 1.06,
    kickLp: 4200,
    snareDur: 0.32,
    snareFundF: 214,
    snareShellDecay: 17,
    snareShellMix: 0.52,
    snareWireDecay: 15.5,
    snareWireMix: 0.82,
    snareWireHp: 1200,
    snareWirePeakF: 2700,
    snareWireLp: 9600,
    snareStickMix: 0.55,
    snareGatedTail: false,
    snareRoomBleed: 0.28,
    snareDrive: 1.05,
    snareVinylCut: false,
    hatClosedDur: 0.068,
    hatOpenDur: 0.42,
    hatClosedDecay: 64,
    hatOpenDecay: 6.2,
    hatHp: 3800,
    hatPeak1: 5800,
    hatPeak2: 8800,
    hatLp: 12500,
    hatStickFreq: 3500,
    hatMetalMix: 0.18,
    clapStyle: 'cross_stick',
    crossStickFreq: 475,
    tomLowStart: 138,
    tomLowEnd: 92,
    tomLowDecay: 5.2,
    tomMidStart: 210,
    tomMidEnd: 148,
    tomMidDecay: 6.4,
    tomDurScale: 1.15,
    rideDur: 2.05,
    rideBaseF: 1640,
    rideWashHp: 2800,
    rideWashDecay: 1.75,
    rideWashMix: 0.88,
    ridePingMix: 0.62,
    rideBellMix: 0.58,
    rideBrightness: 1.0,
    rideLp: 12400,
    roomSnareSend: 0.85,
    roomKitSend: 0.78,
    roomKickSend: 0.24,
  },

  // Dusty 70s Funk Breakbeat Vinyl: Tight mid-punchy kick, dry crunchy band-limited funk snare, chopped dusty hats
  breakbeat: {
    mode: 'acoustic',
    kickDur: 0.26,
    kickStartF: 142,
    kickEndF: 61,
    kickPitchDecay: 92,
    kickDecay: 13.8,
    kickClickFreq: 1950,
    kickClickAmp: 0.34,
    kickBeaterAmp: 0.7,
    kickScoopDb: -3.0,
    kickLowBoostDb: 3.5,
    kickDrive: 1.65,
    kickLp: 5200,
    snareDur: 0.22,
    snareFundF: 232,
    snareShellDecay: 28,
    snareShellMix: 0.66,
    snareWireDecay: 21.5,
    snareWireMix: 0.94,
    snareWireHp: 1150,
    snareWirePeakF: 2500,
    snareWireLp: 7600,
    snareStickMix: 0.82,
    snareGatedTail: false,
    snareRoomBleed: 0.12,
    snareDrive: 1.68,
    snareVinylCut: true,
    hatClosedDur: 0.056,
    hatOpenDur: 0.26,
    hatClosedDecay: 78,
    hatOpenDecay: 11.0,
    hatHp: 4000,
    hatPeak1: 6200,
    hatPeak2: 8400,
    hatLp: 9600,
    hatStickFreq: 3700,
    hatMetalMix: 0.16,
    clapStyle: 'studio_clap',
    crossStickFreq: 520,
    tomLowStart: 130,
    tomLowEnd: 82,
    tomLowDecay: 11.5,
    tomMidStart: 196,
    tomMidEnd: 132,
    tomMidDecay: 13.5,
    tomDurScale: 0.72,
    rideDur: 0.95,
    rideBaseF: 1850,
    rideWashHp: 3200,
    rideWashDecay: 4.0,
    rideWashMix: 0.66,
    ridePingMix: 0.68,
    rideBellMix: 0.62,
    rideBrightness: 1.5,
    rideLp: 9400,
    roomSnareSend: 0.32,
    roomKitSend: 0.28,
    roomKickSend: 0.08,
  },

  // Classic Analog TR-808: Pure booming sub-sine kick, crisp analog snare, 6-square metallic hats & 808 clap
  tr808: {
    mode: 'tr808',
    kickDur: 0.65,
    kickStartF: 132,
    kickEndF: 38,
    kickPitchDecay: 38,
    kickDecay: 4.4,
    kickClickFreq: 1100,
    kickClickAmp: 0.12,
    kickBeaterAmp: 0.04,
    kickScoopDb: 0,
    kickLowBoostDb: 5.5,
    kickDrive: 1.15,
    kickLp: 2800,
    snareDur: 0.24,
    snareFundF: 182,
    snareShellDecay: 24,
    snareShellMix: 0.72,
    snareWireDecay: 18,
    snareWireMix: 0.85,
    snareWireHp: 2200,
    snareWirePeakF: 5200,
    snareWireLp: 13000,
    snareStickMix: 0.25,
    snareGatedTail: false,
    snareRoomBleed: 0,
    snareDrive: 1.12,
    snareVinylCut: false,
    hatClosedDur: 0.055,
    hatOpenDur: 0.46,
    hatClosedDecay: 74,
    hatOpenDecay: 5.6,
    hatHp: 6800,
    hatPeak1: 9200,
    hatPeak2: 12200,
    hatLp: 16000,
    hatStickFreq: 7000,
    hatMetalMix: 0.9,
    clapStyle: 'clap_808',
    crossStickFreq: 540,
    tomLowStart: 125,
    tomLowEnd: 78,
    tomLowDecay: 6.2,
    tomMidStart: 195,
    tomMidEnd: 128,
    tomMidDecay: 7.4,
    tomDurScale: 0.95,
    rideDur: 1.15,
    rideBaseF: 2600,
    rideWashHp: 5600,
    rideWashDecay: 3.1,
    rideWashMix: 0.7,
    ridePingMix: 0.85,
    rideBellMix: 0.9,
    rideBrightness: 5.0,
    rideLp: 15500,
    roomSnareSend: 0.18,
    roomKitSend: 0.14,
    roomKickSend: 0.04,
  },

  // Open Source Studio: Clean natural close-miked studio fallback & room sends
  open_studio: {
    mode: 'acoustic',
    kickDur: 0.36,
    kickStartF: 152,
    kickEndF: 52,
    kickPitchDecay: 84,
    kickDecay: 10.0,
    kickClickFreq: 2600,
    kickClickAmp: 0.44,
    kickBeaterAmp: 0.74,
    kickScoopDb: -5.5,
    kickLowBoostDb: 4.0,
    kickDrive: 1.18,
    kickLp: 7600,
    snareDur: 0.34,
    snareFundF: 188,
    snareShellDecay: 19,
    snareShellMix: 0.6,
    snareWireDecay: 13.0,
    snareWireMix: 0.9,
    snareWireHp: 1300,
    snareWirePeakF: 3100,
    snareWireLp: 12000,
    snareStickMix: 0.76,
    snareGatedTail: false,
    snareRoomBleed: 0.28,
    snareDrive: 1.15,
    snareVinylCut: false,
    hatClosedDur: 0.074,
    hatOpenDur: 0.45,
    hatClosedDecay: 56,
    hatOpenDecay: 5.5,
    hatHp: 4400,
    hatPeak1: 7000,
    hatPeak2: 10400,
    hatLp: 15200,
    hatStickFreq: 4000,
    hatMetalMix: 0.22,
    clapStyle: 'cross_stick',
    crossStickFreq: 515,
    tomLowStart: 128,
    tomLowEnd: 72,
    tomLowDecay: 6.5,
    tomMidStart: 198,
    tomMidEnd: 118,
    tomMidDecay: 8.4,
    tomDurScale: 1.05,
    rideDur: 1.85,
    rideBaseF: 1880,
    rideWashHp: 3200,
    rideWashDecay: 2.0,
    rideWashMix: 0.8,
    ridePingMix: 0.7,
    rideBellMix: 0.78,
    rideBrightness: 3.8,
    rideLp: 15200,
    roomSnareSend: 1.08,
    roomKitSend: 0.9,
    roomKickSend: 0.2,
  },

  // Analog 909: Punchy dance/house fallback
  tr909: {
    mode: 'tr808',
    kickDur: 0.44,
    kickStartF: 168,
    kickEndF: 48,
    kickPitchDecay: 62,
    kickDecay: 7.4,
    kickClickFreq: 2400,
    kickClickAmp: 0.55,
    kickBeaterAmp: 0.42,
    kickScoopDb: -4.0,
    kickLowBoostDb: 5.0,
    kickDrive: 1.32,
    kickLp: 6500,
    snareDur: 0.22,
    snareFundF: 196,
    snareShellDecay: 24,
    snareShellMix: 0.62,
    snareWireDecay: 16,
    snareWireMix: 0.96,
    snareWireHp: 2100,
    snareWirePeakF: 4600,
    snareWireLp: 13500,
    snareStickMix: 0.42,
    snareGatedTail: false,
    snareRoomBleed: 0.08,
    snareDrive: 1.24,
    snareVinylCut: false,
    hatClosedDur: 0.058,
    hatOpenDur: 0.44,
    hatClosedDecay: 68,
    hatOpenDecay: 5.8,
    hatHp: 6400,
    hatPeak1: 9000,
    hatPeak2: 12400,
    hatLp: 16200,
    hatStickFreq: 6800,
    hatMetalMix: 0.85,
    clapStyle: 'clap_808',
    crossStickFreq: 560,
    tomLowStart: 135,
    tomLowEnd: 82,
    tomLowDecay: 7.2,
    tomMidStart: 205,
    tomMidEnd: 135,
    tomMidDecay: 8.5,
    tomDurScale: 0.9,
    rideDur: 1.2,
    rideBaseF: 2500,
    rideWashHp: 5200,
    rideWashDecay: 2.9,
    rideWashMix: 0.72,
    ridePingMix: 0.88,
    rideBellMix: 0.88,
    rideBrightness: 5.0,
    rideLp: 15500,
    roomSnareSend: 0.28,
    roomKitSend: 0.22,
    roomKickSend: 0.08,
  },

  // CR-78 Vintage: Warm 70s analog rhythm box fallback
  cr78: {
    mode: 'tr808',
    kickDur: 0.28,
    kickStartF: 120,
    kickEndF: 52,
    kickPitchDecay: 55,
    kickDecay: 11.0,
    kickClickFreq: 1400,
    kickClickAmp: 0.2,
    kickBeaterAmp: 0.15,
    kickScoopDb: 0,
    kickLowBoostDb: 3.0,
    kickDrive: 1.1,
    kickLp: 3800,
    snareDur: 0.16,
    snareFundF: 204,
    snareShellDecay: 30,
    snareShellMix: 0.45,
    snareWireDecay: 24,
    snareWireMix: 0.85,
    snareWireHp: 2400,
    snareWirePeakF: 4800,
    snareWireLp: 10500,
    snareStickMix: 0.3,
    snareGatedTail: false,
    snareRoomBleed: 0,
    snareDrive: 1.08,
    snareVinylCut: false,
    hatClosedDur: 0.044,
    hatOpenDur: 0.26,
    hatClosedDecay: 86,
    hatOpenDecay: 8.5,
    hatHp: 6200,
    hatPeak1: 8600,
    hatPeak2: 11000,
    hatLp: 13000,
    hatStickFreq: 5600,
    hatMetalMix: 0.75,
    clapStyle: 'cross_stick',
    crossStickFreq: 680,
    tomLowStart: 150,
    tomLowEnd: 110,
    tomLowDecay: 10.0,
    tomMidStart: 240,
    tomMidEnd: 185,
    tomMidDecay: 11.5,
    tomDurScale: 0.7,
    rideDur: 0.85,
    rideBaseF: 2400,
    rideWashHp: 5000,
    rideWashDecay: 3.8,
    rideWashMix: 0.65,
    ridePingMix: 0.65,
    rideBellMix: 0.7,
    rideBrightness: 3.0,
    rideLp: 12000,
    roomSnareSend: 0.26,
    roomKitSend: 0.2,
    roomKickSend: 0.06,
  },

  // MRK-2 Retro: Dry vintage analog fallback
  mrk2: {
    mode: 'tr808',
    kickDur: 0.25,
    kickStartF: 125,
    kickEndF: 58,
    kickPitchDecay: 65,
    kickDecay: 12.0,
    kickClickFreq: 1600,
    kickClickAmp: 0.22,
    kickBeaterAmp: 0.16,
    kickScoopDb: 0,
    kickLowBoostDb: 2.5,
    kickDrive: 1.12,
    kickLp: 4200,
    snareDur: 0.17,
    snareFundF: 215,
    snareShellDecay: 28,
    snareShellMix: 0.5,
    snareWireDecay: 22,
    snareWireMix: 0.82,
    snareWireHp: 2200,
    snareWirePeakF: 4400,
    snareWireLp: 11000,
    snareStickMix: 0.35,
    snareGatedTail: false,
    snareRoomBleed: 0,
    snareDrive: 1.1,
    snareVinylCut: false,
    hatClosedDur: 0.048,
    hatOpenDur: 0.28,
    hatClosedDecay: 82,
    hatOpenDecay: 8.0,
    hatHp: 5800,
    hatPeak1: 8400,
    hatPeak2: 11200,
    hatLp: 13500,
    hatStickFreq: 5400,
    hatMetalMix: 0.7,
    clapStyle: 'cross_stick',
    crossStickFreq: 740,
    tomLowStart: 160,
    tomLowEnd: 115,
    tomLowDecay: 9.5,
    tomMidStart: 255,
    tomMidEnd: 195,
    tomMidDecay: 11.0,
    tomDurScale: 0.72,
    rideDur: 0.9,
    rideBaseF: 2350,
    rideWashHp: 4800,
    rideWashDecay: 3.5,
    rideWashMix: 0.68,
    ridePingMix: 0.68,
    rideBellMix: 0.72,
    rideBrightness: 3.2,
    rideLp: 12500,
    roomSnareSend: 0.24,
    roomKitSend: 0.18,
    roomKickSend: 0.05,
  },

  // Cyberpunk Industrial: Brutal overdriven kick, clanging metallic pipe/anvil snare, aggressive crushed cymbals
  industrial: {
    mode: 'industrial',
    kickDur: 0.42,
    kickStartF: 210,
    kickEndF: 44,
    kickPitchDecay: 55,
    kickDecay: 7.6,
    kickClickFreq: 3600,
    kickClickAmp: 0.85,
    kickBeaterAmp: 0.9,
    kickScoopDb: -4.0,
    kickLowBoostDb: 6.5,
    kickDrive: 3.2,
    kickLp: 11000,
    snareDur: 0.44,
    snareFundF: 248,
    snareShellDecay: 12,
    snareShellMix: 0.85,
    snareWireDecay: 8.5,
    snareWireMix: 1.0,
    snareWireHp: 1200,
    snareWirePeakF: 3600,
    snareWireLp: 14500,
    snareStickMix: 0.9,
    snareGatedTail: true,
    snareRoomBleed: 0.4,
    snareDrive: 2.9,
    snareVinylCut: false,
    hatClosedDur: 0.068,
    hatOpenDur: 0.48,
    hatClosedDecay: 52,
    hatOpenDecay: 5.2,
    hatHp: 4800,
    hatPeak1: 7600,
    hatPeak2: 11200,
    hatLp: 16500,
    hatStickFreq: 4900,
    hatMetalMix: 0.85,
    clapStyle: 'industrial_slam',
    crossStickFreq: 780,
    tomLowStart: 160,
    tomLowEnd: 52,
    tomLowDecay: 5.5,
    tomMidStart: 250,
    tomMidEnd: 94,
    tomMidDecay: 6.8,
    tomDurScale: 1.1,
    rideDur: 1.55,
    rideBaseF: 2150,
    rideWashHp: 3200,
    rideWashDecay: 2.3,
    rideWashMix: 0.85,
    ridePingMix: 0.95,
    rideBellMix: 1.0,
    rideBrightness: 6.5,
    rideLp: 16000,
    roomSnareSend: 1.35,
    roomKitSend: 1.05,
    roomKickSend: 0.3,
  },
};

// Inharmonic circular bronze plate modal ratios (Chladni-like distribution for realistic cymbals)
const BRONZE_PLATE_RATIOS = [
  1.0, 1.187, 1.373, 1.591, 1.823, 2.089, 2.381, 2.713,
  3.067, 3.461, 3.889, 4.357, 4.871, 5.419, 6.023, 6.679,
];

// Iconic TR-808 6-oscillator Schmitt-trigger square-wave metallic frequencies
const TR808_METAL_FREQS = [205.3, 304.4, 369.6, 522.7, 540.0, 800.0];

/**
 * Physical-modeling multi-layer Web Audio studio drum & metronome engine:
 * - Independent per-layer filtering (snare shell / sympathetic snare wires / stick attack / room tail)
 * - True B20 bronze inharmonic plate + blooming filtered shimmer wash for Ride & Hi-Hats
 * - 8 radically distinct Drum Kits with authentic acoustic, vintage vinyl, 80s gated, TR-808 & industrial synthesis
 * - Multi-velocity (ghost / normal / accent) + round-robin variations + custom WAV/MP3 override
 */
export class KronoAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private airShelf: BiquadFilterNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private dryBus: GainNode | null = null;
  private roomSend: GainNode | null = null;
  private roomConvolver: ConvolverNode | null = null;
  private roomLevel = 0.28;

  private buffers: BufferMap = new Map();
  private realKitBuffers: BufferMap = new Map();
  private urlDecodeCache: Map<string, Promise<AudioBuffer | null>> = new Map();
  private loadedRealKits: Set<DrumKitId> = new Set();
  private realRoomIrLoaded = false;

  private customBuffers: Map<DrumTrackId, AudioBuffer> = new Map();
  private catalogVoiceTokens: Map<DrumTrackId, number> = new Map();
  private roundRobinCounter: Map<string, number> = new Map();

  private activeOpenHatSource: AudioBufferSourceNode | null = null;
  private activeOpenHatGain: GainNode | null = null;

  public ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx({ latencyHint: 'interactive' });

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.setValueAtTime(-12, this.ctx.currentTime);
      this.compressor.knee.setValueAtTime(14, this.ctx.currentTime);
      this.compressor.ratio.setValueAtTime(2.6, this.ctx.currentTime);
      this.compressor.attack.setValueAtTime(0.008, this.ctx.currentTime);
      this.compressor.release.setValueAtTime(0.14, this.ctx.currentTime);

      this.airShelf = this.ctx.createBiquadFilter();
      this.airShelf.type = 'highshelf';
      this.airShelf.frequency.setValueAtTime(10500, this.ctx.currentTime);
      this.airShelf.gain.setValueAtTime(1.5, this.ctx.currentTime);

      this.dryBus = this.ctx.createGain();
      this.dryBus.gain.setValueAtTime(1.0, this.ctx.currentTime);

      this.roomSend = this.ctx.createGain();
      this.roomSend.gain.setValueAtTime(this.roomLevel, this.ctx.currentTime);

      this.roomConvolver = this.ctx.createConvolver();
      this.roomConvolver.buffer = this.renderStudioRoomImpulse(this.ctx.sampleRate);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(0.95, this.ctx.currentTime);

      this.dryBus.connect(this.compressor);
      this.roomSend.connect(this.roomConvolver);
      this.roomConvolver.connect(this.compressor);
      this.compressor.connect(this.airShelf);
      this.airShelf.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.prewarmMetronomeBuffers();
      this.prewarmDrumKit('session_rock');
      void this.loadRealRoomImpulse();
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public get currentTime(): number {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  public setRoomLevel(levelPercent: number) {
    this.roomLevel = Math.max(0, Math.min(1, (levelPercent / 100) * 0.65));
    if (this.roomSend && this.ctx) {
      this.roomSend.gain.setTargetAtTime(this.roomLevel, this.ctx.currentTime, 0.02);
    }
  }

  public setMasterVolume(vol: number) {
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        Math.max(0, Math.min(1.2, vol)),
        this.ctx.currentTime,
        0.015
      );
    }
  }

  public async loadCustomSample(voice: DrumTrackId, file: File): Promise<boolean> {
    try {
      const ctx = this.ensureContext();
      const arr = await file.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arr);
      this.customBuffers.set(voice, decoded);
      return true;
    } catch {
      return false;
    }
  }

  public clearCustomSample(voice: DrumTrackId) {
    const nextToken = (this.catalogVoiceTokens.get(voice) ?? 0) + 1;
    this.catalogVoiceTokens.set(voice, nextToken);
    this.customBuffers.delete(voice);
  }

  public clearAllCustomSamples() {
    for (const voice of Array.from(this.customBuffers.keys())) {
      this.clearCustomSample(voice);
    }
    for (const voice of Array.from(this.catalogVoiceTokens.keys())) {
      this.catalogVoiceTokens.set(voice, (this.catalogVoiceTokens.get(voice) ?? 0) + 1);
    }
  }

  public hasCustomSample(voice: DrumTrackId): boolean {
    return this.customBuffers.has(voice);
  }

  private fetchDecodedUrl(samplePath: string): Promise<AudioBuffer | null> {
    const existing = this.urlDecodeCache.get(samplePath);
    if (existing) return existing;

    const ctx = this.ctx;
    if (!ctx) return Promise.resolve(null);

    const promise = (async () => {
      const urls = resolveSampleUrls(samplePath);
      for (const url of urls) {
        try {
          const res = await fetch(url);
          if (!res.ok) continue;
          const arr = await res.arrayBuffer();
          return await ctx.decodeAudioData(arr);
        } catch {
          // Try next mirror
        }
      }
      return null;
    })();

    this.urlDecodeCache.set(samplePath, promise);
    return promise;
  }

  private async loadRealRoomImpulse(): Promise<void> {
    if (this.realRoomIrLoaded || !this.ctx || !this.roomConvolver) return;
    this.realRoomIrLoaded = true;
    const decoded = await this.fetchDecodedUrl(REAL_STUDIO_ROOM_IR_PATH);
    if (decoded && this.roomConvolver) {
      this.roomConvolver.buffer = decoded;
    }
  }

  public async setRoomImpulse(id: RoomImpulseId): Promise<boolean> {
    this.ensureContext();
    const entry = ROOM_IMPULSE_CATALOG.find((r) => r.id === id);
    if (!entry || !this.roomConvolver) return false;
    const decoded = await this.fetchDecodedUrl(entry.path);
    if (decoded && this.roomConvolver) {
      this.roomConvolver.buffer = decoded;
      return true;
    }
    return false;
  }

  public async previewCatalogSample(
    samplePath: string,
    voice: DrumTrackId,
    gain = 0.88
  ): Promise<boolean> {
    const ctx = this.ensureContext();
    if (!this.dryBus || !this.roomSend) return false;
    const decoded = await this.fetchDecodedUrl(samplePath);
    if (!decoded) return false;
    const processed = trimAndProcessRealBuffer(ctx, decoded, 'clean', voice);
    const src = ctx.createBufferSource();
    src.buffer = processed;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, ctx.currentTime + 0.005);
    const pan = ctx.createStereoPanner();
    pan.pan.setValueAtTime(this.getVoicePan(voice), ctx.currentTime + 0.005);
    src.connect(g);
    g.connect(pan);
    pan.connect(this.dryBus);
    pan.connect(this.roomSend);
    src.start(ctx.currentTime + 0.005);
    return true;
  }

  public async loadCatalogSampleForVoice(
    voice: DrumTrackId,
    samplePath: string
  ): Promise<boolean> {
    const nextToken = (this.catalogVoiceTokens.get(voice) ?? 0) + 1;
    this.catalogVoiceTokens.set(voice, nextToken);
    const ctx = this.ensureContext();
    const decoded = await this.fetchDecodedUrl(samplePath);
    if (!decoded) return false;
    if (this.catalogVoiceTokens.get(voice) !== nextToken) return false;
    const processed = trimAndProcessRealBuffer(ctx, decoded, 'clean', voice);
    this.customBuffers.set(voice, processed);
    return true;
  }

  public prefetchCatalogSample(samplePath: string): void {
    if (!this.ctx) return;
    void this.fetchDecodedUrl(samplePath);
  }

  public hasRealVoiceLoaded(
    kit: DrumKitId,
    voice: DrumTrackId,
    vel: 1 | 2 | 3
  ): boolean {
    return this.realKitBuffers.has(`real:${kit}:${voice}:v${vel}`);
  }

  public async ensureVoiceLoaded(
    kit: DrumKitId,
    voice: DrumTrackId,
    vel: 1 | 2 | 3
  ): Promise<void> {
    const ctx = this.ensureContext();
    const key = `real:${kit}:${voice}:v${vel}`;
    if (this.realKitBuffers.has(key)) return;

    const manifest = REAL_KIT_MANIFESTS[kit];
    const spec = manifest.voices[voice];
    const relPath = spec.paths[vel - 1];
    const decoded = await this.fetchDecodedUrl(relPath);
    if (decoded) {
      const processed = trimAndProcessRealBuffer(ctx, decoded, manifest.flavor, voice);
      this.realKitBuffers.set(key, processed);
    }
  }

  public async loadRealKit(kit: DrumKitId): Promise<void> {
    const ctx = this.ensureContext();
    if (this.loadedRealKits.has(kit)) return;
    this.loadedRealKits.add(kit);

    const manifest = REAL_KIT_MANIFESTS[kit];
    const primaryVoices: DrumTrackId[] = [
      'kick',
      'snare',
      'hihat_closed',
      'ride',
      'hihat_open',
      'clap',
      'tom_low',
      'tom_mid',
    ];

    const loadBatch = async (
      voices: DrumTrackId[],
      vels: Array<1 | 2 | 3>
    ) => {
      const tasks: Array<Promise<void>> = [];
      for (const voice of voices) {
        const spec = manifest.voices[voice];
        for (const vel of vels) {
          const key = `real:${kit}:${voice}:v${vel}`;
          if (this.realKitBuffers.has(key)) continue;
          const relPath = spec.paths[vel - 1];
          tasks.push(
            this.fetchDecodedUrl(relPath).then((decoded) => {
              if (decoded && !this.realKitBuffers.has(key)) {
                const processed = trimAndProcessRealBuffer(
                  ctx,
                  decoded,
                  manifest.flavor,
                  voice
                );
                this.realKitBuffers.set(key, processed);
              }
            })
          );
        }
      }
      await Promise.allSettled(tasks);
    };

    // Wave 1: core center & accent hits so playback switches to studio WAVs almost instantaneously
    await loadBatch(primaryVoices, [2, 3]);
    // Wave 2: ghost-note velocity layer
    await loadBatch(primaryVoices, [1]);
  }

  public prewarmDrumKit(kit: DrumKitId) {
    if (!this.ctx) return;
    // Start fetching real studio WAV recordings immediately in background
    void this.loadRealKit(kit);

    // Ensure instant zero-latency DSP fallback buffers for primary voices
    const voices: DrumTrackId[] = [
      'kick',
      'snare',
      'hihat_closed',
      'hihat_open',
      'clap',
      'tom_low',
      'tom_mid',
      'ride',
    ];
    for (const voice of voices) {
      const key = `drum:${kit}:${voice}:v2:r0`;
      if (!this.buffers.has(key)) {
        this.buffers.set(key, this.renderDrumSample(this.ctx.sampleRate, kit, voice, 2, 0));
      }
    }
  }

  public prewarmMetronomeBuffers() {
    if (!this.ctx) return;
    const kits: MetronomeKitId[] = ['woodblock', 'mechanical', 'rimshot', 'cyber'];
    const roles: Array<'accent' | 'normal' | 'sub'> = ['accent', 'normal', 'sub'];
    for (const kit of kits) {
      for (const role of roles) {
        const key = `metro:${kit}:${role}`;
        if (!this.buffers.has(key)) {
          this.buffers.set(key, this.renderMetronomeSample(this.ctx.sampleRate, kit, role));
        }
      }
    }
  }

  public triggerMetronome(
    time: number,
    kit: MetronomeKitId,
    role: 'accent' | 'normal' | 'sub',
    volume: number
  ) {
    const ctx = this.ensureContext();
    if (!this.dryBus || volume <= 0.001) return;

    const key = `metro:${kit}:${role}`;
    let buffer = this.buffers.get(key);
    if (!buffer) {
      buffer = this.renderMetronomeSample(ctx.sampleRate, kit, role);
      this.buffers.set(key, buffer);
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const gain = ctx.createGain();
    const roleBoost = role === 'accent' ? 1.0 : role === 'normal' ? 0.78 : 0.44;
    gain.gain.setValueAtTime(volume * roleBoost, time);

    src.connect(gain);
    gain.connect(this.dryBus);
    src.start(time);
  }

  private getVoicePan(voice: DrumTrackId): number {
    switch (voice) {
      case 'kick':
        return 0;
      case 'snare':
        return -0.04;
      case 'hihat_closed':
        return -0.26;
      case 'hihat_open':
        return -0.3;
      case 'clap':
        return 0.1;
      case 'tom_mid':
        return -0.18;
      case 'tom_low':
        return 0.28;
      case 'ride':
        return 0.34;
    }
  }

  public triggerDrum(
    time: number,
    kit: DrumKitId,
    voice: DrumTrackId,
    gainLevel: number,
    velocity: StepVelocity = 2,
    microPitch = 1.0
  ) {
    const ctx = this.ensureContext();
    if (!this.dryBus || !this.roomSend || gainLevel <= 0.001) return;

    // Trigger background real-sample fetch for this kit if not yet requested
    if (!this.loadedRealKits.has(kit)) {
      void this.loadRealKit(kit);
    }

    const velLayer: 1 | 2 | 3 = velocity === 1 ? 1 : velocity === 3 ? 3 : 2;
    const rrPrev = this.roundRobinCounter.get(voice) ?? 0;
    const rr = rrPrev % 2;
    this.roundRobinCounter.set(voice, rrPrev + 1);

    let isCustom = false;
    let isReal = false;
    let buffer = this.customBuffers.get(voice);
    if (buffer) {
      isCustom = true;
    } else {
      const realKey = `real:${kit}:${voice}:v${velLayer}`;
      const realFallbackKey = `real:${kit}:${voice}:v2`;
      buffer = this.realKitBuffers.get(realKey) ?? this.realKitBuffers.get(realFallbackKey);
      if (buffer) {
        isReal = true;
      } else {
        const key = `drum:${kit}:${voice}:v${velLayer}:r${rr}`;
        buffer = this.buffers.get(key);
        if (!buffer) {
          buffer = this.renderDrumSample(ctx.sampleRate, kit, voice, velLayer, rr);
          this.buffers.set(key, buffer);
        }
      }
    }

    if (voice === 'hihat_closed' && this.activeOpenHatGain && this.activeOpenHatSource) {
      try {
        this.activeOpenHatGain.gain.cancelScheduledValues(time);
        this.activeOpenHatGain.gain.setTargetAtTime(0.0001, time, 0.012);
        this.activeOpenHatSource.stop(time + 0.05);
      } catch {
        // Already stopped
      }
      this.activeOpenHatGain = null;
      this.activeOpenHatSource = null;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const safeMicroPitch = Math.max(0.88, Math.min(1.12, microPitch));
    let finalGain = gainLevel;
    if (isCustom) {
      src.playbackRate.setValueAtTime(
        (1 + (rr === 0 ? -0.004 : 0.004)) * safeMicroPitch,
        time
      );
    } else if (isReal) {
      const spec = REAL_KIT_MANIFESTS[kit].voices[voice];
      const baseRate = spec.rate ?? 1.0;
      // Subtle human micro-pitch round-robin prevents machine-gunning on fast 16th hi-hats/ghosts
      const rrMicro = rr === 0 ? 0.995 : 1.005;
      src.playbackRate.setValueAtTime(baseRate * rrMicro * safeMicroPitch, time);
      finalGain *= spec.gain ?? 1.0;
    } else if (safeMicroPitch !== 1.0) {
      src.playbackRate.setValueAtTime(safeMicroPitch, time);
    }

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(finalGain, time);

    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(this.getVoicePan(voice), time);

    src.connect(gain);
    gain.connect(panner);
    panner.connect(this.dryBus);

    const p = KIT_PROFILES[kit];
    const roomMultiplier =
      voice === 'kick'
        ? p.roomKickSend
        : voice === 'snare'
          ? p.roomSnareSend
          : voice === 'hihat_closed'
            ? p.roomKitSend * 0.48
            : p.roomKitSend;

    const roomTap = ctx.createGain();
    roomTap.gain.setValueAtTime(roomMultiplier, time);
    panner.connect(roomTap);
    roomTap.connect(this.roomSend);

    src.start(time);

    if (voice === 'hihat_open') {
      this.activeOpenHatSource = src;
      this.activeOpenHatGain = gain;
    }
  }

  private mulberry32(seed: number) {
    let a = seed;
    return () => {
      let t = (a += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  private createBuffer(sampleRate: number, durationSec: number): [AudioBuffer, Float32Array] {
    const length = Math.max(1, Math.floor(sampleRate * durationSec));
    const buffer = this.ctx!.createBuffer(1, length, sampleRate);
    return [buffer, buffer.getChannelData(0)];
  }

  private renderStudioRoomImpulse(sr: number): AudioBuffer {
    const dur = 0.68;
    const length = Math.floor(sr * dur);
    const buffer = this.ctx!.createBuffer(2, length, sr);
    const L = buffer.getChannelData(0);
    const R = buffer.getChannelData(1);
    const randL = this.mulberry32(7717);
    const randR = this.mulberry32(9931);

    const erTimes = [0.006, 0.011, 0.017, 0.024, 0.033, 0.044, 0.058];
    const erAmps = [0.52, 0.42, 0.34, 0.26, 0.2, 0.14, 0.1];

    for (let k = 0; k < erTimes.length; k++) {
      const idxL = Math.min(length - 1, Math.floor(erTimes[k] * sr));
      const idxR = Math.min(length - 1, Math.floor((erTimes[k] + 0.0017) * sr));
      L[idxL] += erAmps[k] * (k % 2 === 0 ? 1 : -0.82);
      R[idxR] += erAmps[k] * (k % 2 === 0 ? -0.82 : 1);
    }

    for (let i = Math.floor(0.01 * sr); i < length; i++) {
      const t = i / sr;
      const env = Math.exp(-t * 7.6) * Math.min(1, (t - 0.01) / 0.022);
      L[i] += (randL() * 2 - 1) * env * 0.24;
      R[i] += (randR() * 2 - 1) * env * 0.24;
    }

    applyBiquad(L, sr, 'lowpass', 3600, 0.707);
    applyBiquad(R, sr, 'lowpass', 3600, 0.707);
    applyBiquad(L, sr, 'highpass', 150, 0.707);
    applyBiquad(R, sr, 'highpass', 150, 0.707);
    return buffer;
  }

  private renderMetronomeSample(
    sr: number,
    kit: MetronomeKitId,
    role: 'accent' | 'normal' | 'sub'
  ): AudioBuffer {
    const rand = this.mulberry32(kit.length * 1337 + role.length * 97);

    if (kit === 'woodblock') {
      const dur = 0.095;
      const [buf, data] = this.createBuffer(sr, dur);
      const f1 = role === 'accent' ? 1240 : role === 'normal' ? 880 : 1560;
      const f2 = f1 * 2.13;
      const f3 = f1 * 3.42;
      for (let i = 0; i < data.length; i++) {
        const t = i / sr;
        const attack = Math.min(1, t / 0.0008);
        const bodyEnv = Math.exp(-t * (role === 'sub' ? 95 : 68));
        const strike = Math.exp(-t * 480) * (rand() * 2 - 1) * 0.45;
        const modal =
          Math.sin(2 * Math.PI * f1 * t) * 0.65 +
          Math.sin(2 * Math.PI * f2 * t) * 0.25 * Math.exp(-t * 45) +
          Math.sin(2 * Math.PI * f3 * t) * 0.1 * Math.exp(-t * 90);
        data[i] = Math.tanh((modal * bodyEnv + strike) * attack * 1.4) * 0.85;
      }
      return buf;
    }

    if (kit === 'mechanical') {
      const dur = role === 'accent' ? 0.22 : 0.08;
      const [buf, data] = this.createBuffer(sr, dur);
      for (let i = 0; i < data.length; i++) {
        const t = i / sr;
        const tickEnv = Math.exp(-t * 240);
        const caseEnv = Math.exp(-t * 72);
        const noiseBurst = (rand() * 2 - 1) * Math.exp(-t * 620) * 0.55;
        const click =
          Math.sin(2 * Math.PI * 2450 * t) * 0.42 * tickEnv +
          Math.sin(2 * Math.PI * 620 * t) * 0.48 * caseEnv +
          Math.sin(2 * Math.PI * 1180 * t) * 0.25 * caseEnv;

        let bell = 0;
        if (role === 'accent') {
          const bellEnv = Math.exp(-t * 16);
          bell =
            (Math.sin(2 * Math.PI * 2180 * t) * 0.45 +
              Math.sin(2 * Math.PI * 4360 * t) * 0.18) *
            bellEnv;
        }
        data[i] = Math.tanh((click + noiseBurst + bell) * 1.35) * 0.85;
      }
      return buf;
    }

    if (kit === 'rimshot') {
      const dur = 0.085;
      const [buf, data] = this.createBuffer(sr, dur);
      const base = role === 'accent' ? 540 : role === 'normal' ? 430 : 690;
      for (let i = 0; i < data.length; i++) {
        const t = i / sr;
        const stick = (rand() * 2 - 1) * Math.exp(-t * 500) * 0.65;
        const shell =
          Math.sin(2 * Math.PI * base * t) * 0.52 * Math.exp(-t * 85) +
          Math.sin(2 * Math.PI * (base * 3.12) * t) * 0.35 * Math.exp(-t * 140);
        data[i] = Math.tanh((stick + shell) * 1.6) * 0.85;
      }
      return buf;
    }

    const dur = 0.075;
    const [buf, data] = this.createBuffer(sr, dur);
    const freq = role === 'accent' ? 1760 : role === 'normal' ? 987.77 : 659.25;
    for (let i = 0; i < data.length; i++) {
      const t = i / sr;
      const attack = Math.min(1, t / 0.0005);
      const env = Math.exp(-t * (role === 'sub' ? 95 : 65));
      const sig =
        Math.sin(2 * Math.PI * freq * t) * 0.72 +
        Math.sin(2 * Math.PI * freq * 2 * t) * 0.22 * Math.exp(-t * 110);
      data[i] = sig * env * attack * 0.78;
    }
    return buf;
  }

  private renderDrumSample(
    sr: number,
    kit: DrumKitId,
    voice: DrumTrackId,
    vel: 1 | 2 | 3,
    rr: number
  ): AudioBuffer {
    const p = KIT_PROFILES[kit];
    const seed =
      kit.split('').reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 7) +
      voice.charCodeAt(0) * 313 +
      vel * 53 +
      rr * 991;
    const rand = this.mulberry32(seed >>> 0);
    const rrPitch = rr === 0 ? 0.994 : 1.006;

    if (voice === 'kick') {
      return this.renderKick(sr, p, vel, rrPitch, rand);
    }
    if (voice === 'snare') {
      return this.renderSnare(sr, p, vel, rrPitch, rand);
    }
    if (voice === 'hihat_closed' || voice === 'hihat_open') {
      return this.renderHiHat(sr, p, voice === 'hihat_open', vel, rrPitch, rand);
    }
    if (voice === 'clap') {
      return this.renderClap(sr, p, rrPitch, rand);
    }
    if (voice === 'tom_low' || voice === 'tom_mid') {
      return this.renderTom(sr, p, voice === 'tom_low', vel, rrPitch, rand);
    }
    return this.renderRide(sr, p, vel, rrPitch, rand);
  }

  // ---------------------------------------------------------------------------
  // 1. KICK DRUM (Multi-layer sub body + separately filtered beater/skin impact)
  // ---------------------------------------------------------------------------
  private renderKick(
    sr: number,
    p: KitProfile,
    vel: 1 | 2 | 3,
    rrPitch: number,
    rand: () => number
  ): AudioBuffer {
    const [buf, data] = this.createBuffer(sr, p.kickDur);
    const len = data.length;
    const bodyBuf = new Float32Array(len);
    const beaterBuf = new Float32Array(len);

    const endF = p.kickEndF * rrPitch;
    const startF = p.kickStartF * (vel === 3 ? 1.06 : vel === 1 ? 0.92 : 1.0);
    let phase = 0;

    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const attack = Math.min(1, t / 0.0012);
      const freq = endF + (startF - endF) * Math.exp(-t * p.kickPitchDecay);
      phase += (2 * Math.PI * freq) / sr;
      // Add subtle 2nd harmonic warmth for acoustic wooden shell chest
      const harm2 =
        p.mode === 'tr808' ? 0 : Math.sin(phase * 2) * 0.16 * Math.exp(-t * (p.kickDecay * 2.2));
      bodyBuf[i] = (Math.sin(phase) + harm2) * Math.exp(-t * p.kickDecay) * attack;

      // Felt or plastic beater skin slap
      const slapEnv = Math.exp(-t * (p.mode === 'industrial' ? 190 : 310));
      beaterBuf[i] = (rand() * 2 - 1) * slapEnv;
    }

    // Independently shape beater transient (eliminates muddy low noise)
    applyBiquad(beaterBuf, sr, 'highpass', 750, 0.707);
    applyBiquad(beaterBuf, sr, 'peaking', p.kickClickFreq, 1.3, 6.5);
    applyBiquad(beaterBuf, sr, 'lowpass', p.kickLp, 0.707);

    const velClick = vel === 1 ? 0.35 : vel === 3 ? 1.2 : 0.85;
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const plasticTick =
        p.kickClickAmp > 0.2
          ? Math.sin(2 * Math.PI * p.kickClickFreq * t) *
            Math.exp(-t * 480) *
            p.kickClickAmp *
            velClick *
            0.35
          : 0;
      data[i] = bodyBuf[i] * 0.95 + beaterBuf[i] * p.kickBeaterAmp * velClick * 0.85 + plasticTick;
    }

    if (p.mode !== 'tr808') {
      applyBiquad(data, sr, 'highpass', 30, 0.707);
      applyBiquad(data, sr, 'lowshelf', 64, 0.707, p.kickLowBoostDb);
      if (p.kickScoopDb !== 0) {
        applyBiquad(data, sr, 'peaking', 330, 1.0, p.kickScoopDb);
      }
      applyBiquad(data, sr, 'lowpass', p.kickLp, 0.707);
    } else {
      applyBiquad(data, sr, 'lowshelf', 52, 0.707, p.kickLowBoostDb);
      applyBiquad(data, sr, 'lowpass', p.kickLp, 0.707);
    }

    for (let i = 0; i < len; i++) {
      data[i] = Math.tanh(data[i] * p.kickDrive);
    }
    applyFadeOut(data, sr, 10);
    normalizePeak(data, 0.92);
    return buf;
  }

  // ---------------------------------------------------------------------------
  // 2. SNARE DRUM (4 Independently Filtered Physical Acoustic Layers!)
  //    - Layer 1: Membrane & Wood/Metal Shell (subtle 9% pitch drop, no synth zap!)
  //    - Layer 2: Delayed Sympathetic Steel Snare Wires (head-coupled rattle!)
  //    - Layer 3: Hickory Stick Attack & Metallic Hoop Rimshot
  //    - Layer 4: Studio Early Reflections / 80s Gated Reverb Tail
  // ---------------------------------------------------------------------------
  private renderSnare(
    sr: number,
    p: KitProfile,
    vel: 1 | 2 | 3,
    rrPitch: number,
    rand: () => number
  ): AudioBuffer {
    const dur = vel === 1 ? Math.min(0.16, p.snareDur * 0.55) : p.snareDur;
    const [buf, data] = this.createBuffer(sr, dur);
    const len = data.length;

    // Classic Analog TR-808 Snare path (radically distinct!)
    if (p.mode === 'tr808') {
      const body = new Float32Array(len);
      const snap = new Float32Array(len);
      const fLow = 180 * rrPitch;
      const fHigh = 330 * rrPitch;
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        body[i] =
          (Math.sin(2 * Math.PI * fLow * t) * 0.62 * Math.exp(-t * 22) +
            Math.sin(2 * Math.PI * fHigh * t) * 0.42 * Math.exp(-t * 32)) *
          (vel === 1 ? 0.4 : 1.0);
        snap[i] = (rand() * 2 - 1) * Math.exp(-t * (vel === 1 ? 34 : 17.5));
      }
      applyBiquad(snap, sr, 'highpass', 1800, 0.8);
      applyBiquad(snap, sr, 'peaking', 4800, 1.2, 4.5);
      applyBiquad(snap, sr, 'lowpass', 11500, 0.707);

      for (let i = 0; i < len; i++) {
        data[i] = Math.tanh((body[i] * 0.75 + snap[i] * 0.92) * 1.2);
      }
      applyFadeOut(data, sr, 8);
      normalizePeak(data, vel === 1 ? 0.58 : 0.88);
      return buf;
    }

    // Industrial Cyberpunk Metallic Pipe/Anvil Snare path
    if (p.mode === 'industrial') {
      const clang = new Float32Array(len);
      const blast = new Float32Array(len);
      const base = p.snareFundF * rrPitch;
      const ratios = [1.0, 1.414, 1.93, 2.71, 3.62, 4.89];
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        let m = 0;
        for (let k = 0; k < ratios.length; k++) {
          m += Math.sin(2 * Math.PI * base * ratios[k] * t) * Math.exp(-t * (10 + k * 4.5)) * (1 / (k + 1));
        }
        clang[i] = m;
        const gateEnv = t < 0.18 ? Math.exp(-t * 4.2) : Math.exp(-(t - 0.18) * 32) * Math.exp(-0.18 * 4.2);
        blast[i] = (rand() * 2 - 1) * gateEnv;
      }
      applyBiquad(blast, sr, 'bandpass', 2600, 0.75);
      for (let i = 0; i < len; i++) {
        data[i] = Math.tanh((clang[i] * 0.95 + blast[i] * 1.15) * p.snareDrive);
      }
      applyFadeOut(data, sr, 10);
      normalizePeak(data, vel === 1 ? 0.6 : 0.9);
      return buf;
    }

    // --- ACOUSTIC MULTI-LAYER STUDIO SNARE ---
    const shellBuf = new Float32Array(len);
    const wireBuf = new Float32Array(len);
    const stickBuf = new Float32Array(len);
    const tailBuf = new Float32Array(len);

    const f0 = p.snareFundF * rrPitch;
    // Circular membrane Bessel overtone ratios (real drumhead physics!)
    const mRatios = [1.0, 1.594, 2.136, 2.296, 2.653];
    const mAmps = [0.62, 0.24, 0.14, 0.08, 0.06];
    const mDecays = [
      p.snareShellDecay,
      p.snareShellDecay * 1.65,
      p.snareShellDecay * 2.2,
      p.snareShellDecay * 2.8,
      p.snareShellDecay * 3.4,
    ];
    const phases = [0, 0.4, 1.1, 2.0, 0.7];

    // Delay of bottom snare wires (~1.7ms travel time through snare shell air column)
    const wireDelaySamples = Math.floor(sr * 0.0017);
    const wireTap1 = Math.floor(sr * 0.00038);
    const wireTap2 = Math.floor(sr * 0.00083);
    const rawNoise = new Float32Array(len);

    for (let i = 0; i < len; i++) {
      const t = i / sr;
      // Subtle realistic drumhead tension drop (9% max, super fast 4ms — ZERO synth zap!)
      const bend = 1 + 0.095 * Math.exp(-t * 240);

      let membrane = 0;
      for (let k = 0; k < mRatios.length; k++) {
        phases[k] += (2 * Math.PI * f0 * mRatios[k] * bend) / sr;
        membrane += Math.sin(phases[k]) * mAmps[k] * Math.exp(-t * mDecays[k]);
      }
      // Subtle air-cushion body thump inside shell
      const attack = Math.min(1, t / 0.0007);
      shellBuf[i] = membrane * attack;

      // Generate granular wire excitation
      const n = rand() * 2 - 1;
      rawNoise[i] = n;

      // Sympathetic bottom-head wire buzz (modulates noise at bottom head resonance!)
      const wireT = Math.max(0, t - 0.0017);
      const wireAttack = i < wireDelaySamples ? 0 : Math.min(1, wireT / 0.0022);
      const wireDecay = vel === 1 ? p.snareWireDecay * 2.1 : p.snareWireDecay;
      const buzzMod = 0.72 + 0.28 * Math.sin(2 * Math.PI * (f0 * 1.14) * wireT) * Math.exp(-wireT * 14);
      // Comb micro-reflections simulate 20 coiled steel snare wires rattling together
      const comb =
        n * 0.62 +
        (i >= wireTap1 ? rawNoise[i - wireTap1] * 0.24 : 0) -
        (i >= wireTap2 ? rawNoise[i - wireTap2] * 0.16 : 0);
      wireBuf[i] = comb * buzzMod * Math.exp(-wireT * wireDecay) * wireAttack;

      // Wood stick-on-coated-head transient + optional steel hoop rimshot (vel === 3)
      const stickEnv = Math.exp(-t * 420);
      let stickSig = (rand() * 2 - 1) * stickEnv;
      if (vel === 3) {
        // Real triple-flanged steel hoop ring (short high-mid metallic crack, NOT a sine beep!)
        const hoop =
          (Math.sin(2 * Math.PI * (f0 * 5.65) * t) * 0.34 +
            Math.sin(2 * Math.PI * (f0 * 8.42) * t) * 0.22 +
            Math.sin(2 * Math.PI * (f0 * 12.1) * t) * 0.14) *
          Math.exp(-t * 115);
        stickSig = stickSig * 1.15 + hoop * 0.65;
      }
      stickBuf[i] = stickSig * attack;

      // Layer 4: Early overhead room reflections OR 80s Gated Stadium Reverb tail
      if (p.snareGatedTail && vel >= 2) {
        const gateHold = 0.175;
        const gateEnv =
          t < 0.008
            ? t / 0.008
            : t < gateHold
              ? 0.92 * Math.exp(-(t - 0.008) * 1.8)
              : 0.92 * Math.exp(-(gateHold - 0.008) * 1.8) * Math.exp(-(t - gateHold) * 42);
        tailBuf[i] = (rand() * 2 - 1) * gateEnv;
      } else if (p.snareRoomBleed > 0 && vel >= 2) {
        const roomEnv = t < 0.005 ? 0 : Math.exp(-(t - 0.005) * 11.5) * Math.min(1, (t - 0.005) / 0.01);
        tailBuf[i] = (rand() * 2 - 1) * roomEnv;
      }
    }

    // --- INDEPENDENT CONSOLE FILTERING PER ACOUSTIC LAYER ---
    // 1) Shell mic: warm body, zero shrill hiss
    applyBiquad(shellBuf, sr, 'highpass', Math.max(95, f0 * 0.65), 0.707);
    applyBiquad(shellBuf, sr, 'peaking', f0 * 1.02, 1.6, 3.5);
    applyBiquad(shellBuf, sr, 'peaking', 480, 1.3, -5.0);
    applyBiquad(shellBuf, sr, 'lowpass', Math.min(2800, f0 * 9.5), 0.707);

    // 2) Bottom snare wire mic: crisp steel sizzle, ZERO low-end mud!
    applyBiquad(wireBuf, sr, 'highpass', p.snareWireHp, 0.85);
    applyBiquad(wireBuf, sr, 'peaking', p.snareWirePeakF, 1.2, vel === 1 ? -1.5 : 4.5);
    applyBiquad(wireBuf, sr, 'peaking', 7400, 1.3, vel === 1 ? -3.0 : 4.0);
    applyBiquad(wireBuf, sr, 'lowpass', vel === 1 ? 4900 : p.snareWireLp, 0.707);

    // 3) Stick crack: focused coated-Mylar wood snap
    applyBiquad(stickBuf, sr, 'bandpass', vel === 3 ? 3400 : 2800, 0.95);

    // 4) Overhead / gated room tail: warm natural air (filtered 350 Hz – 4.8 kHz)
    if (p.snareGatedTail || p.snareRoomBleed > 0) {
      applyBiquad(tailBuf, sr, 'highpass', 360, 0.707);
      applyBiquad(tailBuf, sr, 'peaking', 1600, 0.9, 2.5);
      applyBiquad(tailBuf, sr, 'lowpass', p.snareGatedTail ? 5400 : 4200, 0.707);
    }

    const shellGain = (vel === 1 ? 0.24 : vel === 3 ? 1.08 : 0.88) * p.snareShellMix;
    const wireGain = (vel === 1 ? 0.52 : vel === 3 ? 1.1 : 0.94) * p.snareWireMix;
    const stickGain = (vel === 1 ? 0.2 : vel === 3 ? 1.15 : 0.76) * p.snareStickMix;
    const tailGain = p.snareGatedTail ? 0.42 : p.snareRoomBleed * 0.42;

    for (let i = 0; i < len; i++) {
      const summed =
        shellBuf[i] * shellGain +
        wireBuf[i] * wireGain +
        stickBuf[i] * stickGain +
        tailBuf[i] * tailGain;
      data[i] = Math.tanh(summed * p.snareDrive);
    }

    if (p.snareVinylCut) {
      applyBiquad(data, sr, 'highpass', 150, 0.707);
      applyBiquad(data, sr, 'peaking', 1800, 1.1, 3.0);
      applyBiquad(data, sr, 'lowpass', 7600, 0.707);
    }

    applyFadeOut(data, sr, 10);
    normalizePeak(data, vel === 1 ? 0.56 : 0.88);
    return buf;
  }

  // ---------------------------------------------------------------------------
  // 3. HI-HATS (Real Bronze Alloy Harmonics + Filtered Sizzle + Wood Tip)
  // ---------------------------------------------------------------------------
  private renderHiHat(
    sr: number,
    p: KitProfile,
    isOpen: boolean,
    vel: 1 | 2 | 3,
    rrPitch: number,
    rand: () => number
  ): AudioBuffer {
    const dur = isOpen
      ? p.hatOpenDur
      : vel === 3
        ? p.hatClosedDur * 1.45
        : vel === 1
          ? p.hatClosedDur * 0.75
          : p.hatClosedDur;
    const [buf, data] = this.createBuffer(sr, dur);
    const len = data.length;

    const sizzleBuf = new Float32Array(len);
    const metalBuf = new Float32Array(len);
    const tipBuf = new Float32Array(len);

    // Random phases for bronze partials
    const bronzePhases = BRONZE_PLATE_RATIOS.slice(0, 10).map(() => rand() * Math.PI * 2);
    const hatBaseF = p.rideBaseF * 1.42 * rrPitch;

    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const attack = Math.min(1, t / 0.0014);
      const decay = isOpen
        ? p.hatOpenDecay
        : vel === 1
          ? p.hatClosedDecay * 1.45
          : vel === 3
            ? p.hatClosedDecay * 0.65
            : p.hatClosedDecay;
      const env = Math.exp(-t * decay) * attack;

      sizzleBuf[i] = (rand() * 2 - 1) * env;

      if (p.mode === 'tr808') {
        // Authentic TR-808 6-square-wave metallic cluster
        let sq = 0;
        for (let k = 0; k < TR808_METAL_FREQS.length; k++) {
          sq += Math.sin(2 * Math.PI * TR808_METAL_FREQS[k] * rrPitch * t) >= 0 ? 1 : -1;
        }
        metalBuf[i] = (sq / TR808_METAL_FREQS.length) * env;
      } else {
        // High-frequency inharmonic B20 bronze plate modes
        let bronze = 0;
        for (let k = 0; k < 10; k++) {
          const f = hatBaseF * BRONZE_PLATE_RATIOS[k];
          if (f < sr * 0.44) {
            bronze += Math.sin(2 * Math.PI * f * t + bronzePhases[k]) * Math.exp(-t * (decay * (1 + k * 0.09)));
          }
        }
        metalBuf[i] = (bronze / 6.5) * attack;
      }

      // Crisp wood-tip click on top cymbal (acoustic kits only)
      if (p.mode === 'acoustic') {
        tipBuf[i] = (rand() * 2 - 1) * Math.exp(-t * 680);
      }
    }

    // Filter sizzle & bronze separately
    applyBiquad(sizzleBuf, sr, 'highpass', p.hatHp, 0.85);
    applyBiquad(sizzleBuf, sr, 'peaking', p.hatPeak1, 1.4, 4.5);
    applyBiquad(sizzleBuf, sr, 'peaking', p.hatPeak2, 1.5, 4.0);
    applyBiquad(sizzleBuf, sr, 'lowpass', p.hatLp, 0.707);

    applyBiquad(metalBuf, sr, 'highpass', p.mode === 'tr808' ? 6800 : 4200, 0.9);
    applyBiquad(metalBuf, sr, 'lowpass', p.hatLp, 0.707);

    if (p.mode === 'acoustic') {
      applyBiquad(tipBuf, sr, 'bandpass', p.hatStickFreq * rrPitch, 2.2);
    }

    const tipGain = p.mode === 'acoustic' ? (vel === 1 ? 0.22 : vel === 3 ? 0.65 : 0.45) : 0;
    for (let i = 0; i < len; i++) {
      const sig =
        sizzleBuf[i] * (1 - p.hatMetalMix * 0.45) +
        metalBuf[i] * p.hatMetalMix +
        tipBuf[i] * tipGain;
      data[i] = p.mode === 'industrial' ? Math.tanh(sig * 2.4) : sig;
    }

    applyFadeOut(data, sr, isOpen ? 25 : 6);
    normalizePeak(data, isOpen ? 0.72 : vel === 1 ? 0.46 : 0.7);
    return buf;
  }

  // ---------------------------------------------------------------------------
  // 4. CLAP / CROSS-STICK
  // ---------------------------------------------------------------------------
  private renderClap(
    sr: number,
    p: KitProfile,
    rrPitch: number,
    rand: () => number
  ): AudioBuffer {
    if (p.clapStyle === 'cross_stick') {
      const dur = 0.11;
      const [buf, data] = this.createBuffer(sr, dur);
      const base = p.crossStickFreq * rrPitch;
      for (let i = 0; i < data.length; i++) {
        const t = i / sr;
        const stick = (rand() * 2 - 1) * Math.exp(-t * 520) * 0.55;
        const wood =
          (Math.sin(2 * Math.PI * base * t) * 0.56 +
            Math.sin(2 * Math.PI * base * 2.18 * t) * 0.3 +
            Math.sin(2 * Math.PI * base * 3.45 * t) * 0.16) *
          Math.exp(-t * 82);
        data[i] = stick + wood;
      }
      applyBiquad(data, sr, 'highpass', 240, 0.707);
      applyBiquad(data, sr, 'peaking', 1480, 1.4, 3.8);
      normalizePeak(data, 0.8);
      return buf;
    }

    const dur = p.clapStyle === 'industrial_slam' ? 0.32 : 0.26;
    const [buf, data] = this.createBuffer(sr, dur);
    const burstTimes =
      p.clapStyle === 'clap_808'
        ? [0, 0.011, 0.022, 0.033]
        : [0, 0.008, 0.017, 0.026, 0.035];
    for (let i = 0; i < data.length; i++) {
      const t = i / sr;
      let env = 0;
      for (let b = 0; b < burstTimes.length; b++) {
        const dt = t - burstTimes[b];
        if (dt >= 0) {
          const isLast = b === burstTimes.length - 1;
          env += Math.exp(-dt * (isLast ? (p.clapStyle === 'clap_808' ? 14 : 18) : 135)) * (isLast ? 0.95 : 0.78);
        }
      }
      data[i] = (rand() * 2 - 1) * env;
    }
    applyBiquad(
      data,
      sr,
      'bandpass',
      p.clapStyle === 'clap_808' ? 1150 : 1450,
      p.clapStyle === 'clap_808' ? 1.8 : 1.0
    );
    if (p.clapStyle === 'industrial_slam') {
      for (let i = 0; i < data.length; i++) {
        data[i] = Math.tanh(data[i] * 3.2);
      }
    }
    applyFadeOut(data, sr, 10);
    normalizePeak(data, 0.82);
    return buf;
  }

  // ---------------------------------------------------------------------------
  // 5. TOMS (Low Floor Tom & Mid Rack Tom — distinctly tuned per kit)
  // ---------------------------------------------------------------------------
  private renderTom(
    sr: number,
    p: KitProfile,
    isLow: boolean,
    vel: 1 | 2 | 3,
    rrPitch: number,
    rand: () => number
  ): AudioBuffer {
    const dur = (isLow ? 0.46 : 0.34) * p.tomDurScale;
    const [buf, data] = this.createBuffer(sr, dur);
    const len = data.length;
    const bodyBuf = new Float32Array(len);
    const stickBuf = new Float32Array(len);

    const startF = (isLow ? p.tomLowStart : p.tomMidStart) * rrPitch;
    const endF = (isLow ? p.tomLowEnd : p.tomMidEnd) * rrPitch;
    const decay = isLow ? p.tomLowDecay : p.tomMidDecay;

    let p1 = 0;
    let p2 = 0;
    let p3 = 0;

    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const attack = Math.min(1, t / 0.0012);
      const f = endF + (startF - endF) * Math.exp(-t * (p.mode === 'tr808' ? 22 : 34));
      p1 += (2 * Math.PI * f) / sr;
      p2 += (2 * Math.PI * f * 1.594) / sr;
      p3 += (2 * Math.PI * f * 2.136) / sr;

      if (p.mode === 'tr808') {
        bodyBuf[i] = Math.sin(p1) * Math.exp(-t * decay) * attack;
      } else {
        bodyBuf[i] =
          (Math.sin(p1) * 0.72 * Math.exp(-t * decay) +
            Math.sin(p2) * 0.24 * Math.exp(-t * (decay * 2.2)) +
            Math.sin(p3) * 0.11 * Math.exp(-t * (decay * 3.4))) *
          attack;
        stickBuf[i] = (rand() * 2 - 1) * Math.exp(-t * 320);
      }
    }

    if (p.mode !== 'tr808') {
      applyBiquad(stickBuf, sr, 'bandpass', isLow ? 2200 : 2800, 1.2);
    }

    const stickGain = p.mode === 'tr808' ? 0 : vel === 3 ? 0.55 : 0.36;
    for (let i = 0; i < len; i++) {
      const s = bodyBuf[i] + stickBuf[i] * stickGain;
      data[i] = p.mode === 'industrial' ? Math.tanh(s * 2.5) : Math.tanh(s * 1.15);
    }

    if (p.mode !== 'tr808') {
      applyBiquad(data, sr, 'highpass', isLow ? 46 : 78, 0.707);
      applyBiquad(data, sr, 'peaking', 410, 1.1, -5.0);
      applyBiquad(data, sr, 'lowpass', 6800, 0.707);
    }

    applyFadeOut(data, sr, 15);
    normalizePeak(data, 0.86);
    return buf;
  }

  // ---------------------------------------------------------------------------
  // 6. REAL B20 BRONZE RIDE CYMBAL (Zero clave/woodblock tones!)
  //    - Layer 1: Crisp wood-tip stick ping (band-limited 3.4–5.4 kHz, 4ms)
  //    - Layer 2: 16 Inharmonic B20 Bronze Plate Modes (1.7–12 kHz) with natural shimmer beating
  //    - Layer 3: Blooming High-Passed Bronze Shimmer Wash (2.8–15 kHz, 1.4–2.2s tail)
  //    - Layer 4: Authentic Metallic Ride Bell cluster on Accent (vel === 3)
  // ---------------------------------------------------------------------------
  private renderRide(
    sr: number,
    p: KitProfile,
    vel: 1 | 2 | 3,
    rrPitch: number,
    rand: () => number
  ): AudioBuffer {
    const [buf, data] = this.createBuffer(sr, p.rideDur);
    const len = data.length;

    const tipBuf = new Float32Array(len);
    const bronzeBuf = new Float32Array(len);
    const washBuf = new Float32Array(len);
    const bellBuf = new Float32Array(len);

    // Classic TR-808 Metallic Cymbal
    if (p.mode === 'tr808') {
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        let sq = 0;
        for (let k = 0; k < TR808_METAL_FREQS.length; k++) {
          sq += Math.sin(2 * Math.PI * TR808_METAL_FREQS[k] * 1.18 * rrPitch * t) >= 0 ? 1 : -1;
        }
        const env = Math.exp(-t * p.rideWashDecay) * Math.min(1, t / 0.002);
        bronzeBuf[i] = (sq / TR808_METAL_FREQS.length) * env;
        washBuf[i] = (rand() * 2 - 1) * Math.exp(-t * (p.rideWashDecay * 1.4)) * Math.min(1, t / 0.003);
      }
      applyBiquad(bronzeBuf, sr, 'highpass', 5800, 0.9);
      applyBiquad(bronzeBuf, sr, 'peaking', 8800, 1.5, 5.0);
      applyBiquad(washBuf, sr, 'highpass', 6400, 0.85);
      for (let i = 0; i < len; i++) {
        data[i] = bronzeBuf[i] * 0.72 + washBuf[i] * 0.45;
      }
      applyFadeOut(data, sr, 40);
      normalizePeak(data, 0.74);
      return buf;
    }

    // Precompute recursive damped phasors for 16 inharmonic bronze plate modes (plus split beating pairs)
    // Zero Math.sin/Math.exp inside sample loop -> ~10x faster for instant glitch-free kit switching!
    const baseF = p.rideBaseF * rrPitch;
    const nyquistSafe = sr * 0.43;
    const activeModes: Array<{
      x: number;
      y: number;
      dr: number;
      di: number;
      x2: number;
      y2: number;
      dr2: number;
      di2: number;
    }> = [];

    for (let k = 0; k < BRONZE_PLATE_RATIOS.length; k++) {
      const f = baseF * BRONZE_PLATE_RATIOS[k];
      if (f >= nyquistSafe) continue;
      const amp = 1 / (1 + k * 0.26);
      const decay = p.rideWashDecay * (0.85 + k * 0.24);
      const r = Math.exp(-decay / sr);
      const w = (2 * Math.PI * f) / sr;
      const phi = rand() * Math.PI * 2;

      // Split doublet mode (+3..12 Hz) creates authentic hand-hammered bronze beating naturally
      const beatHz = 3.2 + rand() * 9.5;
      const w2 = (2 * Math.PI * (f + beatHz)) / sr;
      const phi2 = rand() * Math.PI * 2;
      const amp2 = amp * 0.35;

      activeModes.push({
        x: amp * Math.cos(phi),
        y: amp * Math.sin(phi),
        dr: r * Math.cos(w),
        di: r * Math.sin(w),
        x2: amp2 * Math.cos(phi2),
        y2: amp2 * Math.sin(phi2),
        dr2: r * Math.cos(w2),
        di2: r * Math.sin(w2),
      });
    }

    // Metallic Ride Bell inharmonic modes (high metallic bronze pitch 2.4 kHz – 7.4 kHz!)
    const bellBase = p.rideBaseF * 1.38 * rrPitch;
    const bellRatios = [1.0, 1.531, 2.187, 2.943];
    const bellDecay = vel === 3 ? 4.8 : 11.5;
    const bellModes: Array<{ x: number; y: number; dr: number; di: number }> = [];
    for (let b = 0; b < bellRatios.length; b++) {
      const bf = bellBase * bellRatios[b];
      if (bf >= nyquistSafe) continue;
      const amp = 1 / (1 + b * 0.55);
      const r = Math.exp(-(bellDecay + b * 2.4) / sr);
      const w = (2 * Math.PI * bf) / sr;
      const phi = rand() * Math.PI * 2;
      bellModes.push({
        x: amp * Math.cos(phi),
        y: amp * Math.sin(phi),
        dr: r * Math.cos(w),
        di: r * Math.sin(w),
      });
    }

    const washDecayMul = Math.exp(-p.rideWashDecay / sr);
    const bloomDecayMul = Math.exp(-58 / sr);
    const tipDecayMul = Math.exp(-520 / sr);
    let washEnvMul = 1;
    let bloomEnvMul = 1;
    let tipEnvMul = 1;
    const plateRampSamples = Math.max(1, Math.floor(sr * 0.0025));
    const bellRampSamples = Math.max(1, Math.floor(sr * 0.0008));

    for (let i = 0; i < len; i++) {
      // 1) Crisp wood-tip stick attack ("tik") — ultra-short 3.5ms transient
      tipBuf[i] = (rand() * 2 - 1) * tipEnvMul;
      tipEnvMul *= tipDecayMul;

      // 2) Dense 16-mode B20 Bronze Plate Shimmer (recursive phasors)
      let plate = 0;
      for (let k = 0; k < activeModes.length; k++) {
        const m = activeModes[k];
        const nx = m.x * m.dr - m.y * m.di;
        const ny = m.x * m.di + m.y * m.dr;
        m.x = nx;
        m.y = ny;

        const nx2 = m.x2 * m.dr2 - m.y2 * m.di2;
        const ny2 = m.x2 * m.di2 + m.y2 * m.dr2;
        m.x2 = nx2;
        m.y2 = ny2;

        plate += ny + ny2;
      }
      const plateBloom = i < plateRampSamples ? i / plateRampSamples : 1;
      bronzeBuf[i] = (plate / 4.4) * plateBloom;

      // 3) Blooming Bronze Wash (builds smoothly over 18ms like real acoustic cymbal inertia!)
      const washBloom = 1 - bloomEnvMul;
      washBuf[i] = (rand() * 2 - 1) * washBloom * washEnvMul;
      washEnvMul *= washDecayMul;
      bloomEnvMul *= bloomDecayMul;

      // 4) Metallic Ride Bell (pronounced on Accent vel === 3, subtle bow ping on normal vel === 2)
      let bell = 0;
      for (let b = 0; b < bellModes.length; b++) {
        const bm = bellModes[b];
        const nx = bm.x * bm.dr - bm.y * bm.di;
        const ny = bm.x * bm.di + bm.y * bm.dr;
        bm.x = nx;
        bm.y = ny;
        bell += ny;
      }
      const bellBloom = i < bellRampSamples ? i / bellRampSamples : 1;
      bellBuf[i] = bell * bellBloom;
    }

    // --- INDEPENDENT BRONZE FILTERING (Guarantees authentic cymbal tone, NEVER clave!) ---
    // Wood tip ping: tight high-mid stick articulation (3.8–5.2 kHz)
    applyBiquad(tipBuf, sr, 'bandpass', Math.min(5400, p.rideBaseF * 2.15), 2.1);

    // Bronze modal shimmer: clean high-pass removes any low wooden tone
    applyBiquad(bronzeBuf, sr, 'highpass', 2200, 0.85);
    applyBiquad(bronzeBuf, sr, 'peaking', 5800, 1.4, p.rideBrightness * 0.6);
    applyBiquad(bronzeBuf, sr, 'lowpass', p.rideLp, 0.707);

    // Shimmering bronze wash: strictly high-passed above 2.7–4.4 kHz with bronze alloy formants!
    applyBiquad(washBuf, sr, 'highpass', p.rideWashHp, 0.9);
    applyBiquad(washBuf, sr, 'peaking', 4400, 1.8, 3.5);
    applyBiquad(washBuf, sr, 'peaking', 7200, 1.6, p.rideBrightness);
    applyBiquad(washBuf, sr, 'peaking', 10600, 1.5, p.rideBrightness * 0.85);
    applyBiquad(washBuf, sr, 'lowpass', p.rideLp, 0.707);

    // Metallic Ride Bell: focused metallic shimmer
    applyBiquad(bellBuf, sr, 'highpass', 2000, 0.85);
    applyBiquad(bellBuf, sr, 'lowpass', 12000, 0.707);

    const tipGain = (vel === 1 ? 0.35 : vel === 3 ? 0.95 : 0.72) * p.ridePingMix;
    const bronzeGain = (vel === 1 ? 0.42 : vel === 3 ? 0.75 : 0.62) * p.rideWashMix;
    const washGain = (vel === 1 ? 0.55 : vel === 3 ? 0.92 : 0.78) * p.rideWashMix;
    const bellGain = (vel === 3 ? 0.38 : vel === 2 ? 0.1 : 0.04) * p.rideBellMix;

    for (let i = 0; i < len; i++) {
      const summed =
        tipBuf[i] * tipGain +
        bronzeBuf[i] * bronzeGain +
        washBuf[i] * washGain +
        bellBuf[i] * bellGain;
      data[i] = p.mode === 'industrial' ? Math.tanh(summed * 2.2) : summed;
    }

    applyFadeOut(data, sr, 45);
    normalizePeak(data, vel === 1 ? 0.52 : vel === 3 ? 0.82 : 0.72);
    return buf;
  }
}

export const audioEngine = new KronoAudioEngine();
