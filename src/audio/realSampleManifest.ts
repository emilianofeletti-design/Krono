import { DrumKitId, DrumTrackId, RoomImpulseId } from '../types/audio';

export const REAL_SAMPLE_CDN_BASE = 'https://oramics.github.io/sampled/';
export const REAL_SAMPLE_FALLBACK_BASE =
  'https://raw.githubusercontent.com/oramics/sampled/master/';

export const OSDK_CDN_BASE =
  'https://cdn.jsdelivr.net/gh/crabacus/the-open-source-drumkit@master/';
export const OSDK_FALLBACK_BASE =
  'https://raw.githubusercontent.com/crabacus/the-open-source-drumkit/master/';

export const REAL_STUDIO_ROOM_IR_PATH =
  'IR/Voxengo/samples/nice_drum_room.wav';

export const ROOM_IMPULSE_CATALOG: Array<{
  id: RoomImpulseId;
  label: string;
  desc: string;
  path: string;
}> = [
  {
    id: 'nice_drum_room',
    label: 'Studio Drum Room',
    desc: 'Sala batteria equilibrata (Voxengo)',
    path: 'IR/Voxengo/samples/nice_drum_room.wav',
  },
  {
    id: 'small_drum_room',
    label: 'Small Tight Booth',
    desc: 'Ripresa asciutta e compatta',
    path: 'IR/Voxengo/samples/small_drum_room.wav',
  },
  {
    id: 'emt_140_bright',
    label: 'EMT-140 Bright Plate',
    desc: 'Piastra analogica brillante anni 80',
    path: 'IR/EMT140-Plate/samples/emt_140_bright_2.wav',
  },
  {
    id: 'emt_140_dark',
    label: 'EMT-140 Warm Plate',
    desc: 'Piastra calda vintage per rullanti',
    path: 'IR/EMT140-Plate/samples/emt_140_dark_2.wav',
  },
  {
    id: 'parking_garage',
    label: 'Concrete Arena',
    desc: 'Ambiente cemento largo (Grunge/Arena)',
    path: 'IR/Voxengo/samples/parking_garage.wav',
  },
];

export type RealSampleFlavor =
  | 'clean'
  | 'open_studio'
  | 'grunge_tape'
  | 'arena_80s'
  | 'reggae_tight'
  | 'jazz_warm'
  | 'vinyl_70s'
  | 'tr808_pure'
  | 'tr909_punch'
  | 'cr78_warm'
  | 'mrk2_retro'
  | 'industrial';

export interface VoiceSampleSpec {
  /** Paths for [ghost(v1), normal(v2), accent(v3)] */
  paths: [string, string, string];
  /** Optional playback rate multiplier for authentic kit tuning */
  rate?: number;
  /** Gain trim so all 12 kits sit at balanced musical levels */
  gain?: number;
}

export interface RealKitManifest {
  flavor: RealSampleFlavor;
  voices: Record<DrumTrackId, VoiceSampleSpec>;
}

const AVL = 'DRUMS/avl-drumkits-1.1/';
const PEARL = 'DRUMS/pearl-master-studio/samples/';
const LM2 = 'DM/LM-2/samples/';
const TR808 = 'DM/TR-808/samples/';
const TR909 = 'DM/TR-909/SP/samples/';
const TR505 = 'DM/TR-505/samples/';
const CR78 = 'DM/CR-78/samples/';
const MRK2 = 'DM/MRK-2/samples/';
const OSDK = 'osdk:';

export function resolveSampleUrls(samplePath: string): string[] {
  if (samplePath.startsWith(OSDK)) {
    const rel = samplePath.slice(OSDK.length);
    return [`${OSDK_CDN_BASE}${rel}`, `${OSDK_FALLBACK_BASE}${rel}`];
  }
  return [`${REAL_SAMPLE_CDN_BASE}${samplePath}`, `${REAL_SAMPLE_FALLBACK_BASE}${samplePath}`];
}

/**
 * 12 verified open-source studio & hardware drum kits served from CORS-enabled CDNs.
 */
