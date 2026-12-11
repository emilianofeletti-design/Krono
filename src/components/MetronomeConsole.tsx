import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Play,
  Square,
  Minus,
  Plus,
  Volume2,
  VolumeX,
  Hand,
  TrendingUp,
  EyeOff,
  Lock,
  Pencil,
} from 'lucide-react';
import {
  BeatAccent,
  MetronomeConfig,
  MetronomeKitId,
  Subdivision,
  TempoTrainerConfig,
  TempoVariationMode,
} from '../types/audio';
import { SchedulerLiveState } from '../hooks/useKronoScheduler';

interface MetronomeConsoleProps {
  bpm: number;
  onChangeBpm: (next: number) => void;
  metronome: MetronomeConfig;
  onChangeMetronome: (updater: (prev: MetronomeConfig) => MetronomeConfig) => void;
  trainer: TempoTrainerConfig;
  onChangeTrainer: (updater: (prev: TempoTrainerConfig) => TempoTrainerConfig) => void;
  live: SchedulerLiveState;
  onTogglePlay: () => void;
  drumEnabled: boolean;
  onToggleDrumEnabled: () => void;
}

const METRONOME_KITS: Array<{ id: MetronomeKitId; label: string; desc: string }> = [
  { id: 'woodblock', label: 'Legno / Clave', desc: 'Risonanza naturale in palissandro' },
  { id: 'mechanical', label: 'Meccanico', desc: 'Scappamento classico con campanello' },
  { id: 'rimshot', label: 'Rimshot Studio', desc: 'Bacchetta su bordo rullante' },
  { id: 'cyber', label: 'Cyber Pulse', desc: 'Impulso armonico digitale' },
];

const TIME_SIGNATURES: Array<{ num: number; den: 4 | 8 | 16; label: string }> = [
  { num: 2, den: 4, label: '2/4' },
  { num: 3, den: 4, label: '3/4' },
  { num: 4, den: 4, label: '4/4' },
  { num: 5, den: 4, label: '5/4' },
  { num: 6, den: 8, label: '6/8' },
  { num: 7, den: 8, label: '7/8' },
  { num: 9, den: 8, label: '9/8' },
  { num: 12, den: 8, label: '12/8' },
];

const SUBDIVISIONS: Array<{ id: Subdivision; label: string; ratio: string }> = [
  { id: '1/4', label: 'Quarti', ratio: '1x' },
  { id: '1/8', label: 'Ottavi', ratio: '2x' },
  { id: '1/8T', label: 'Terzine', ratio: '3x' },
  { id: '1/16', label: 'Sedicesimi', ratio: '4x' },
  { id: '1/8D', label: 'Ottavo Punt.', ratio: '3:4' },
  { id: '5', label: 'Quintuple', ratio: '5x' },
];

const ACCENT_CYCLE: BeatAccent[] = ['accent', 'normal', 'soft', 'mute'];

function getTempoMarking(bpm: number): string {
  if (bpm < 45) return 'Grave';
  if (bpm < 60) return 'Largo';
  if (bpm < 72) return 'Adagio';
  if (bpm < 96) return 'Andante';
  if (bpm < 116) return 'Moderato';
  if (bpm < 140) return 'Allegro';
  if (bpm < 176) return 'Vivace';
  return 'Presto';
}

interface NumericFieldProps {
  value: number;
  min: number;
  max: number;
  onCommit: (next: number) => void;
  className?: string;
}

const NumericField: React.FC<NumericFieldProps> = ({
  value,
  min,
  max,
  onCommit,
  className,
}) => {
  const [draft, setDraft] = useState(String(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) setDraft(String(value));
  }, [value, focused]);

  const commit = () => {
    setFocused(false);
    const parsed = parseInt(draft, 10);
    if (Number.isNaN(parsed)) {
      setDraft(String(value));
      return;
    }
    const clamped = Math.max(min, Math.min(max, parsed));
    setDraft(String(clamped));
    onCommit(clamped);
  };

  return (
    <input
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      value={draft}
      onFocus={(e) => {
        setFocused(true);
        e.target.select();
      }}
      onChange={(e) => {
        const cleaned = e.target.value.replace(/[^0-9]/g, '').slice(0, 3);
        setDraft(cleaned);
        const parsed = parseInt(cleaned, 10);
        if (!Number.isNaN(parsed) && parsed >= min && parsed <= max) {
          onCommit(parsed);
        }
      }}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          commit();
          (e.target as HTMLInputElement).blur();
        } else if (e.key === 'Escape') {
          setDraft(String(value));
          setFocused(false);
          (e.target as HTMLInputElement).blur();
        }
      }}
      className={className}
    />
  );
};

