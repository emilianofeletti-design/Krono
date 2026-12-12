import {
  DrumKitId,
  DrumTrack,
  DrumTrackId,
  PresetStyle,
  RoomImpulseId,
  StepVelocity,
} from '../types/audio';

export const DRUM_KIT_OPTIONS: Array<{ id: DrumKitId; label: string; tag: string }> = [
  { id: 'session_rock', label: 'LA Session Rock', tag: 'Maple 80s · Studio' },
  { id: 'open_studio', label: 'Open Source Studio', tag: 'Close-Mic · Acustico' },
  { id: 'grunge_90s', label: 'Seattle 90s Raw', tag: 'Deep 14x8 · Heavy Room' },
  { id: 'hard_rock_80s', label: 'Sunset Strip 80s', tag: 'Gated Snare · Arena' },
  { id: 'new_wave_reggae', label: 'Reggae-Rock Tight', tag: 'Piccolo 13" · Dry' },
  { id: 'acoustic', label: 'Jazz Vintage Dry', tag: 'Warm · Dark Ride' },
  { id: 'breakbeat', label: 'Breakbeat Vinyl', tag: '70s Funk · Tape Crunch' },
  { id: 'tr909', label: 'Analog 909', tag: 'House · Punch Classic' },
  { id: 'tr808', label: 'Analog 808', tag: 'Sub Sine · Classic' },
  { id: 'cr78', label: 'CR-78 Vintage', tag: '1978 Analog Warm' },
  { id: 'mrk2', label: 'MRK-2 Retro', tag: 'Vintage Rhythm Box' },
  { id: 'industrial', label: 'Cyber Industrial', tag: 'Metallic · Overdrive' },
];

export const KIT_LABELS: Record<DrumKitId, string> = Object.fromEntries(
  DRUM_KIT_OPTIONS.map((k) => [k.id, k.label])
) as Record<DrumKitId, string>;

export function getDefaultImpulseForKit(kit: DrumKitId): RoomImpulseId {
  switch (kit) {
    case 'grunge_90s':
      return 'parking_garage';
    case 'hard_rock_80s':
      return 'emt_140_bright';
    case 'new_wave_reggae':
    case 'acoustic':
    case 'breakbeat':
      return 'small_drum_room';
    case 'cr78':
    case 'mrk2':
      return 'emt_140_dark';
    default:
      return 'nice_drum_room';
  }
}

export const TRACK_METADATA: Array<{ id: DrumTrackId; name: string; shortName: string }> = [
  { id: 'kick', name: 'Cassa (Kick)', shortName: 'BD' },
  { id: 'snare', name: 'Rullante (Snare)', shortName: 'SD' },
  { id: 'hihat_closed', name: 'Charleston Chiuso', shortName: 'CH' },
  { id: 'hihat_open', name: 'Charleston Aperto', shortName: 'OH' },
  { id: 'clap', name: 'Cross-Stick / Clap', shortName: 'CS' },
  { id: 'tom_low', name: 'Tom Basso (Floor)', shortName: 'LT' },
  { id: 'tom_mid', name: 'Tom Medio (Rack)', shortName: 'MT' },
  { id: 'ride', name: 'Ride / Bell', shortName: 'RD' },
];

function pad32(pattern: number[]): StepVelocity[] {
  const out: StepVelocity[] = new Array(64).fill(0);
  for (let i = 0; i < 64; i++) {
    out[i] = (pattern[i % pattern.length] ?? 0) as StepVelocity;
  }
  return out;
}