export const REAL_KIT_MANIFESTS: Record<DrumKitId, RealKitManifest> = {
  // 1. LA Session Rock: Real Pearl 22" Maple + Pearl Studio Snare + Sabian AAX 20" Ride & Bell
  session_rock: {
    flavor: 'clean',
    voices: {
      kick: {
        paths: [
          `${AVL}36-Pearl22Kick-1.wav`,
          `${AVL}36-Pearl22Kick-3.wav`,
          `${AVL}36-Pearl22Kick-5.wav`,
        ],
        gain: 1.05,
      },
      snare: {
        paths: [
          `${AVL}38-PearlSnare-1.wav`,
          `${AVL}38-PearlSnare-4.wav`,
          `${AVL}40-PearlSnareEdge-5.wav`,
        ],
        gain: 1.08,
      },
      hihat_closed: {
        paths: [
          `${AVL}42-SabianRockHatClosed-1.wav`,
          `${AVL}42-SabianRockHatClosed-3.wav`,
          `${AVL}42-SabianRockHatClosed-5.wav`,
        ],
        gain: 0.92,
      },
      hihat_open: {
        paths: [
          `${AVL}46-SabianRockHatSemiOpen-2.wav`,
          `${AVL}46-SabianRockHatSemiOpen-4.wav`,
          `${AVL}46-SabianRockHatSemiOpen-5.wav`,
        ],
        gain: 0.92,
      },
      clap: {
        paths: [
          `${AVL}37-SideStick-2.wav`,
          `${AVL}37-SideStick-4.wav`,
          `${AVL}37-SideStick-5.wav`,
        ],
        gain: 0.95,
      },
      tom_low: {
        paths: [
          `${AVL}41-Pearl16FloorTom-2.wav`,
          `${AVL}41-Pearl16FloorTom-4.wav`,
          `${AVL}41-Pearl16FloorTom-5.wav`,
        ],
        gain: 1.0,
      },
      tom_mid: {
        paths: [
          `${AVL}45-Pearl12Tom-2.wav`,
          `${AVL}45-Pearl12Tom-4.wav`,
          `${AVL}45-Pearl12Tom-5.wav`,
        ],
        gain: 1.0,
      },
      ride: {
        paths: [
          `${AVL}51-SabianAAX20Ride-2.wav`,
          `${AVL}51-SabianAAX20Ride-4.wav`,
          `${AVL}53-SabianAAX20RideBell-5.wav`,
        ],
        gain: 0.96,
      },
    },
  },

  // 2. Open Source Studio: Real Music Media close-miked acoustic kit (crabacus/the-open-source-drumkit)
  open_studio: {
    flavor: 'open_studio',
    voices: {
      kick: {
        paths: [
          `${OSDK}kick/kick1.wav`,
          `${OSDK}kick/kick5.wav`,
          `${OSDK}kick/kick10.wav`,
        ],
        gain: 1.08,
      },
      snare: {
        paths: [
          `${OSDK}snare/snare-top1.wav`,
          `${OSDK}snare/snare-top5.wav`,
          `${OSDK}rimshot/rimshot1.wav`,
        ],
        gain: 1.08,
      },
      hihat_closed: {
        paths: [
          `${OSDK}hihat/closed-hihat/chh1.wav`,
          `${OSDK}hihat/closed-hihat/chh5.wav`,
          `${OSDK}hihat/closed-hihat/chh10.wav`,
        ],
        gain: 0.92,
      },
      hihat_open: {
        paths: [
          `${OSDK}hihat/half-open-hihat/hohh1.wav`,
          `${OSDK}hihat/half-open-hihat/hohh5.wav`,
          `${OSDK}hihat/half-open-hihat/hohh5.wav`,
        ],
        gain: 0.92,
      },
      clap: {
        paths: [
          `${OSDK}sidestick/sidestick1.wav`,
          `${OSDK}sidestick/sidestick1.wav`,
          `${OSDK}rimshot/rimshot1.wav`,
        ],
        gain: 0.96,
      },
      tom_low: {
        paths: [
          `${OSDK}toms/large-tom1.wav`,
          `${OSDK}toms/large-tom5.wav`,
          `${OSDK}toms/large-tom5.wav`,
        ],
        gain: 1.02,
      },
      tom_mid: {
        paths: [
          `${OSDK}toms/medium-tom1.wav`,
          `${OSDK}toms/medium-tom5.wav`,
          `${OSDK}toms/medium-tom5.wav`,
        ],
        gain: 1.02,
      },
      ride: {
        paths: [
          `${OSDK}ride/ride-mid-out1.wav`,
          `${OSDK}ride/ride-mid-out5.wav`,
          `${OSDK}ride/ride-bell1.wav`,
        ],
        gain: 0.94,
      },
    },
  },

  // 3. Seattle 90s Raw: Ludwig 26" Kick + Porkpie Snare + Zildjian A 24" Ride + 18" Ludwig Floor Tom
  grunge_90s: {
    flavor: 'grunge_tape',
    voices: {
      kick: {
        paths: [
          `${AVL}36-Ludwig26Kick-2.wav`,
          `${AVL}36-Ludwig26Kick-4.wav`,
          `${AVL}36-Ludwig26Kick-5.wav`,
        ],
        rate: 0.95,
        gain: 1.12,
      },
      snare: {
        paths: [
          `${AVL}38-PorkpieSnare-1.wav`,
          `${AVL}38-PorkpieSnare-5.wav`,
          `${AVL}40-PorkpieSnareEdge-5.wav`,
        ],
        rate: 0.92,
        gain: 1.12,
      },
      hihat_closed: {
        paths: [
          `${AVL}42-SabianRockHatClosed-3.wav`,
          `${AVL}42-SabianRockHatClosed-5.wav`,
          `${AVL}46-SabianRockHatSemiOpen-1.wav`,
        ],
        rate: 0.93,
        gain: 0.95,
      },
      hihat_open: {
        paths: [
          `${AVL}46-SabianRockHatSemiOpen-3.wav`,
          `${AVL}46-SabianRockHatSemiOpen-5.wav`,
          `${AVL}57-ZildjianK17Crash-3.wav`,
        ],
        rate: 0.95,
        gain: 0.92,
      },
      clap: {
        paths: [
          `${AVL}39-HandClap-2.wav`,
          `${AVL}39-HandClap-4.wav`,
          `${AVL}39-HandClap-5.wav`,
        ],
        gain: 0.95,
      },
      tom_low: {
        paths: [
          `${AVL}43-Ludwig18FloorTom-2.wav`,
          `${AVL}43-Ludwig18FloorTom-4.wav`,
          `${AVL}43-Ludwig18FloorTom-5.wav`,
        ],
        rate: 0.94,
        gain: 1.08,
      },
      tom_mid: {
        paths: [
          `${AVL}45-Ludwig14Tom-2.wav`,
          `${AVL}45-Ludwig14Tom-4.wav`,
          `${AVL}45-Ludwig14Tom-5.wav`,
        ],
        rate: 0.94,
        gain: 1.05,
      },
      ride: {
        paths: [
          `${AVL}51-ZildjianA24Ride-2.wav`,
          `${AVL}51-ZildjianA24Ride-5.wav`,
          `${AVL}59-ZildjianA24RideShank-3.wav`,
        ],
        gain: 0.98,
      },
    },
  },

  // 4. Sunset Strip 80s: Pearl Master Studio + Deep Pearl Snare 2 + Zildjian 24" Bell + LM-2 Clap
  hard_rock_80s: {
    flavor: 'arena_80s',
    voices: {
      kick: {
        paths: [`${PEARL}kick-01.wav`, `${PEARL}kick-01.wav`, `${PEARL}kick-01.wav`],
        rate: 0.98,
        gain: 1.08,
      },
      snare: {
        paths: [
          `${AVL}38-PearlSnare2-1.wav`,
          `${AVL}38-PearlSnare2-5.wav`,
          `${AVL}40-PearlSnare2Edge-5.wav`,
        ],
        gain: 1.12,
      },
      hihat_closed: {
        paths: [
          `${PEARL}hihat-closed.wav`,
          `${PEARL}hihat-closed.wav`,
          `${PEARL}hihat-closed.wav`,
        ],
        gain: 0.92,
      },
      hihat_open: {
        paths: [
          `${PEARL}hihat-open.wav`,
          `${PEARL}hihat-open.wav`,
          `${PEARL}hihat-open.wav`,
        ],
        gain: 0.9,
      },
      clap: {
        paths: [`${LM2}clap.wav`, `${LM2}clap.wav`, `${LM2}clap.wav`],
        gain: 0.95,
      },
      tom_low: {
        paths: [`${PEARL}tom-03.wav`, `${PEARL}tom-03.wav`, `${PEARL}tom-03.wav`],
        gain: 1.05,
      },
      tom_mid: {
        paths: [`${PEARL}tom-01.wav`, `${PEARL}tom-01.wav`, `${PEARL}tom-01.wav`],
        gain: 1.02,
      },
      ride: {
        paths: [
          `${PEARL}ride-01.wav`,
          `${PEARL}ride-02.wav`,
          `${AVL}53-ZildjianA24RideBell-5.wav`,
        ],
        gain: 0.95,
      },
    },
  },

  // 5. Reggae-Rock Tight: Cranked Piccolo Snare + Real RotoToms + Sidestick2 + Tight Sabian Hats
  new_wave_reggae: {
    flavor: 'reggae_tight',
    voices: {
      kick: {
        paths: [`${PEARL}kick-01.wav`, `${PEARL}kick-01.wav`, `${PEARL}kick-01.wav`],
        rate: 1.15,
        gain: 1.02,
      },
      snare: {
        paths: [`${PEARL}snare-02.wav`, `${PEARL}snare-03.wav`, `${PEARL}snare-03.wav`],
        rate: 1.24,
        gain: 1.05,
      },
      hihat_closed: {
        paths: [
          `${AVL}44-SabianRockHatPedal-2.wav`,
          `${AVL}42-SabianRockHatClosed-3.wav`,
          `${AVL}44-SabianRockHatPedal-5.wav`,
        ],
        rate: 1.12,
        gain: 0.92,
      },
      hihat_open: {
        paths: [
          `${AVL}46-SabianRockHatSemiOpen-2.wav`,
          `${AVL}46-SabianRockHatSemiOpen-4.wav`,
          `${AVL}55-ZildjianA10Splash-3.wav`,
        ],
        rate: 1.1,
        gain: 0.88,
      },
      clap: {
        paths: [
          `${AVL}37-Sidestick2-2.wav`,
          `${AVL}37-Sidestick2-4.wav`,
          `${AVL}37-Sidestick2-5.wav`,
        ],
        rate: 1.06,
        gain: 1.0,
      },
      tom_low: {
        paths: [
          `${AVL}63-RotoTomLo-2.wav`,
          `${AVL}63-RotoTomLo-4.wav`,
          `${AVL}63-RotoTomLo-5.wav`,
        ],
        gain: 1.0,
      },
      tom_mid: {
        paths: [
          `${AVL}61-RotoTomHi-2.wav`,
          `${AVL}61-RotoTomHi-4.wav`,
          `${AVL}61-RotoTomHi-5.wav`,
        ],
        gain: 1.0,
      },
      ride: {
        paths: [
          `${AVL}51-SabianAAX20Ride-1.wav`,
          `${AVL}51-SabianAAX20Ride-3.wav`,
          `${AVL}53-SabianAAX20RideBell-4.wav`,
        ],
        rate: 1.09,
        gain: 0.94,
      },
    },
  },

  // 6. Jazz Vintage Dry: Warm open bop kick + airy Pearl Snare + Dark 24" Zildjian A Ride
  acoustic: {
    flavor: 'jazz_warm',
    voices: {
      kick: {
        paths: [
          `${AVL}36-Pearl22Kick-1.wav`,
          `${AVL}36-Pearl22Kick-2.wav`,
          `${AVL}36-Pearl22Kick-3.wav`,
        ],
        rate: 1.14,
        gain: 0.98,
      },
      snare: {
        paths: [
          `${AVL}38-PearlSnare-1.wav`,
          `${PEARL}snare-01.wav`,
          `${AVL}38-PearlSnare-3.wav`,
        ],
        rate: 1.04,
        gain: 1.0,
      },
      hihat_closed: {
        paths: [
          `${AVL}44-SabianRockHatPedal-1.wav`,
          `${AVL}44-SabianRockHatPedal-3.wav`,
          `${AVL}44-SabianRockHatPedal-4.wav`,
        ],
        rate: 0.95,
        gain: 0.88,
      },
      hihat_open: {
        paths: [
          `${PEARL}hihat-open.wav`,
          `${PEARL}hihat-open.wav`,
          `${PEARL}hihat-open.wav`,
        ],
        rate: 0.92,
        gain: 0.84,
      },
      clap: {
        paths: [
          `${AVL}37-SideStick-1.wav`,
          `${AVL}37-SideStick-2.wav`,
          `${AVL}37-SideStick-3.wav`,
        ],
        rate: 0.95,
        gain: 0.92,
      },
      tom_low: {
        paths: [
          `${AVL}41-Pearl16FloorTom-1.wav`,
          `${AVL}41-Pearl16FloorTom-2.wav`,
          `${AVL}41-Pearl16FloorTom-3.wav`,
        ],
        rate: 1.15,
        gain: 0.96,
      },
      tom_mid: {
        paths: [
          `${AVL}45-Pearl12Tom-1.wav`,
          `${AVL}45-Pearl12Tom-2.wav`,
          `${AVL}45-Pearl12Tom-3.wav`,
        ],
        rate: 1.14,
        gain: 0.96,
      },
      ride: {
        paths: [
          `${AVL}51-ZildjianA24Ride-1.wav`,
          `${AVL}51-ZildjianA24Ride-3.wav`,
          `${AVL}53-ZildjianA24RideBell-2.wav`,
        ],
        rate: 0.94,
        gain: 0.96,
      },
    },
  },

  // 7. Breakbeat Vinyl: LM-2 vintage drums with warm 70s vinyl saturation
  breakbeat: {
    flavor: 'vinyl_70s',
    voices: {
      kick: {
        paths: [`${LM2}kick-alt.wav`, `${LM2}kick.wav`, `${LM2}kick.wav`],
        gain: 1.08,
      },
      snare: {
        paths: [`${LM2}snare-h.wav`, `${LM2}snare-m.wav`, `${LM2}snare-l.wav`],
        gain: 1.08,
      },
      hihat_closed: {
        paths: [
          `${LM2}hihat-closed-short.wav`,
          `${LM2}hihat-closed.wav`,
          `${LM2}hihat-closed-long.wav`,
        ],
        gain: 0.92,
      },
      hihat_open: {
        paths: [`${LM2}hihat-open.wav`, `${LM2}hihat-open.wav`, `${LM2}hihat-open.wav`],
        gain: 0.9,
      },
      clap: {
        paths: [`${LM2}clap.wav`, `${LM2}clap.wav`, `${LM2}clap.wav`],
        gain: 0.95,
      },
      tom_low: {
        paths: [`${LM2}tom-l.wav`, `${LM2}tom-l.wav`, `${LM2}tom-ll.wav`],
        gain: 1.0,
      },
      tom_mid: {
        paths: [`${LM2}tom-m.wav`, `${LM2}tom-h.wav`, `${LM2}tom-hh.wav`],
        gain: 1.0,
      },
      ride: {
        paths: [`${LM2}ride.wav`, `${LM2}ride.wav`, `${LM2}crash.wav`],
        gain: 0.92,
      },
    },
  },

  // 8. Analog 808: Authentic hardware TR-808 WAVs
  tr808: {
    flavor: 'tr808_pure',
    voices: {
      kick: {
        paths: [
          `${TR808}01.BD.808.wav`,
          `${TR808}01.BD.808.wav`,
          `${TR808}01.BD.808.wav`,
        ],
        gain: 1.12,
      },
      snare: {
        paths: [
          `${TR808}01.SD5.808.wav`,
          `${TR808}01.SD5.808.wav`,
          `${TR808}01.SD5.808.wav`,
        ],
        gain: 1.05,
      },
      hihat_closed: {
        paths: [
          `${TR808}01.CH.808.wav`,
          `${TR808}01.CH.808.wav`,
          `${TR808}01.CH.808.wav`,
        ],
        gain: 0.92,
      },
      hihat_open: {
        paths: [
          `${TR808}01.OH.808.wav`,
          `${TR808}01.OH.808.wav`,
          `${TR808}01.OH.808.wav`,
        ],
        gain: 0.92,
      },
      clap: {
        paths: [
          `${TR808}01.CP.808.wav`,
          `${TR808}01.CP.808.wav`,
          `${TR808}01.CP.808.wav`,
        ],
        gain: 1.0,
      },
      tom_low: {
        paths: [
          `${TR808}01.LT.808.wav`,
          `${TR808}01.LT.808.wav`,
          `${TR808}01.LT.808.wav`,
        ],
        gain: 1.0,
      },
      tom_mid: {
        paths: [
          `${TR808}01.MT.808.wav`,
          `${TR808}01.MT.808.wav`,
          `${TR808}01.MT.808.wav`,
        ],
        gain: 1.0,
      },
      ride: {
        paths: [
          `${TR808}01.CY.808.wav`,
          `${TR808}01.CY.808.wav`,
          `${TR808}01.CB.808.wav`,
        ],
        gain: 0.9,
      },
    },
  },

  // 9. Analog 909: Classic hardware TR-909 WAVs (House / Techno / Dance)
  tr909: {
    flavor: 'tr909_punch',
    voices: {
      kick: {
        paths: [`${TR909}kick.wav`, `${TR909}kick.wav`, `${TR909}kick-2.wav`],
        gain: 1.12,
      },
      snare: {
        paths: [`${TR909}snare-short.wav`, `${TR909}snare.wav`, `${TR909}snare.wav`],
        gain: 1.08,
      },
      hihat_closed: {
        paths: [
          `${TR909}hihat-closed-1.wav`,
          `${TR909}hihat-closed-2.wav`,
          `${TR909}hihat-closed-2.wav`,
        ],
        gain: 0.92,
      },
      hihat_open: {
        paths: [
          `${TR909}hihat-open-1.wav`,
          `${TR909}hihat-open-2.wav`,
          `${TR909}hihat-open-2.wav`,
        ],
        gain: 0.92,
      },
      clap: {
        paths: [`${TR909}clap1.wav`, `${TR909}clap2.wav`, `${TR909}rim.wav`],
        gain: 1.0,
      },
      tom_low: {
        paths: [`${TR909}tom-l.wav`, `${TR909}tom-l.wav`, `${TR909}tom-l.wav`],
        gain: 1.02,
      },
      tom_mid: {
        paths: [`${TR909}tom-m.wav`, `${TR909}tom-h.wav`, `${TR909}tom-h.wav`],
        gain: 1.02,
      },
      ride: {
        paths: [`${TR909}ride.wav`, `${TR909}ride.wav`, `${TR909}cymbal.wav`],
        gain: 0.92,
      },
    },
  },

  // 10. CR-78 Vintage: Warm 1978 analog rhythm machine WAVs
  cr78: {
    flavor: 'cr78_warm',
    voices: {
      kick: {
        paths: [`${CR78}kick.wav`, `${CR78}kick.wav`, `${CR78}kick-accent.wav`],
        gain: 1.06,
      },
      snare: {
        paths: [`${CR78}snare.wav`, `${CR78}snare.wav`, `${CR78}snare-accent.wav`],
        gain: 1.04,
      },
      hihat_closed: {
        paths: [`${CR78}hihat.wav`, `${CR78}hihat.wav`, `${CR78}hihat-accent.wav`],
        gain: 0.92,
      },
      hihat_open: {
        paths: [
          `${CR78}hihat-metal.wav`,
          `${CR78}hihat-metal.wav`,
          `${CR78}hihat-metal.wav`,
        ],
        gain: 0.9,
      },
      clap: {
        paths: [`${CR78}rim.wav`, `${CR78}rim.wav`, `${CR78}cowbell.wav`],
        gain: 0.96,
      },
      tom_low: {
        paths: [`${CR78}conga-l.wav`, `${CR78}conga-l.wav`, `${CR78}conga-l.wav`],
        gain: 1.0,
      },
      tom_mid: {
        paths: [`${CR78}bongo-h.wav`, `${CR78}bongo-h.wav`, `${CR78}bongo-h.wav`],
        gain: 1.0,
      },
      ride: {
        paths: [`${CR78}cymbal.wav`, `${CR78}cymbal.wav`, `${CR78}cowbell.wav`],
        gain: 0.9,
      },
    },
  },

  // 11. MRK-2 Retro: Rare vintage Japanese rhythm box WAVs
  mrk2: {
    flavor: 'mrk2_retro',
    voices: {
      kick: {
        paths: [`${MRK2}kick.wav`, `${MRK2}kick.wav`, `${MRK2}kick.wav`],
        gain: 1.05,
      },
      snare: {
        paths: [`${MRK2}snare.wav`, `${MRK2}snare.wav`, `${MRK2}snare.wav`],
        gain: 1.05,
      },
      hihat_closed: {
        paths: [
          `${MRK2}hihat-closed.wav`,
          `${MRK2}hihat-closed.wav`,
          `${MRK2}hihat-closed.wav`,
        ],
        gain: 0.92,
      },
      hihat_open: {
        paths: [`${MRK2}hihat-open.wav`, `${MRK2}hihat-open.wav`, `${MRK2}hihat-open.wav`],
        gain: 0.9,
      },
      clap: {
        paths: [`${MRK2}clave.wav`, `${MRK2}clave.wav`, `${MRK2}block.wav`],
        gain: 0.98,
      },
      tom_low: {
        paths: [`${MRK2}tom.wav`, `${MRK2}tom.wav`, `${MRK2}tom.wav`],
        gain: 1.0,
      },
      tom_mid: {
        paths: [`${MRK2}bongo.wav`, `${MRK2}bongo.wav`, `${MRK2}bongo.wav`],
        gain: 1.0,
      },
      ride: {
        paths: [
          `${MRK2}cymball-short.wav`,
          `${MRK2}cymball-long.wav`,
          `${MRK2}cymball-long.wav`,
        ],
        gain: 0.92,
      },
    },
  },

  // 12. Cyber Industrial: Hardware TR-505 / percussion driven through aggressive industrial overdrive
  industrial: {
    flavor: 'industrial',
    voices: {
      kick: {
        paths: [
          `${TR505}tr505-kick.wav`,
          `${TR505}tr505-kick.wav`,
          `${TR505}tr505-kick.wav`,
        ],
        rate: 0.86,
        gain: 1.1,
      },
      snare: {
        paths: [
          `${TR505}tr505-snare.wav`,
          `${TR505}tr505-snare.wav`,
          `${TR505}tr505-snare.wav`,
        ],
        rate: 0.9,
        gain: 1.08,
      },
      hihat_closed: {
        paths: [
          `${TR505}tr505-hihat-closed.wav`,
          `${TR505}tr505-hihat-closed.wav`,
          `${TR505}tr505-hihat-closed.wav`,
        ],
        rate: 0.94,
        gain: 0.9,
      },
      hihat_open: {
        paths: [
          `${TR505}tr505-hihat-open.wav`,
          `${TR505}tr505-hihat-open.wav`,
          `${TR505}tr505-hihat-open.wav`,
        ],
        rate: 0.92,
        gain: 0.9,
      },
      clap: {
        paths: [
          `${TR505}tr505-clap.wav`,
          `${TR505}tr505-clap.wav`,
          `${TR505}tr505-clap.wav`,
        ],
        gain: 1.0,
      },
      tom_low: {
        paths: [
          `${TR505}tr505-tom-l.wav`,
          `${TR505}tr505-tom-l.wav`,
          `${TR505}tr505-tom-l.wav`,
        ],
        rate: 0.84,
        gain: 1.02,
      },
      tom_mid: {
        paths: [
          `${TR505}tr505-tom-h.wav`,
          `${TR505}tr505-tom-h.wav`,
          `${TR505}tr505-tom-h.wav`,
        ],
        rate: 0.88,
        gain: 1.02,
      },
      ride: {
        paths: [
          `${TR505}tr505-ride.wav`,
          `${TR505}tr505-ride.wav`,
          `${TR505}tr505-crash.wav`,
        ],
        rate: 0.9,
        gain: 0.92,
      },
    },
  },
};

