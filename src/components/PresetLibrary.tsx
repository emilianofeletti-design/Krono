import React, { useRef, useState } from 'react';
import { Download, Upload, Trash2, Check, Disc3 } from 'lucide-react';
import { DrumKitId, PresetStyle, SavedUserPattern } from '../types/audio';

const KIT_LABELS: Record<DrumKitId, string> = {
  session_rock: 'LA Session Rock',
  open_studio: 'Open Source Studio',
  grunge_90s: 'Seattle 90s Raw',
  hard_rock_80s: 'Sunset Strip 80s',
  new_wave_reggae: 'Reggae-Rock Tight',
  acoustic: 'Jazz Vintage Dry',
  breakbeat: 'Breakbeat Vinyl',
  tr808: 'Analog 808',
  tr909: 'Analog 909',
  cr78: 'CR-78 Vintage',
  mrk2: 'MRK-2 Retro',
  industrial: 'Cyber Industrial',
};

interface PresetLibraryProps {
  presets: PresetStyle[];
  activePresetId: string | null;
  onSelectPreset: (preset: PresetStyle) => void;
  savedPatterns: SavedUserPattern[];
  onLoadSaved: (saved: SavedUserPattern) => void;
  onDeleteSaved: (id: string) => void;
  onExportCurrent: () => string;
  onImportJson: (raw: string) => boolean;
}

export const PresetLibrary: React.FC<PresetLibraryProps> = ({
  presets,
  activePresetId,
  onSelectPreset,
  savedPatterns,
  onLoadSaved,
  onDeleteSaved,
  onExportCurrent,
  onImportJson,
}) => {
  const [importError, setImportError] = useState<string | null>(null);
  const [copiedMsg, setCopiedMsg] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDownloadJson = () => {
    const json = onExportCurrent();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `krono-pattern-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setCopiedMsg(true);
    setTimeout(() => setCopiedMsg(false), 2000);
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const ok = onImportJson(String(reader.result ?? ''));
      setImportError(ok ? null : 'File JSON non valido per KRONO.');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <section
      id="preset"
      aria-label="Stili Preimpostati e Libreria Pattern"
      className="border border-white/10 bg-[#0F1218] rounded-xl p-4 sm:p-6 flex flex-col gap-6"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/8 pb-4">
        <div>
          <h2 className="font-display text-lg font-bold tracking-wide text-white">
            Stili Ritmici Preimpostati
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Carica istantaneamente pattern complessi con metro, BPM, swing e kit dedicati.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadJson}
            className="min-h-[40px] px-3 py-1.5 rounded-md border border-white/10 bg-[#151922] hover:border-[#00F0FF]/50 hover:text-[#00F0FF] text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            {copiedMsg ? (
              <Check className="w-3.5 h-3.5 text-[#00F0FF]" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            <span>{copiedMsg ? 'Esportato' : 'Esporta JSON'}</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[40px] px-3 py-1.5 rounded-md border border-white/10 bg-[#151922] hover:border-[#00F0FF]/50 hover:text-[#00F0FF] text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Importa JSON</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleFileImport}
            className="hidden"
          />
        </div>
      </div>

      {importError && (
        <div className="px-3 py-2 rounded border border-[#FF2A6D]/50 bg-[#FF2A6D]/10 text-xs text-[#FF2A6D]">
          {importError}
        </div>
      )}

      {/* Factory Preset Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {presets.map((preset) => {
          const isActive = activePresetId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => onSelectPreset(preset)}
              className={`p-3.5 rounded-lg border text-left transition-all flex flex-col justify-between gap-2.5 cursor-pointer ${
                isActive
                  ? 'bg-[#00F0FF]/10 border-[#00F0FF] shadow-[0_0_16px_rgba(0,240,255,0.12)]'
                  : 'bg-[#08090C]/70 border-white/10 hover:border-white/25 hover:bg-[#121620]'
              }`}
            >
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display font-semibold text-sm text-white truncate">
                    {preset.name}
                  </span>
                  {isActive && (
                    <Disc3 className="w-4 h-4 text-[#00F0FF] shrink-0" />
                  )}
                </div>
                <div className="flex items-center gap-1.5 text-[11px] font-mono-tabular text-slate-400">
                  <span>{preset.genre}</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#00F0FF]">{preset.bpm} BPM</span>
                </div>
              </div>

              <p className="text-xs text-slate-400 leading-relaxed line-clamp-2">
                {preset.description}
              </p>

              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-mono-tabular text-slate-500 pt-1 border-t border-white/6">
                <span>
                  {preset.beatsPerBar}/{preset.beatUnit}
                  {preset.subdivision === '1/8T' ? ' (Terzine)' : ''}
                </span>
                <span aria-hidden="true">·</span>
                <span>{preset.stepCount} step</span>
                <span aria-hidden="true">·</span>
                <span className="text-slate-300">{KIT_LABELS[preset.kit]}</span>
                {preset.swing > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Swing {preset.swing}%</span>
                  </>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* User Saved Patterns (localStorage) */}
      <div className="flex flex-col gap-3 pt-2 border-t border-white/8">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-display font-semibold text-slate-200">
            Pattern Salvati nel Browser ({savedPatterns.length})
          </h3>
          <span className="text-xs text-slate-500">
            Archiviazione locale persistente
          </span>
        </div>

        {savedPatterns.length === 0 ? (
          <p className="text-xs text-slate-500 py-3">
            Nessun pattern personalizzato salvato. Usa il pulsante &ldquo;Salva Pattern&rdquo; nella Drum Machine per conservare i tuoi ritmi in locale.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {savedPatterns.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-white/10 bg-[#08090C]/70"
              >
                <button
                  type="button"
                  onClick={() => onLoadSaved(item)}
                  className="flex-1 text-left min-w-0 cursor-pointer group"
                >
                  <div className="text-xs font-medium text-white group-hover:text-[#00F0FF] truncate transition-colors">
                    {item.name}
                  </div>
                  <div className="text-[11px] font-mono-tabular text-slate-400">
                    {item.bpm} BPM · {item.beatsPerBar}/{item.beatUnit} · {item.stepCount} step
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteSaved(item.id)}
                  aria-label={`Elimina ${item.name}`}
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded text-slate-500 hover:text-[#FF2A6D] hover:bg-[#FF2A6D]/10 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
