export type BeatAccent = 'accent' | 'normal' | 'soft' | 'mute';

export type Subdivision = '1/4' | '1/8' | '1/8T' | '1/16' | '1/8D' | '5';

export type SwingDivision = '1/16' | '1/8';

export type TempoVariationMode = 'fixed' | 'ramp' | 'gap';

export type MetronomeKitId = 'woodblock' | 'mechanical' | 'rimshot' | 'cyber';

export type DrumKitId =
  | 'session_rock'
  | 'open_studio'
  | 'grunge_90s'
  | 'hard_rock_80s'
  | 'new_wave_reggae'
  | 'acoustic'
  | 'breakbeat'
  | 'tr808'
  | 'tr909'
  | 'cr78'
  | 'mrk2'
  | 'industrial';

export type RoomImpulseId =
  | 'nice_drum_room'
  | 'small_drum_room'
  | 'emt_140_bright'
  | 'emt_140_dark'
  | 'parking_garage';

export type DrumTrackId =
  | 'kick'
  | 'snare'
  | 'hihat_closed'
  | 'hihat_open'
  | 'clap'
  | 'tom_low'
  | 'tom_mid'
  | 'ride';

/** 0 = Off, 1 = Ghost (Soft), 2 = Normal, 3 = Accent */
export type StepVelocity = 0 | 1 | 2 | 3;

export interface DrumTrack {
  id: DrumTrackId;
  name: string;
  shortName: string;
  volume: number; // 0..1
  muted: boolean;
  solo: boolean;
  steps: StepVelocity[]; // length up to 32
  trackSteps: number; // 4..32 (supports polyrhythms!)
}

export interface MetronomeConfig {
  enabled: boolean;
  volume: number; // 0..1
  kit: MetronomeKitId;
  beatsPerBar: number; // 1..16
  beatUnit: 4 | 8 | 16;
  subdivision: Subdivision;
  beatAccents: BeatAccent[];
}

export interface TempoTrainerConfig {
  mode: TempoVariationMode;
  // Ramp mode
  rampStartBpm: number;
  rampTargetBpm: number;
  rampStepBpm: number;
  rampEveryBars: number;
  // Gap / Mute training mode
  gapPlayBars: number;
  gapMuteBars: number;
}

export interface PresetStyle {
  id: string;
  name: string;
  genre: string;
  bpm: number;
  beatsPerBar: number;
  beatUnit: 4 | 8 | 16;
  subdivision: Subdivision;
  stepCount: number; // e.g., 16, 20, 12, 32
  swing: number; // 0..75
  swingDivision?: SwingDivision;
  humanize?: number; // 0..100
  dynamicVariation?: number; // 0..100
  rhythmVariation?: number; // 0..100
  roomLevel?: number; // 0..100
  kit: DrumKitId;
  description: string;
  tracks: Record<DrumTrackId, { steps: StepVelocity[]; trackSteps?: number }>;
}

export interface CustomVoiceEntry {
  name: string;
  source: 'catalog' | 'local';
  path?: string;
}

export interface SavedUserPattern {
  id: string;
  name: string;
  createdAt: number;
  bpm: number;
  swing: number;
  swingDivision?: SwingDivision;
  humanize?: number;
  dynamicVariation?: number;
  rhythmVariation?: number;
  roomLevel?: number;
  roomImpulse?: RoomImpulseId;
  customVoices?: Partial<Record<DrumTrackId, CustomVoiceEntry>>;
  stepCount: number;
  kit: DrumKitId;
  beatsPerBar: number;
  beatUnit: 4 | 8 | 16;
  subdivision?: Subdivision;
  tracks: DrumTrack[];
}
