import { Sparkles, ChevronRight } from 'lucide-react';
import { useStoricoStore } from '../../store/storicoStore';
import { APRI_CHIUSURA_KEY, puoChiudereAnno } from './annoUtils';
import type { NavView } from '../../types';

/** Banner in Dashboard da novembre: porta alla chiusura dell'anno (Wrapped + apertura del nuovo anno). */
export function ChiusuraAnnoBanner({ onNavigate }: { onNavigate?: (view: NavView) => void }) {
  const { annoAttivo, anniChiusi } = useStoricoStore();
  if (!onNavigate || !puoChiudereAnno(annoAttivo, anniChiusi)) return null;
  const apri = () => { sessionStorage.setItem(APRI_CHIUSURA_KEY, '1'); onNavigate('storico'); };
  return (
    <button
      onClick={apri}
      className="w-full mt-4 mb-1 flex items-center gap-3 text-left rounded-panel px-4 py-3 text-white shadow-panel"
      style={{ background: 'linear-gradient(110deg,#1b1340 0%,#4b1d8f 50%,#e0457b 100%)' }}
    >
      <Sparkles size={22} className="shrink-0" />
      <span className="flex-1 min-w-0">
        <span className="block font-semibold">Il tuo {annoAttivo} è pronto</span>
        <span className="block text-xs text-white/85">Guarda il Wrapped, salva tutto e apri il {annoAttivo + 1}</span>
      </span>
      <ChevronRight size={20} className="shrink-0" />
    </button>
  );
}
