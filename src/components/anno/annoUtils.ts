// Funzioni condivise della chiusura d'anno (banner Dashboard, barra Storico, procedura guidata).
import { useStore } from '../../store/useStore';
import { useStoricoStore } from '../../store/storicoStore';
import { calcolaWrapped, type WrappedStats } from '../../lib/yearWrapped';

/** Chiave usata dal banner in Dashboard per aprire direttamente la chiusura d'anno. */
export const APRI_CHIUSURA_KEY = 'syrio-apri-chiusura-anno';

/** Da novembre dell'anno di lavoro in poi si può chiudere l'anno (anche prima del 1° gennaio). */
export function puoChiudereAnno(annoAttivo: number, anniChiusi: number[], now: Date = new Date()): boolean {
  if (anniChiusi.includes(annoAttivo)) return false;
  return now.getFullYear() > annoAttivo || (now.getFullYear() === annoAttivo && now.getMonth() >= 10);
}

/** Calcola il Wrapped di un anno con i dati attuali dell'app. */
export function calcolaWrappedCorrente(anno: number): WrappedStats {
  const app = useStore.getState();
  const st = useStoricoStore.getState();
  return calcolaWrapped({
    anno,
    activities: Object.values(app.activities),
    deals: Object.values(app.deals),
    contacts: app.contacts,
    offers: Object.values(app.offers),
    todos: Object.values(app.todos),
    clienti: st.clienti,
    clientiDettagliati: st.clientiDettagliati,
    budget: st.budgetPerAnno[String(anno)],
  });
}