export const PRESET_STYLES: PresetStyle[] = [
  {
    id: 'la-halftime-shuffle',
    name: 'Half-Time LA Shuffle',
    genre: 'Pop-Rock · Shuffle 12/8',
    bpm: 168,
    beatsPerBar: 4,
    beatUnit: 4,
    subdivision: '1/8T',
    stepCount: 24,
    swing: 0,
    humanize: 45,
    roomLevel: 42,
    kit: 'session_rock',
    description:
      'Half-time shuffle californiano in terzine: cassa sincopata, ghost notes continue su rullante e backbeat sul 3.',
    tracks: {
      kick: {
        steps: pad32([
          3, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 2,
          3, 0, 0, 0, 0, 2, 0, 0, 2, 0, 0, 2,
        ]),
        trackSteps: 24,
      },
      snare: {
        steps: pad32([
          0, 1, 0, 0, 1, 0, 3, 1, 0, 0, 1, 0,
          0, 1, 0, 0, 1, 0, 3, 1, 0, 1, 0, 1,
        ]),
        trackSteps: 24,
      },
      hihat_closed: {
        steps: pad32([
          3, 0, 2, 3, 0, 2, 3, 0, 2, 3, 0, 2,
          3, 0, 2, 3, 0, 2, 3, 0, 2, 3, 0, 0,
        ]),
        trackSteps: 24,
      },
      hihat_open: {
        steps: pad32([
          0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
          0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2,
        ]),
        trackSteps: 24,
      },
      clap: { steps: pad32([0]), trackSteps: 24 },
      tom_low: { steps: pad32([0]), trackSteps: 24 },
      tom_mid: { steps: pad32([0]), trackSteps: 24 },
      ride: { steps: pad32([0]), trackSteps: 24 },
    },
  },
  {
    id: 'savana-pop-groove',
    name: 'Savana Studio Groove',
    genre: 'Pop-Rock · Afro-Pop',
    bpm: 93,
    beatsPerBar: 4,
    beatUnit: 4,
    subdivision: '1/16',
    stepCount: 16,
    swing: 4,
    humanize: 35,
    roomLevel: 44,
    kit: 'session_rock',
    description:
      'Groove pop-rock da studio anni 80 con charleston serrato, rullante solido su 2 e 4 e incastro percussivo sui tom.',
    tracks: {
      kick: { steps: pad32([3, 0, 0, 2, 0, 0, 0, 0, 3, 0, 2, 0, 0, 0, 0, 0]) },
      snare: { steps: pad32([0, 0, 0, 0, 3, 0, 0, 1, 0, 0, 0, 0, 3, 0, 0, 1]) },
      hihat_closed: { steps: pad32([2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 0, 1]) },
      hihat_open: { steps: pad32([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0]) },
      clap: { steps: pad32([0, 0, 2, 0, 0, 0, 2, 0, 0, 0, 2, 0, 0, 0, 0, 0]) },
      tom_low: { steps: pad32([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 2, 0]) },
      tom_mid: { steps: pad32([0, 0, 0, 2, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0]) },
      ride: { steps: pad32([0]) },
    },
  },
  {
    id: 'arena-rock-shuffle',
    name: 'Arena Rock Shuffle',
    genre: 'Classic Pop-Rock · 12/8',
    bpm: 96,
    beatsPerBar: 4,
    beatUnit: 4,
    subdivision: '1/8T',
    stepCount: 12,
    swing: 0,
    humanize: 30,
    roomLevel: 48,
    kit: 'hard_rock_80s',
    description:
      'Rock shuffle energico in terzine con accenti Ride, backbeat deciso su 2 e 4 e cassa doppia in spinta.',
    tracks: {
      kick: { steps: pad32([3, 0, 2, 0, 0, 0, 3, 0, 2, 0, 0, 2]), trackSteps: 12 },
      snare: { steps: pad32([0, 0, 0, 3, 0, 0, 0, 0, 0, 3, 0, 1]), trackSteps: 12 },
      hihat_closed: { steps: pad32([2, 0, 2, 2, 0, 2, 2, 0, 2, 2, 0, 0]), trackSteps: 12 },
      hihat_open: { steps: pad32([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2]), trackSteps: 12 },
      clap: { steps: pad32([0]), trackSteps: 12 },
      tom_low: { steps: pad32([0]), trackSteps: 12 },
      tom_mid: { steps: pad32([0]), trackSteps: 12 },
      ride: { steps: pad32([3, 0, 2, 2, 0, 2, 3, 0, 2, 2, 0, 2]), trackSteps: 12 },
    },
  },
  {
    id: 'seattle-grunge-drive',
    name: 'Seattle Grunge Drive',
    genre: '90s Grunge · Hard Rock',
    bpm: 117,
    beatsPerBar: 4,
    beatUnit: 4,
    subdivision: '1/16',
    stepCount: 32,
    swing: 0,
    humanize: 28,
    roomLevel: 58,
    kit: 'grunge_90s',
    description:
      'Batteria pesante anni 90 su 2 battute con cassa potente, rullante profondo in stanza ampia e fill rock sui tom.',
    tracks: {
      kick: {
        steps: pad32([
          3, 0, 2, 0, 0, 0, 2, 0, 3, 0, 2, 0, 0, 0, 2, 0,
          3, 0, 2, 0, 0, 0, 2, 0, 3, 0, 2, 0, 0, 0, 0, 0,
        ]),
        trackSteps: 32,
      },
      snare: {
        steps: pad32([
          0, 0, 0, 0, 3, 0, 0, 1, 0, 0, 0, 0, 3, 0, 0, 1,
          0, 0, 0, 0, 3, 0, 0, 1, 0, 0, 0, 0, 3, 0, 0, 0,
        ]),
        trackSteps: 32,
      },
      hihat_closed: { steps: pad32([0]), trackSteps: 32 },
      hihat_open: {
        steps: pad32([
          3, 0, 2, 0, 2, 0, 2, 0, 3, 0, 2, 0, 2, 0, 2, 0,
          3, 0, 2, 0, 2, 0, 2, 0, 3, 0, 2, 0, 0, 0, 0, 0,
        ]),
        trackSteps: 32,
      },
      clap: { steps: pad32([0]), trackSteps: 32 },
      tom_low: {
        steps: pad32([
          0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
          0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 3,
        ]),
        trackSteps: 32,
      },
      tom_mid: {
        steps: pad32([
          0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
          0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0,
        ]),
        trackSteps: 32,
      },
      ride: {
        steps: pad32([
          3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
          0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
        ]),
        trackSteps: 32,
      },
    },
  },
  {
    id: 'sunset-strip-rock',
    name: 'Sunset Strip Anthem',
    genre: '80s Hard Rock · Arena',
    bpm: 125,
    beatsPerBar: 4,
    beatUnit: 4,
    subdivision: '1/16',
    stepCount: 32,
    swing: 4,
    humanize: 24,
    roomLevel: 52,
    kit: 'hard_rock_80s',
    description:
      'Hard rock classico anni 80 su 2 battute con cassa sincopata, backbeat tagliente e fill rock sui tom.',
    tracks: {
      kick: {
        steps: pad32([
          3, 0, 0, 0, 0, 0, 2, 0, 3, 0, 2, 0, 0, 0, 2, 0,
          3, 0, 0, 0, 0, 0, 2, 0, 3, 0, 0, 0, 0, 0, 0, 2,
        ]),
        trackSteps: 32,
      },
      snare: {
        steps: pad32([
          0, 0, 0, 0, 3, 0, 0, 0, 0, 0, 0, 0, 3, 0, 0, 1,
          0, 0, 0, 0, 3, 0, 0, 0, 0, 0, 0, 0, 3, 2, 0, 0,
        ]),
        trackSteps: 32,
      },
      hihat_closed: {
        steps: pad32([
          2, 0, 2, 0, 2, 0, 2, 0, 2, 0, 2, 0, 2, 0, 0, 0,
          2, 0, 2, 0, 2, 0, 2, 0, 2, 0, 2, 0, 0, 0, 0, 0,
        ]),
        trackSteps: 32,
      },
      hihat_open: {
        steps: pad32([
          0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0,
          0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
        ]),
        trackSteps: 32,
      },
      clap: { steps: pad32([0]), trackSteps: 32 },
      tom_low: {
        steps: pad32([
          0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
          0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3, 3,
        ]),
        trackSteps: 32,
      },
      tom_mid: {
        steps: pad32([
          0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
          0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0,
        ]),
        trackSteps: 32,
      },
      ride: {
        steps: pad32([
          3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
          3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
        ]),
        trackSteps: 32,
      },
    },
  },
  {
    id: 'new-wave-syncopation',
    name: 'New Wave Syncopation',
    genre: 'Reggae-Rock · Post-Punk',
    bpm: 134,
    beatsPerBar: 4,
    beatUnit: 4,
    subdivision: '1/16',
    stepCount: 16,
    swing: 0,
    humanize: 32,
    roomLevel: 28,
    kit: 'new_wave_reggae',
    description:
      'Ritmo brillante e nervoso con rullante piccolo acuto, accenti incrociati di hi-hat e cassa reggae-rock.',
    tracks: {
      kick: { steps: pad32([3, 0, 0, 0, 0, 0, 2, 0, 0, 0, 3, 0, 0, 0, 0, 0]) },
      snare: { steps: pad32([0, 0, 0, 1, 3, 0, 0, 1, 0, 0, 0, 0, 3, 0, 1, 0]) },
      hihat_closed: { steps: pad32([2, 0, 3, 1, 2, 0, 2, 0, 2, 0, 3, 1, 2, 0, 0, 1]) },
      hihat_open: { steps: pad32([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0]) },
      clap: { steps: pad32([0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0]) },
      tom_low: { steps: pad32([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]) },
      tom_mid: { steps: pad32([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0]) },
      ride: { steps: pad32([0]) },
    },
  },
  {
    id: 'west-coast-32',
    name: 'West Coast Session 32',
    genre: 'West Coast Pop-Rock',
    bpm: 104,
    beatsPerBar: 4,
    beatUnit: 4,
    subdivision: '1/16',
    stepCount: 32,
    swing: 6,
    humanize: 34,
    roomLevel: 40,
    kit: 'session_rock',
    description:
      'Fraseggio completo su 2 battute con ghost notes lineari, apertura hi-hat e fill finale sui tom.',
    tracks: {
      kick: {
        steps: pad32([
          3, 0, 0, 0, 0, 0, 2, 0, 3, 0, 2, 0, 0, 0, 0, 2,
          3, 0, 0, 0, 0, 0, 2, 0, 3, 0, 0, 0, 0, 0, 2, 0,
        ]),
        trackSteps: 32,
      },
      snare: {
        steps: pad32([
          0, 0, 0, 1, 3, 0, 0, 1, 0, 1, 0, 0, 3, 0, 0, 1,
          0, 0, 0, 1, 3, 0, 0, 1, 0, 1, 0, 0, 3, 2, 0, 0,
        ]),
        trackSteps: 32,
      },
      hihat_closed: {
        steps: pad32([
          2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 0, 1,
          2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 0, 0, 0, 0,
        ]),
        trackSteps: 32,
      },
      hihat_open: {
        steps: pad32([
          0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0,
          0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
        ]),
        trackSteps: 32,
      },
      clap: { steps: pad32([0]), trackSteps: 32 },
      tom_low: {
        steps: pad32([
          0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
          0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 3,
        ]),
        trackSteps: 32,
      },
      tom_mid: {
        steps: pad32([
          0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
          0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0,
        ]),
        trackSteps: 32,
      },
      ride: { steps: pad32([0]), trackSteps: 32 },
    },
  },
  {
    id: 'funk-pocket',
    name: 'Funk Ghost Pocket',
    genre: 'Funk / Linear Groove',
    bpm: 98,
    beatsPerBar: 4,
    beatUnit: 4,
    subdivision: '1/16',
    stepCount: 16,
    swing: 20,
    humanize: 28,
    roomLevel: 28,
    kit: 'breakbeat',
    description:
      'Groove funk lineare con ghost notes delicate, swing 20% e pasta vintage da vinile anni 70.',
    tracks: {
      kick: { steps: pad32([3, 0, 0, 0, 0, 0, 0, 2, 0, 0, 3, 0, 0, 0, 0, 0]) },
      snare: { steps: pad32([0, 0, 0, 0, 3, 0, 0, 1, 0, 1, 0, 0, 3, 0, 0, 1]) },
      hihat_closed: { steps: pad32([2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 0, 1]) },
      hihat_open: { steps: pad32([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0]) },
      clap: { steps: pad32([0]) },
      tom_low: { steps: pad32([0]) },
      tom_mid: { steps: pad32([0]) },
      ride: { steps: pad32([0]) },
    },
  },
  {
    id: 'polyrhythm-5-4',
    name: 'Poliritmia 5/4',
    genre: 'Odd Meter / Jazz-Prog',
    bpm: 126,
    beatsPerBar: 5,
    beatUnit: 4,
    subdivision: '1/16',
    stepCount: 20,
    swing: 0,
    humanize: 22,
    roomLevel: 36,
    kit: 'acoustic',
    description:
      'Metro dispari 5/4 (3+2) su griglia a 20 sedicesimi con accenti incrociati.',
    tracks: {
      kick: { steps: pad32([3, 0, 0, 2, 0, 0, 2, 0, 0, 0, 0, 0, 3, 0, 0, 0, 2, 0, 0, 0]), trackSteps: 20 },
      snare: { steps: pad32([0, 0, 0, 0, 0, 0, 3, 0, 0, 1, 0, 0, 0, 0, 3, 0, 0, 1, 0, 1]), trackSteps: 20 },
      hihat_closed: { steps: pad32([2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1]), trackSteps: 20 },
      hihat_open: { steps: pad32([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0]), trackSteps: 20 },
      clap: { steps: pad32([0, 0, 0, 0, 2, 0, 0, 0, 2, 0, 0, 0, 2, 0, 0, 0]), trackSteps: 16 },
      tom_low: { steps: pad32([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0]), trackSteps: 20 },
      tom_mid: { steps: pad32([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 2]), trackSteps: 20 },
      ride: { steps: pad32([3, 0, 0, 0, 2, 0, 0, 0, 2, 0, 0, 0, 3, 0, 0, 0, 2, 0, 0, 0]), trackSteps: 20 },
    },
  },
  {
    id: 'afro-cuban-clave',
    name: 'Afro-Cuban Clave 3-2',
    genre: 'Latin / Percussione',
    bpm: 108,
    beatsPerBar: 4,
    beatUnit: 4,
    subdivision: '1/16',
    stepCount: 16,
    swing: 0,
    humanize: 26,
    roomLevel: 38,
    kit: 'acoustic',
    description:
      'Struttura classica Clave 3-2 su cross-stick con tumbao su tom e piatto ride scuro.',
    tracks: {
      kick: { steps: pad32([0, 0, 0, 2, 0, 0, 2, 0, 0, 0, 0, 2, 0, 0, 2, 0]) },
      snare: { steps: pad32([0]) },
      hihat_closed: { steps: pad32([2, 0, 2, 1, 2, 0, 2, 2, 0, 2, 2, 0, 2, 0, 2, 1]) },
      hihat_open: { steps: pad32([0]) },
      clap: { steps: pad32([3, 0, 0, 3, 0, 0, 3, 0, 0, 0, 3, 0, 3, 0, 0, 0]) },
      tom_low: { steps: pad32([0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 3, 0]) },
      tom_mid: { steps: pad32([0, 0, 2, 0, 2, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0]) },
      ride: { steps: pad32([3, 0, 2, 0, 3, 0, 2, 0, 3, 0, 2, 0, 3, 0, 2, 0]) },
    },
  },
  {
    id: 'neon-808-bounce',
    name: 'Neon 808 Pulse',
    genre: 'Electro-Boogie · 808',
    bpm: 112,
    beatsPerBar: 4,
    beatUnit: 4,
    subdivision: '1/16',
    stepCount: 16,
    swing: 10,
    humanize: 4,
    roomLevel: 16,
    kit: 'tr808',
    description:
      'Sub cassa analogica profonda, clap 808 classico, cowbell su accenti e hi-hat sincopati.',
    tracks: {
      kick: { steps: pad32([3, 0, 0, 2, 0, 0, 2, 0, 0, 0, 3, 0, 0, 2, 0, 0]) },
      snare: { steps: pad32([0, 0, 0, 0, 3, 0, 0, 0, 0, 0, 0, 0, 3, 0, 0, 1]) },
      hihat_closed: { steps: pad32([2, 1, 2, 1, 2, 0, 2, 1, 2, 1, 2, 1, 2, 0, 0, 1]) },
      hihat_open: { steps: pad32([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0]) },
      clap: { steps: pad32([0, 0, 0, 0, 3, 0, 0, 0, 0, 0, 0, 0, 3, 0, 0, 0]) },
      tom_low: { steps: pad32([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0]) },
      tom_mid: { steps: pad32([0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 2]) },
      ride: { steps: pad32([3, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0]) },
    },
  },
  {
    id: 'cyberpunk-electro',
    name: 'Cyberpunk Electro',
    genre: 'Electro / Industrial',
    bpm: 118,
    beatsPerBar: 4,
    beatUnit: 4,
    subdivision: '1/16',
    stepCount: 16,
    swing: 8,
    humanize: 0,
    roomLevel: 20,
    kit: 'industrial',
    description:
      'Groove electro-industriale netto con cassa sincopata e ride metallico.',
    tracks: {
      kick: { steps: pad32([3, 0, 0, 2, 0, 0, 2, 0, 3, 0, 2, 0, 0, 0, 2, 0]) },
      snare: { steps: pad32([0, 0, 0, 0, 3, 0, 0, 1, 0, 0, 0, 0, 3, 0, 1, 0]) },
      hihat_closed: { steps: pad32([2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 0, 1]) },
      hihat_open: { steps: pad32([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0]) },
      clap: { steps: pad32([0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 1]) },
      tom_low: { steps: pad32([0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0]) },
      tom_mid: { steps: pad32([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 2]) },
      ride: { steps: pad32([2, 0, 0, 0, 0, 0, 2, 0, 0, 0, 2, 0, 0, 0, 0, 0]) },
    },
  },
  {
    id: 'open-studio-pocket',
    name: 'Open Studio Pocket',
    genre: 'Modern Pop-Soul · Close Mic',
    bpm: 96,
    beatsPerBar: 4,
    beatUnit: 4,
    subdivision: '1/16',
    stepCount: 16,
    swing: 12,
    humanize: 30,
    roomLevel: 34,
    kit: 'open_studio',
    description:
      'Batteria acustica microfonata da vicino con cassa asciutta, ghost notes precise e sidestick dinamico.',
    tracks: {
      kick: { steps: pad32([3, 0, 0, 2, 0, 0, 0, 0, 2, 0, 3, 0, 0, 0, 0, 2]) },
      snare: { steps: pad32([0, 0, 0, 0, 3, 0, 0, 1, 0, 1, 0, 0, 3, 0, 1, 0]) },
      hihat_closed: { steps: pad32([2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 0, 1]) },
      hihat_open: { steps: pad32([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0]) },
      clap: { steps: pad32([0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0]) },
      tom_low: { steps: pad32([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0]) },
      tom_mid: { steps: pad32([0]) },
      ride: { steps: pad32([0]) },
    },
  },
  {
    id: 'house-909-drive',
    name: 'House 909 Drive',
    genre: 'Classic House · 4-on-the-Floor',
    bpm: 124,
    beatsPerBar: 4,
    beatUnit: 4,
    subdivision: '1/16',
    stepCount: 16,
    swing: 14,
    humanize: 6,
    roomLevel: 24,
    kit: 'tr909',
    description:
      'Cassa dritta 909 ad alto impatto con hi-hat aperto sul levare, clap su 2 e 4 e ride brillante.',
    tracks: {
      kick: { steps: pad32([3, 0, 0, 0, 3, 0, 0, 0, 3, 0, 0, 0, 3, 0, 0, 0]) },
      snare: { steps: pad32([0, 0, 0, 0, 2, 0, 0, 1, 0, 0, 0, 0, 2, 0, 0, 1]) },
      hihat_closed: { steps: pad32([2, 1, 0, 1, 2, 1, 0, 1, 2, 1, 0, 1, 2, 1, 0, 1]) },
      hihat_open: { steps: pad32([0, 0, 3, 0, 0, 0, 3, 0, 0, 0, 3, 0, 0, 0, 3, 0]) },
      clap: { steps: pad32([0, 0, 0, 0, 3, 0, 0, 0, 0, 0, 0, 0, 3, 0, 0, 0]) },
      tom_low: { steps: pad32([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2]) },
      tom_mid: { steps: pad32([0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0]) },
      ride: { steps: pad32([2, 0, 2, 0, 2, 0, 2, 0, 2, 0, 2, 0, 2, 0, 2, 0]) },
    },
  },
  {
    id: 'retro-78-electro',
    name: 'Retro 78 Electro',
    genre: 'Synth-Pop · Analog 1978',
    bpm: 114,
    beatsPerBar: 4,
    beatUnit: 4,
    subdivision: '1/16',
    stepCount: 16,
    swing: 0,
    humanize: 4,
    roomLevel: 32,
    kit: 'cr78',
    description:
      'Pattern caldo anni 70/80 con conga e bongo analogici, charleston metallico e rimshot puntuale.',
    tracks: {
      kick: { steps: pad32([3, 0, 0, 0, 0, 0, 2, 0, 3, 0, 2, 0, 0, 0, 0, 0]) },
      snare: { steps: pad32([0, 0, 0, 0, 3, 0, 0, 0, 0, 0, 0, 0, 3, 0, 0, 0]) },
      hihat_closed: { steps: pad32([2, 0, 2, 0, 2, 0, 2, 0, 2, 0, 2, 0, 2, 0, 2, 0]) },
      hihat_open: { steps: pad32([0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 2]) },
      clap: { steps: pad32([0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 2, 0]) },
      tom_low: { steps: pad32([0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 2, 0, 2, 0, 0]) },
      tom_mid: { steps: pad32([0, 2, 0, 0, 0, 2, 0, 0, 0, 2, 0, 0, 0, 0, 2, 0]) },
      ride: { steps: pad32([0]) },
    },
  },
  {
    id: 'vintage-box-groove',
    name: 'Vintage Box Groove',
    genre: 'Lo-Fi · Rhythm Box',
    bpm: 88,
    beatsPerBar: 4,
    beatUnit: 4,
    subdivision: '1/16',
    stepCount: 16,
    swing: 16,
    humanize: 8,
    roomLevel: 30,
    kit: 'mrk2',
    description:
      'Ritmo lo-fi con clave e bongo analogici, cassa morbida e piatto corto dal sapore vintage.',
    tracks: {
      kick: { steps: pad32([3, 0, 0, 0, 0, 0, 2, 0, 0, 0, 3, 0, 0, 0, 0, 0]) },
      snare: { steps: pad32([0, 0, 0, 0, 3, 0, 0, 0, 0, 0, 0, 0, 3, 0, 0, 1]) },
      hihat_closed: { steps: pad32([2, 0, 2, 0, 2, 0, 2, 0, 2, 0, 2, 0, 2, 0, 0, 0]) },
      hihat_open: { steps: pad32([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0]) },
      clap: { steps: pad32([2, 0, 0, 2, 0, 0, 2, 0, 0, 0, 2, 0, 2, 0, 0, 0]) },
      tom_low: { steps: pad32([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0]) },
      tom_mid: { steps: pad32([0, 0, 0, 0, 0, 2, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0]) },
      ride: { steps: pad32([2, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0]) },
    },
  },
];

export function buildTracksFromPreset(preset: PresetStyle): DrumTrack[] {
  return TRACK_METADATA.map((meta) => {
    const src = preset.tracks[meta.id];
    return {
      id: meta.id,
      name: meta.name,
      shortName: meta.shortName,
      volume: meta.id === 'kick' ? 0.96 : meta.id === 'hihat_closed' ? 0.68 : 0.85,
      muted: false,
      solo: false,
      steps: [...src.steps],
      trackSteps: src.trackSteps ?? preset.stepCount,
    };
  });
}

export function createEmptyTracks(stepCount = 16): DrumTrack[] {
  return TRACK_METADATA.map((meta) => ({
    id: meta.id,
    name: meta.name,
    shortName: meta.shortName,
    volume: meta.id === 'kick' ? 0.96 : 0.82,
    muted: false,
    solo: false,
    steps: new Array(64).fill(0) as StepVelocity[],
    trackSteps: stepCount,
  }));
}
