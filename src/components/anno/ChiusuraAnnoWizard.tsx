import { useRef, useState } from 'react';
import { X, Download, Sparkles, Briefcase, Target, Upload, CheckCircle2, Euro } from 'lucide-react';
import { DialogFrame } from '../ui/DialogFrame';
import { useToast } from '../ui/ToastContext';
import { useAuth } from '../../lib/authContext';
import { useStore } from '../../store/useStore';
import { useStoricoStore } from '../../store/storicoStore';
import { downloadBackup } from '../../lib/backup';
import { saveChiusuraAnno } from '../../lib/storicoFirestore';
import { fmt, fmtEur } from '../../lib/storicoFormat';
import type { WrappedStats } from '../../lib/yearWrapped';
import { calcolaWrappedCorrente } from './annoUtils';

interface Props {
  anno: number;
  stats: WrappedStats;
  onOpenWrapped: () => void;
  onCaricaFile: (file: File) => Promise<boolean>;
  onClose: () => void;
}

const PASSI = ['Il tuo anno', 'Backup', 'Opportunità', 'Budget', 'Storico vendite', 'Apri l\'anno'];

/**
 * Procedura di fine anno: niente viene cancellato. Si salva un backup, si blocca il Wrapped,
 * le opportunità aperte passano al nuovo anno così come sono e si imposta l'anno di lavoro.
 */