export const MetronomeConsole: React.FC<MetronomeConsoleProps> = ({
  bpm,
  onChangeBpm,
  metronome,
  onChangeMetronome,
  trainer,
  onChangeTrainer,
  live,
  onTogglePlay,
  drumEnabled,
  onToggleDrumEnabled,
}) => {
  const [editingBpm, setEditingBpm] = useState(false);
  const [bpmDraft, setBpmDraft] = useState(String(bpm));
  const [tapCount, setTapCount] = useState(0);
  const bpmInputRef = useRef<HTMLInputElement>(null);
  const selectAllOnEditRef = useRef<boolean>(true);
  const tapTimesRef = useRef<number[]>([]);
  const tapResetTimerRef = useRef<number>(0);

  useEffect(() => {
    if (!editingBpm) {
      setBpmDraft(String(bpm));
    }
  }, [bpm, editingBpm]);

  useEffect(() => {
    if (!editingBpm) return;
    const input = bpmInputRef.current;
    if (!input) return;
    input.focus();
    if (selectAllOnEditRef.current) {
      input.select();
    } else {
      const len = input.value.length;
      input.setSelectionRange(len, len);
    }
  }, [editingBpm]);

  const handleTapTempo = useCallback(() => {
    const now = performance.now();
    const taps = tapTimesRef.current;

    if (taps.length > 0 && now - taps[taps.length - 1] > 2400) {
      tapTimesRef.current = [now];
      setTapCount(1);
      return;
    }

    taps.push(now);
    if (taps.length > 8) taps.shift();
    setTapCount(taps.length);

    if (taps.length >= 2) {
      let total = 0;
      for (let i = 1; i < taps.length; i++) {
        total += taps[i] - taps[i - 1];
      }
      const avgMs = total / (taps.length - 1);
      const calculated = Math.round(60000 / avgMs);
      const clamped = Math.max(20, Math.min(300, calculated));
      onChangeBpm(clamped);
    }

    if (tapResetTimerRef.current) window.clearTimeout(tapResetTimerRef.current);
    tapResetTimerRef.current = window.setTimeout(() => {
      setTapCount(0);
    }, 2500);
  }, [onChangeBpm]);

  // Keyboard shortcuts: T for Tap Tempo, 0-9 / Numpad to type BPM directly, +/- to step BPM
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }

      if (e.key === 't' || e.key === 'T') {
        e.preventDefault();
        handleTapTempo();
        return;
      }

      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        selectAllOnEditRef.current = false;
        setBpmDraft(e.key);
        setEditingBpm(true);
        return;
      }

      if (e.key === '+' || e.code === 'NumpadAdd') {
        e.preventDefault();
        onChangeBpm(Math.min(300, bpm + 1));
        return;
      }

      if (e.key === '-' || e.code === 'NumpadSubtract') {
        e.preventDefault();
        onChangeBpm(Math.max(20, bpm - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleTapTempo, bpm, onChangeBpm]);

  const commitBpmDraft = () => {
    setEditingBpm(false);
    const parsed = parseInt(bpmDraft, 10);
    if (!Number.isNaN(parsed)) {
      onChangeBpm(Math.max(20, Math.min(300, parsed)));
    } else {
      setBpmDraft(String(bpm));
    }
  };

  const setTimeSignature = (num: number, den: 4 | 8 | 16) => {
    onChangeMetronome((prev) => {
      const nextAccents: BeatAccent[] = [];
      for (let i = 0; i < num; i++) {
        nextAccents.push(prev.beatAccents[i] ?? (i === 0 ? 'accent' : 'normal'));
      }
      if (nextAccents.length > 0 && !prev.beatAccents[0]) {
        nextAccents[0] = 'accent';
      }
      return {
        ...prev,
        beatsPerBar: num,
        beatUnit: den,
        beatAccents: nextAccents,
      };
    });
  };

  const cycleBeatAccent = (idx: number) => {
    onChangeMetronome((prev) => {
      const next = [...prev.beatAccents];
      const curr = next[idx] ?? 'normal';
      const nextVal = ACCENT_CYCLE[(ACCENT_CYCLE.indexOf(curr) + 1) % ACCENT_CYCLE.length];
      next[idx] = nextVal;
      return { ...prev, beatAccents: next };
    });
  };

  return (
    <section
      id="metronomo"
      aria-label="Console Metronomo"
      className="border border-white/10 bg-[#0F1218] rounded-xl p-4 sm:p-6"
    >
      {/* Top Row: Beat Matrix + Transport */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left/Center Focal Anchor: BPM & Beat Visualizer */}
        <div className="lg:col-span-7 flex flex-col justify-between gap-6 border-b lg:border-b-0 lg:border-r border-white/8 pb-6 lg:pb-0 lg:pr-6">
          {/* Header Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span className="font-display font-semibold tracking-wider text-[#00F0FF] uppercase">
                Motore Metronomo
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">{getTempoMarking(bpm)}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">
                Battuta {live.isPlaying ? live.currentBar : 1}
              </span>
              {live.isPlaying && live.isGapMuted && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#FF2A6D] font-semibold">Silenzio Attivo</span>
                </>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  onChangeMetronome((p) => ({ ...p, enabled: !p.enabled }))
                }
                className={`min-h-[40px] px-3 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
                  metronome.enabled
                    ? 'bg-[#00F0FF]/10 border-[#00F0FF]/40 text-[#00F0FF]'
                    : 'bg-white/[0.03] border-white/10 text-slate-400 hover:text-slate-200'
                }`}
              >
                {metronome.enabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                <span>Click {metronome.enabled ? 'ON' : 'OFF'}</span>
              </button>

              <button
                type="button"
                onClick={onToggleDrumEnabled}
                className={`min-h-[40px] px-3 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  drumEnabled
                    ? 'bg-[#00F0FF]/10 border-[#00F0FF]/40 text-[#00F0FF]'
                    : 'bg-white/[0.03] border-white/10 text-slate-400 hover:text-slate-200'
                }`}
              >
                Drum {drumEnabled ? 'ON' : 'OFF'}
              </button>
            </div>
          </div>

          {/* Focal BPM Display & Stepper Controls */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div className="flex items-baseline gap-3">
              {editingBpm ? (
                <input
                  ref={bpmInputRef}
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  aria-label="Inserisci BPM"
                  value={bpmDraft}
                  onChange={(e) => {
                    const cleaned = e.target.value.replace(/[^0-9]/g, '').slice(0, 3);
                    setBpmDraft(cleaned);
                  }}
                  onBlur={commitBpmDraft}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.code === 'NumpadEnter') {
                      e.preventDefault();
                      commitBpmDraft();
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      setBpmDraft(String(bpm));
                      setEditingBpm(false);
                    }
                  }}
                  className="w-40 bg-[#08090C] border border-[#00F0FF] rounded-md px-3 py-1 text-5xl sm:text-6xl font-mono-tabular font-bold text-white outline-none"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    selectAllOnEditRef.current = true;
                    setBpmDraft(String(bpm));
                    setEditingBpm(true);
                  }}
                  title="Clicca o digita dal tastierino numerico per impostare i BPM"
                  className="text-left group cursor-text focus-visible:outline-2 focus-visible:outline-[#00F0FF] rounded flex items-baseline gap-2"
                >
                  <span className="text-6xl sm:text-7xl font-mono-tabular font-bold tracking-tight text-white group-hover:text-[#00F0FF] transition-colors">
                    {bpm}
                  </span>
                  <Pencil className="w-3.5 h-3.5 text-slate-600 group-hover:text-[#00F0FF] transition-colors self-center" />
                </button>
              )}
              <div className="flex flex-col">
                <span className="text-xs font-mono-tabular tracking-widest text-slate-400">
                  BPM
                </span>
                <span className="text-xs text-slate-500 font-mono-tabular">
                  {metronome.beatsPerBar}/{metronome.beatUnit}
                </span>
              </div>
            </div>

            {/* Fine & Coarse BPM Controls */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onChangeBpm(Math.max(20, bpm - 5))}
                aria-label="Diminuisci 5 BPM"
                className="min-w-[44px] min-h-[44px] px-2.5 rounded-md border border-white/10 bg-[#151922] hover:border-[#00F0FF]/50 hover:text-[#00F0FF] text-xs font-mono-tabular font-semibold transition-colors cursor-pointer"
              >
                -5
              </button>
              <button
                type="button"
                onClick={() => onChangeBpm(Math.max(20, bpm - 1))}
                aria-label="Diminuisci 1 BPM"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-md border border-white/10 bg-[#151922] hover:border-[#00F0FF]/50 hover:text-[#00F0FF] transition-colors cursor-pointer"
              >
                <Minus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onChangeBpm(Math.min(300, bpm + 1))}
                aria-label="Aumenta 1 BPM"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-md border border-white/10 bg-[#151922] hover:border-[#00F0FF]/50 hover:text-[#00F0FF] transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onChangeBpm(Math.min(300, bpm + 5))}
                aria-label="Aumenta 5 BPM"
                className="min-w-[44px] min-h-[44px] px-2.5 rounded-md border border-white/10 bg-[#151922] hover:border-[#00F0FF]/50 hover:text-[#00F0FF] text-xs font-mono-tabular font-semibold transition-colors cursor-pointer"
              >
                +5
              </button>
            </div>
          </div>

          {/* Continuous BPM Slider */}
          <div className="flex flex-col gap-2">
            <input
              type="range"
              min={20}
              max={300}
              value={bpm}
              aria-label="Regola BPM"
              onChange={(e) => onChangeBpm(Number(e.target.value))}
              className="krono-slider w-full"
            />
            <div className="flex justify-between text-[11px] font-mono-tabular text-slate-500">
              <span>20 BPM</span>
              <span>120 BPM</span>
              <span>200 BPM</span>
              <span>300 BPM</span>
            </div>
          </div>

          {/* Interactive Beat Matrix & Visual Pulse */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Accenti per battuta (clicca per modificare intensità)</span>
              <span className="font-mono-tabular text-slate-500">
                Rosso: Accento · Ciano: Normale · Basso: Ghost
              </span>
            </div>
            <div
              className="grid gap-2"
              style={{
                gridTemplateColumns: `repeat(${Math.min(metronome.beatsPerBar, 8)}, minmax(0, 1fr))`,
              }}
            >
              {Array.from({ length: metronome.beatsPerBar }).map((_, idx) => {
                const accent = metronome.beatAccents[idx] ?? 'normal';
                const isActive = live.isPlaying && live.currentBeat === idx;

                const barHeightClass =
                  accent === 'accent'
                    ? 'h-9'
                    : accent === 'normal'
                      ? 'h-6'
                      : accent === 'soft'
                        ? 'h-3.5'
                        : 'h-1.5';

                const activeBg =
                  accent === 'accent'
                    ? 'bg-[#FF2A6D] shadow-[0_0_14px_rgba(255,42,109,0.55)] border-[#FF2A6D]'
                    : accent === 'mute'
                      ? 'bg-slate-700 border-slate-600'
                      : 'bg-[#00F0FF] shadow-[0_0_14px_rgba(0,240,255,0.5)] border-[#00F0FF]';

                const idleBg =
                  accent === 'accent'
                    ? 'bg-[#FF2A6D]/25 border-[#FF2A6D]/40'
                    : accent === 'mute'
                      ? 'bg-white/[0.03] border-white/10'
                      : 'bg-white/[0.08] border-white/15';

                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => cycleBeatAccent(idx)}
                    aria-label={`Beat ${idx + 1}: ${accent}`}
                    className={`min-h-[52px] rounded-md border flex flex-col items-center justify-end p-1.5 transition-transform duration-75 cursor-pointer ${
                      isActive
                        ? 'border-white/50 bg-[#181E29] scale-[1.03]'
                        : 'border-white/10 bg-[#08090C]/70 hover:border-white/25'
                    }`}
                  >
                    <div
                      className={`w-full rounded-xs border transition-all duration-75 ${barHeightClass} ${
                        isActive ? activeBg : idleBg
                      }`}
                    />
                    <span
                      className={`mt-1 text-[10px] font-mono-tabular leading-none ${
                        isActive ? 'text-white font-bold' : 'text-slate-500'
                      }`}
                    >
                      {idx + 1}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Primary Actions Row: Play/Stop + Tap Tempo */}
          <div className="grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={onTogglePlay}
              className={`min-h-[52px] rounded-lg font-display font-semibold text-sm tracking-wide flex items-center justify-center gap-2.5 transition-all cursor-pointer ${
                live.isPlaying
                  ? 'bg-[#FF2A6D] text-white hover:bg-[#FF2A6D]/90 shadow-[0_0_20px_rgba(255,42,109,0.3)]'
                  : 'bg-[#00F0FF] text-[#08090C] hover:bg-[#33F3FF] shadow-[0_0_20px_rgba(0,240,255,0.25)]'
              }`}
            >
              {live.isPlaying ? (
                <>
                  <Square className="w-4 h-4 fill-current" />
                  <span>Ferma</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" />
                  <span>Avvia</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleTapTempo}
              className="min-h-[52px] rounded-lg border border-white/15 bg-[#151922] hover:border-[#00F0FF] hover:text-[#00F0FF] active:scale-[0.98] font-display font-semibold text-sm tracking-wide flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <Hand className="w-4 h-4" />
              <span>
                Tap Tempo{tapCount > 1 ? ` (${tapCount})` : ''}
              </span>
            </button>
          </div>
        </div>

        {/* Right Column: Sound Kit, Meter, Subdivisions & Tempo Trainer */}
        <div className="lg:col-span-5 flex flex-col gap-5">
          {/* Metronome Sample Kit & Volume */}
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-slate-300">
                Suono Campionato Metronomo
              </label>
              <span className="text-xs font-mono-tabular text-slate-400">
                Vol {Math.round(metronome.volume * 100)}%
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {METRONOME_KITS.map((kit) => (
                <button
                  key={kit.id}
                  type="button"
                  onClick={() =>
                    onChangeMetronome((prev) => ({ ...prev, kit: kit.id }))
                  }
                  className={`min-h-[44px] px-3 py-2 rounded-md border text-left transition-colors cursor-pointer ${
                    metronome.kit === kit.id
                      ? 'bg-[#00F0FF]/10 border-[#00F0FF]/60 text-white'
                      : 'bg-[#08090C]/60 border-white/10 text-slate-400 hover:border-white/25 hover:text-slate-200'
                  }`}
                >
                  <div className="text-xs font-medium whitespace-nowrap truncate">
                    {kit.label}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {kit.desc}
                  </div>
                </button>
              ))}
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(metronome.volume * 100)}
              aria-label="Volume Metronomo"
              onChange={(e) =>
                onChangeMetronome((prev) => ({
                  ...prev,
                  volume: Number(e.target.value) / 100,
                }))
              }
              className="krono-slider w-full mt-1"
            />
          </div>

          {/* Time Signature & Subdivision */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-white/8">
            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium text-slate-300">
                Metro (Time Signature)
              </span>
              <div className="grid grid-cols-4 gap-1.5">
                {TIME_SIGNATURES.map((ts) => {
                  const active =
                    metronome.beatsPerBar === ts.num &&
                    metronome.beatUnit === ts.den;
                  return (
                    <button
                      key={ts.label}
                      type="button"
                      onClick={() => setTimeSignature(ts.num, ts.den)}
                      className={`min-h-[40px] rounded text-xs font-mono-tabular font-medium border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#00F0FF] text-[#08090C] border-[#00F0FF] font-bold'
                          : 'bg-[#08090C]/60 text-slate-300 border-white/10 hover:border-white/25'
                      }`}
                    >
                      {ts.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium text-slate-300">
                Suddivisione
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {SUBDIVISIONS.map((sub) => {
                  const active = metronome.subdivision === sub.id;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() =>
                        onChangeMetronome((prev) => ({
                          ...prev,
                          subdivision: sub.id,
                        }))
                      }
                      className={`min-h-[40px] px-1.5 rounded text-xs font-mono-tabular border transition-colors flex flex-col items-center justify-center cursor-pointer ${
                        active
                          ? 'bg-[#00F0FF]/15 text-[#00F0FF] border-[#00F0FF]/60 font-semibold'
                          : 'bg-[#08090C]/60 text-slate-300 border-white/10 hover:border-white/25'
                      }`}
                    >
                      <span className="leading-tight">{sub.id}</span>
                      <span className="text-[10px] text-slate-500 leading-tight">
                        {sub.ratio}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Tempo Variations / Trainer */}
          <div className="flex flex-col gap-3 pt-2 border-t border-white/8">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-300">
                Variazioni di BPM & Trainer
              </span>
              <div className="flex items-center gap-1 p-0.5 rounded-md bg-[#08090C] border border-white/10">
                {(
                  [
                    { id: 'fixed', label: 'Fisso', icon: Lock },
                    { id: 'ramp', label: 'Ramp', icon: TrendingUp },
                    { id: 'gap', label: 'Gap', icon: EyeOff },
                  ] as Array<{
                    id: TempoVariationMode;
                    label: string;
                    icon: React.FC<{ className?: string }>;
                  }>
                ).map((mode) => {
                  const Icon = mode.icon;
                  const active = trainer.mode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() =>
                        onChangeTrainer((prev) => ({ ...prev, mode: mode.id }))
                      }
                      className={`px-2.5 py-1.5 rounded text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[#1A2130] text-[#00F0FF]'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{mode.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {trainer.mode === 'fixed' && (
              <p className="text-xs text-slate-400 leading-relaxed">
                Tempo bloccato su <span className="font-mono-tabular text-slate-200">{bpm} BPM</span>. Usa{' '}
                <span className="text-slate-200">Ramp</span> per accelerazioni progressive o{' '}
                <span className="text-slate-200">Gap</span> per allenare il senso del tempo su battute mute.
              </p>
            )}

            {trainer.mode === 'ramp' && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <label className="flex flex-col gap-1 text-[11px] text-slate-400">
                  <span>Inizio BPM</span>
                  <NumericField
                    value={trainer.rampStartBpm}
                    min={20}
                    max={300}
                    onCommit={(val) =>
                      onChangeTrainer((p) => ({ ...p, rampStartBpm: val }))
                    }
                    className="h-9 px-2 rounded bg-[#08090C] border border-white/15 font-mono-tabular text-xs text-white focus:border-[#00F0FF] outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] text-slate-400">
                  <span>Target BPM</span>
                  <NumericField
                    value={trainer.rampTargetBpm}
                    min={20}
                    max={300}
                    onCommit={(val) =>
                      onChangeTrainer((p) => ({ ...p, rampTargetBpm: val }))
                    }
                    className="h-9 px-2 rounded bg-[#08090C] border border-white/15 font-mono-tabular text-xs text-white focus:border-[#00F0FF] outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] text-slate-400">
                  <span>Passo (+BPM)</span>
                  <NumericField
                    value={trainer.rampStepBpm}
                    min={1}
                    max={30}
                    onCommit={(val) =>
                      onChangeTrainer((p) => ({ ...p, rampStepBpm: val }))
                    }
                    className="h-9 px-2 rounded bg-[#08090C] border border-white/15 font-mono-tabular text-xs text-white focus:border-[#00F0FF] outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] text-slate-400">
                  <span>Ogni N Battute</span>
                  <NumericField
                    value={trainer.rampEveryBars}
                    min={1}
                    max={32}
                    onCommit={(val) =>
                      onChangeTrainer((p) => ({ ...p, rampEveryBars: val }))
                    }
                    className="h-9 px-2 rounded bg-[#08090C] border border-white/15 font-mono-tabular text-xs text-white focus:border-[#00F0FF] outline-none"
                  />
                </label>
              </div>
            )}

            {trainer.mode === 'gap' && (
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1 text-[11px] text-slate-400">
                  <span>Battute Attive (Audio ON)</span>
                  <NumericField
                    value={trainer.gapPlayBars}
                    min={1}
                    max={16}
                    onCommit={(val) =>
                      onChangeTrainer((p) => ({ ...p, gapPlayBars: val }))
                    }
                    className="h-9 px-2.5 rounded bg-[#08090C] border border-white/15 font-mono-tabular text-xs text-white focus:border-[#00F0FF] outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] text-slate-400">
                  <span>Battute in Silenzio</span>
                  <NumericField
                    value={trainer.gapMuteBars}
                    min={1}
                    max={16}
                    onCommit={(val) =>
                      onChangeTrainer((p) => ({ ...p, gapMuteBars: val }))
                    }
                    className="h-9 px-2.5 rounded bg-[#08090C] border border-white/15 font-mono-tabular text-xs text-white focus:border-[#00F0FF] outline-none"
                  />
                </label>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
