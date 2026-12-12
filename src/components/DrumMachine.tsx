import React, { useEffect, useRef, useState } from 'react';
import {
  Shuffle,
  Trash2,
  BookmarkPlus,
  Volume2,
  Layers,
  Minus,
  Plus,
  Upload,
  RotateCcw,
  Library,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Loader2,
} from 'lucide-react';
import { audioEngine } from '../audio/sampleEngine';
import { DRUM_KIT_OPTIONS, KIT_LABELS } from '../audio/presets';
import {
  FREE_SAMPLE_CATALOG,
  FreeCatalogSample,
  ROOM_IMPULSE_CATALOG,
} from '../audio/realSampleManifest';
import {
  CustomVoiceEntry,
  DrumKitId,
  DrumTrack,
  DrumTrackId,
  RoomImpulseId,
  StepVelocity,
  Subdivision,
  SwingDivision,
} from '../types/audio';
import { FreeSampleBrowserModal } from './FreeSampleBrowserModal';

const CATALOG_BY_VOICE: Record<DrumTrackId, FreeCatalogSample[]> = {
  kick: FREE_SAMPLE_CATALOG.filter((s) => s.voice === 'kick'),
  snare: FREE_SAMPLE_CATALOG.filter((s) => s.voice === 'snare'),
  hihat_closed: FREE_SAMPLE_CATALOG.filter((s) => s.voice === 'hihat_closed'),
  hihat_open: FREE_SAMPLE_CATALOG.filter((s) => s.voice === 'hihat_open'),
  clap: FREE_SAMPLE_CATALOG.filter((s) => s.voice === 'clap'),
  tom_low: FREE_SAMPLE_CATALOG.filter((s) => s.voice === 'tom_low'),
  tom_mid: FREE_SAMPLE_CATALOG.filter((s) => s.voice === 'tom_mid'),
  ride: FREE_SAMPLE_CATALOG.filter((s) => s.voice === 'ride'),
};

interface DrumMachineProps {
  drumEnabled: boolean;
  onToggleDrumEnabled: () => void;
  drumKit: DrumKitId;
  onChangeDrumKit: (kit: DrumKitId) => void;
  drumMasterVolume: number;
  onChangeDrumMasterVolume: (vol: number) => void;
  stepCount: number;
  barMultiplier: 1 | 2;
  onChangeBarMultiplier: (bars: 1 | 2) => void;
  beatsPerBar: number;
  beatUnit: 4 | 8 | 16;
  subdivision: Subdivision;
  stepsPerBeat: number;
  swing: number;
  onChangeSwing: (swing: number) => void;
  swingDivision: SwingDivision;
  onChangeSwingDivision: (div: SwingDivision) => void;
  humanize: number;
  onChangeHumanize: (humanize: number) => void;
  dynamicVariation: number;
  onChangeDynamicVariation: (val: number) => void;
  rhythmVariation: number;
  onChangeRhythmVariation: (val: number) => void;
  roomLevel: number;
  onChangeRoomLevel: (room: number) => void;
  roomImpulse: RoomImpulseId;
  onChangeRoomImpulse: (ir: RoomImpulseId) => void;
  customVoices: Partial<Record<DrumTrackId, CustomVoiceEntry>>;
  onSetCustomVoice: (voice: DrumTrackId, entry: CustomVoiceEntry | null) => void;
  onClearAllCustomVoices: () => void;
  tracks: DrumTrack[];
  onChangeTracks: React.Dispatch<React.SetStateAction<DrumTrack[]>>;
  currentStep: number;
  isPlaying: boolean;
  onSavePattern: (name: string) => void;
  kitGrooveOpen: boolean;
  onToggleKitGrooveOpen: () => void;
}

type BrushMode = 'cycle' | 'normal' | 'accent' | 'ghost';

