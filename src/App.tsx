import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Grid3X3,
  BookOpen,
  Play,
  Square,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
} from 'lucide-react';
import { audioEngine } from './audio/sampleEngine';
import {
  KIT_LABELS,
  PRESET_STYLES,
  buildTracksFromPreset,
  createEmptyTracks,
  getDefaultImpulseForKit,
} from './audio/presets';
import {
  getStepsPerBeatForSubdivision,
  useKronoScheduler,
} from './hooks/useKronoScheduler';
import { MetronomeConsole } from './components/MetronomeConsole';
import { DrumMachine } from './components/DrumMachine';
import { PresetLibrary } from './components/PresetLibrary';
import {
  BeatAccent,
  CustomVoiceEntry,
  DrumKitId,
  DrumTrack,
  DrumTrackId,
  MetronomeConfig,
  PresetStyle,
  RoomImpulseId,
  SavedUserPattern,
  Subdivision,
  SwingDivision,
  TempoTrainerConfig,
} from './types/audio';

const SAVED_STORAGE_KEY = 'krono.savedPatterns.v1';
const WORKSPACE_STORAGE_KEY = 'krono.workspace.v1';
const UI_PANELS_STORAGE_KEY = 'krono.uiPanels.v1';

type MobileTab = 'metronomo' | 'drum' | 'preset';

interface UiPanelsState {
  soundOpen: boolean;
  trainerOpen: boolean;
  kitGrooveOpen: boolean;
  presetsOpen: boolean;
}

interface PersistedWorkspace {
  bpm: number;
  metronome: MetronomeConfig;
  trainer: TempoTrainerConfig;
  drumEnabled: boolean;
  drumKit: DrumKitId;
  drumMasterVolume: number;
  barMultiplier: 1 | 2;
  stepCount: number;
  swing: number;
  swingDivision: SwingDivision;
  humanize: number;
  dynamicVariation: number;
  rhythmVariation: number;
  roomLevel: number;
  roomImpulse: RoomImpulseId;
  customVoices: Partial<Record<DrumTrackId, CustomVoiceEntry>>;
  tracks: DrumTrack[];
  activePresetId: string | null;
}

function buildDefaultAccents(beats: number): BeatAccent[] {
  return Array.from({ length: beats }, (_, i) => (i === 0 ? 'accent' : 'normal'));
}

function buildInitialWorkspace(): PersistedWorkspace {
  const initialPreset = PRESET_STYLES[0];
  const spb = getStepsPerBeatForSubdivision(initialPreset.subdivision);
  const fallback: PersistedWorkspace = {
    bpm: initialPreset.bpm,
    metronome: {
      enabled: true,
      volume: 0.8,
      kit: 'woodblock',
      beatsPerBar: initialPreset.beatsPerBar,
      beatUnit: initialPreset.beatUnit,
      subdivision: initialPreset.subdivision,
      beatAccents: buildDefaultAccents(initialPreset.beatsPerBar),
    },
    trainer: {
      mode: 'fixed',
      rampStartBpm: initialPreset.bpm,
      rampTargetBpm: Math.min(300, initialPreset.bpm + 24),
      rampStepBpm: 4,
      rampEveryBars: 4,
      gapPlayBars: 2,
      gapMuteBars: 2,
    },
    drumEnabled: true,
    drumKit: initialPreset.kit,
    drumMasterVolume: 0.9,
    barMultiplier: initialPreset.stepCount > initialPreset.beatsPerBar * spb ? 2 : 1,
    stepCount: initialPreset.stepCount,
    swing: initialPreset.swing,
    swingDivision: initialPreset.swingDivision ?? '1/16',
    humanize: initialPreset.humanize ?? 35,
    dynamicVariation: initialPreset.dynamicVariation ?? 0,
    rhythmVariation: initialPreset.rhythmVariation ?? 0,
    roomLevel: initialPreset.roomLevel ?? 40,
    roomImpulse: getDefaultImpulseForKit(initialPreset.kit),
    customVoices: {},
    tracks: buildTracksFromPreset(initialPreset),
    activePresetId: initialPreset.id,
  };

  try {
    const raw = localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedWorkspace>;
    if (!parsed || !Array.isArray(parsed.tracks) || !parsed.metronome) {
      return fallback;
    }

    // Keep only catalog-backed custom voices across reloads (local files cannot be persisted as File)
    const restoredCustom: Partial<Record<DrumTrackId, CustomVoiceEntry>> = {};
    if (parsed.customVoices) {
      for (const [voice, entry] of Object.entries(parsed.customVoices)) {
        if (entry && entry.source === 'catalog' && entry.path) {
          restoredCustom[voice as DrumTrackId] = entry;
        }
      }
    }

    return {
      ...fallback,
      ...parsed,
      metronome: {
        ...fallback.metronome,
        ...parsed.metronome,
        beatAccents: Array.isArray(parsed.metronome.beatAccents)
          ? parsed.metronome.beatAccents
          : buildDefaultAccents(parsed.metronome.beatsPerBar ?? fallback.metronome.beatsPerBar),
      },
      trainer: {
        ...fallback.trainer,
        ...(parsed.trainer ?? {}),
      },
      customVoices: restoredCustom,
      tracks: parsed.tracks,
    };
  } catch {
    return fallback;
  }
}

