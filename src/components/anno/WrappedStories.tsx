import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { X, ChevronLeft, ChevronRight } from 'lucide-react';
import { DialogFrame } from '../ui/DialogFrame';
import { fmt, fmtEur } from '../../lib/storicoFormat';
import { MESI_IT, type WrappedStats } from '../../lib/yearWrapped';

// Colori fissi (non seguono il tema): il Wrapped è una "copertina", deve restare uguale in chiaro e scuro
const SFONDI = [
  'linear-gradient(160deg,#1b1340 0%,#4b1d8f 55%,#e0457b 100%)',
  'linear-gradient(160deg,#04293a 0%,#0b6e6e 55%,#3ddc97 100%)',
  'linear-gradient(160deg,#2b0b0b 0%,#a1281b 55%,#ffb03b 100%)',
  'linear-gradient(160deg,#0a1a3f 0%,#1f4fd1 55%,#5ad1ff 100%)',
  'linear-gradient(160deg,#1a1a1a 0%,#3d3d3d 50%,#c9f950 100%)',
  'linear-gradient(160deg,#2a0838 0%,#7b1fa2 55%,#ff8a65 100%)',
];

/** Numero che sale da 0 al valore (animazione breve all'apertura della schermata). */
function Conta({ valore, euro = false, durata = 1100 }: { valore: number; euro?: boolean; durata?: number }) {
  const [v, setV] = useState(0);
  useEffect(() => {
    const ridotto = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (ridotto) { setV(valore); return; }
    let raf = 0;
    const t0 = performance.now();
    const passo = (t: number) => {
      const p = Math.min(1, (t - t0) / durata);
      setV(valore * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(passo);
    };
    raf = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(raf);
  }, [valore, durata]);
  return <>{euro ? fmtEur(Math.round(v)) : fmt(Math.round(v))}</>;
}

interface Slide { key: string; contenuto: ReactNode }

const Grande = ({ children }: { children: ReactNode }) => (
  <div className="wr-in text-6xl sm:text-7xl font-black tracking-tight leading-none my-3" style={{ animationDelay: '120ms' }}>{children}</div>
);
const Sopra = ({ children }: { children: ReactNode }) => (
  <p className="wr-in text-sm uppercase tracking-[0.2em] font-bold opacity-80">{children}</p>
);
const Sotto = ({ children, ritardo = 260 }: { children: ReactNode; ritardo?: number }) => (
  <p className="wr-in text-lg sm:text-xl font-medium opacity-95 max-w-md" style={{ animationDelay: `${ritardo}ms` }}>{children}</p>
);
const Riga = ({ etichetta, valore, ritardo }: { etichetta: string; valore: ReactNode; ritardo: number }) => (
  <div className="wr-in flex items-baseline justify-between gap-4 border-b border-white/20 py-2" style={{ animationDelay: `${ritardo}ms` }}>
    <span className="opacity-80">{etichetta}</span><span className="text-2xl font-black">{valore}</span>
  </div>
);

function costruisciSlide(s: WrappedStats): Slide[] {
  const out: Slide[] = [];
  const a = s.attivita;
  const pct = (x: number) => `${x > 0 ? '+' : ''}${(x * 100).toFixed(1)}%`;

  out.push({ key: 'intro', contenuto: <>
    <Sopra>Syrio Wrapped</Sopra>
    <Grande>Il tuo {s.anno}</Grande>
    <Sotto>Un anno di strada, clienti e trattative. Ecco com'è andata.</Sotto>
    <p className="wr-in mt-10 text-sm opacity-70" style={{ animationDelay: '600ms' }}>Tocca a destra per andare avanti →</p>
  </> });

  if (a.visite > 0) out.push({ key: 'visite', contenuto: <>
    <Sopra>Sul campo</Sopra>
    <Grande><Conta valore={a.visite} /></Grande>
    <Sotto>visite fatte, da {fmt(s.clientiVisitati)} clienti diversi in {fmt(s.giorniSulCampo)} giorni fuori ufficio.</Sotto>
    {a.visiteFreddo > 0 && <Sotto ritardo={420}>Di queste, <b>{fmt(a.visiteFreddo)}</b> erano porte nuove, a freddo.</Sotto>}
  </> });

  if (s.clientePiuVisitato) out.push({ key: 'cliente-visitato', contenuto: <>
    <Sopra>Il cliente che hai visto di più</Sopra>
    <Grande><span className="text-4xl sm:text-5xl break-words">{s.clientePiuVisitato.nome}</span></Grande>
    <Sotto>{s.clientePiuVisitato.visite} visite in un anno. Ormai ti offrono il caffè senza chiedere.</Sotto>
  </> });

  if (a.chiamate + a.email + a.eventi + a.formazioni > 0) out.push({ key: 'contatti', contenuto: <>
    <Sopra>Non solo visite</Sopra>
    <div className="w-full max-w-sm mt-4">
      {a.chiamate > 0 && <Riga etichetta="Chiamate" valore={<Conta valore={a.chiamate} />} ritardo={100} />}
      {a.email > 0 && <Riga etichetta="Email registrate" valore={<Conta valore={a.email} />} ritardo={200} />}
      {a.eventi > 0 && <Riga etichetta="Fiere e giornate banco" valore={<Conta valore={a.eventi} />} ritardo={300} />}
      {a.formazioni > 0 && <Riga etichetta="Formazioni" valore={<Conta valore={a.formazioni} />} ritardo={400} />}
      <Riga etichetta="Attività in totale" valore={<Conta valore={a.totale} />} ritardo={500} />
    </div>
  </> });

  if (s.giornoTop || s.meseTop) out.push({ key: 'ritmo', contenuto: <>
    <Sopra>Il tuo ritmo</Sopra>
    {s.meseTop && <><Grande><span className="capitalize">{MESI_IT[s.meseTop.mese]}</span></Grande>
      <Sotto>è stato il mese più intenso: {fmt(s.meseTop.conteggio)} attività.</Sotto></>}
    {s.giornoTop && <Sotto ritardo={420}>Il giorno record: <b>{new Date(s.giornoTop.data).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })}</b>, con {s.giornoTop.conteggio} attività.</Sotto>}
  </> });

  const o = s.opportunita;
  if (o.create + o.vinte + o.perse > 0) out.push({ key: 'opportunita', contenuto: <>
    <Sopra>Trattative</Sopra>
    <Grande><Conta valore={o.valoreVinto} euro /></Grande>
    <Sotto>chiusi in {fmt(o.vinte)} {o.vinte === 1 ? 'opportunità vinta' : 'opportunità vinte'}{o.winRate !== null ? `, con il ${Math.round(o.winRate * 100)}% di trattative andate a buon fine` : ''}.</Sotto>
    {o.piuGrande && <Sotto ritardo={420}>La più grande: <b>{o.piuGrande.nome}</b>, {fmtEur(o.piuGrande.valore)}.</Sotto>}
    {o.motivoPerditaTop && <Sotto ritardo={560}>Quando hai perso, il motivo più frequente è stato: <b>{o.motivoPerditaTop}</b>.</Sotto>}
  </> });

  if (s.offerte.inviate > 0 || s.nuoviContatti > 0) out.push({ key: 'offerte', contenuto: <>
    <Sopra>Semina</Sopra>
    <div className="w-full max-w-sm mt-4">
      {s.offerte.inviate > 0 && <Riga etichetta="Offerte inviate" valore={<Conta valore={s.offerte.inviate} />} ritardo={100} />}
      {s.offerte.valore > 0 && <Riga etichetta="Valore offerte" valore={<Conta valore={s.offerte.valore} euro />} ritardo={200} />}
      {s.offerte.accettate > 0 && <Riga etichetta="Offerte accettate" valore={<Conta valore={s.offerte.accettate} />} ritardo={300} />}
      {s.nuoviContatti > 0 && <Riga etichetta="Nuovi contatti in Syrio" valore={<Conta valore={s.nuoviContatti} />} ritardo={400} />}
      {s.todoFatti > 0 && <Riga etichetta="Cose da fare completate" valore={<Conta valore={s.todoFatti} />} ritardo={500} />}
    </div>
  </> });

  const v = s.vendite;
  if (v) {
    out.push({ key: 'fatturato', contenuto: <>
      <Sopra>Fatturato {s.anno}</Sopra>
      <Grande><Conta valore={v.fatturato} euro /></Grande>
      {v.delta !== null && <Sotto>{pct(v.delta)} rispetto al {s.anno - 1} ({fmtEur(v.fatturatoPrec)}).</Sotto>}
      {v.budgetPct !== null && <Sotto ritardo={420}>Budget raggiunto al <b>{Math.round(v.budgetPct * 100)}%</b> ({fmtEur(v.budget)}).</Sotto>}
      <Sotto ritardo={560}>{v.clientiAttivi === 1 ? 'Un cliente ha comprato' : `${fmt(v.clientiAttivi)} clienti hanno comprato`}{v.clientiNuovi > 0 ? `, ${fmt(v.clientiNuovi)} per la prima volta` : ''}.</Sotto>
    </> });
    if (v.topCliente) out.push({ key: 'top-cliente', contenuto: <>
      <Sopra>Il tuo cliente numero 1</Sopra>
      <Grande><span className="text-4xl sm:text-5xl break-words">{v.topCliente.nome}</span></Grande>
      <Sotto>{fmtEur(v.topCliente.fatturato)} di fatturato.</Sotto>
      {v.topProdotto && <Sotto ritardo={420}>Il prodotto più venduto: <b>{v.topProdotto.nome}</b> ({fmtEur(v.topProdotto.fatturato)}).</Sotto>}
      {v.meseMigliore && <Sotto ritardo={560}>Il mese d'oro: <b className="capitalize">{MESI_IT[v.meseMigliore.mese]}</b>, {fmtEur(v.meseMigliore.importo)}.</Sotto>}
    </> });
    if (v.clientiRitrovati.length > 0) out.push({ key: 'ritrovati', contenuto: <>
      <Sopra>Bentornati</Sopra>
      <Sotto ritardo={80}>Clienti fermi l'anno scorso che hai fatto ripartire:</Sotto>
      <div className="w-full max-w-sm mt-4">
        {v.clientiRitrovati.map((c, i) => <Riga key={c.nome} etichetta={c.nome} valore={fmtEur(c.fatturato)} ritardo={200 + i * 120} />)}
      </div>
    </> });
  }

  out.push({ key: 'profilo', contenuto: <>
    <Sopra>Il tuo {s.anno} in una parola</Sopra>
    <Grande><span className="text-5xl sm:text-6xl">{s.profilo.titolo}</span></Grande>
    <Sotto>{s.profilo.descrizione}</Sotto>
  </> });

  out.push({ key: 'riepilogo', contenuto: <>
    <Sopra>Il tuo {s.anno}</Sopra>
    <div className="wr-in grid grid-cols-2 gap-3 w-full max-w-md mt-5 text-left" style={{ animationDelay: '120ms' }}>
      {[
        ['Visite', fmt(a.visite)],
        ['Clienti visitati', fmt(s.clientiVisitati)],
        ['Opportunità vinte', fmt(o.vinte)],
        ['Valore vinto', fmtEur(o.valoreVinto)],
        ...(v ? [['Fatturato', fmtEur(v.fatturato)], ['vs anno prima', v.delta !== null ? pct(v.delta) : '—']] : []),
        ['Aperte → ' + (s.anno + 1), `${fmt(o.aperte)} · ${fmtEur(o.valoreAperto)}`],
        ['Profilo', s.profilo.titolo],
      ].map(([k, val]) => (
        <div key={k} className="rounded-xl bg-white/12 px-3 py-2.5" style={{ background: 'rgba(255,255,255,0.12)' }}>
          <div className="text-[11px] uppercase tracking-wider opacity-75">{k}</div>
          <div className="text-lg font-black leading-tight break-words">{val}</div>
        </div>
      ))}
    </div>
    <div className="mt-5"><Sotto ritardo={400}>Si riparte: il {s.anno + 1} è tutto da scrivere.</Sotto></div>
  </> });

  return out;
}