export const DrumMachine: React.FC<DrumMachineProps> = ({
  drumEnabled,
  onToggleDrumEnabled,
  drumKit,
  onChangeDrumKit,
  drumMasterVolume,
  onChangeDrumMasterVolume,
  stepCount,
  barMultiplier,
  onChangeBarMultiplier,
  beatsPerBar,
  beatUnit,
  subdivision,
  stepsPerBeat,
  swing,
  onChangeSwing,
  swingDivision,
  onChangeSwingDivision,
  humanize,
  onChangeHumanize,
  dynamicVariation,
  onChangeDynamicVariation,
  rhythmVariation,
  onChangeRhythmVariation,
  roomLevel,
  onChangeRoomLevel,
  roomImpulse,
  onChangeRoomImpulse,
  customVoices,
  onSetCustomVoice,
  onClearAllCustomVoices,
  tracks,
  onChangeTracks,
  currentStep,
  isPlaying,
  onSavePattern,
  kitGrooveOpen,
  onToggleKitGrooveOpen,
}) => {
  const [brush, setBrush] = useState<BrushMode>('cycle');
  const [mobilePage, setMobilePage] = useState(0);
  const [desktopPage, setDesktopPage] = useState(0);
  const [autoFollow, setAutoFollow] = useState(true);
  const [showSavePrompt, setShowSavePrompt] = useState(false);
  const [saveName, setSaveName] = useState('');
  const [polyrhythmOpen, setPolyrhythmOpen] = useState(false);
  const [loadingVoices, setLoadingVoices] = useState<Record<string, boolean>>({});
  const [browserModalOpen, setBrowserModalOpen] = useState(false);
  const [browserTrack, setBrowserTrack] = useState<DrumTrackId>('snare');
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const uploadTargetTrackRef = useRef<DrumTrackId | null>(null);
  const voiceSwitchTokenRef = useRef<Record<string, number>>({});

  const openSampleBrowser = (trackId: DrumTrackId) => {
    setBrowserTrack(trackId);
    setBrowserModalOpen(true);
  };

  const mobileTotalPages = Math.max(1, Math.ceil(stepCount / 8));
  const desktopTotalPages = Math.max(1, Math.ceil(stepCount / 16));

  useEffect(() => {
    if (mobilePage >= mobileTotalPages) setMobilePage(0);
    if (desktopPage >= desktopTotalPages) setDesktopPage(0);
  }, [mobilePage, mobileTotalPages, desktopPage, desktopTotalPages]);

  useEffect(() => {
    if (!isPlaying || !autoFollow || currentStep < 0) return;
    const nextMobPage = Math.floor(currentStep / 8);
    const nextDeskPage = Math.floor(currentStep / 16);
    if (nextMobPage < mobileTotalPages) setMobilePage(nextMobPage);
    if (nextDeskPage < desktopTotalPages) setDesktopPage(nextDeskPage);
  }, [isPlaying, autoFollow, currentStep, mobileTotalPages, desktopTotalPages]);

  const brushVelocity: StepVelocity =
    brush === 'accent' ? 3 : brush === 'ghost' ? 1 : 2;

  const auditionVoice = (
    voice: DrumTrackId,
    vol: number,
    velOverride?: StepVelocity,
    kitOverride?: DrumKitId
  ) => {
    const activeKit = kitOverride ?? drumKit;
    const activeVel: 1 | 2 | 3 =
      (velOverride ?? brushVelocity) === 1
        ? 1
        : (velOverride ?? brushVelocity) === 3
          ? 3
          : 2;
    const ctx = audioEngine.ensureContext();
    audioEngine.prewarmDrumKit(activeKit);
    const velScale = activeVel === 3 ? 1.0 : activeVel === 1 ? 0.34 : 0.74;

    const fire = () => {
      audioEngine.triggerDrum(
        ctx.currentTime + 0.005,
        activeKit,
        voice,
        vol * velScale * drumMasterVolume,
        activeVel
      );
    };

    if (
      audioEngine.hasCustomSample(voice) ||
      audioEngine.hasRealVoiceLoaded(activeKit, voice, activeVel)
    ) {
      fire();
      return;
    }

    void Promise.race([
      audioEngine.ensureVoiceLoaded(activeKit, voice, activeVel),
      new Promise<void>((resolve) => setTimeout(resolve, 350)),
    ]).then(fire);
  };

  const handleSelectKit = (kitId: DrumKitId) => {
    onChangeDrumKit(kitId);
    audioEngine.ensureContext();
    audioEngine.prewarmDrumKit(kitId);
    if (!isPlaying) {
      void audioEngine
        .ensureVoiceLoaded(kitId, 'snare', 2)
        .then(() => auditionVoice('snare', 0.85, 2, kitId));
    }
  };

  const triggerSampleUpload = (voice: DrumTrackId) => {
    uploadTargetTrackRef.current = voice;
    uploadInputRef.current?.click();
  };

  const handleCustomSampleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const target = uploadTargetTrackRef.current;
    e.target.value = '';
    if (!file || !target) return;
    const ok = await audioEngine.loadCustomSample(target, file);
    if (ok) {
      onSetCustomVoice(target, { name: file.name, source: 'local' });
      auditionVoice(target, 0.9, 2);
    }
  };

  const handleResetCustomSample = (voice: DrumTrackId) => {
    voiceSwitchTokenRef.current[voice] = (voiceSwitchTokenRef.current[voice] ?? 0) + 1;
    audioEngine.clearCustomSample(voice);
    setLoadingVoices((prev) => {
      const copy = { ...prev };
      delete copy[voice];
      return copy;
    });
    onSetCustomVoice(voice, null);
  };

  const getTrackSampleSlotInfo = (voice: DrumTrackId) => {
    const list = CATALOG_BY_VOICE[voice];
    const currName = customVoices[voice]?.name;
    if (!currName) return { index: 0, total: list.length };
    const foundIdx = list.findIndex((item) => item.name === currName);
    return { index: foundIdx >= 0 ? foundIdx + 1 : 0, total: list.length };
  };

  const cycleTrackSample = async (voice: DrumTrackId, dir: -1 | 1) => {
    const list = CATALOG_BY_VOICE[voice];
    if (list.length === 0) return;

    const totalSlots = list.length + 1; // 0 = Kit Default, 1..N = Free Catalog Samples
    const currName = customVoices[voice]?.name;
    const foundIdx = currName ? list.findIndex((item) => item.name === currName) : -1;
    const currSlot = foundIdx >= 0 ? foundIdx + 1 : 0;
    const nextSlot = (currSlot + dir + totalSlots) % totalSlots;

    const token = (voiceSwitchTokenRef.current[voice] ?? 0) + 1;
    voiceSwitchTokenRef.current[voice] = token;
    audioEngine.ensureContext();
    const trackVol = tracks.find((t) => t.id === voice)?.volume ?? 0.85;

    if (nextSlot === 0) {
      audioEngine.clearCustomSample(voice);
      setLoadingVoices((prev) => ({ ...prev, [voice]: false }));
      onSetCustomVoice(voice, null);
      if (!isPlaying) {
        auditionVoice(voice, trackVol, 2);
      }
      return;
    }

    const targetItem = list[nextSlot - 1];
    onSetCustomVoice(voice, {
      name: targetItem.name,
      source: 'catalog',
      path: targetItem.path,
    });
    setLoadingVoices((prev) => ({ ...prev, [voice]: true }));

    const lookaheadSlot = (nextSlot + dir + totalSlots) % totalSlots;
    if (lookaheadSlot > 0) {
      audioEngine.prefetchCatalogSample(list[lookaheadSlot - 1].path);
    }

    const ok = await audioEngine.loadCatalogSampleForVoice(voice, targetItem.path);
    if (voiceSwitchTokenRef.current[voice] !== token) return;

    setLoadingVoices((prev) => ({ ...prev, [voice]: false }));
    if (ok && !isPlaying) {
      auditionVoice(voice, trackVol, 2);
    }
  };

  const handleStepClick = (trackId: DrumTrackId, stepIdx: number) => {
    const target = tracks.find((t) => t.id === trackId);
    if (!target) return;

    const curr = target.steps[stepIdx] ?? 0;
    let nextVal: StepVelocity = 0;

    if (brush === 'cycle') {
      if (curr === 0) nextVal = 2;
      else if (curr === 2) nextVal = 3;
      else if (curr === 3) nextVal = 1;
      else nextVal = 0;
    } else if (brush === 'normal') {
      nextVal = curr === 2 ? 0 : 2;
    } else if (brush === 'accent') {
      nextVal = curr === 3 ? 0 : 3;
    } else {
      nextVal = curr === 1 ? 0 : 1;
    }

    onChangeTracks((prev) =>
      prev.map((track) => {
        if (track.id !== trackId) return track;
        const nextSteps = [...track.steps];
        nextSteps[stepIdx] = nextVal;
        return { ...track, steps: nextSteps };
      })
    );

    if (!isPlaying && nextVal > 0) {
      auditionVoice(trackId, target.volume, nextVal);
    }
  };

  const toggleMute = (id: DrumTrackId) => {
    onChangeTracks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, muted: !t.muted } : t))
    );
  };

  const toggleSolo = (id: DrumTrackId) => {
    onChangeTracks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, solo: !t.solo } : t))
    );
  };

  const setTrackVolume = (id: DrumTrackId, vol: number) => {
    onChangeTracks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, volume: vol } : t))
    );
  };

  const setTrackLength = (id: DrumTrackId, len: number) => {
    const clamped = Math.max(3, Math.min(64, len));
    onChangeTracks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, trackSteps: clamped } : t))
    );
  };

  const handleClearAll = () => {
    onChangeTracks((prev) =>
      prev.map((t) => ({
        ...t,
        steps: new Array(64).fill(0) as StepVelocity[],
        muted: false,
        solo: false,
      }))
    );
  };

  const handleRandomize = () => {
    onChangeTracks((prev) =>
      prev.map((track) => {
        const nextSteps = new Array(64).fill(0) as StepVelocity[];
        const len = track.trackSteps;
        for (let i = 0; i < len; i++) {
          const isDownbeat = i % stepsPerBeat === 0;
          const isBackbeat = i % (stepsPerBeat * 2) === stepsPerBeat;
          const isOffbeat =
            stepsPerBeat >= 2 && i % stepsPerBeat === Math.floor(stepsPerBeat / 2);
          const r = Math.random();

          if (track.id === 'kick') {
            if (i === 0) nextSteps[i] = 3;
            else if (isDownbeat && r < 0.55) nextSteps[i] = 3;
            else if (!isBackbeat && r < 0.22) nextSteps[i] = 2;
          } else if (track.id === 'snare') {
            if (isBackbeat && r < 0.88) nextSteps[i] = 3;
            else if (!isDownbeat && r < 0.22) nextSteps[i] = 1;
          } else if (track.id === 'hihat_closed') {
            if (i % 2 === 0 && r < 0.8) nextSteps[i] = 2;
            else if (r < 0.35) nextSteps[i] = 1;
          } else if (track.id === 'hihat_open') {
            if (isOffbeat && r < 0.22) nextSteps[i] = 2;
          } else if (track.id === 'clap') {
            if (isBackbeat && r < 0.35) nextSteps[i] = 2;
          } else if (track.id === 'tom_low' || track.id === 'tom_mid') {
            if (i > len - 5 && r < 0.28) nextSteps[i] = 2;
          } else if (track.id === 'ride') {
            if (isDownbeat && r < 0.25) nextSteps[i] = 2;
          }
        }
        return { ...track, steps: nextSteps };
      })
    );
  };

  const handleSaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = saveName.trim();
    if (!trimmed) return;
    onSavePattern(trimmed);
    setSaveName('');
    setShowSavePrompt(false);
  };

  const renderStepCell = (
    track: DrumTrack,
    stepIdx: number,
    isActiveStep: boolean
  ) => {
    const beyondTrackLen = stepIdx >= track.trackSteps;
    const effectiveIdx = stepIdx % Math.max(1, track.trackSteps);
    const vel = track.steps[effectiveIdx] ?? 0;
    const isBeatStart = stepIdx % stepsPerBeat === 0;

    return (
      <button
        key={stepIdx}
        type="button"
        disabled={beyondTrackLen}
        onClick={() => handleStepClick(track.id, stepIdx)}
        aria-label={`${track.name} step ${stepIdx + 1}: livello ${vel}`}
        className={`relative min-h-[42px] w-full rounded-[5px] border flex flex-col justify-end p-1 transition-all duration-75 ${
          beyondTrackLen
            ? 'bg-[#08090C]/30 border-white/[0.04] opacity-25 cursor-not-allowed'
            : isActiveStep
              ? 'border-white/75 bg-[#1C2331] shadow-[0_0_12px_rgba(0,240,255,0.22)] cursor-pointer'
              : isBeatStart
                ? 'border-white/15 bg-[#121620] hover:border-[#00F0FF]/50 cursor-pointer'
                : 'border-white/8 bg-[#0A0C10] hover:border-[#00F0FF]/40 cursor-pointer'
        }`}
      >
        <div
          className={`w-full rounded-[2px] transition-all duration-75 ${
            vel === 3
              ? 'h-6.5 bg-[#FF2A6D] shadow-[0_0_8px_rgba(255,42,109,0.45)]'
              : vel === 2
                ? 'h-4 bg-[#00F0FF] shadow-[0_0_6px_rgba(0,240,255,0.35)]'
                : vel === 1
                  ? 'h-2 bg-[#00F0FF]/45'
                  : 'h-1 bg-white/[0.06]'
          }`}
        />
      </button>
    );
  };

  const mobStart = mobilePage * 8;
  const mobEnd = Math.min(stepCount, mobStart + 8);
  const mobIndices = Array.from({ length: mobEnd - mobStart }, (_, i) => mobStart + i);

  const deskStart = desktopPage * 16;
  const deskEnd = Math.min(stepCount, deskStart + 16);
  const deskIndices = Array.from({ length: deskEnd - deskStart }, (_, i) => deskStart + i);

  const customVoiceCount = Object.keys(customVoices).length;
  const beatStepInterval = stepsPerBeat;
  const swing16Available = stepsPerBeat === 4;
  const hasPolyrhythm = tracks.some((t) => t.trackSteps !== stepCount);

  return (
    <section
      id="sequencer"
      aria-label="Batterista Virtuale & Sequencer"
      className="border border-white/10 bg-[#0F1218] rounded-xl p-4 sm:p-5 flex flex-col gap-4"
    >
      <input
        ref={uploadInputRef}
        type="file"
        accept="audio/*"
        onChange={handleCustomSampleFile}
        className="hidden"
      />

      {/* Unified Header & Action Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-white/8 pb-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="font-display text-lg font-bold tracking-wide text-white">
            Batterista & Sequencer
          </h2>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span className="text-xs font-mono-tabular text-slate-400">
            {KIT_LABELS[drumKit]} · {stepCount} step ({beatsPerBar}/{beatUnit})
          </span>
          {!drumEnabled && (
            <>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <button
                type="button"
                onClick={onToggleDrumEnabled}
                className="text-xs font-medium text-[#FF2A6D] hover:underline cursor-pointer"
              >
                Batteria Muta (riattiva)
              </button>
            </>
          )}
        </div>

        {/* Action Toolbar */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => openSampleBrowser('snare')}
            className="min-h-[38px] px-3 py-1.5 rounded-md border border-[#00F0FF]/45 bg-[#00F0FF]/10 hover:bg-[#00F0FF]/20 text-[#00F0FF] text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Library className="w-3.5 h-3.5" />
            <span>
              Libreria WAV{customVoiceCount > 0 ? ` (${customVoiceCount})` : ''}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setPolyrhythmOpen((v) => !v)}
            className={`min-h-[38px] px-3 py-1.5 rounded-md border text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              polyrhythmOpen || hasPolyrhythm
                ? 'bg-[#00F0FF]/12 border-[#00F0FF]/50 text-[#00F0FF]'
                : 'bg-[#151922] border-white/10 text-slate-300 hover:border-white/25'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Poliritmia{hasPolyrhythm ? ' Attiva' : ''}</span>
          </button>

          <button
            type="button"
            onClick={handleRandomize}
            className="min-h-[38px] px-3 py-1.5 rounded-md border border-white/10 bg-[#151922] hover:border-[#00F0FF]/50 hover:text-[#00F0FF] text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span>Genera</span>
          </button>

          <button
            type="button"
            onClick={() => setShowSavePrompt((v) => !v)}
            className="min-h-[38px] px-3 py-1.5 rounded-md border border-white/10 bg-[#151922] hover:border-[#00F0FF]/50 hover:text-[#00F0FF] text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <BookmarkPlus className="w-3.5 h-3.5" />
            <span>Salva</span>
          </button>

          <button
            type="button"
            onClick={handleClearAll}
            className="min-h-[38px] px-3 py-1.5 rounded-md border border-white/10 bg-[#151922] hover:border-[#FF2A6D]/60 hover:text-[#FF2A6D] text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Pulisci</span>
          </button>
        </div>
      </div>

      {/* Inline Save Pattern Form */}
      {showSavePrompt && (
        <form
          onSubmit={handleSaveSubmit}
          className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 p-3 rounded-lg bg-[#08090C] border border-[#00F0FF]/40"
        >
          <input
            type="text"
            value={saveName}
            onChange={(e) => setSaveName(e.target.value)}
            placeholder="Nome del pattern (es. Shuffle LA 86)..."
            maxLength={40}
            autoFocus
            className="flex-1 min-h-[40px] px-3 rounded bg-[#121620] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:border-[#00F0FF] outline-none"
          />
          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="min-h-[40px] px-4 rounded bg-[#00F0FF] text-[#08090C] text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              Salva in Memoria
            </button>
            <button
              type="button"
              onClick={() => setShowSavePrompt(false)}
              className="min-h-[40px] px-3 rounded border border-white/15 text-xs text-slate-300 hover:text-white cursor-pointer whitespace-nowrap"
            >
              Annulla
            </button>
          </div>
        </form>
      )}

      {/* Collapsible Drawer: Drum Kit, Groove Feel, Room & Live Variations */}
      <div className="rounded-lg border border-white/8 bg-[#0B0D12]/80">
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
          <button
            type="button"
            aria-expanded={kitGrooveOpen}
            onClick={onToggleKitGrooveOpen}
            className="flex items-center gap-2 text-left min-h-[34px] flex-1 min-w-0 cursor-pointer group"
          >
            <ChevronDown
              className={`w-4 h-4 text-slate-400 group-hover:text-[#00F0FF] shrink-0 transition-transform duration-150 ${
                kitGrooveOpen ? 'rotate-180 text-[#00F0FF]' : ''
              }`}
            />
            <span className="text-xs font-semibold text-slate-200 group-hover:text-white whitespace-nowrap">
              Kit, Groove & Ambiente
            </span>
            <span aria-hidden="true" className="text-slate-600 hidden sm:inline">·</span>
            <span className="text-[11px] font-mono-tabular text-slate-400 truncate hidden sm:inline">
              {KIT_LABELS[drumKit]} · Vol {Math.round(drumMasterVolume * 100)}% · Swing {swing}% · Umaniz. {humanize}% · Room {roomLevel}% · Var {dynamicVariation}%/{rhythmVariation}%
            </span>
          </button>

          {/* Fast inline Kit selector even when collapsed */}
          <div className="flex items-center gap-2 shrink-0">
            {customVoiceCount > 0 && (
              <button
                type="button"
                onClick={onClearAllCustomVoices}
                title="Ripristina tutte le tracce al kit selezionato"
                className="min-h-[30px] px-2 rounded border border-[#00F0FF]/40 bg-[#00F0FF]/10 text-[#00F0FF] text-[11px] font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset {customVoiceCount} WAV</span>
              </button>
            )}
            <select
              value={drumKit}
              aria-label="Seleziona Kit Batteria rapido"
              onChange={(e) => handleSelectKit(e.target.value as DrumKitId)}
              className="h-8 px-2 rounded border border-white/12 bg-[#121620] text-xs font-mono-tabular text-slate-200 focus:border-[#00F0FF] outline-none cursor-pointer"
            >
              {DRUM_KIT_OPTIONS.map((k) => (
                <option key={k.id} value={k.id}>
                  Kit: {k.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {kitGrooveOpen && (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 px-3.5 pb-4 pt-2 border-t border-white/8">
            {/* Column 1: Drum Kit Grid & Master Volume */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300 font-medium">Kit Batteria (Stereo Room)</span>
                <span className="font-mono-tabular text-slate-400">
                  Vol {Math.round(drumMasterVolume * 100)}%
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5 max-h-[192px] overflow-y-auto pr-1">
                {DRUM_KIT_OPTIONS.map((k) => (
                  <button
                    key={k.id}
                    type="button"
                    onClick={() => handleSelectKit(k.id)}
                    className={`min-h-[38px] px-2.5 py-1 rounded border text-left transition-colors cursor-pointer ${
                      drumKit === k.id
                        ? 'bg-[#00F0FF]/12 border-[#00F0FF]/60 text-white'
                        : 'bg-[#08090C]/70 border-white/10 text-slate-400 hover:border-white/25 hover:text-slate-200'
                    }`}
                  >
                    <div className="text-xs font-medium truncate">{k.label}</div>
                    <div className="text-[10px] text-slate-500 truncate">{k.tag}</div>
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2 pt-0.5">
                <Volume2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(drumMasterVolume * 100)}
                  aria-label="Volume Batteria"
                  onChange={(e) => onChangeDrumMasterVolume(Number(e.target.value) / 100)}
                  className="krono-slider w-full"
                />
              </div>
            </div>

            {/* Column 2: Humanize, Room IR & Swing */}
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300 font-medium">Umanizzazione (Pocket)</span>
                  <span className="font-mono-tabular text-[#00F0FF] font-semibold">
                    {humanize}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={humanize}
                  aria-label="Umanizzazione batterista"
                  onChange={(e) => onChangeHumanize(Number(e.target.value))}
                  className="krono-slider w-full"
                />
              </div>

              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300 font-medium">Ambiente Studio (Room)</span>
                  <span className="font-mono-tabular text-[#00F0FF] font-semibold">
                    {roomLevel}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={roomLevel}
                  aria-label="Riverbero stanza studio"
                  onChange={(e) => onChangeRoomLevel(Number(e.target.value))}
                  className="krono-slider w-full"
                />
                <select
                  value={roomImpulse}
                  aria-label="Tipo di ambiente studio"
                  onChange={(e) => {
                    const nextId = e.target.value as RoomImpulseId;
                    onChangeRoomImpulse(nextId);
                  }}
                  className="mt-1 w-full min-h-[34px] px-2.5 rounded border border-white/10 bg-[#08090C] text-[11px] font-mono-tabular text-slate-300 focus:border-[#00F0FF] outline-none cursor-pointer"
                >
                  {ROOM_IMPULSE_CATALOG.map((ir) => (
                    <option key={ir.id} value={ir.id}>
                      IR: {ir.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-300 font-medium">Swing Groove</span>
                  <div className="flex items-center gap-1.5">
                    <div className="flex items-center rounded border border-white/12 bg-[#08090C] overflow-hidden">
                      {(['1/16', '1/8'] as SwingDivision[]).map((div) => {
                        const disabled = div === '1/16' && !swing16Available;
                        const active =
                          (div === '1/8' && !swing16Available) ||
                          swingDivision === div;
                        return (
                          <button
                            key={div}
                            type="button"
                            disabled={disabled}
                            onClick={() => onChangeSwingDivision(div)}
                            title={
                              disabled
                                ? 'Sulla suddivisione corrente lo swing agisce sugli ottavi/terzine'
                                : div === '1/16'
                                  ? 'Swing sui sedicesimi (Funk / House / Hip-Hop)'
                                  : 'Swing sugli ottavi (Rock Shuffle / Jazz)'
                            }
                            className={`px-1.5 py-0.5 text-[10px] font-mono-tabular transition-colors ${
                              disabled
                                ? 'opacity-30 cursor-not-allowed text-slate-500'
                                : active
                                  ? 'bg-[#00F0FF] text-[#08090C] font-bold cursor-pointer'
                                  : 'text-slate-400 hover:text-white cursor-pointer'
                            }`}
                          >
                            {div}
                          </button>
                        );
                      })}
                    </div>
                    <span className="font-mono-tabular text-[#00F0FF] font-semibold w-8 text-right">
                      {swing}%
                    </span>
                  </div>
                </div>
                <input
                  type="range"
                  min={0}
                  max={75}
                  value={swing}
                  aria-label="Percentuale di Swing"
                  onChange={(e) => onChangeSwing(Number(e.target.value))}
                  className="krono-slider w-full"
                />
              </div>
            </div>

            {/* Column 3: Random Dynamic & Rhythmic Variations (Faders only) */}
            <div className="flex flex-col gap-3 md:col-span-2 xl:col-span-1">
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300 font-medium">Variazione Dinamica</span>
                  <span className="font-mono-tabular text-[#00F0FF] font-semibold">
                    {dynamicVariation}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={dynamicVariation}
                  aria-label="Variazione dinamica random"
                  onChange={(e) => onChangeDynamicVariation(Number(e.target.value))}
                  className="krono-slider w-full"
                />
              </div>

              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300 font-medium">Variazione Ritmica & Fill</span>
                  <span className="font-mono-tabular text-[#FF2A6D] font-semibold">
                    {rhythmVariation}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={rhythmVariation}
                  aria-label="Variazione ritmica e fill random"
                  onChange={(e) => onChangeRhythmVariation(Number(e.target.value))}
                  className="krono-slider w-full"
                />
              </div>

              <p className="text-[11px] text-slate-500 leading-relaxed">
                Aumenta i due fader per introdurre automaticamente accenti dinamici, ghost notes, aperture hat e fill di fine battuta senza alterare la griglia disegnata.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Compact Sequencer Toolbar: Length, Brush & Step Pages */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
        {/* Bar Multiplier + Brush */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-md border border-white/10 bg-[#08090C] p-0.5">
            <button
              type="button"
              onClick={() => onChangeBarMultiplier(1)}
              className={`min-h-[32px] px-2.5 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                barMultiplier === 1
                  ? 'bg-[#00F0FF] text-[#08090C] font-semibold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              1 Battuta ({beatsPerBar * stepsPerBeat})
            </button>
            <button
              type="button"
              disabled={beatsPerBar * stepsPerBeat * 2 > 64}
              onClick={() => onChangeBarMultiplier(2)}
              className={`min-h-[32px] px-2.5 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                beatsPerBar * stepsPerBeat * 2 > 64
                  ? 'opacity-35 cursor-not-allowed text-slate-600'
                  : barMultiplier === 2
                    ? 'bg-[#00F0FF] text-[#08090C] font-semibold cursor-pointer'
                    : 'text-slate-400 hover:text-white cursor-pointer'
              }`}
            >
              2 Battute ({Math.min(64, beatsPerBar * stepsPerBeat * 2)})
            </button>
          </div>

          <div className="flex items-center rounded-md border border-white/10 bg-[#08090C] p-0.5">
            {(
              [
                { id: 'cycle', label: 'Cicla' },
                { id: 'normal', label: 'Normale' },
                { id: 'accent', label: 'Accento' },
                { id: 'ghost', label: 'Ghost' },
              ] as Array<{ id: BrushMode; label: string }>
            ).map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setBrush(b.id)}
                className={`min-h-[32px] px-2.5 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  brush === b.id
                    ? b.id === 'accent'
                      ? 'bg-[#FF2A6D]/20 text-[#FF2A6D] font-semibold'
                      : 'bg-[#1A2130] text-[#00F0FF] font-semibold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {b.label}
              </button>
            ))}
          </div>
        </div>

        {/* Step Pagination & Playhead Follow */}
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex md:hidden items-center gap-1 flex-wrap">
            {Array.from({ length: mobileTotalPages }).map((_, p) => {
              const from = p * 8 + 1;
              const to = Math.min(stepCount, (p + 1) * 8);
              const hasPlayhead =
                isPlaying && currentStep >= p * 8 && currentStep < (p + 1) * 8;
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    setAutoFollow(false);
                    setMobilePage(p);
                  }}
                  className={`min-h-[32px] px-2.5 rounded text-xs font-mono-tabular border transition-colors cursor-pointer ${
                    mobilePage === p
                      ? 'bg-[#00F0FF] text-[#08090C] border-[#00F0FF] font-bold'
                      : hasPlayhead
                        ? 'bg-[#1A2230] border-[#00F0FF]/50 text-[#00F0FF]'
                        : 'bg-[#08090C] border-white/10 text-slate-400'
                  }`}
                >
                  {from}–{to}
                </button>
              );
            })}
          </div>

          {desktopTotalPages > 1 && (
            <div className="hidden md:flex items-center gap-1">
              {Array.from({ length: desktopTotalPages }).map((_, p) => {
                const from = p * 16 + 1;
                const to = Math.min(stepCount, (p + 1) * 16);
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => {
                      setAutoFollow(false);
                      setDesktopPage(p);
                    }}
                    className={`min-h-[32px] px-2.5 rounded text-xs font-mono-tabular border transition-colors cursor-pointer ${
                      desktopPage === p
                        ? 'bg-[#00F0FF] text-[#08090C] border-[#00F0FF] font-bold'
                        : 'bg-[#08090C] border-white/10 text-slate-400 hover:text-white'
                    }`}
                  >
                    Step {from}–{to}
                  </button>
                );
              })}
            </div>
          )}

          <button
            type="button"
            onClick={() => setAutoFollow((v) => !v)}
            className={`min-h-[32px] px-2.5 rounded text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
              autoFollow
                ? 'bg-[#00F0FF]/10 border-[#00F0FF]/40 text-[#00F0FF]'
                : 'bg-[#08090C] border-white/10 text-slate-400'
            }`}
          >
            Segui: {autoFollow ? 'ON' : 'OFF'}
          </button>
        </div>
      </div>

      {/* Sequencer Tracks Grid */}
      <div className="flex flex-col gap-1.5">
        <div className="hidden md:grid grid-cols-[276px_1fr] lg:grid-cols-[316px_1fr] gap-3 items-center px-1">
          <span className="text-[11px] font-mono-tabular text-slate-500">
            TRACCIA · CAMPIONE LIVE · MIX
          </span>
          <div
            className="grid gap-1.5"
            style={{
              gridTemplateColumns: `repeat(${deskIndices.length}, minmax(0, 1fr))`,
            }}
          >
            {deskIndices.map((idx) => {
              const isCurr = isPlaying && currentStep === idx;
              return (
                <div
                  key={idx}
                  className={`text-center text-[11px] font-mono-tabular ${
                    isCurr
                      ? 'text-[#00F0FF] font-bold'
                      : idx % beatStepInterval === 0
                        ? 'text-slate-300 font-semibold'
                        : 'text-slate-600'
                  }`}
                >
                  {idx + 1}
                </div>
              );
            })}
          </div>
        </div>

        <div className="grid md:hidden grid-cols-8 gap-1.5 px-1">
          {mobIndices.map((idx) => {
            const isCurr = isPlaying && currentStep === idx;
            return (
              <div
                key={idx}
                className={`text-center text-[11px] font-mono-tabular ${
                  isCurr
                    ? 'text-[#00F0FF] font-bold'
                    : idx % beatStepInterval === 0
                      ? 'text-slate-300 font-semibold'
                      : 'text-slate-600'
                }`}
              >
                {idx + 1}
              </div>
            );
          })}
        </div>

        {tracks.map((track) => {
          const anySolo = tracks.some((t) => t.solo);
          const isSilenced = track.muted || (anySolo && !track.solo);
          const customName = customVoices[track.id]?.name;
          const isLoadingSample = Boolean(loadingVoices[track.id]);
          const slotInfo = getTrackSampleSlotInfo(track.id);
          const sampleTooltip = customName
            ? `Campione attivo (${slotInfo.index > 0 ? `${slotInfo.index}/${slotInfo.total}` : 'Custom'}): ${customName} — Clicca per ascoltare`
            : `Kit attivo (${KIT_LABELS[drumKit]}) — Usa le frecce < > per cambiare campione dal vivo`;

          return (
            <div
              key={track.id}
              className={`rounded-lg border p-2 transition-colors ${
                isSilenced
                  ? 'border-white/5 bg-[#08090C]/40 opacity-60'
                  : 'border-white/8 bg-[#12161F]/70'
              }`}
            >
              {/* Desktop Row Layout */}
              <div className="hidden md:grid grid-cols-[276px_1fr] lg:grid-cols-[316px_1fr] gap-3 items-center">
                <div className="flex flex-col gap-1 pr-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <button
                      type="button"
                      onClick={() => auditionVoice(track.id, track.volume)}
                      title={sampleTooltip}
                      className="flex items-center gap-2 text-left group cursor-pointer min-w-0 flex-1"
                    >
                      <span
                        className={`w-7 h-7 rounded bg-[#08090C] border font-mono-tabular text-[11px] font-bold flex items-center justify-center shrink-0 transition-colors ${
                          customName
                            ? 'border-[#00F0FF]/60 text-[#00F0FF]'
                            : 'border-white/15 group-hover:border-[#00F0FF] group-hover:text-[#00F0FF]'
                        }`}
                      >
                        {isLoadingSample ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#00F0FF]" />
                        ) : (
                          track.shortName
                        )}
                      </span>
                      <span
                        className={`text-xs font-medium truncate transition-colors ${
                          customName
                            ? 'text-[#00F0FF]'
                            : 'text-slate-200 group-hover:text-[#00F0FF]'
                        }`}
                      >
                        {customName ? customName : track.name}
                      </span>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => void cycleTrackSample(track.id, -1)}
                        title="Campione precedente (cambia mentre suona)"
                        aria-label={`Campione precedente per ${track.name}`}
                        className="w-6 h-7 rounded border border-white/12 bg-[#08090C] text-slate-300 hover:text-[#00F0FF] hover:border-[#00F0FF]/60 flex items-center justify-center cursor-pointer transition-colors"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void cycleTrackSample(track.id, 1)}
                        title="Campione successivo (cambia mentre suona)"
                        aria-label={`Campione successivo per ${track.name}`}
                        className="w-6 h-7 rounded border border-white/12 bg-[#08090C] text-slate-300 hover:text-[#00F0FF] hover:border-[#00F0FF]/60 flex items-center justify-center cursor-pointer transition-colors"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleMute(track.id)}
                        aria-label={`Mute ${track.name}`}
                        className={`w-7 h-7 rounded text-[11px] font-mono-tabular font-bold border transition-colors cursor-pointer ${
                          track.muted
                            ? 'bg-[#FF2A6D]/20 border-[#FF2A6D] text-[#FF2A6D]'
                            : 'bg-[#08090C] border-white/10 text-slate-400 hover:text-white'
                        }`}
                      >
                        M
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleSolo(track.id)}
                        aria-label={`Solo ${track.name}`}
                        className={`w-7 h-7 rounded text-[11px] font-mono-tabular font-bold border transition-colors cursor-pointer ${
                          track.solo
                            ? 'bg-[#F59E0B]/20 border-[#F59E0B] text-[#F59E0B]'
                            : 'bg-[#08090C] border-white/10 text-slate-400 hover:text-white'
                        }`}
                      >
                        S
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(track.volume * 100)}
                      aria-label={`Volume ${track.name}`}
                      onChange={(e) =>
                        setTrackVolume(track.id, Number(e.target.value) / 100)
                      }
                      className="krono-slider flex-1"
                    />
                    <span className="text-[10px] font-mono-tabular text-slate-500 w-7 text-right shrink-0">
                      {customName
                        ? slotInfo.index > 0
                          ? `${slotInfo.index}/${slotInfo.total}`
                          : 'WAV'
                        : 'Kit'}
                    </span>
                    <button
                      type="button"
                      onClick={() => openSampleBrowser(track.id)}
                      title="Apri libreria campioni WAV Free"
                      aria-label={`Libreria WAV per ${track.name}`}
                      className="w-6 h-6 rounded border border-white/10 bg-[#08090C] text-slate-400 hover:text-[#00F0FF] hover:border-[#00F0FF]/50 flex items-center justify-center cursor-pointer transition-colors shrink-0"
                    >
                      <Library className="w-3 h-3" />
                    </button>
                    {customName ? (
                      <button
                        type="button"
                        onClick={() => handleResetCustomSample(track.id)}
                        title="Ripristina suono del Kit attivo"
                        className="w-6 h-6 rounded border border-[#00F0FF]/50 bg-[#00F0FF]/10 text-[#00F0FF] flex items-center justify-center cursor-pointer shrink-0"
                      >
                        <RotateCcw className="w-3 h-3" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => triggerSampleUpload(track.id)}
                        title="Carica campione WAV/MP3 personale"
                        className="w-6 h-6 rounded border border-white/10 bg-[#08090C] text-slate-400 hover:text-[#00F0FF] hover:border-[#00F0FF]/50 flex items-center justify-center cursor-pointer transition-colors shrink-0"
                      >
                        <Upload className="w-3 h-3" />
                      </button>
                    )}
                    {(polyrhythmOpen || track.trackSteps !== stepCount) && (
                      <div className="flex items-center gap-0.5 bg-[#08090C] border border-white/15 rounded px-1 py-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setTrackLength(track.id, track.trackSteps - 1)}
                          aria-label={`Riduci step ${track.name}`}
                          className="p-0.5 text-slate-400 hover:text-white cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="text-[10px] font-mono-tabular text-[#00F0FF] w-4 text-center">
                          {track.trackSteps}
                        </span>
                        <button
                          type="button"
                          onClick={() => setTrackLength(track.id, track.trackSteps + 1)}
                          aria-label={`Aumenta step ${track.name}`}
                          className="p-0.5 text-slate-400 hover:text-white cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <div
                  className="grid gap-1.5"
                  style={{
                    gridTemplateColumns: `repeat(${deskIndices.length}, minmax(0, 1fr))`,
                  }}
                >
                  {deskIndices.map((idx) =>
                    renderStepCell(track, idx, isPlaying && currentStep === idx)
                  )}
                </div>
              </div>

              {/* Mobile Stacked Layout */}
              <div className="flex md:hidden flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => auditionVoice(track.id, track.volume)}
                    className="flex items-center gap-2 text-left min-w-0 cursor-pointer flex-1"
                  >
                    <span className="w-8 h-8 rounded bg-[#08090C] border border-white/15 font-mono-tabular text-xs font-bold flex items-center justify-center shrink-0 text-[#00F0FF]">
                      {isLoadingSample ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#00F0FF]" />
                      ) : (
                        track.shortName
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium text-slate-200 truncate">
                        {track.name}
                      </div>
                      <div
                        className={`text-[10px] font-mono-tabular truncate ${
                          customName ? 'text-[#00F0FF]' : 'text-slate-400'
                        }`}
                      >
                        {customName
                          ? `${slotInfo.index > 0 ? `${slotInfo.index}/${slotInfo.total} · ` : ''}${customName}`
                          : KIT_LABELS[drumKit]}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => void cycleTrackSample(track.id, -1)}
                      aria-label={`Campione precedente per ${track.name}`}
                      className="min-w-[34px] min-h-[36px] rounded border border-white/12 bg-[#08090C] text-slate-300 hover:text-[#00F0FF] flex items-center justify-center cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void cycleTrackSample(track.id, 1)}
                      aria-label={`Campione successivo per ${track.name}`}
                      className="min-w-[34px] min-h-[36px] rounded border border-white/12 bg-[#08090C] text-slate-300 hover:text-[#00F0FF] flex items-center justify-center cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openSampleBrowser(track.id)}
                      aria-label={`Libreria WAV per ${track.name}`}
                      className="min-w-[34px] min-h-[36px] rounded border border-white/10 bg-[#08090C] text-slate-400 hover:text-[#00F0FF] flex items-center justify-center cursor-pointer"
                    >
                      <Library className="w-3.5 h-3.5" />
                    </button>
                    {customName ? (
                      <button
                        type="button"
                        onClick={() => handleResetCustomSample(track.id)}
                        aria-label={`Ripristina suono del Kit per ${track.name}`}
                        className="min-w-[34px] min-h-[36px] rounded border border-[#00F0FF]/50 bg-[#00F0FF]/10 text-[#00F0FF] flex items-center justify-center cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => triggerSampleUpload(track.id)}
                        aria-label={`Carica WAV/MP3 per ${track.name}`}
                        className="min-w-[34px] min-h-[36px] rounded border border-white/10 bg-[#08090C] text-slate-400 flex items-center justify-center cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => toggleMute(track.id)}
                      aria-label={`Mute ${track.name}`}
                      className={`min-w-[34px] min-h-[36px] rounded text-xs font-mono-tabular font-bold border cursor-pointer ${
                        track.muted
                          ? 'bg-[#FF2A6D]/20 border-[#FF2A6D] text-[#FF2A6D]'
                          : 'bg-[#08090C] border-white/10 text-slate-400'
                      }`}
                    >
                      M
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleSolo(track.id)}
                      aria-label={`Solo ${track.name}`}
                      className={`min-w-[34px] min-h-[36px] rounded text-xs font-mono-tabular font-bold border cursor-pointer ${
                        track.solo
                          ? 'bg-[#F59E0B]/20 border-[#F59E0B] text-[#F59E0B]'
                          : 'bg-[#08090C] border-white/10 text-slate-400'
                      }`}
                    >
                      S
                    </button>
                  </div>
                </div>

                {(polyrhythmOpen || track.trackSteps !== stepCount) && (
                  <div className="flex items-center justify-end gap-1">
                    <span className="text-[10px] font-mono-tabular text-slate-400">
                      Step traccia:
                    </span>
                    <div className="flex items-center gap-1 bg-[#08090C] border border-white/15 rounded px-1.5 py-0.5">
                      <button
                        type="button"
                        onClick={() => setTrackLength(track.id, track.trackSteps - 1)}
                        className="p-1 text-slate-400 hover:text-white cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="text-[11px] font-mono-tabular text-[#00F0FF] w-5 text-center">
                        {track.trackSteps}
                      </span>
                      <button
                        type="button"
                        onClick={() => setTrackLength(track.id, track.trackSteps + 1)}
                        className="p-1 text-slate-400 hover:text-white cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-8 gap-1.5">
                  {mobIndices.map((idx) =>
                    renderStepCell(track, idx, isPlaying && currentStep === idx)
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <FreeSampleBrowserModal
        isOpen={browserModalOpen}
        initialTrack={browserTrack}
        customVoices={customVoices}
        onClose={() => setBrowserModalOpen(false)}
        onAssigned={(voice, sampleLabel, samplePath) => {
          onSetCustomVoice(voice, {
            name: sampleLabel,
            source: 'catalog',
            path: samplePath,
          });
          const targetVol = tracks.find((t) => t.id === voice)?.volume ?? 0.85;
          auditionVoice(voice, targetVol, 2);
        }}
        onResetVoice={handleResetCustomSample}
        onUploadLocalFile={triggerSampleUpload}
      />
    </section>
  );
};