export interface FreeCatalogSample {
  id: string;
  voice: DrumTrackId;
  name: string;
  source: string;
  path: string;
}

/**
 * Curated browser of individual free studio & vintage WAV one-shots
 * that users can preview and load onto any drum track.
 */
export const FREE_SAMPLE_CATALOG: FreeCatalogSample[] = [
  // KICK
  { id: 'kick-pearl22', voice: 'kick', name: 'Pearl 22" Maple Kick', source: 'AVL Studio', path: `${AVL}36-Pearl22Kick-3.wav` },
  { id: 'kick-ludwig26', voice: 'kick', name: 'Ludwig 26" Rock Kick', source: 'AVL Studio', path: `${AVL}36-Ludwig26Kick-4.wav` },
  { id: 'kick-osdk-1', voice: 'kick', name: 'Open Studio Kick Punch', source: 'OSDK', path: `${OSDK}kick/kick5.wav` },
  { id: 'kick-osdk-2', voice: 'kick', name: 'Open Studio Kick Heavy', source: 'OSDK', path: `${OSDK}kick/kick10.wav` },
  { id: 'kick-pearl-master', voice: 'kick', name: 'Pearl Master Kick', source: 'Pearl Master', path: `${PEARL}kick-01.wav` },
  { id: 'kick-lm2', voice: 'kick', name: 'LM-2 Vintage Funk Kick', source: 'LM-2', path: `${LM2}kick.wav` },
  { id: 'kick-909', voice: 'kick', name: 'TR-909 Club Kick', source: 'TR-909', path: `${TR909}kick.wav` },
  { id: 'kick-808', voice: 'kick', name: 'TR-808 Sub Kick', source: 'TR-808', path: `${TR808}01.BD.808.wav` },
  { id: 'kick-cr78', voice: 'kick', name: 'CR-78 Analog Kick', source: 'CR-78', path: `${CR78}kick-accent.wav` },

  // SNARE
  { id: 'snare-pearl-center', voice: 'snare', name: 'Pearl Snare Center', source: 'AVL Studio', path: `${AVL}38-PearlSnare-4.wav` },
  { id: 'snare-pearl-edge', voice: 'snare', name: 'Pearl Snare Rimshot', source: 'AVL Studio', path: `${AVL}40-PearlSnareEdge-5.wav` },
  { id: 'snare-porkpie', voice: 'snare', name: 'Porkpie 14" Heavy Snare', source: 'AVL Studio', path: `${AVL}38-PorkpieSnare-5.wav` },
  { id: 'snare-pearl2', voice: 'snare', name: 'Pearl Snare II Arena', source: 'AVL Studio', path: `${AVL}38-PearlSnare2-5.wav` },
  { id: 'snare-osdk-top', voice: 'snare', name: 'Open Studio Top Snare', source: 'OSDK', path: `${OSDK}snare/snare-top5.wav` },
  { id: 'snare-osdk-rim', voice: 'snare', name: 'Open Studio Rimshot', source: 'OSDK', path: `${OSDK}rimshot/rimshot1.wav` },
  { id: 'snare-pearl-picc', voice: 'snare', name: 'Pearl Studio Snare Crack', source: 'Pearl Master', path: `${PEARL}snare-03.wav` },
  { id: 'snare-lm2', voice: 'snare', name: 'LM-2 Tight Break Snare', source: 'LM-2', path: `${LM2}snare-m.wav` },
  { id: 'snare-909', voice: 'snare', name: 'TR-909 House Snare', source: 'TR-909', path: `${TR909}snare.wav` },
  { id: 'snare-808', voice: 'snare', name: 'TR-808 Analog Snare', source: 'TR-808', path: `${TR808}01.SD5.808.wav` },

  // HI-HAT CLOSED
  { id: 'hhc-sabian', voice: 'hihat_closed', name: 'Sabian Rock Hat Closed', source: 'AVL Studio', path: `${AVL}42-SabianRockHatClosed-3.wav` },
  { id: 'hhc-pedal', voice: 'hihat_closed', name: 'Sabian Hat Pedal Chick', source: 'AVL Studio', path: `${AVL}44-SabianRockHatPedal-3.wav` },
  { id: 'hhc-osdk', voice: 'hihat_closed', name: 'Open Studio Closed Hat', source: 'OSDK', path: `${OSDK}hihat/closed-hihat/chh5.wav` },
  { id: 'hhc-pearl', voice: 'hihat_closed', name: 'Pearl Studio Hi-Hat', source: 'Pearl Master', path: `${PEARL}hihat-closed.wav` },
  { id: 'hhc-lm2', voice: 'hihat_closed', name: 'LM-2 Crisp Closed Hat', source: 'LM-2', path: `${LM2}hihat-closed.wav` },
  { id: 'hhc-909', voice: 'hihat_closed', name: 'TR-909 Closed Hat', source: 'TR-909', path: `${TR909}hihat-closed-1.wav` },
  { id: 'hhc-808', voice: 'hihat_closed', name: 'TR-808 Closed Hat', source: 'TR-808', path: `${TR808}01.CH.808.wav` },
  { id: 'hhc-cr78', voice: 'hihat_closed', name: 'CR-78 Vintage Hat', source: 'CR-78', path: `${CR78}hihat-accent.wav` },

  // HI-HAT OPEN
  { id: 'hho-sabian', voice: 'hihat_open', name: 'Sabian Hat Semi-Open', source: 'AVL Studio', path: `${AVL}46-SabianRockHatSemiOpen-4.wav` },
  { id: 'hho-osdk', voice: 'hihat_open', name: 'Open Studio Half-Open Hat', source: 'OSDK', path: `${OSDK}hihat/half-open-hihat/hohh5.wav` },
  { id: 'hho-splash', voice: 'hihat_open', name: 'Zildjian A 10" Splash', source: 'AVL Studio', path: `${AVL}55-ZildjianA10Splash-3.wav` },
  { id: 'hho-k17', voice: 'hihat_open', name: 'Zildjian K 17" Crash', source: 'AVL Studio', path: `${AVL}57-ZildjianK17Crash-3.wav` },
  { id: 'hho-pearl', voice: 'hihat_open', name: 'Pearl Open Hi-Hat', source: 'Pearl Master', path: `${PEARL}hihat-open.wav` },
  { id: 'hho-909', voice: 'hihat_open', name: 'TR-909 Open Hat', source: 'TR-909', path: `${TR909}hihat-open-1.wav` },
  { id: 'hho-808', voice: 'hihat_open', name: 'TR-808 Open Hat', source: 'TR-808', path: `${TR808}01.OH.808.wav` },

  // CROSS-STICK / CLAP / PERC
  { id: 'clap-sidestick1', voice: 'clap', name: 'Wood Cross-Stick Warm', source: 'AVL Studio', path: `${AVL}37-SideStick-4.wav` },
  { id: 'clap-sidestick2', voice: 'clap', name: 'Wood Cross-Stick Bright', source: 'AVL Studio', path: `${AVL}37-Sidestick2-4.wav` },
  { id: 'clap-osdk-side', voice: 'clap', name: 'Open Studio Sidestick', source: 'OSDK', path: `${OSDK}sidestick/sidestick1.wav` },
  { id: 'clap-handclap', voice: 'clap', name: 'Studio Hand Clap', source: 'AVL Studio', path: `${AVL}39-HandClap-4.wav` },
  { id: 'clap-tamb', voice: 'clap', name: 'Studio Tambourine', source: 'AVL Studio', path: `${AVL}54-Tambourine-3.wav` },
  { id: 'clap-cowbell', voice: 'clap', name: 'Acoustic Cowbell', source: 'AVL Studio', path: `${AVL}56-Cowbell-3.wav` },
  { id: 'clap-lm2', voice: 'clap', name: 'LM-2 Vintage Clap', source: 'LM-2', path: `${LM2}clap.wav` },
  { id: 'clap-909', voice: 'clap', name: 'TR-909 House Clap', source: 'TR-909', path: `${TR909}clap1.wav` },
  { id: 'clap-808', voice: 'clap', name: 'TR-808 Analog Clap', source: 'TR-808', path: `${TR808}01.CP.808.wav` },

  // TOM LOW
  { id: 'toml-pearl16', voice: 'tom_low', name: 'Pearl 16" Floor Tom', source: 'AVL Studio', path: `${AVL}41-Pearl16FloorTom-4.wav` },
  { id: 'toml-ludwig18', voice: 'tom_low', name: 'Ludwig 18" Heavy Floor', source: 'AVL Studio', path: `${AVL}43-Ludwig18FloorTom-4.wav` },
  { id: 'toml-osdk', voice: 'tom_low', name: 'Open Studio Large Tom', source: 'OSDK', path: `${OSDK}toms/large-tom5.wav` },
  { id: 'toml-rotolo', voice: 'tom_low', name: 'RotoTom Low', source: 'AVL Studio', path: `${AVL}63-RotoTomLo-4.wav` },
  { id: 'toml-909', voice: 'tom_low', name: 'TR-909 Low Tom', source: 'TR-909', path: `${TR909}tom-l.wav` },
  { id: 'toml-cr78', voice: 'tom_low', name: 'CR-78 Analog Conga Low', source: 'CR-78', path: `${CR78}conga-l.wav` },

  // TOM MID
  { id: 'tomm-pearl12', voice: 'tom_mid', name: 'Pearl 12" Rack Tom', source: 'AVL Studio', path: `${AVL}45-Pearl12Tom-4.wav` },
  { id: 'tomm-ludwig14', voice: 'tom_mid', name: 'Ludwig 14" Rock Tom', source: 'AVL Studio', path: `${AVL}45-Ludwig14Tom-4.wav` },
  { id: 'tomm-osdk', voice: 'tom_mid', name: 'Open Studio Medium Tom', source: 'OSDK', path: `${OSDK}toms/medium-tom5.wav` },
  { id: 'tomm-rotohi', voice: 'tom_mid', name: 'RotoTom High', source: 'AVL Studio', path: `${AVL}61-RotoTomHi-4.wav` },
  { id: 'tomm-909', voice: 'tom_mid', name: 'TR-909 High Tom', source: 'TR-909', path: `${TR909}tom-h.wav` },

  // RIDE / CRASH
  { id: 'ride-sabian-bow', voice: 'ride', name: 'Sabian AAX 20" Ride Bow', source: 'AVL Studio', path: `${AVL}51-SabianAAX20Ride-4.wav` },
  { id: 'ride-sabian-bell', voice: 'ride', name: 'Sabian AAX 20" Ride Bell', source: 'AVL Studio', path: `${AVL}53-SabianAAX20RideBell-5.wav` },
  { id: 'ride-zildjian-24', voice: 'ride', name: 'Zildjian A 24" Ride', source: 'AVL Studio', path: `${AVL}51-ZildjianA24Ride-4.wav` },
  { id: 'ride-zildjian-bell', voice: 'ride', name: 'Zildjian A 24" Ride Bell', source: 'AVL Studio', path: `${AVL}53-ZildjianA24RideBell-5.wav` },
  { id: 'ride-paiste-2002', voice: 'ride', name: 'Paiste 2002 22" Rock Ride', source: 'AVL Studio', path: `${AVL}60-Paiste2002-22-3.wav` },
  { id: 'ride-crash-a20', voice: 'ride', name: 'Zildjian A 20" Crash', source: 'AVL Studio', path: `${AVL}49-ZildjianA20Crash-3.wav` },
  { id: 'ride-osdk-bow', voice: 'ride', name: 'Open Studio Ride Bow', source: 'OSDK', path: `${OSDK}ride/ride-mid-out5.wav` },
  { id: 'ride-osdk-bell', voice: 'ride', name: 'Open Studio Ride Bell', source: 'OSDK', path: `${OSDK}ride/ride-bell1.wav` },
  { id: 'ride-909', voice: 'ride', name: 'TR-909 Ride Cymbal', source: 'TR-909', path: `${TR909}ride.wav` },
  { id: 'ride-mrk2', voice: 'ride', name: 'MRK-2 Vintage Cymbal', source: 'MRK-2', path: `${MRK2}cymball-long.wav` },
];