export function WrappedStories({ stats, onClose }: { stats: WrappedStats; onClose: () => void }) {
  const slides = useMemo(() => costruisciSlide(stats), [stats]);
  const [i, setI] = useState(0);
  const avanti = () => setI(x => Math.min(slides.length - 1, x + 1));
  const indietro = () => setI(x => Math.max(0, x - 1));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); avanti(); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); indietro(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const slide = slides[i];
  return (
    <DialogFrame className="fixed inset-0 flex items-center justify-center bg-black/80" aria-label={`Wrapped ${stats.anno}`}>
      <style>{`
        @keyframes wrIn { from { opacity: 0; transform: translateY(18px) scale(.98); } to { opacity: 1; transform: none; } }
        .wr-in { opacity: 0; animation: wrIn .55s cubic-bezier(.2,.8,.2,1) forwards; }
        @media (prefers-reduced-motion: reduce) { .wr-in { animation: none; opacity: 1; } }
      `}</style>
      <div
        className="relative w-full h-full sm:h-[min(92vh,820px)] sm:max-w-[460px] sm:rounded-3xl overflow-hidden text-white shadow-2xl select-none"
        style={{ background: SFONDI[i % SFONDI.length], transition: 'background .5s ease' }}
      >
        {/* Barre di avanzamento */}
        <div className="absolute top-3 left-3 right-3 flex gap-1 z-20">
          {slides.map((s, j) => (
            <div key={s.key} className="h-1 flex-1 rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,0.3)' }}>
              <div className="h-full bg-white transition-all duration-300" style={{ width: j <= i ? '100%' : '0%' }} />
            </div>
          ))}
        </div>
        <button data-dialog-close onClick={onClose} aria-label="Chiudi" className="absolute top-6 right-3 z-30 p-2 rounded-full hover:bg-white/20">
          <X size={22} />
        </button>

        {/* Zone tocco: sinistra indietro, destra avanti */}
        <button aria-label="Schermata precedente" onClick={indietro} className="absolute left-0 top-0 bottom-0 w-1/3 z-10 cursor-w-resize" />
        <button aria-label="Schermata successiva" onClick={avanti} className="absolute right-0 top-0 bottom-0 w-2/3 z-10 cursor-e-resize" />

        <div key={slide.key} className="relative h-full flex flex-col items-center justify-center text-center px-7 pb-16 pt-14 pointer-events-none">
          {slide.contenuto}
        </div>

        <div className="absolute bottom-4 left-0 right-0 flex items-center justify-center gap-4 z-20">
          <button onClick={indietro} disabled={i === 0} aria-label="Indietro" className="p-2 rounded-full disabled:opacity-30 hover:bg-white/20"><ChevronLeft size={22} /></button>
          <span className="text-xs opacity-80 tabular-nums">{i + 1} / {slides.length}</span>
          {i < slides.length - 1
            ? <button onClick={avanti} aria-label="Avanti" className="p-2 rounded-full hover:bg-white/20"><ChevronRight size={22} /></button>
            : <button onClick={onClose} className="px-4 py-1.5 rounded-full bg-white text-black text-sm font-bold">Fine</button>}
        </div>
      </div>
    </DialogFrame>
  );
}