function buildInitialUiPanels(trainerMode: TempoTrainerConfig['mode']): UiPanelsState {
  const defaults: UiPanelsState = {
    soundOpen: false,
    trainerOpen: trainerMode !== 'fixed',
    kitGrooveOpen: false,
    presetsOpen: true,
  };
  try {
    const raw = localStorage.getItem(UI_PANELS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<UiPanelsState>;
    return {
      soundOpen: typeof parsed.soundOpen === 'boolean' ? parsed.soundOpen : defaults.soundOpen,
      trainerOpen:
        trainerMode !== 'fixed'
          ? true
          : typeof parsed.trainerOpen === 'boolean'
            ? parsed.trainerOpen
            : defaults.trainerOpen,
      kitGrooveOpen:
        typeof parsed.kitGrooveOpen === 'boolean'
          ? parsed.kitGrooveOpen
          : defaults.kitGrooveOpen,
      presetsOpen:
        typeof parsed.presetsOpen === 'boolean' ? parsed.presetsOpen : defaults.presetsOpen,
    };
  } catch {
    return defaults;
  }
}

export default function App() {
  const [initialWs] = useState<PersistedWorkspace>(() => buildInitialWorkspace());

  const [bpm, setBpm] = useState<number>(initialWs.bpm);
  const [metronome, setMetronome] = useState<MetronomeConfig>(initialWs.metronome);
  const [trainer, setTrainer] = useState<TempoTrainerConfig>(initialWs.trainer);
  const [drumEnabled, setDrumEnabled] = useState<boolean>(initialWs.drumEnabled);
  const [drumKit, setDrumKit] = useState<DrumKitId>(initialWs.drumKit);
  const [drumMasterVolume, setDrumMasterVolume] = useState<number>(
    initialWs.drumMasterVolume
  );
  const [barMultiplier, setBarMultiplier] = useState<1 | 2>(initialWs.barMultiplier);
  const [stepCount, setStepCount] = useState<number>(initialWs.stepCount);
  const [swing, setSwing] = useState<number>(initialWs.swing);
  const [swingDivision, setSwingDivision] = useState<SwingDivision>(
    initialWs.swingDivision
  );
  const [humanize, setHumanize] = useState<number>(initialWs.humanize);
  const [dynamicVariation, setDynamicVariation] = useState<number>(
    initialWs.dynamicVariation
  );
  const [rhythmVariation, setRhythmVariation] = useState<number>(
    initialWs.rhythmVariation
  );
  const [roomLevel, setRoomLevel] = useState<number>(initialWs.roomLevel);
  const [roomImpulse, setRoomImpulse] = useState<RoomImpulseId>(initialWs.roomImpulse);
  const [customVoices, setCustomVoices] = useState<
    Partial<Record<DrumTrackId, CustomVoiceEntry>>
  >(initialWs.customVoices);
  const [tracks, setTracks] = useState<DrumTrack[]>(initialWs.tracks);
  const [activePresetId, setActivePresetId] = useState<string | null>(
    initialWs.activePresetId
  );
  const [clockResetKey, setClockResetKey] = useState<number>(0);
  const [mobileTab, setMobileTab] = useState<MobileTab>('metronomo');

  const [uiPanels, setUiPanels] = useState<UiPanelsState>(() =>
    buildInitialUiPanels(initialWs.trainer.mode)
  );

  const preferredSimpleSubRef = useRef<Subdivision>(
    initialWs.metronome.beatUnit === 8 && initialWs.metronome.beatsPerBar >= 6
      ? '1/16'
      : initialWs.metronome.subdivision
  );
  const metronomeRef = useRef(metronome);
  metronomeRef.current = metronome;
  const stepCountRef = useRef(stepCount);
  stepCountRef.current = stepCount;
  const barMultiplierRef = useRef(barMultiplier);
  barMultiplierRef.current = barMultiplier;

  useEffect(() => {
    audioEngine.setRoomLevel(roomLevel);
  }, [roomLevel]);

  // Restore any persisted catalog WAV voices & room IR cleanly upon first user gesture
  const hydratedAudioRef = useRef(false);
  const syncAudioOverridesNow = useCallback(
    (
      voicesToLoad: Partial<Record<DrumTrackId, CustomVoiceEntry>>,
      impulseId: RoomImpulseId
    ) => {
      void audioEngine.setRoomImpulse(impulseId);
      for (const [voice, entry] of Object.entries(voicesToLoad)) {
        if (entry?.source === 'catalog' && entry.path) {
          void audioEngine.loadCatalogSampleForVoice(
            voice as DrumTrackId,
            entry.path
          );
        }
      }
    },
    []
  );

  useEffect(() => {
    if (hydratedAudioRef.current) return;
    const onFirstGesture = () => {
      if (hydratedAudioRef.current) return;
      hydratedAudioRef.current = true;
      syncAudioOverridesNow(customVoices, roomImpulse);
    };
    window.addEventListener('pointerdown', onFirstGesture, { once: true });
    window.addEventListener('keydown', onFirstGesture, { once: true });
    return () => {
      window.removeEventListener('pointerdown', onFirstGesture);
      window.removeEventListener('keydown', onFirstGesture);
    };
  }, [customVoices, roomImpulse, syncAudioOverridesNow]);

  // Persist workspace state cleanly to localStorage
  useEffect(() => {
    try {
      const serializableCustom: Partial<Record<DrumTrackId, CustomVoiceEntry>> = {};
      for (const [v, entry] of Object.entries(customVoices)) {
        if (entry && entry.source === 'catalog' && entry.path) {
          serializableCustom[v as DrumTrackId] = entry;
        }
      }
      const payload: PersistedWorkspace = {
        bpm,
        metronome,
        trainer,
        drumEnabled,
        drumKit,
        drumMasterVolume,
        barMultiplier,
        stepCount,
        swing,
        swingDivision,
        humanize,
        dynamicVariation,
        rhythmVariation,
        roomLevel,
        roomImpulse,
        customVoices: serializableCustom,
        tracks,
        activePresetId,
      };
      localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [
    bpm,
    metronome,
    trainer,
    drumEnabled,
    drumKit,
    drumMasterVolume,
    barMultiplier,
    stepCount,
    swing,
    swingDivision,
    humanize,
    dynamicVariation,
    rhythmVariation,
    roomLevel,
    roomImpulse,
    customVoices,
    tracks,
    activePresetId,
  ]);

  useEffect(() => {
    try {
      localStorage.setItem(UI_PANELS_STORAGE_KEY, JSON.stringify(uiPanels));
    } catch {
      // Ignore storage errors
    }
  }, [uiPanels]);

  const [savedPatterns, setSavedPatterns] = useState<SavedUserPattern[]>(() => {
    try {
      const raw = localStorage.getItem(SAVED_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(savedPatterns));
    } catch {
      // Ignore storage quota errors
    }
  }, [savedPatterns]);

  const { isPlaying, live, togglePlay } = useKronoScheduler({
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
  });

  // Spacebar toggles master transport (works even after dragging range sliders)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        (e.target instanceof HTMLInputElement && e.target.type !== 'range') ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [togglePlay]);

  const handleChangeMetronome = useCallback(
    (updater: (prev: MetronomeConfig) => MetronomeConfig) => {
      const curr = metronomeRef.current;
      const next = updater(curr);
      const meterChanged =
        next.beatsPerBar !== curr.beatsPerBar || next.beatUnit !== curr.beatUnit;
      const subChanged = next.subdivision !== curr.subdivision;

      const isCompoundNext = next.beatUnit === 8 && next.beatsPerBar >= 6;
      const wasCompoundPrev = curr.beatUnit === 8 && curr.beatsPerBar >= 6;

      let resolvedSub = next.subdivision;
      if (subChanged && !isCompoundNext) {
        preferredSimpleSubRef.current = next.subdivision;
      } else if (meterChanged && !subChanged) {
        if (isCompoundNext) {
          if (next.beatsPerBar >= 9) {
            resolvedSub = '1/4';
          } else if (resolvedSub === '1/16' || resolvedSub === '5') {
            resolvedSub = '1/8';
          }
        } else if (wasCompoundPrev) {
          resolvedSub = preferredSimpleSubRef.current;
        }
      }

      const finalMetronome: MetronomeConfig = {
        ...next,
        subdivision: resolvedSub,
      };
      setMetronome(finalMetronome);

      if (meterChanged || subChanged) {
        const prevGridLen = stepCountRef.current;
        const stepsPerBeat = getStepsPerBeatForSubdivision(resolvedSub);
        const singleBarLen = finalMetronome.beatsPerBar * stepsPerBeat;
        const nextBars: 1 | 2 =
          singleBarLen * barMultiplierRef.current > 64 ? 1 : barMultiplierRef.current;
        const nextGridLen = Math.min(64, singleBarLen * nextBars);

        setBarMultiplier(nextBars);
        setStepCount(nextGridLen);
        setActivePresetId(null);
        setTracks((currTracks) =>
          currTracks.map((t) => {
            const nextSteps = [...t.steps];
            if (nextBars === 2 && singleBarLen <= 32) {
              const bar2Empty = nextSteps
                .slice(singleBarLen, singleBarLen * 2)
                .every((v) => v === 0);
              if (bar2Empty) {
                for (let i = 0; i < singleBarLen; i++) {
                  nextSteps[singleBarLen + i] = nextSteps[i] ?? 0;
                }
              }
            }
            // Preserve custom polyrhythmic lengths on tracks that differed from the global grid
            const isSynced = t.trackSteps === prevGridLen;
            return {
              ...t,
              steps: nextSteps,
              trackSteps: isSynced ? nextGridLen : Math.min(64, t.trackSteps),
            };
          })
        );
        setClockResetKey((k) => k + 1);
      }
    },
    []
  );

  const handleSetCustomVoice = useCallback(
    (voice: DrumTrackId, entry: CustomVoiceEntry | null) => {
      setCustomVoices((prev) => {
        const next = { ...prev };
        if (entry) {
          next[voice] = entry;
        } else {
          delete next[voice];
        }
        return next;
      });
    },
    []
  );

  const handleClearAllCustomVoices = useCallback(() => {
    audioEngine.clearAllCustomSamples();
    setCustomVoices({});
  }, []);

  const handleChangeDrumKit = useCallback((kit: DrumKitId) => {
    // Switching kits clears per-voice overrides so every drum matches the newly chosen kit
    audioEngine.clearAllCustomSamples();
    setCustomVoices({});
    setDrumKit(kit);
    setActivePresetId(null);
  }, []);

  const handleChangeRoomImpulse = useCallback((ir: RoomImpulseId) => {
    setRoomImpulse(ir);
    void audioEngine.setRoomImpulse(ir);
  }, []);

  const handleSelectPreset = useCallback((preset: PresetStyle) => {
    const spb = getStepsPerBeatForSubdivision(preset.subdivision);
    const presetBars: 1 | 2 =
      preset.stepCount > preset.beatsPerBar * spb ? 2 : 1;
    const defaultIr = getDefaultImpulseForKit(preset.kit);

    audioEngine.ensureContext();
    audioEngine.clearAllCustomSamples();
    audioEngine.prewarmDrumKit(preset.kit);
    void audioEngine.setRoomImpulse(defaultIr);
    hydratedAudioRef.current = true;

    if (preset.beatUnit !== 8 || preset.beatsPerBar < 6) {
      preferredSimpleSubRef.current = preset.subdivision;
    }

    setCustomVoices({});
    setBpm(preset.bpm);
    setTrainer((prev) =>
      prev.mode === 'ramp' ? { ...prev, mode: 'fixed' } : prev
    );
    setDrumKit(preset.kit);
    setRoomImpulse(defaultIr);
    setBarMultiplier(presetBars);
    setStepCount(preset.stepCount);
    setSwing(preset.swing);
    setSwingDivision(
      preset.swingDivision ?? (preset.subdivision === '1/8' ? '1/8' : '1/16')
    );
    setHumanize(preset.humanize ?? 25);
    setDynamicVariation(preset.dynamicVariation ?? 0);
    setRhythmVariation(preset.rhythmVariation ?? 0);
    setRoomLevel(preset.roomLevel ?? 35);
    setTracks(buildTracksFromPreset(preset));
    setDrumEnabled(true);
    setActivePresetId(preset.id);
    setMetronome((prev) => ({
      ...prev,
      beatsPerBar: preset.beatsPerBar,
      beatUnit: preset.beatUnit,
      subdivision: preset.subdivision,
      beatAccents: buildDefaultAccents(preset.beatsPerBar),
    }));
    setClockResetKey((k) => k + 1);
  }, []);

  const handleStepPreset = useCallback(
    (dir: -1 | 1) => {
      const idx = PRESET_STYLES.findIndex((p) => p.id === activePresetId);
      const nextIdx =
        idx < 0
          ? 0
          : (idx + dir + PRESET_STYLES.length) % PRESET_STYLES.length;
      handleSelectPreset(PRESET_STYLES[nextIdx]);
    },
    [activePresetId, handleSelectPreset]
  );

  const handleChangeBarMultiplier = useCallback(
    (nextBars: 1 | 2) => {
      const curr = metronomeRef.current;
      const prevGridLen = stepCountRef.current;
      const stepsPerBeat = getStepsPerBeatForSubdivision(curr.subdivision);
      const singleBarLen = curr.beatsPerBar * stepsPerBeat;
      const nextCount = Math.min(64, singleBarLen * nextBars);
      setBarMultiplier(nextBars);
      setStepCount(nextCount);
      setActivePresetId(null);
      setTracks((prev) =>
        prev.map((t) => {
          const nextSteps = [...t.steps];
          if (nextSteps.length < 64) {
            while (nextSteps.length < 64) nextSteps.push(0);
          }
          if (nextBars === 2 && singleBarLen <= 32) {
            const bar2Empty = nextSteps
              .slice(singleBarLen, singleBarLen * 2)
              .every((v) => v === 0);
            if (bar2Empty) {
              for (let i = 0; i < singleBarLen; i++) {
                nextSteps[singleBarLen + i] = nextSteps[i] ?? 0;
              }
            }
          }
          const isSynced = t.trackSteps === prevGridLen;
          return {
            ...t,
            steps: nextSteps,
            trackSteps: isSynced ? nextCount : Math.min(64, t.trackSteps),
          };
        })
      );
    },
    []
  );

  const handleSavePattern = useCallback(
    (name: string) => {
      const serializableCustom: Partial<Record<DrumTrackId, CustomVoiceEntry>> = {};
      for (const [v, entry] of Object.entries(customVoices)) {
        if (entry && entry.source === 'catalog' && entry.path) {
          serializableCustom[v as DrumTrackId] = entry;
        }
      }
      const entry: SavedUserPattern = {
        id: `pat-${Date.now()}`,
        name,
        createdAt: Date.now(),
        bpm,
        swing,
        swingDivision,
        humanize,
        dynamicVariation,
        rhythmVariation,
        roomLevel,
        roomImpulse,
        customVoices: serializableCustom,
        stepCount,
        kit: drumKit,
        beatsPerBar: metronome.beatsPerBar,
        beatUnit: metronome.beatUnit,
        subdivision: metronome.subdivision,
        tracks: tracks.map((t) => ({ ...t, steps: [...t.steps] })),
      };
      setSavedPatterns((prev) => [entry, ...prev]);
    },
    [
      bpm,
      swing,
      swingDivision,
      humanize,
      dynamicVariation,
      rhythmVariation,
      roomLevel,
      roomImpulse,
      customVoices,
      stepCount,
      drumKit,
      metronome.beatsPerBar,
      metronome.beatUnit,
      metronome.subdivision,
      tracks,
    ]
  );

  const handleLoadSaved = useCallback(
    (saved: SavedUserPattern) => {
      const resolvedSub = saved.subdivision ?? metronomeRef.current.subdivision;
      const spb = getStepsPerBeatForSubdivision(resolvedSub);
      const nextImpulse = saved.roomImpulse ?? getDefaultImpulseForKit(saved.kit);
      const nextCustom: Partial<Record<DrumTrackId, CustomVoiceEntry>> = {};
      if (saved.customVoices) {
        for (const [v, entry] of Object.entries(saved.customVoices)) {
          if (entry && entry.source === 'catalog' && entry.path) {
            nextCustom[v as DrumTrackId] = entry;
          }
        }
      }

      audioEngine.ensureContext();
      audioEngine.clearAllCustomSamples();
      audioEngine.prewarmDrumKit(saved.kit);
      syncAudioOverridesNow(nextCustom, nextImpulse);
      hydratedAudioRef.current = true;

      if (saved.beatUnit !== 8 || saved.beatsPerBar < 6) {
        preferredSimpleSubRef.current = resolvedSub;
      }

      setCustomVoices(nextCustom);
      setBpm(saved.bpm);
      setTrainer((prev) =>
        prev.mode === 'ramp' ? { ...prev, mode: 'fixed' } : prev
      );
      setSwing(saved.swing);
      if (saved.swingDivision) setSwingDivision(saved.swingDivision);
      if (typeof saved.humanize === 'number') setHumanize(saved.humanize);
      setDynamicVariation(saved.dynamicVariation ?? 0);
      setRhythmVariation(saved.rhythmVariation ?? 0);
      if (typeof saved.roomLevel === 'number') setRoomLevel(saved.roomLevel);
      setRoomImpulse(nextImpulse);
      setStepCount(saved.stepCount);
      setDrumKit(saved.kit);
      setTracks(
        saved.tracks.map((t) => ({
          ...t,
          steps: t.steps
            .slice(0, 64)
            .concat(new Array(64).fill(0))
            .slice(0, 64) as DrumTrack['steps'],
        }))
      );
      setDrumEnabled(true);
      setActivePresetId(null);
      setBarMultiplier(saved.stepCount > saved.beatsPerBar * spb ? 2 : 1);
      setMetronome((prev) => ({
        ...prev,
        beatsPerBar: saved.beatsPerBar,
        beatUnit: saved.beatUnit,
        subdivision: resolvedSub,
        beatAccents: buildDefaultAccents(saved.beatsPerBar),
      }));
      setClockResetKey((k) => k + 1);
    },
    [syncAudioOverridesNow]
  );

  const handleDeleteSaved = useCallback((id: string) => {
    setSavedPatterns((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const handleExportCurrent = useCallback(() => {
    const serializableCustom: Partial<Record<DrumTrackId, CustomVoiceEntry>> = {};
    for (const [v, entry] of Object.entries(customVoices)) {
      if (entry && entry.source === 'catalog' && entry.path) {
        serializableCustom[v as DrumTrackId] = entry;
      }
    }
    const payload: SavedUserPattern = {
      id: `export-${Date.now()}`,
      name: activePresetId
        ? PRESET_STYLES.find((p) => p.id === activePresetId)?.name ?? 'KRONO Pattern'
        : 'KRONO Pattern',
      createdAt: Date.now(),
      bpm,
      swing,
      swingDivision,
      humanize,
      dynamicVariation,
      rhythmVariation,
      roomLevel,
      roomImpulse,
      customVoices: serializableCustom,
      stepCount,
      kit: drumKit,
      beatsPerBar: metronome.beatsPerBar,
      beatUnit: metronome.beatUnit,
      subdivision: metronome.subdivision,
      tracks,
    };
    return JSON.stringify(payload, null, 2);
  }, [
    activePresetId,
    bpm,
    swing,
    swingDivision,
    humanize,
    dynamicVariation,
    rhythmVariation,
    roomLevel,
    roomImpulse,
    customVoices,
    stepCount,
    drumKit,
    metronome.beatsPerBar,
    metronome.beatUnit,
    metronome.subdivision,
    tracks,
  ]);

  const handleImportJson = useCallback(
    (raw: string): boolean => {
      try {
        const parsed = JSON.parse(raw) as Partial<SavedUserPattern>;
        if (!parsed || !Array.isArray(parsed.tracks)) return false;

        const currMetro = metronomeRef.current;
        const nextStepCount =
          typeof parsed.stepCount === 'number'
            ? Math.max(4, Math.min(64, parsed.stepCount))
            : 16;

        const base = createEmptyTracks(nextStepCount);
        const merged = base.map((def) => {
          const match = parsed.tracks?.find((t) => t.id === def.id);
          if (!match) return def;
          return {
            ...def,
            volume: typeof match.volume === 'number' ? match.volume : def.volume,
            muted: Boolean(match.muted),
            solo: Boolean(match.solo),
            trackSteps:
              typeof match.trackSteps === 'number'
                ? Math.max(3, Math.min(64, match.trackSteps))
                : nextStepCount,
            steps: Array.isArray(match.steps)
              ? (match.steps
                  .slice(0, 64)
                  .concat(new Array(64).fill(0))
                  .slice(0, 64) as DrumTrack['steps'])
              : def.steps,
          };
        });

        const nextBeats =
          typeof parsed.beatsPerBar === 'number'
            ? Math.max(1, Math.min(16, parsed.beatsPerBar))
            : currMetro.beatsPerBar;
        const nextUnit: 4 | 8 | 16 =
          parsed.beatUnit === 4 || parsed.beatUnit === 8 || parsed.beatUnit === 16
            ? parsed.beatUnit
            : currMetro.beatUnit;
        const nextSub = parsed.subdivision ?? currMetro.subdivision;
        const spb = getStepsPerBeatForSubdivision(nextSub);
        const nextKit = parsed.kit ?? drumKit;
        const nextIr = parsed.roomImpulse ?? getDefaultImpulseForKit(nextKit);
        const nextCustom: Partial<Record<DrumTrackId, CustomVoiceEntry>> = {};
        if (parsed.customVoices) {
          for (const [v, entry] of Object.entries(parsed.customVoices)) {
            if (entry && entry.source === 'catalog' && entry.path) {
              nextCustom[v as DrumTrackId] = entry;
            }
          }
        }

        audioEngine.ensureContext();
        audioEngine.clearAllCustomSamples();
        audioEngine.prewarmDrumKit(nextKit);
        syncAudioOverridesNow(nextCustom, nextIr);
        hydratedAudioRef.current = true;

        if (nextUnit !== 8 || nextBeats < 6) {
          preferredSimpleSubRef.current = nextSub;
        }

        if (typeof parsed.bpm === 'number') {
          setBpm(Math.max(20, Math.min(300, parsed.bpm)));
        }
        setTrainer((prev) =>
          prev.mode === 'ramp' ? { ...prev, mode: 'fixed' } : prev
        );
        if (typeof parsed.swing === 'number') {
          setSwing(Math.max(0, Math.min(75, parsed.swing)));
        }
        if (parsed.swingDivision === '1/8' || parsed.swingDivision === '1/16') {
          setSwingDivision(parsed.swingDivision);
        }
        if (typeof parsed.humanize === 'number') {
          setHumanize(Math.max(0, Math.min(100, parsed.humanize)));
        }
        setDynamicVariation(
          typeof parsed.dynamicVariation === 'number'
            ? Math.max(0, Math.min(100, parsed.dynamicVariation))
            : 0
        );
        setRhythmVariation(
          typeof parsed.rhythmVariation === 'number'
            ? Math.max(0, Math.min(100, parsed.rhythmVariation))
            : 0
        );
        if (typeof parsed.roomLevel === 'number') {
          setRoomLevel(Math.max(0, Math.min(100, parsed.roomLevel)));
        }
        setRoomImpulse(nextIr);
        setCustomVoices(nextCustom);
        setStepCount(nextStepCount);
        setBarMultiplier(nextStepCount > nextBeats * spb ? 2 : 1);
        if (parsed.kit) {
          setDrumKit(parsed.kit);
        }
        setMetronome((prev) => ({
          ...prev,
          beatsPerBar: nextBeats,
          beatUnit: nextUnit,
          subdivision: nextSub,
          beatAccents: buildDefaultAccents(nextBeats),
        }));
        setTracks(merged);
        setDrumEnabled(true);
        setActivePresetId(null);
        setClockResetKey((k) => k + 1);
        return true;
      } catch {
        return false;
      }
    },
    [drumKit, syncAudioOverridesNow]
  );

  const navigateToSection = (section: MobileTab) => {
    setMobileTab(section);
    if (section === 'preset') {
      setUiPanels((p) => ({ ...p, presetsOpen: true }));
    }
    const anchor =
      section === 'metronomo'
        ? '#metronomo'
        : section === 'drum'
          ? '#sequencer'
          : '#preset';
    requestAnimationFrame(() => {
      document.querySelector(anchor)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const activePreset = PRESET_STYLES.find((p) => p.id === activePresetId);

  return (
    <div className="min-h-screen bg-[#08090C] cyber-grid-bg text-[#E6EDF3] flex flex-col">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 h-14 md:h-16 border-b border-white/10 bg-[#08090C]/92 backdrop-blur-md">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <a
            href="#metronomo"
            className="font-display text-xl font-bold tracking-[0.18em] text-white whitespace-nowrap shrink-0 hover:text-[#00F0FF] transition-colors"
          >
            KRONO
          </a>

          {/* Zone 2: Concise single-line navigation links */}
          <nav
            aria-label="Sezioni principali"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-400"
          >
            <button
              type="button"
              onClick={() => navigateToSection('metronomo')}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Metronomo
            </button>
            <button
              type="button"
              onClick={() => navigateToSection('drum')}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sequencer
            </button>
            <button
              type="button"
              onClick={() => navigateToSection('preset')}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Stili & Preset
            </button>
          </nav>

          {/* Zone 3: Primary transport action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={togglePlay}
              className={`min-h-[38px] px-4 py-1.5 rounded-md text-xs font-display font-semibold tracking-wider flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isPlaying
                  ? 'bg-[#FF2A6D] text-white hover:bg-[#FF2A6D]/90'
                  : 'bg-[#00F0FF] text-[#08090C] hover:bg-[#33F3FF]'
              }`}
            >
              {isPlaying ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>Ferma · {bpm} BPM</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Avvia · {bpm} BPM</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Unified Studio Workspace */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-5 pb-20 md:pb-8 flex flex-col gap-4">
        {/* Unified Quick Style & Session Bar: Connects Presets, Kit, BPM & Views */}
        <div className="border border-white/10 bg-[#0F1218] rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => handleStepPreset(-1)}
                title="Stile precedente"
                aria-label="Stile precedente"
                className="w-8 h-8 rounded border border-white/12 bg-[#08090C] text-slate-300 hover:text-[#00F0FF] hover:border-[#00F0FF]/50 flex items-center justify-center cursor-pointer transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleStepPreset(1)}
                title="Stile successivo"
                aria-label="Stile successivo"
                className="w-8 h-8 rounded border border-white/12 bg-[#08090C] text-slate-300 hover:text-[#00F0FF] hover:border-[#00F0FF]/50 flex items-center justify-center cursor-pointer transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <select
              value={activePresetId ?? '__custom__'}
              aria-label="Seleziona Stile Preimpostato rapido"
              onChange={(e) => {
                const chosen = PRESET_STYLES.find((p) => p.id === e.target.value);
                if (chosen) handleSelectPreset(chosen);
              }}
              className="h-8 max-w-[240px] sm:max-w-[280px] px-2.5 rounded border border-white/12 bg-[#08090C] text-xs font-semibold text-white focus:border-[#00F0FF] outline-none cursor-pointer truncate"
            >
              {!activePresetId && (
                <option value="__custom__">Pattern Personalizzato</option>
              )}
              {PRESET_STYLES.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.bpm} BPM · {p.beatsPerBar}/{p.beatUnit})
                </option>
              ))}
            </select>

            <span className="hidden lg:inline text-xs font-mono-tabular text-slate-400 truncate">
              <span className="text-slate-600 mr-2">·</span>
              {activePreset ? activePreset.genre : 'Custom'}
              <span className="text-slate-600 mx-2">·</span>
              Kit {KIT_LABELS[drumKit]}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() =>
                setMetronome((p) => ({ ...p, enabled: !p.enabled }))
              }
              className={`md:hidden min-h-[32px] px-2 rounded border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                metronome.enabled
                  ? 'bg-[#00F0FF]/12 border-[#00F0FF]/45 text-[#00F0FF]'
                  : 'bg-[#08090C] border-white/10 text-slate-400'
              }`}
            >
              Click
            </button>
            <button
              type="button"
              onClick={() => setDrumEnabled((v) => !v)}
              className={`md:hidden min-h-[32px] px-2 rounded border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                drumEnabled
                  ? 'bg-[#00F0FF]/12 border-[#00F0FF]/45 text-[#00F0FF]'
                  : 'bg-[#08090C] border-white/10 text-slate-400'
              }`}
            >
              Drum
            </button>

            <button
              type="button"
              onClick={() =>
                setUiPanels((prev) => ({ ...prev, kitGrooveOpen: !prev.kitGrooveOpen }))
              }
              className={`hidden md:flex min-h-[32px] px-2.5 rounded border text-xs font-medium items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                uiPanels.kitGrooveOpen
                  ? 'bg-[#00F0FF]/12 border-[#00F0FF]/50 text-[#00F0FF]'
                  : 'bg-[#08090C] border-white/10 text-slate-300 hover:text-white'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Kit & Groove</span>
            </button>

            <button
              type="button"
              onClick={() => navigateToSection('preset')}
              className="min-h-[32px] px-2.5 rounded border border-white/10 bg-[#08090C] text-xs font-medium text-slate-300 hover:border-[#00F0FF]/50 hover:text-[#00F0FF] transition-colors cursor-pointer whitespace-nowrap"
            >
              Catalogo ({PRESET_STYLES.length})
            </button>
          </div>
        </div>

        {/* Section 1: Metronome Console */}
        <div className={mobileTab === 'metronomo' ? 'block' : 'hidden md:block'}>
          <MetronomeConsole
            bpm={bpm}
            onChangeBpm={setBpm}
            metronome={metronome}
            onChangeMetronome={handleChangeMetronome}
            trainer={trainer}
            onChangeTrainer={setTrainer}
            live={live}
            onTogglePlay={togglePlay}
            drumEnabled={drumEnabled}
            onToggleDrumEnabled={() => setDrumEnabled((v) => !v)}
            soundOpen={uiPanels.soundOpen}
            onToggleSoundOpen={() =>
              setUiPanels((p) => ({ ...p, soundOpen: !p.soundOpen }))
            }
            trainerOpen={uiPanels.trainerOpen}
            onSetTrainerOpen={(open) =>
              setUiPanels((p) => ({ ...p, trainerOpen: open }))
            }
          />
        </div>

        {/* Section 2: Drum Machine & Step Sequencer */}
        <div className={mobileTab === 'drum' ? 'block' : 'hidden md:block'}>
          <DrumMachine
            drumEnabled={drumEnabled}
            onToggleDrumEnabled={() => setDrumEnabled((v) => !v)}
            drumKit={drumKit}
            onChangeDrumKit={handleChangeDrumKit}
            drumMasterVolume={drumMasterVolume}
            onChangeDrumMasterVolume={setDrumMasterVolume}
            stepCount={stepCount}
            barMultiplier={barMultiplier}
            onChangeBarMultiplier={handleChangeBarMultiplier}
            beatsPerBar={metronome.beatsPerBar}
            beatUnit={metronome.beatUnit}
            subdivision={metronome.subdivision}
            stepsPerBeat={getStepsPerBeatForSubdivision(metronome.subdivision)}
            swing={swing}
            onChangeSwing={setSwing}
            swingDivision={swingDivision}
            onChangeSwingDivision={setSwingDivision}
            humanize={humanize}
            onChangeHumanize={setHumanize}
            dynamicVariation={dynamicVariation}
            onChangeDynamicVariation={setDynamicVariation}
            rhythmVariation={rhythmVariation}
            onChangeRhythmVariation={setRhythmVariation}
            roomLevel={roomLevel}
            onChangeRoomLevel={setRoomLevel}
            roomImpulse={roomImpulse}
            onChangeRoomImpulse={handleChangeRoomImpulse}
            customVoices={customVoices}
            onSetCustomVoice={handleSetCustomVoice}
            onClearAllCustomVoices={handleClearAllCustomVoices}
            tracks={tracks}
            onChangeTracks={(updater) => {
              setActivePresetId(null);
              setTracks(updater);
            }}
            currentStep={live.currentStep}
            isPlaying={isPlaying}
            onSavePattern={handleSavePattern}
            kitGrooveOpen={uiPanels.kitGrooveOpen}
            onToggleKitGrooveOpen={() =>
              setUiPanels((p) => ({ ...p, kitGrooveOpen: !p.kitGrooveOpen }))
            }
          />
        </div>

        {/* Section 3: Collapsible Style & Saved Patterns Library */}
        <div className={mobileTab === 'preset' ? 'block' : 'hidden md:block'}>
          <PresetLibrary
            presets={PRESET_STYLES}
            activePresetId={activePresetId}
            onSelectPreset={(preset) => {
              handleSelectPreset(preset);
              setMobileTab('drum');
            }}
            savedPatterns={savedPatterns}
            onLoadSaved={(saved) => {
              handleLoadSaved(saved);
              setMobileTab('drum');
            }}
            onDeleteSaved={handleDeleteSaved}
            onExportCurrent={handleExportCurrent}
            onImportJson={handleImportJson}
            isOpen={uiPanels.presetsOpen}
            onToggleOpen={() =>
              setUiPanels((p) => ({ ...p, presetsOpen: !p.presetsOpen }))
            }
            forceExpandedOnMobile={mobileTab === 'preset'}
          />
        </div>
      </main>

      {/* Desktop Quiet Footer */}
      <footer className="hidden md:block border-t border-white/8 py-4 px-6">
        <div className="max-w-7xl mx-auto flex items-center justify-between text-xs text-slate-500">
          <span>KRONO · Metronomo & Drum Machine</span>
          <span>Spazio: Avvia/Ferma · T: Tap Tempo · 0-9 / +/-: Tastierino BPM</span>
        </div>
      </footer>

      {/* Mobile Compact Bottom Tab Bar (56px, strictly <= 15% mobile viewport height) */}
      <nav
        aria-label="Navigazione Mobile"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-[#08090C]/95 backdrop-blur-md border-t border-white/12 grid grid-cols-3"
      >
        <button
          type="button"
          onClick={() => setMobileTab('metronomo')}
          className={`flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
            mobileTab === 'metronomo' ? 'text-[#00F0FF]' : 'text-slate-400'
          }`}
        >
          <Activity className="w-5 h-5" />
          <span className="text-[10px] font-medium">Metronomo</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileTab('drum')}
          className={`flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
            mobileTab === 'drum' ? 'text-[#00F0FF]' : 'text-slate-400'
          }`}
        >
          <Grid3X3 className="w-5 h-5" />
          <span className="text-[10px] font-medium">Sequencer</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileTab('preset')}
          className={`flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
            mobileTab === 'preset' ? 'text-[#00F0FF]' : 'text-slate-400'
          }`}
        >
          <BookOpen className="w-5 h-5" />
          <span className="text-[10px] font-medium">Stili & Preset</span>
        </button>
      </nav>
    </div>
  );
}
