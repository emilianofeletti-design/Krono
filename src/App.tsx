import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Grid3X3,
  BookOpen,
  Play,
  Square,
} from 'lucide-react';
import { audioEngine } from './audio/sampleEngine';
import {
  PRESET_STYLES,
  buildTracksFromPreset,
  createEmptyTracks,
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
  DrumKitId,
  DrumTrack,
  MetronomeConfig,
  PresetStyle,
  SavedUserPattern,
  SwingDivision,
  TempoTrainerConfig,
} from './types/audio';

const SAVED_STORAGE_KEY = 'krono.savedPatterns.v1';

type MobileTab = 'metronomo' | 'drum' | 'preset';

function buildDefaultAccents(beats: number): BeatAccent[] {
  return Array.from({ length: beats }, (_, i) => (i === 0 ? 'accent' : 'normal'));
}

export default function App() {
  const initialPreset = PRESET_STYLES[0];

  const [bpm, setBpm] = useState<number>(initialPreset.bpm);
  const [metronome, setMetronome] = useState<MetronomeConfig>({
    enabled: true,
    volume: 0.8,
    kit: 'woodblock',
    beatsPerBar: initialPreset.beatsPerBar,
    beatUnit: initialPreset.beatUnit,
    subdivision: initialPreset.subdivision,
    beatAccents: buildDefaultAccents(initialPreset.beatsPerBar),
  });

  const [trainer, setTrainer] = useState<TempoTrainerConfig>({
    mode: 'fixed',
    rampStartBpm: 90,
    rampTargetBpm: 140,
    rampStepBpm: 4,
    rampEveryBars: 4,
    gapPlayBars: 2,
    gapMuteBars: 2,
  });

  const [drumEnabled, setDrumEnabled] = useState<boolean>(true);
  const [drumKit, setDrumKit] = useState<DrumKitId>(initialPreset.kit);
  const [drumMasterVolume, setDrumMasterVolume] = useState<number>(0.9);
  const [barMultiplier, setBarMultiplier] = useState<1 | 2>(() => {
    const spb = getStepsPerBeatForSubdivision(initialPreset.subdivision);
    return initialPreset.stepCount > initialPreset.beatsPerBar * spb ? 2 : 1;
  });
  const [stepCount, setStepCount] = useState<number>(initialPreset.stepCount);
  const [swing, setSwing] = useState<number>(initialPreset.swing);
  const [swingDivision, setSwingDivision] = useState<SwingDivision>(
    initialPreset.swingDivision ?? '1/16'
  );
  const [humanize, setHumanize] = useState<number>(initialPreset.humanize ?? 35);
  const [dynamicVariation, setDynamicVariation] = useState<number>(
    initialPreset.dynamicVariation ?? 0
  );
  const [rhythmVariation, setRhythmVariation] = useState<number>(
    initialPreset.rhythmVariation ?? 0
  );
  const [roomLevel, setRoomLevel] = useState<number>(initialPreset.roomLevel ?? 40);
  const [tracks, setTracks] = useState<DrumTrack[]>(() =>
    buildTracksFromPreset(initialPreset)
  );
  const [activePresetId, setActivePresetId] = useState<string | null>(
    initialPreset.id
  );
  const [clockResetKey, setClockResetKey] = useState<number>(0);
  const [mobileTab, setMobileTab] = useState<MobileTab>('metronomo');

  useEffect(() => {
    audioEngine.setRoomLevel(roomLevel);
  }, [roomLevel]);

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

  // Spacebar toggles master transport
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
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
      const next = updater(metronome);
      const meterChanged =
        next.beatsPerBar !== metronome.beatsPerBar ||
        next.beatUnit !== metronome.beatUnit;
      const subChanged = next.subdivision !== metronome.subdivision;

      // When switching to compound /8 meters (6/8, 7/8, 9/8, 12/8), default overly dense subdivisions
      // so the step grid stays musical (e.g. 6/8 -> 12 steps, 7/8 -> 14 steps, 12/8 -> 12 steps)
      let resolvedSub = next.subdivision;
      if (meterChanged && !subChanged && next.beatUnit === 8) {
        if (next.beatsPerBar >= 9) {
          resolvedSub = '1/4';
        } else if (resolvedSub === '1/16' || resolvedSub === '5') {
          resolvedSub = '1/8';
        }
      }

      const finalMetronome: MetronomeConfig = {
        ...next,
        subdivision: resolvedSub,
      };
      setMetronome(finalMetronome);

      if (meterChanged || subChanged) {
        const stepsPerBeat = getStepsPerBeatForSubdivision(resolvedSub);
        const nextBars: 1 | 2 =
          finalMetronome.beatsPerBar * stepsPerBeat * barMultiplier > 64
            ? 1
            : barMultiplier;
        const nextGridLen = Math.min(
          64,
          finalMetronome.beatsPerBar * stepsPerBeat * nextBars
        );
        setBarMultiplier(nextBars);
        setStepCount(nextGridLen);
        setActivePresetId(null);
        setTracks((currTracks) =>
          currTracks.map((t) => ({
            ...t,
            trackSteps: nextGridLen,
          }))
        );
        setClockResetKey((k) => k + 1);
      }
    },
    [metronome, barMultiplier]
  );

  const handleSelectPreset = useCallback((preset: PresetStyle) => {
    const spb = getStepsPerBeatForSubdivision(preset.subdivision);
    const presetBars: 1 | 2 =
      preset.stepCount > preset.beatsPerBar * spb ? 2 : 1;
    audioEngine.ensureContext();
    audioEngine.prewarmDrumKit(preset.kit);
    setBpm(preset.bpm);
    setTrainer((prev) =>
      prev.mode === 'ramp' ? { ...prev, mode: 'fixed' } : prev
    );
    setDrumKit(preset.kit);
    setBarMultiplier(presetBars);
    setStepCount(preset.stepCount);
    setSwing(preset.swing);
    setSwingDivision(preset.swingDivision ?? (preset.subdivision === '1/8' ? '1/8' : '1/16'));
    setHumanize(preset.humanize ?? 25);
    if (typeof preset.dynamicVariation === 'number') {
      setDynamicVariation(preset.dynamicVariation);
    }
    if (typeof preset.rhythmVariation === 'number') {
      setRhythmVariation(preset.rhythmVariation);
    }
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

  const handleChangeBarMultiplier = useCallback(
    (nextBars: 1 | 2) => {
      const stepsPerBeat = getStepsPerBeatForSubdivision(metronome.subdivision);
      const singleBarLen = metronome.beatsPerBar * stepsPerBeat;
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
          return {
            ...t,
            steps: nextSteps,
            trackSteps: nextCount,
          };
        })
      );
    },
    [metronome.beatsPerBar, metronome.subdivision]
  );

  const handleSavePattern = useCallback(
    (name: string) => {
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
      const resolvedSub = saved.subdivision ?? metronome.subdivision;
      const spb = getStepsPerBeatForSubdivision(resolvedSub);
      audioEngine.ensureContext();
      audioEngine.prewarmDrumKit(saved.kit);
      setBpm(saved.bpm);
      setTrainer((prev) =>
        prev.mode === 'ramp' ? { ...prev, mode: 'fixed' } : prev
      );
      setSwing(saved.swing);
      if (saved.swingDivision) setSwingDivision(saved.swingDivision);
      if (typeof saved.humanize === 'number') setHumanize(saved.humanize);
      if (typeof saved.dynamicVariation === 'number') {
        setDynamicVariation(saved.dynamicVariation);
      }
      if (typeof saved.rhythmVariation === 'number') {
        setRhythmVariation(saved.rhythmVariation);
      }
      if (typeof saved.roomLevel === 'number') setRoomLevel(saved.roomLevel);
      setStepCount(saved.stepCount);
      setDrumKit(saved.kit);
      setTracks(
        saved.tracks.map((t) => ({
          ...t,
          steps: t.steps.slice(0, 64).concat(new Array(64).fill(0)).slice(0, 64) as DrumTrack['steps'],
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
    [metronome.subdivision]
  );

  const handleDeleteSaved = useCallback((id: string) => {
    setSavedPatterns((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const handleExportCurrent = useCallback(() => {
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
              ? (match.steps.slice(0, 64).concat(new Array(64).fill(0)).slice(0, 64) as DrumTrack['steps'])
              : def.steps,
          };
        });

        const nextBeats =
          typeof parsed.beatsPerBar === 'number'
            ? Math.max(1, Math.min(16, parsed.beatsPerBar))
            : metronome.beatsPerBar;
        const nextUnit: 4 | 8 | 16 =
          parsed.beatUnit === 4 || parsed.beatUnit === 8 || parsed.beatUnit === 16
            ? parsed.beatUnit
            : metronome.beatUnit;
        const nextSub = parsed.subdivision ?? metronome.subdivision;
        const spb = getStepsPerBeatForSubdivision(nextSub);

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
        if (typeof parsed.dynamicVariation === 'number') {
          setDynamicVariation(Math.max(0, Math.min(100, parsed.dynamicVariation)));
        }
        if (typeof parsed.rhythmVariation === 'number') {
          setRhythmVariation(Math.max(0, Math.min(100, parsed.rhythmVariation)));
        }
        if (typeof parsed.roomLevel === 'number') {
          setRoomLevel(Math.max(0, Math.min(100, parsed.roomLevel)));
        }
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
    [metronome.beatsPerBar, metronome.beatUnit, metronome.subdivision]
  );

  return (
    <div className="min-h-screen bg-[#08090C] cyber-grid-bg text-[#E6EDF3] flex flex-col">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 h-13 md:h-16 border-b border-white/10 bg-[#08090C]/90 backdrop-blur-md">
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
            <a
              href="#metronomo"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Metronomo
            </a>
            <a
              href="#sequencer"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Drum Machine
            </a>
            <a
              href="#preset"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Stili Preimpostati
            </a>
          </nav>

          {/* Zone 3: 1 primary action */}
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

      {/* Main Studio Workspace */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 pb-20 md:pb-10 flex flex-col gap-6">
        {/* Mobile Tabbed View vs Desktop Unified Workstation */}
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
          />
        </div>

        <div className={mobileTab === 'drum' ? 'block' : 'hidden md:block'}>
          <DrumMachine
            drumEnabled={drumEnabled}
            onToggleDrumEnabled={() => setDrumEnabled((v) => !v)}
            drumKit={drumKit}
            onChangeDrumKit={setDrumKit}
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
            tracks={tracks}
            onChangeTracks={(updater) => {
              setActivePresetId(null);
              setTracks(updater);
            }}
            currentStep={live.currentStep}
            isPlaying={isPlaying}
            onSavePattern={handleSavePattern}
          />
        </div>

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
          />
        </div>
      </main>

      {/* Desktop Quiet Footer */}
      <footer className="hidden md:block border-t border-white/8 py-5 px-6">
        <div className="max-w-7xl mx-auto flex items-center justify-between text-xs text-slate-500">
          <span>KRONO · Metronomo & Drum Machine</span>
          <span>Spazio: Avvia/Ferma · T: Tap Tempo · 0-9 / +/-: Tastierino BPM</span>
        </div>
      </footer>

      {/* Mobile Compact Bottom Tab Bar (<= 56px, well under 15% mobile height cap) */}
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
          <span className="text-[10px] font-medium">Drum Machine</span>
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
