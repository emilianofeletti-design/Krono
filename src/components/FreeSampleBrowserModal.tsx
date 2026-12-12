import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Search,
  Play,
  Download,
  RotateCcw,
  Upload,
  Check,
  Loader2,
  Library,
} from 'lucide-react';
import { audioEngine } from '../audio/sampleEngine';
import { FREE_SAMPLE_CATALOG, FreeCatalogSample } from '../audio/realSampleManifest';
import { TRACK_METADATA } from '../audio/presets';
import { CustomVoiceEntry, DrumTrackId } from '../types/audio';

interface FreeSampleBrowserModalProps {
  isOpen: boolean;
  initialTrack: DrumTrackId;
  customVoices: Partial<Record<DrumTrackId, CustomVoiceEntry>>;
  onClose: () => void;
  onAssigned: (voice: DrumTrackId, sampleLabel: string, samplePath: string) => void;
  onResetVoice: (voice: DrumTrackId) => void;
  onUploadLocalFile: (voice: DrumTrackId) => void;
}

const SOURCE_FILTERS = [
  'Tutti',
  'AVL Studio',
  'OSDK',
  'Pearl Master',
  'LM-2',
  'TR-909',
  'TR-808',
  'CR-78',
  'MRK-2',
];

export const FreeSampleBrowserModal: React.FC<FreeSampleBrowserModalProps> = ({
  isOpen,
  initialTrack,
  customVoices,
  onClose,
  onAssigned,
  onResetVoice,
  onUploadLocalFile,
}) => {
  const [selectedTrack, setSelectedTrack] = useState<DrumTrackId>(initialTrack);
  const [sourceFilter, setSourceFilter] = useState<string>('Tutti');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAllTracks, setShowAllTracks] = useState(false);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [assigningId, setAssigningId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setSelectedTrack(initialTrack);
      setErrorMsg(null);
    }
  }, [isOpen, initialTrack]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const filteredSamples = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return FREE_SAMPLE_CATALOG.filter((item) => {
      if (!showAllTracks && q.length === 0 && item.voice !== selectedTrack) {
        return false;
      }
      if (sourceFilter !== 'Tutti' && item.source !== sourceFilter) {
        return false;
      }
      if (q.length > 0) {
        const hay = `${item.name} ${item.source} ${item.voice}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [selectedTrack, sourceFilter, searchQuery, showAllTracks]);

  if (!isOpen) return null;

  const activeTrackMeta = TRACK_METADATA.find((t) => t.id === selectedTrack);
  const activeCustomName = customVoices[selectedTrack]?.name;

  const handlePreview = async (item: FreeCatalogSample) => {
    setErrorMsg(null);
    setLoadingId(item.id);
    try {
      const ok = await audioEngine.previewCatalogSample(item.path, item.voice, 0.9);
      if (!ok) {
        setErrorMsg(`Impossibile scaricare l'anteprima di "${item.name}".`);
      }
    } finally {
      setLoadingId(null);
    }
  };

  const handleAssign = async (item: FreeCatalogSample) => {
    setErrorMsg(null);
    setAssigningId(item.id);
    try {
      const ok = await audioEngine.loadCatalogSampleForVoice(selectedTrack, item.path);
      if (ok) {
        onAssigned(selectedTrack, item.name, item.path);
      } else {
        setErrorMsg(`Errore nel caricamento del campione "${item.name}".`);
      }
    } finally {
      setAssigningId(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Libreria Campioni WAV Free"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-[#08090C]/85 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-xl border border-white/15 bg-[#0F1218] shadow-[0_24px_80px_rgba(0,0,0,0.85)] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-white/10 bg-[#0B0D12]">
          <div className="flex items-center gap-2.5 min-w-0">
            <Library className="w-5 h-5 text-[#00F0FF] shrink-0" />
            <div className="min-w-0">
              <h3 className="font-display text-base sm:text-lg font-bold text-white truncate">
                Libreria Campioni WAV Free ({FREE_SAMPLE_CATALOG.length} suoni)
              </h3>
              <p className="text-[11px] text-slate-400 truncate">
                Anteprima reale e assegnazione istantanea su qualsiasi traccia del sequencer
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi libreria campioni"
            className="min-w-[40px] min-h-[40px] rounded-md border border-white/10 bg-[#151922] text-slate-300 hover:text-white hover:border-white/25 flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Target Track Tabs */}
        <div className="px-4 sm:px-6 pt-3 pb-2.5 border-b border-white/8 bg-[#0D1016] flex flex-col gap-2.5">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <span className="text-[11px] font-mono-tabular uppercase tracking-wider text-slate-400">
              Traccia di destinazione: <strong className="text-[#00F0FF]">{activeTrackMeta?.name}</strong>
            </span>
            <div className="flex items-center gap-2">
              {activeCustomName && (
                <button
                  type="button"
                  onClick={() => onResetVoice(selectedTrack)}
                  className="min-h-[34px] px-2.5 rounded border border-[#FF2A6D]/50 bg-[#FF2A6D]/10 text-[#FF2A6D] text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Ripristina Kit ({activeCustomName})</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onUploadLocalFile(selectedTrack)}
                className="min-h-[34px] px-3 rounded border border-white/15 bg-[#151922] hover:border-[#00F0FF]/50 hover:text-[#00F0FF] text-xs font-medium text-slate-200 flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Carica WAV/MP3 Locale</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {TRACK_METADATA.map((t) => {
              const isSelected = t.id === selectedTrack;
              const hasCustom = Boolean(customVoices[t.id]);
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedTrack(t.id)}
                  className={`min-h-[36px] px-3 rounded border text-xs font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#00F0FF]/15 border-[#00F0FF] text-[#00F0FF]'
                      : 'bg-[#08090C]/80 border-white/10 text-slate-400 hover:text-white hover:border-white/25'
                  }`}
                >
                    <span className="font-mono-tabular font-bold">{t.shortName}</span>
                    <span>{t.name.split(' ')[0]}</span>
                    {hasCustom && (
                      <span
                        className="text-[10px] text-[#00F0FF] font-mono-tabular"
                        title={`Campione attivo: ${customVoices[t.id]?.name}`}
                      >
                        *
                      </span>
                    )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Search & Source Filters */}
        <div className="px-4 sm:px-6 py-3 border-b border-white/8 flex flex-col gap-2.5">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cerca campione (es. Paiste, 909, Pearl, OSDK, Cowbell)..."
                className="w-full min-h-[40px] pl-9 pr-3 rounded-md bg-[#08090C] border border-white/12 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:border-[#00F0FF] outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowAllTracks((v) => !v)}
              className={`min-h-[40px] px-3 rounded-md border text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                showAllTracks
                  ? 'bg-[#00F0FF]/15 border-[#00F0FF]/60 text-[#00F0FF]'
                  : 'bg-[#08090C] border-white/12 text-slate-300 hover:border-white/25'
              }`}
            >
              {showAllTracks ? 'Vista: Tutte le Voci' : 'Vista: Solo Traccia Scelta'}
            </button>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {SOURCE_FILTERS.map((src) => (
              <button
                key={src}
                type="button"
                onClick={() => setSourceFilter(src)}
                className={`min-h-[30px] px-2.5 rounded border text-[11px] font-mono-tabular transition-colors cursor-pointer ${
                  sourceFilter === src
                    ? 'bg-[#00F0FF] text-[#08090C] border-[#00F0FF] font-semibold'
                    : 'bg-[#08090C]/70 border-white/10 text-slate-400 hover:text-white'
                }`}
              >
                {src}
              </button>
            ))}
          </div>

          {errorMsg && (
            <div className="px-3 py-2 rounded border border-[#FF2A6D]/50 bg-[#FF2A6D]/10 text-xs text-[#FF2A6D]">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Sample List */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {filteredSamples.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              Nessun campione trovato per i filtri selezionati. Prova a resettare la ricerca o abilitare &ldquo;Vista: Tutte le Voci&rdquo;.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {filteredSamples.map((item) => {
                const isAssignedHere = customVoices[selectedTrack]?.name === item.name;
                const isPreviewing = loadingId === item.id;
                const isAssigning = assigningId === item.id;
                const voiceBadge = TRACK_METADATA.find((m) => m.id === item.voice)?.shortName ?? item.voice;

                return (
                  <div
                    key={item.id}
                    className={`rounded-lg border p-3 flex items-center justify-between gap-2.5 transition-colors ${
                      isAssignedHere
                        ? 'bg-[#00F0FF]/10 border-[#00F0FF]/60'
                        : 'bg-[#08090C]/80 border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-mono-tabular font-bold text-[#00F0FF] shrink-0">
                          {voiceBadge}
                        </span>
                        <span aria-hidden="true" className="text-slate-600">·</span>
                        <span className="text-xs font-semibold text-white truncate">
                          {item.name}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono-tabular text-slate-400 mt-1 flex items-center gap-2">
                        <span>{item.source}</span>
                        {isAssignedHere && (
                          <span className="text-[#00F0FF] font-semibold">· Caricato</span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={isPreviewing}
                        onClick={() => void handlePreview(item)}
                        title={`Ascolta anteprima di ${item.name}`}
                        className="min-h-[36px] px-2.5 rounded border border-white/15 bg-[#151922] hover:border-[#00F0FF]/60 hover:text-[#00F0FF] text-xs font-medium text-slate-200 flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        {isPreviewing ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#00F0FF]" />
                        ) : (
                          <Play className="w-3.5 h-3.5" />
                        )}
                        <span className="hidden sm:inline">Anteprima</span>
                      </button>

                      <button
                        type="button"
                        disabled={isAssigning}
                        onClick={() => void handleAssign(item)}
                        className={`min-h-[36px] px-2.5 rounded border text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-50 ${
                          isAssignedHere
                            ? 'bg-[#00F0FF] text-[#08090C] border-[#00F0FF]'
                            : 'bg-[#00F0FF]/12 border-[#00F0FF]/50 text-[#00F0FF] hover:bg-[#00F0FF] hover:text-[#08090C]'
                        }`}
                      >
                        {isAssigning ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : isAssignedHere ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Download className="w-3.5 h-3.5" />
                        )}
                        <span>{isAssignedHere ? 'Attivo' : 'Carica'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
