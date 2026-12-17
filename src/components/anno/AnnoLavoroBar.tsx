import { useEffect, useState } from 'react';
import { CalendarCheck, Sparkles, RotateCcw } from 'lucide-react';
import { useStoricoStore } from '../../store/storicoStore';
import type { WrappedStats } from '../../lib/yearWrapped';
import { APRI_CHIUSURA_KEY, calcolaWrappedCorrente, puoChiudereAnno } from './annoUtils';
import { loadChiusuraAnno } from '../../lib/storicoFirestore';
import { confirmAction } from '../ui/Feedback';
import { WrappedStories } from './WrappedStories';
import { ChiusuraAnnoWizard } from './ChiusuraAnnoWizard';

/** Barra "Anno di lavoro" in Storico vendite: chiusura d'anno, Wrapped degli anni chiusi, riapertura. */
export function AnnoLavoroBar({ onCaricaFile }: { onCaricaFile: (file: File) => Promise<boolean> }) {
  const { annoAttivo, anniChiusi, riapriAnno } = useStoricoStore();
  const [wizard, setWizard] = useState(false);
  const [wrapped, setWrapped] = useState<WrappedStats | null>(null);
  const [statsWizard, setStatsWizard] = useState<WrappedStats | null>(null);
  const chiudibile = puoChiudereAnno(annoAttivo, anniChiusi);

  const apriWizard = () => { setStatsWizard(calcolaWrappedCorrente(annoAttivo)); setWizard(true); };

  // Arrivo dal banner in Dashboard
  useEffect(() => {
    if (sessionStorage.getItem(APRI_CHIUSURA_KEY) && chiudibile) apriWizard();
    sessionStorage.removeItem(APRI_CHIUSURA_KEY);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Per gli anni chiusi si mostra il riepilogo bloccato alla chiusura; se manca si ricalcola
  const apriWrappedChiuso = async (anno: number) => {
    let stats: WrappedStats | null = null;
    try {
      const snap = await loadChiusuraAnno(anno);
      if (snap && typeof snap.stats === 'object' && snap.stats) stats = snap.stats as WrappedStats;
    } catch { /* offline: ricalcolo */ }
    setWrapped(stats ?? calcolaWrappedCorrente(anno));
  };

  const ultimoChiuso = anniChiusi.length > 0 ? anniChiusi[anniChiusi.length - 1] : null;
  const riapri = async () => {
    if (ultimoChiuso === null) return;
    if (!(await confirmAction(`Riaprire il ${ultimoChiuso}? Torna a essere l'anno di lavoro; il budget ${annoAttivo} resta salvato.`))) return;
    riapriAnno(ultimoChiuso);
  };

  return (
    <>
      <div className="flex items-center gap-2 flex-wrap rounded-panel border border-line bg-surface px-3 py-2.5">
        <span className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
          <CalendarCheck size={16} className="text-accent" /> Anno di lavoro {annoAttivo}
        </span>
        {chiudibile && (
          <button onClick={apriWizard} className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold text-white" style={{ background: 'linear-gradient(110deg,#4b1d8f,#e0457b)' }}>
            <Sparkles size={14} /> Chiudi il {annoAttivo} e apri il {annoAttivo + 1}
          </button>
        )}
        {!chiudibile && (
          <button onClick={() => setWrapped(calcolaWrappedCorrente(annoAttivo))} className="px-3 py-1.5 rounded-md text-xs font-bold bg-raised text-secondary hover:text-foreground">
            Anteprima Wrapped {annoAttivo}
          </button>
        )}
        {[...anniChiusi].reverse().map(y => (
          <button key={y} onClick={() => apriWrappedChiuso(y)} className="flex items-center gap-1 px-3 py-1.5 rounded-md text-xs font-bold bg-accent-soft text-accent">
            <Sparkles size={12} /> Wrapped {y}
          </button>
        ))}
        {ultimoChiuso !== null && ultimoChiuso === annoAttivo - 1 && (
          <button onClick={riapri} title={`Riapri il ${ultimoChiuso}`} className="ml-auto flex items-center gap-1 px-2 py-1.5 rounded-md text-xs text-muted hover:text-foreground">
            <RotateCcw size={12} /> Riapri il {ultimoChiuso}
          </button>
        )}
      </div>

      {wizard && statsWizard && (
        <ChiusuraAnnoWizard
          anno={annoAttivo}
          stats={statsWizard}
          onOpenWrapped={() => setWrapped(statsWizard)}
          onCaricaFile={onCaricaFile}
          onClose={() => setWizard(false)}
        />
      )}
      {wrapped && <WrappedStories stats={wrapped} onClose={() => setWrapped(null)} />}
    </>
  );
}
