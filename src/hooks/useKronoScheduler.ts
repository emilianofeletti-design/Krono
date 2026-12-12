import { useCallback, useEffect, useRef, useState } from 'react';
import { audioEngine } from '../audio/sampleEngine';
import {
  DrumKitId,
  DrumTrack,
  DrumTrackId,
  MetronomeConfig,
  StepVelocity,
  Subdivision,
  SwingDivision,
  TempoTrainerConfig,
} from '../types/audio';

export type LiveVariationTag = 'fill' | 'rhythm' | 'dynamic' | null;

interface VisualTickEvent {
  time: number;
  beat: number;
  sub: number;
  bar: number;
  step: number;
  isGapMuted: boolean;
  variationTag: LiveVariationTag;
}

export interface SchedulerLiveState {
  isPlaying: boolean;
  currentBeat: number; // 0-indexed beat in bar, -1 when stopped
  currentSub: number;
  currentBar: number;
  currentStep: number; // 0-indexed master drum step, -1 when stopped
  isGapMuted: boolean;
  variationTag: LiveVariationTag;
  fillArmed: boolean;
}

interface UseKronoSchedulerProps {
  bpm: number;
  setBpm: React.Dispatch<React.SetStateAction<number>>;
  metronome: MetronomeConfig;
  trainer: TempoTrainerConfig;
  drumEnabled: boolean;
  drumKit: DrumKitId;
  drumMasterVolume: number;
  stepCount: number;
  swing: number;
  swingDivision: SwingDivision;
  humanize: number;
  dynamicVariation: number;
  rhythmVariation: number;
  tracks: DrumTrack[];
  clockResetKey: number;
}

type FillType = 'tom_cascade' | 'snare_roll' | 'syncopated_kick_snare' | 'funk_pocket';

interface BarPlan {
  fillType: FillType | null;
  fillStartStep: number;
  hadFillThisBar: boolean;
  crashOnBeatOne: boolean;
}

export function getStepsPerBeatForSubdivision(sub: Subdivision): number {
  switch (sub) {
    case '1/4':
      return 1;
    case '1/8':
      return 2;
    case '1/8T':
      return 3;
    case '1/16':
      return 4;
    case '1/8D':
      return 4; // dotted 8th sits on 16th-note grid
    case '5':
      return 5;
  }
}

function pickRandomFillType(): FillType {
  const types: FillType[] = [
    'tom_cascade',
    'snare_roll',
    'syncopated_kick_snare',
    'funk_pocket',
  ];
  return types[Math.floor(Math.random() * types.length)];
}

function getFillHit(
  fillType: FillType,
  voice: DrumTrackId,
  fillStep: number,
  fillLen: number
): StepVelocity {
  const pos = fillLen <= 1 ? 1 : fillStep / (fillLen - 1);

  if (fillType === 'tom_cascade') {
    if (fillStep === 0 && voice === 'snare') return 3;
    if (fillStep > 0 && pos < 0.52 && voice === 'tom_mid') return 3;
    if (pos >= 0.52 && pos < 0.85 && voice === 'tom_low') return 3;
    if (fillStep === fillLen - 1 && (voice === 'tom_low' || voice === 'kick')) {
      return voice === 'tom_low' ? 3 : 2;
    }
    return 0;
  }

  if (fillType === 'snare_roll') {
    if (voice === 'snare') {
      if (fillStep === fillLen - 1) return 3;
      return fillStep % 2 === 0 ? 2 : 1;
    }
    if (voice === 'kick' && fillStep === 0) return 2;
    return 0;
  }

  if (fillType === 'syncopated_kick_snare') {
    if (fillStep === 0 && voice === 'snare') return 3;
    if (fillStep === Math.floor(fillLen / 2) && voice === 'kick') return 3;
    if (fillStep === fillLen - 1 && (voice === 'tom_low' || voice === 'snare')) {
      return 3;
    }
    if (fillStep > 0 && fillStep < fillLen - 1 && fillStep % 2 === 1 && voice === 'tom_mid') {
      return 2;
    }
    return 0;
  }

  // funk_pocket
  if (voice === 'snare') {
    if (fillStep === 0) return 1;
    if (fillStep === fillLen - 1) return 3;
    return fillStep % 2 === 0 ? 2 : 1;
  }
  if (voice === 'kick' && (fillStep === 1 || fillStep === fillLen - 2)) return 2;
  if (voice === 'hihat_open' && fillStep === fillLen - 1) return 2;
  return 0;
}

