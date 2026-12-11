# KRONO — Metronomo & Batterista Virtuale

Applicazione web gratuita e open-source con estetica minimalista cyberpunk e motore audio **Web Audio API** ad alta precisione (scheduler unificato con lookahead, zero drift di fase tra metronomo e batteria, campioni studio WAV reali e DSP integrato).

---

## Funzionalità principali

### 1. Metronomo di precisione & Trainer BPM
- **Range 20–300 BPM** con inserimento diretto da tastierino numerico, slider continuo, pulsanti `-5 / -1 / +1 / +5` e **Tap Tempo** (pulsante dedicato o tasto `T`).
- **Metri e Suddivisioni**: `2/4`, `3/4`, `4/4`, `5/4`, `6/8`, `7/8`, `9/8`, `12/8` e suddivisioni `1/4`, `1/8`, `1/8T` (terzine), `1/16`, `1/8D` (ottavo puntato), quintuple `5`. Il cambio di metro o suddivisione adatta automaticamente la lunghezza della griglia del sequencer.
- **Matrice Accenti & Timbri**: accenti personalizzabili per ogni battito (`Accento`, `Normale`, `Ghost`, `Muto`) e 4 suoni dedicati (*Legno / Clave*, *Meccanico*, *Rimshot Studio*, *Cyber Pulse*).
- **Modalità Trainer**:
  - **Fisso**: tempo bloccato sul valore impostato.
  - **Ramp**: accelerazione o decelerazione automatica ogni *N* battute verso un target BPM.
  - **Gap Training**: alterna battute attive e battute in silenzio assoluto (silenzia contemporaneamente sia il click del metronomo che la batteria per allenare il senso del tempo).

### 2. Batterista Virtuale, Sequencer & Campioni WAV
- **Sequencer fino a 64 step** (1 o 2 battute auto-sincronizzate) a 8 tracce (`BD`, `SD`, `CH`, `OH`, `CS`, `LT`, `MT`, `RD`) con:
  - 3 livelli dinamici per step (**Ghost Note**, **Normale**, **Accento / Rimshot**) e pennello di disegno rapido.
  - **Poliritmia per singola traccia** (lunghezza indipendente da 3 a 64 step), Mute/Solo e mixer per traccia.
- **12 Kit WAV completi**:
  *LA Session Rock*, *Open Source Studio*, *Seattle 90s Raw*, *Sunset Strip 80s*, *Reggae-Rock Tight*, *Jazz Vintage Dry*, *Breakbeat Vinyl*, *Analog 909*, *Analog 808*, *CR-78 Vintage*, *MRK-2 Retro*, *Cyber Industrial* (con sintesi fisica DSP di backup sempre disponibile anche offline).
- **Cambio campioni dal vivo**: frecce `<` e `>` accanto a ogni strumento per cambiare il campione mentre il groove suona, più modale **Libreria WAV Free** con oltre 60 one-shot cercabili/filtrabili e supporto al caricamento di file audio locali (`.wav`, `.mp3`).
- **5 Riverberi a Convoluzione Studio (IR)**: *Studio Drum Room*, *Small Tight Booth*, *EMT-140 Bright Plate*, *EMT-140 Warm Plate*, *Concrete Arena*.
- **Feel, Groove & Variazioni Random Live**:
  - **Swing Groove** (`1/16` per funk/house oppure `1/8` per shuffle rock/jazz) con respiro dinamico sui levare.
  - **Umanizzazione (Pocket)** con micro-timing differenziato per strumento, alternanza mano forte/debole e micro-variazioni di pitch/timbro.
  - Fader **Variazione Dinamica** e **Variazione Ritmica & Fill** per inserire al volo ghost notes, aperture di hi-hat, accenti su campana/rimshot e fill di fine battuta.

### 3. Stili Preimpostati & Archiviazione
- **16 Stili Ritmici Preimpostati** pronti all'uso con metro, BPM, swing e kit predefinito abbinati.
- **Salvataggio locale** dei pattern personalizzati nel browser (`localStorage`) ed **Export / Import JSON**.

---

## Scorciatoie da tastiera

| Tasto | Azione |
| --- | --- |
| `Spazio` | Avvia / Ferma metronomo e sequencer |
| `T` | Tap Tempo |
| `0`–`9` | Digita direttamente i BPM |
| `+` / `-` | Aumenta o riduce di 1 BPM |
| `Invio` / `Esc` | Conferma o annulla inserimento BPM |

---

## Sviluppo locale e Build

Requisiti: Node.js 18+ (o Bun).

```bash
# Installa le dipendenze
npm install

# Avvia il server di sviluppo (porta 3000)
npm run dev

# Verifica TypeScript
npm run lint

# Crea la build statica di produzione in dist/
npm run build
```

---

## Pubblicazione gratuita su GitHub Pages

Il progetto è configurato in `vite.config.ts` con `base: './'` e include già il workflow automatico `.github/workflows/deploy.yml` (oltre a `public/.nojekyll`):

1. Carica il repository su GitHub (branch `main` o `master`).
2. Nel repository GitHub vai su **Settings → Pages → Build and deployment → Source** e seleziona **GitHub Actions**.
3. Ad ogni push su `main`/`master` (oppure cliccando **Run workflow** nella scheda **Actions**), GitHub installerà le dipendenze, verificherà TypeScript (`npm run lint`), eseguirà `npm run build` e pubblicherà automaticamente l'app.

Se preferisci pubblicare manualmente in locale puoi sempre eseguire `npm install && npm run build` e caricare la cartella `dist/`.

---

## Fonti Audio Open-Source

I campioni WAV e gli impulsi acustici integrati vengono caricati on-demand tramite CDN pubbliche abilitate CORS da raccolte open-source gratuite:
- **oramics/sampled** (AVL Drumkits, Pearl Master Studio, Linn LM-2, TR-808, TR-909, TR-505, CR-78, MRK-2, Voxengo & EMT-140 Impulse Responses)
- **crabacus/the-open-source-drumkit** (Open Source Drumkit close-miked studio samples)