export function ChiusuraAnnoWizard({ anno, stats, onOpenWrapped, onCaricaFile, onClose }: Props) {
  const nuovo = anno + 1;
  const { showToast } = useToast();
  const { user } = useAuth();
  const { deals, contacts, todos } = useStore();
  const { budgetPerAnno, chiudiAnno } = useStoricoStore();
  const [passo, setPasso] = useState(0);
  const [backupFatto, setBackupFatto] = useState(false);
  const [budgetNuovo, setBudgetNuovo] = useState<number>(budgetPerAnno[String(nuovo)]?.annuale || 0);
  const [fileCaricato, setFileCaricato] = useState('');
  const [salvataggio, setSalvataggio] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const aperte = Object.values(deals)
    .filter(d => d.stage !== 'chiuso-vinto' && d.stage !== 'chiuso-perso')
    .sort((a, b) => (b.value || 0) - (a.value || 0));
  const todoAperti = Object.values(todos).filter(t => t.status !== 'fatto').length;

  const conferma = async () => {
    setSalvataggio(true);
    try {
      // Il Wrapped resta bloccato com'era alla chiusura, anche se poi i dati cambiano
      // Ricalcolato adesso: include un eventuale file vendite caricato durante la procedura
      if (user) await saveChiusuraAnno(anno, { stats: calcolaWrappedCorrente(anno) });
    } catch {
      showToast('Riepilogo non salvato nel cloud: lo ricalcolo quando lo apri', 'error');
    }
    const st = useStoricoStore.getState();
    chiudiAnno(anno);
    // Budget del nuovo anno: si scrive dopo il cambio d'anno, così finisce sull'anno giusto
    if (budgetNuovo > 0) {
      useStoricoStore.getState().setBudget({ annuale: budgetNuovo, mensile: st.budgetPerAnno[String(nuovo)]?.mensile ?? {} });
    }
    setSalvataggio(false);
    showToast(`Buon ${nuovo}! Il ${anno} è chiuso e resta consultabile`, 'success');
    onClose();
  };

  const card = 'rounded-panel border border-line bg-canvas dark:bg-raised/40 p-4';

  return (
    <DialogFrame className="fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4" aria-label={`Chiudi il ${anno}`}>
      <div className="bg-surface w-full sm:max-w-xl max-h-[92vh] overflow-y-auto rounded-t-panel sm:rounded-panel border border-line shadow-panel">
        <div className="flex items-start justify-between gap-3 p-5 border-b border-line">
          <div>
            <h2 className="text-lg font-semibold text-foreground">Chiudi il {anno}, apri il {nuovo}</h2>
            <p className="text-xs text-muted mt-0.5">Passo {passo + 1} di {PASSI.length} · {PASSI[passo]} · nessun dato viene cancellato</p>
          </div>
          <button onClick={onClose} aria-label="Chiudi" className="p-1.5 rounded-md hover:bg-raised text-secondary"><X size={18} /></button>
        </div>

        <div className="flex gap-1 px-5 pt-4">
          {PASSI.map((p, j) => <div key={p} className={`h-1 flex-1 rounded-full ${j <= passo ? 'bg-action' : 'bg-raised'}`} />)}
        </div>

        <div className="p-5 space-y-4 text-sm text-secondary">
          {passo === 0 && <>
            <p>Prima di voltare pagina, guarda com'è andato il tuo {anno}. Il riepilogo viene salvato così com'è al momento della chiusura.</p>
            <div className="grid grid-cols-2 gap-3">
              <div className={card}><div className="text-xs text-muted">Visite</div><div className="text-xl font-semibold text-foreground">{fmt(stats.attivita.visite)}</div></div>
              <div className={card}><div className="text-xs text-muted">Opportunità vinte</div><div className="text-xl font-semibold text-foreground">{fmt(stats.opportunita.vinte)}</div></div>
              <div className={card}><div className="text-xs text-muted">Clienti visitati</div><div className="text-xl font-semibold text-foreground">{fmt(stats.clientiVisitati)}</div></div>
              <div className={card}><div className="text-xs text-muted">Fatturato</div><div className="text-xl font-semibold text-foreground">{stats.vendite ? fmtEur(stats.vendite.fatturato) : '—'}</div></div>
            </div>
            <button onClick={onOpenWrapped} className="w-full flex items-center justify-center gap-2 py-3 rounded-md font-bold text-white" style={{ background: 'linear-gradient(110deg,#4b1d8f,#e0457b)' }}>
              <Sparkles size={18} /> Guarda il tuo Wrapped {anno}
            </button>
          </>}

          {passo === 1 && <>
            <p>Scarica una copia completa di tutti i dati (contatti, visite, opportunità, offerte, storico, budget). Tienila in un posto sicuro: è la fotografia del {anno}.</p>
            <button onClick={() => { downloadBackup(); setBackupFatto(true); }} className="w-full flex items-center justify-center gap-2 py-3 rounded-md font-bold bg-action text-action-foreground">
              <Download size={18} /> Scarica il backup del {anno}
            </button>
            {backupFatto && <p className="flex items-center gap-2 text-success font-medium"><CheckCircle2 size={16} /> Backup scaricato</p>}
            <p className="text-xs text-muted">Puoi anche saltare questo passo: i dati restano comunque nell'app e nel cloud.</p>
          </>}

          {passo === 2 && <>
            <p className="flex items-start gap-2"><Briefcase size={16} className="mt-0.5 shrink-0 text-accent" />
              <span><b className="text-foreground">{aperte.length} opportunità aperte</b> ({fmtEur(aperte.reduce((s, d) => s + (d.value || 0), 0))}) passano al {nuovo} così come sono, con scadenze e prossime azioni. Anche le <b className="text-foreground">{todoAperti} cose da fare</b> aperte restano dove sono.</span>
            </p>
            {aperte.length > 0 && (
              <ul className="divide-y divide-line rounded-panel border border-line">
                {aperte.slice(0, 6).map(d => (
                  <li key={d.id} className="flex items-center justify-between gap-3 px-3 py-2">
                    <span className="truncate text-foreground">{contacts[d.contactId]?.company || d.nomeStorico || 'Cliente'}</span>
                    <span className="font-mono text-xs shrink-0">{fmtEur(d.value || 0)}</span>
                  </li>
                ))}
                {aperte.length > 6 && <li className="px-3 py-2 text-xs text-muted">e altre {aperte.length - 6}…</li>}
              </ul>
            )}
            <p className="text-xs text-muted">Visite, eventi e opportunità chiuse del {anno} restano nello storico di ogni cliente.</p>
          </>}

          {passo === 3 && <>
            <p className="flex items-start gap-2"><Target size={16} className="mt-0.5 shrink-0 text-accent" />
              <span>Budget {nuovo}. Se non lo conosci ancora lascia vuoto: lo inserisci quando arriva da <b className="text-foreground">Storico vendite → Budget</b>.</span>
            </p>
            <div className="relative">
              <Euro size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
              <input type="number" min={0} value={budgetNuovo || ''} onChange={e => setBudgetNuovo(parseFloat(e.target.value) || 0)}
                placeholder={`Budget ${nuovo} (facoltativo)`}
                className="w-full pl-9 pr-4 py-3 border border-line rounded-md text-lg font-bold bg-canvas dark:bg-raised text-foreground focus:outline-none focus:ring-2 focus:ring-accent" />
            </div>
            {budgetPerAnno[String(anno)]?.annuale ? <p className="text-xs text-muted">Il budget {anno} ({fmtEur(budgetPerAnno[String(anno)].annuale)}) resta salvato sul {anno}.</p> : null}
          </>}

          {passo === 4 && <>
            <p className="flex items-start gap-2"><Upload size={16} className="mt-0.5 shrink-0 text-accent" />
              <span>Carica il nuovo file delle vendite (stesso formato di sempre). Gli anni contenuti nel file vengono aggiornati, <b className="text-foreground">quelli che non contiene restano</b>.</span>
            </p>
            <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv,.numbers" className="hidden"
              onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onCaricaFile(f).then(ok => { if (ok) setFileCaricato(f.name); }); }} />
            <button onClick={() => fileRef.current?.click()} className="w-full flex items-center justify-center gap-2 py-3 rounded-md font-bold bg-raised text-foreground border border-line">
              <Upload size={18} /> {fileCaricato ? 'Carica un altro file' : 'Scegli il file'}
            </button>
            {fileCaricato && <p className="flex items-center gap-2 text-success font-medium"><CheckCircle2 size={16} /> {fileCaricato}</p>}
            <p className="text-xs text-muted">Non ce l'hai ancora? Salta: potrai caricarlo quando vuoi da Storico vendite → Carica nuovo file.</p>
          </>}

          {passo === 5 && <>
            <p>Confermando:</p>
            <ul className="space-y-1.5 list-disc pl-5">
              <li>il {anno} diventa un anno chiuso, con il suo Wrapped e il suo budget, sempre consultabili;</li>
              <li>il {nuovo} diventa l'anno di lavoro: budget e confronti ripartono da lì;</li>
              <li>contatti, visite, opportunità e offerte restano tutti dove sono.</li>
            </ul>
            <p className="text-xs text-muted">Hai sbagliato? Puoi riaprire il {anno} dalla pagina Storico vendite.</p>
          </>}
        </div>

        <div className="flex items-center justify-between gap-3 p-5 border-t border-line">
          <button onClick={() => (passo === 0 ? onClose() : setPasso(p => p - 1))} className="px-4 py-2 rounded-md text-sm font-bold text-secondary bg-raised">
            {passo === 0 ? 'Annulla' : 'Indietro'}
          </button>
          {passo < PASSI.length - 1
            ? <button onClick={() => setPasso(p => p + 1)} className="px-5 py-2 rounded-md text-sm font-bold bg-action text-action-foreground">Avanti</button>
            : <button onClick={conferma} disabled={salvataggio} className="px-5 py-2 rounded-md text-sm font-bold bg-action text-action-foreground disabled:opacity-60">
                {salvataggio ? 'Salvataggio…' : `Apri il ${nuovo}`}
              </button>}
        </div>
      </div>
    </DialogFrame>
  );
}