export function useKronoScheduler({
  bpm,
  setBpm,
  metronome,
  trainer,
  drumEnabled,
  drumKit,
  drumMasterVolume,
  stepCount,
  swing,
  swingDivision,
  humanize,
  dynamicVariation,
  rhythmVariation,
  tracks,
  clockResetKey,
}: UseKronoSchedulerProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [live, setLive] = useState<SchedulerLiveState>({
    isPlaying: false,
    currentBeat: -1,
    currentSub: 0,
    currentBar: 1,
    currentStep: -1,
    isGapMuted: false,
    variationTag: null,
    fillArmed: false,
  });

  // Mutable refs for sample-accurate scheduler access without re-creating timers
  const stateRef = useRef({
    bpm,
    metronome,
    trainer,
    drumEnabled,
    drumKit,
    drumMasterVolume,
    stepCount,
    swing,
    swingDivision,
    humanize,
    dynamicVariation,
    rhythmVariation,
    tracks,
  });

  stateRef.current = {
    bpm,
    metronome,
    trainer,
    drumEnabled,
    drumKit,
    drumMasterVolume,
    stepCount,
    swing,
    swingDivision,
    humanize,
    dynamicVariation,
    rhythmVariation,
    tracks,
  };

  // Single unified master step clock guarantees metronome & drum machine NEVER drift out of phase
  const clockRef = useRef<{
    running: boolean;
    timerId: number | ReturnType<typeof setInterval>;
    rafId: number;
    nextStepTime: number;
    globalStep: number;
    activeBpm: number;
    visualQueue: VisualTickEvent[];
    manualFillArmed: boolean;
    barPlan: BarPlan;
  }>({
    running: false,
    timerId: 0,
    rafId: 0,
    nextStepTime: 0,
    globalStep: 0,
    activeBpm: bpm,
    visualQueue: [],
    manualFillArmed: false,
    barPlan: {
      fillType: null,
      fillStartStep: 0,
      hadFillThisBar: false,
      crashOnBeatOne: false,
    },
  });

  const scheduleAheadTime = 0.095; // 95ms lookahead
  const lookaheadIntervalMs = 20; // 20ms scheduler tick

  const triggerManualFill = useCallback(() => {
    clockRef.current.manualFillArmed = true;
    setLive((prev) => ({ ...prev, fillArmed: true }));
  }, []);

  const schedulerTick = useCallback(() => {
    const clk = clockRef.current;
    if (!clk.running) return;
    const ctx = audioEngine.ensureContext();
    const s = stateRef.current;

    const stepsPerBeat = getStepsPerBeatForSubdivision(s.metronome.subdivision);
    const stepsPerBar = Math.max(1, s.metronome.beatsPerBar * stepsPerBeat);
    const safeStepCount = Math.max(1, s.stepCount);

    while (clk.nextStepTime < ctx.currentTime + scheduleAheadTime) {
      const stepIdx = clk.globalStep;
      const stepInBar = stepIdx % stepsPerBar;
      const currentBeat = Math.floor(stepInBar / stepsPerBeat);
      const currentSub = stepInBar % stepsPerBeat;
      const currentBar = Math.floor(stepIdx / stepsPerBar);
      const displayStep = stepIdx % safeStepCount;

      const rhythmProb = s.rhythmVariation / 100;
      const dynProb = s.dynamicVariation / 100;

      // Determine Gap Training mute state (applies to BOTH metronome & drum machine)
      let isGapMuted = false;
      if (s.trainer.mode === 'gap') {
        const cycle = Math.max(1, s.trainer.gapPlayBars + s.trainer.gapMuteBars);
        const posInCycle = currentBar % cycle;
        isGapMuted = posInCycle >= s.trainer.gapPlayBars;
      }

      // Plan musical phrasing & fills at the start of each bar
      if (stepInBar === 0) {
        const prevHadFill = clk.barPlan.hadFillThisBar;
        const fillLen = Math.max(1, Math.min(stepsPerBar - 1, stepsPerBeat));
        const fillStartStep = Math.max(1, stepsPerBar - fillLen);

        let shouldFill = false;
        if (!isGapMuted) {
          if (clk.manualFillArmed) {
            shouldFill = true;
            clk.manualFillArmed = false;
          } else if (rhythmProb > 0 && stepsPerBar >= 4) {
            const phraseWeight =
              currentBar % 4 === 3
                ? 0.92
                : currentBar % 2 === 1
                  ? 0.45
                  : 0.14;
            shouldFill = Math.random() < rhythmProb * phraseWeight;
          }
        }

        clk.barPlan = {
          fillType: shouldFill ? pickRandomFillType() : null,
          fillStartStep,
          hadFillThisBar: shouldFill,
          crashOnBeatOne: stepIdx > 0 && prevHadFill && !isGapMuted,
        };
      } else if (
        clk.manualFillArmed &&
        !clk.barPlan.fillType &&
        stepInBar < stepsPerBar - 1
      ) {
        // If user clicks "Fill Ora" mid-bar before the last beat, arm it right in the current bar!
        const remaining = stepsPerBar - stepInBar;
        const fillStart = Math.max(stepInBar, stepsPerBar - Math.min(remaining, stepsPerBeat));
        clk.barPlan = {
          ...clk.barPlan,
          fillType: pickRandomFillType(),
          fillStartStep: fillStart,
          hadFillThisBar: true,
        };
        clk.manualFillArmed = false;
      }

      // Tempo Ramp check at bar boundary (start of each new bar after bar 0)
      if (
        stepIdx > 0 &&
        stepInBar === 0 &&
        s.trainer.mode === 'ramp' &&
        s.trainer.rampEveryBars > 0 &&
        currentBar % s.trainer.rampEveryBars === 0
      ) {
        const goingUp = s.trainer.rampTargetBpm >= s.trainer.rampStartBpm;
        const delta = goingUp
          ? Math.abs(s.trainer.rampStepBpm)
          : -Math.abs(s.trainer.rampStepBpm);
        const nextBpm = goingUp
          ? Math.min(s.trainer.rampTargetBpm, clk.activeBpm + delta)
          : Math.max(s.trainer.rampTargetBpm, clk.activeBpm + delta);

        if (nextBpm !== clk.activeBpm) {
          clk.activeBpm = nextBpm;
          setBpm(nextBpm);
        }
      }

      const curBpm = clk.activeBpm;

      // 1. Trigger Metronome click on exact unified step timestamp
      if (s.metronome.enabled && !isGapMuted) {
        const beatAccent = s.metronome.beatAccents[currentBeat] ?? 'normal';
        if (currentSub === 0) {
          if (beatAccent !== 'mute') {
            const role =
              beatAccent === 'accent'
                ? 'accent'
                : beatAccent === 'soft'
                  ? 'sub'
                  : 'normal';
            audioEngine.triggerMetronome(
              clk.nextStepTime,
              s.metronome.kit,
              role,
              s.metronome.volume * (beatAccent === 'soft' ? 0.65 : 1)
            );
          }
        } else {
          // Subdivision click (in 1/8D dotted eighth, sound on true 3-sixteenth dotted intervals)
          const shouldPlaySub =
            s.metronome.subdivision !== '1/8D' || stepInBar % 3 === 0;
          if (shouldPlaySub && beatAccent !== 'mute') {
            audioEngine.triggerMetronome(
              clk.nextStepTime,
              s.metronome.kit,
              'sub',
              s.metronome.volume * 0.72
            );
          }
        }
      }

      // 2. Trigger Drum Machine tracks with upgraded Swing, Humanize & Live Variations
      let stepVariationTag: LiveVariationTag = null;
      if (s.drumEnabled && !isGapMuted) {
        const hum = s.humanize / 100;
        const swingAmt = s.swing / 100;
        const anySolo = s.tracks.some((t) => t.solo);

        const isSwungUpbeat =
          s.swing > 0 &&
          ((stepsPerBeat === 2 && currentSub === 1) ||
            (stepsPerBeat === 4 &&
              ((s.swingDivision === '1/16' && currentSub % 2 === 1) ||
                (s.swingDivision === '1/8' && currentSub >= 2))));

        const inFillWindow =
          clk.barPlan.fillType !== null &&
          stepInBar >= clk.barPlan.fillStartStep;

        if (inFillWindow) {
          stepVariationTag = 'fill';
        }

        // Smooth human breathing curve shared subtly across limbs
        const phraseBreath = Math.sin(stepIdx * 0.41) * 0.0045 * hum;
        const dynamicArc = 1 + Math.sin(stepIdx * 0.17) * 0.16 * dynProb;

        // Track whether closed hat on this step was swapped for an open-hat bark
        let openHatBarkThisStep = false;
        if (
          !inFillWindow &&
          rhythmProb > 0 &&
          (currentSub === stepsPerBeat - 1 ||
            (stepsPerBeat === 4 && currentSub === 2))
        ) {
          const chTrack = s.tracks.find((t) => t.id === 'hihat_closed');
          const ohTrack = s.tracks.find((t) => t.id === 'hihat_open');
          if (chTrack && ohTrack && !ohTrack.muted && (!anySolo || ohTrack.solo)) {
            const chStep = chTrack.steps[stepIdx % Math.max(1, chTrack.trackSteps)] ?? 0;
            const ohStep = ohTrack.steps[stepIdx % Math.max(1, ohTrack.trackSteps)] ?? 0;
            if (chStep > 0 && ohStep === 0 && Math.random() < rhythmProb * 0.18) {
              openHatBarkThisStep = true;
              stepVariationTag = stepVariationTag ?? 'rhythm';
            }
          }
        }

        for (const track of s.tracks) {
          if (track.muted) continue;
          if (anySolo && !track.solo) continue;

          const trackLen = Math.max(1, track.trackSteps);
          const trackStepIdx = stepIdx % trackLen;
          let velocity: StepVelocity = track.steps[trackStepIdx] ?? 0;
          let extraGainMod = 1.0;

          if (inFillWindow && clk.barPlan.fillType) {
            const fillLen = Math.max(1, stepsPerBar - clk.barPlan.fillStartStep);
            const fillStep = stepInBar - clk.barPlan.fillStartStep;
            const fillVel = getFillHit(clk.barPlan.fillType, track.id, fillStep, fillLen);

            if (track.id === 'hihat_closed') {
              // Real drummers lift off closed hats during a tom/snare fill
              velocity = 0;
            } else if (fillVel > 0) {
              velocity = fillVel;
            }
          } else {
            // Post-fill downbeat crash / open-hat accent on beat 1
            if (
              stepInBar === 0 &&
              clk.barPlan.crashOnBeatOne &&
              track.id === 'hihat_open'
            ) {
              velocity = 3;
              stepVariationTag = stepVariationTag ?? 'fill';
            }

            if (openHatBarkThisStep) {
              if (track.id === 'hihat_closed') velocity = 0;
              if (track.id === 'hihat_open') velocity = 2;
            }

            // Live rhythmic variations (non-destructive improvisation)
            if (rhythmProb > 0) {
              if (
                track.id === 'snare' &&
                velocity === 0 &&
                stepInBar > 0 &&
                (currentSub % 2 === 1 || (stepsPerBeat === 3 && currentSub === 2)) &&
                Math.random() < rhythmProb * 0.24
              ) {
                velocity = 1;
                extraGainMod *= 0.86;
                stepVariationTag = stepVariationTag ?? 'rhythm';
              } else if (
                track.id === 'kick' &&
                velocity === 0 &&
                (stepInBar === stepsPerBar - 1 ||
                  stepInBar === Math.floor(stepsPerBar / 2) - 1) &&
                Math.random() < rhythmProb * 0.22
              ) {
                velocity = 2;
                extraGainMod *= 0.88;
                stepVariationTag = stepVariationTag ?? 'rhythm';
              } else if (
                track.id === 'kick' &&
                velocity > 0 &&
                velocity < 3 &&
                stepInBar !== 0 &&
                currentSub !== 0 &&
                Math.random() < rhythmProb * 0.14
              ) {
                velocity = 0;
                stepVariationTag = stepVariationTag ?? 'rhythm';
              } else if (
                (track.id === 'clap' || track.id === 'tom_low') &&
                velocity === 0 &&
                currentSub === 2 &&
                track.steps.some((v) => v > 0) &&
                Math.random() < rhythmProb * 0.09
              ) {
                velocity = 1;
                stepVariationTag = stepVariationTag ?? 'rhythm';
              }
            }
          }

          if (velocity > 0) {
            // Dynamic variation can shift velocity layers organically
            if (dynProb > 0 && !inFillWindow) {
              if (track.id === 'snare' && velocity === 2 && Math.random() < dynProb * 0.16) {
                velocity = Math.random() < 0.5 ? 3 : 1;
                stepVariationTag = stepVariationTag ?? 'dynamic';
              } else if (track.id === 'ride' && velocity === 2 && Math.random() < dynProb * 0.22) {
                velocity = 3; // Ride bell accent
                stepVariationTag = stepVariationTag ?? 'dynamic';
              } else if (
                track.id === 'hihat_closed' &&
                velocity === 2 &&
                Math.random() < dynProb * 0.24
              ) {
                velocity = currentSub === 0 ? 3 : 1;
                stepVariationTag = stepVariationTag ?? 'dynamic';
              }
            }

            const baseVelGain =
              velocity === 3 ? 1.0 : velocity === 2 ? 0.72 : 0.27;

            let timingOffset = 0;
            let velScale = extraGainMod;
            let microPitch = 1.0;

            // Musical swing lilt (dynamic pull on swung upbeats)
            if (swingAmt > 0) {
              if (
                isSwungUpbeat &&
                (track.id === 'hihat_closed' ||
                  track.id === 'ride' ||
                  (track.id === 'snare' && velocity === 1))
              ) {
                velScale *= 1 - swingAmt * 0.3;
              } else if (
                currentSub === 0 &&
                (track.id === 'hihat_closed' || track.id === 'ride')
              ) {
                velScale *= 1 + swingAmt * 0.12;
              }
            }

            // Deep Drummer Humanize (pocket micro-timing + limb alternation + tone)
            if (hum > 0) {
              timingOffset += phraseBreath;

              if (track.id === 'snare') {
                if (velocity === 3) {
                  // Fat laid-back backbeat pocket
                  timingOffset += hum * 0.011 + (Math.random() * 2 - 1) * 0.004 * hum;
                  velScale *= 1 + (Math.random() * 2 - 1) * 0.14 * hum;
                } else if (velocity === 1) {
                  timingOffset += (Math.random() * 2 - 1) * 0.012 * hum;
                  velScale *= 1 + (Math.random() * 2 - 1) * 0.28 * hum;
                } else {
                  timingOffset += hum * 0.004 + (Math.random() * 2 - 1) * 0.007 * hum;
                  velScale *= 1 + (Math.random() * 2 - 1) * 0.2 * hum;
                }
              } else if (
                track.id === 'hihat_closed' ||
                track.id === 'hihat_open' ||
                track.id === 'ride'
              ) {
                const isStrongHand = currentSub % 2 === 0;
                const handDyn = isStrongHand ? 1 + 0.1 * hum : 1 - 0.18 * hum;
                const jitter = isStrongHand ? 0.0045 : 0.009;
                timingOffset += (Math.random() * 2 - 1) * jitter * hum;
                velScale *= handDyn * (1 + (Math.random() * 2 - 1) * 0.2 * hum);
              } else if (track.id === 'kick') {
                if (currentSub % 2 === 1) {
                  timingOffset -= 0.0025 * hum;
                }
                timingOffset += (Math.random() * 2 - 1) * 0.0042 * hum;
                velScale *= 1 + (Math.random() * 2 - 1) * 0.14 * hum;
              } else {
                timingOffset += (Math.random() * 2 - 1) * 0.008 * hum;
                velScale *= 1 + (Math.random() * 2 - 1) * 0.22 * hum;
              }

              microPitch *=
                1 +
                (Math.random() * 2 - 1) * 0.014 * hum +
                (velocity === 3 ? 0.006 * hum : velocity === 1 ? -0.009 * hum : 0);
            }

            // Random Dynamic Variations (expressive velocity arcs & per-hit color)
            if (dynProb > 0) {
              const hitDynRange = track.id === 'kick' ? 0.18 : 0.3;
              const hitMod = 1 + (Math.random() * 2 - 1) * hitDynRange * dynProb;
              velScale *= dynamicArc * hitMod;
              microPitch *= 1 + (Math.random() * 2 - 1) * 0.012 * dynProb;
              if (!stepVariationTag && Math.abs(hitMod - 1) > 0.14) {
                stepVariationTag = 'dynamic';
              }
            }

            const triggerTime = Math.max(
              ctx.currentTime + 0.002,
              clk.nextStepTime + timingOffset
            );

            audioEngine.triggerDrum(
              triggerTime,
              s.drumKit,
              track.id,
              track.volume * baseVelGain * velScale * s.drumMasterVolume,
              velocity,
              microPitch
            );
          }
        }
      }

      clk.visualQueue.push({
        time: clk.nextStepTime,
        beat: currentBeat,
        sub: currentSub,
        bar: currentBar + 1,
        step: displayStep,
        isGapMuted,
        variationTag: stepVariationTag,
      });

      // Advance unified master clock step with phase-locked musical Swing
      const baseStepDur = 60 / curBpm / stepsPerBeat;
      let stepDur = baseStepDur;
      if (s.swing > 0) {
        const swingRatio = (s.swing / 100) * 0.48; // 66% -> ~2:1 exact triplet ratio
        if (stepsPerBeat === 2) {
          stepDur =
            currentSub % 2 === 0
              ? baseStepDur * (1 + swingRatio)
              : baseStepDur * (1 - swingRatio);
        } else if (stepsPerBeat === 4) {
          if (s.swingDivision === '1/8') {
            // True 8th-note shuffle feel across each 4-step beat (zero tempo drift)
            stepDur =
              currentSub < 2
                ? baseStepDur * (1 + swingRatio)
                : baseStepDur * (1 - swingRatio);
          } else {
            // Classic 16th-note swing (MPC/house pocket)
            stepDur =
              currentSub % 2 === 0
                ? baseStepDur * (1 + swingRatio)
                : baseStepDur * (1 - swingRatio);
          }
        } else if (stepsPerBeat === 3) {
          // Gentle lilt for triplet meters
          if (currentSub === 0) stepDur = baseStepDur * (1 + swingRatio * 0.32);
          else if (currentSub === 2) stepDur = baseStepDur * (1 - swingRatio * 0.32);
        }
      }

      clk.nextStepTime += stepDur;
      clk.globalStep += 1;
    }
  }, [setBpm]);

  // Keep activeBpm synced immediately when BPM changes
  useEffect(() => {
    if (stateRef.current.trainer.mode !== 'ramp' || !clockRef.current.running) {
      clockRef.current.activeBpm = bpm;
    }
  }, [bpm]);

  // Prewarm selected drum kit whenever it changes
  useEffect(() => {
    if (clockRef.current.running) {
      audioEngine.prewarmDrumKit(drumKit);
    }
  }, [drumKit]);

  // Clean phase-locked resync whenever a preset is loaded or meter/subdivision changes
  const prevResetKeyRef = useRef(clockResetKey);
  useEffect(() => {
    if (prevResetKeyRef.current === clockResetKey) return;
    prevResetKeyRef.current = clockResetKey;

    const clk = clockRef.current;
    clk.activeBpm = stateRef.current.bpm;
    clk.manualFillArmed = false;

    if (clk.running) {
      const ctx = audioEngine.ensureContext();
      audioEngine.prewarmDrumKit(stateRef.current.drumKit);
      clk.globalStep = 0;
      clk.visualQueue = [];
      clk.nextStepTime = ctx.currentTime + 0.04;
      setLive({
        isPlaying: true,
        currentBeat: 0,
        currentSub: 0,
        currentBar: 1,
        currentStep: 0,
        isGapMuted: false,
        variationTag: null,
        fillArmed: false,
      });
      schedulerTick();
    }
  }, [clockResetKey, schedulerTick]);

  const stop = useCallback(() => {
    const clk = clockRef.current;
    clk.running = false;
    clk.manualFillArmed = false;
    if (clk.timerId) clearInterval(clk.timerId);
    if (clk.rafId) cancelAnimationFrame(clk.rafId);
    clk.visualQueue = [];
    setIsPlaying(false);
    setLive({
      isPlaying: false,
      currentBeat: -1,
      currentSub: 0,
      currentBar: 1,
      currentStep: -1,
      isGapMuted: false,
      variationTag: null,
      fillArmed: false,
    });
  }, []);

  const start = useCallback(() => {
    const ctx = audioEngine.ensureContext();
    audioEngine.prewarmDrumKit(stateRef.current.drumKit);
    audioEngine.prewarmMetronomeBuffers();

    const clk = clockRef.current;
    if (clk.timerId) clearInterval(clk.timerId);
    if (clk.rafId) cancelAnimationFrame(clk.rafId);

    const initialBpm =
      stateRef.current.trainer.mode === 'ramp'
        ? stateRef.current.trainer.rampStartBpm
        : stateRef.current.bpm;

    if (stateRef.current.trainer.mode === 'ramp') {
      setBpm(initialBpm);
    }

    const startTime = ctx.currentTime + 0.045;
    clk.running = true;
    clk.activeBpm = initialBpm;
    clk.nextStepTime = startTime;
    clk.globalStep = 0;
    clk.visualQueue = [];
    clk.manualFillArmed = false;
    clk.barPlan = {
      fillType: null,
      fillStartStep: 0,
      hadFillThisBar: false,
      crashOnBeatOne: false,
    };

    setIsPlaying(true);

    schedulerTick();
    clk.timerId = setInterval(schedulerTick, lookaheadIntervalMs);

    const drawLoop = () => {
      if (!clk.running) return;
      const now = audioEngine.currentTime;

      let latest: VisualTickEvent | null = null;
      while (clk.visualQueue.length > 0 && clk.visualQueue[0].time <= now + 0.01) {
        latest = clk.visualQueue.shift() ?? null;
      }

      if (latest) {
        setLive({
          isPlaying: true,
          currentBeat: latest.beat,
          currentSub: latest.sub,
          currentBar: latest.bar,
          isGapMuted: latest.isGapMuted,
          currentStep: latest.step,
          variationTag: latest.variationTag,
          fillArmed: clk.manualFillArmed,
        });
      }

      clk.rafId = requestAnimationFrame(drawLoop);
    };
    clk.rafId = requestAnimationFrame(drawLoop);
  }, [schedulerTick, setBpm]);

  const togglePlay = useCallback(() => {
    if (clockRef.current.running) {
      stop();
    } else {
      start();
    }
  }, [start, stop]);

  useEffect(() => {
    return () => {
      const clk = clockRef.current;
      clk.running = false;
      if (clk.timerId) clearInterval(clk.timerId);
      if (clk.rafId) cancelAnimationFrame(clk.rafId);
    };
  }, []);

  return {
    isPlaying,
    live,
    start,
    stop,
    togglePlay,
    triggerManualFill,
  };
}
