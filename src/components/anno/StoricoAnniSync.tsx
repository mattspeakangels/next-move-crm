import { useEffect } from 'react';
import { useAuth } from '../../lib/authContext';
import { useStoricoStore } from '../../store/storicoStore';
import { loadImpostazioniAnni, saveImpostazioniAnni } from '../../lib/storicoFirestore';

/**
 * Tiene allineati con il cloud l'anno di lavoro, gli anni chiusi e il budget di ogni anno,
 * così telefono e computer vedono lo stesso anno. Non disegna niente.
 */
export function StoricoAnniSync() {
  const { user } = useAuth();

  useEffect(() => {
    if (!user) return;
    let attivo = true;
    let pronto = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    loadImpostazioniAnni()
      .then(cloud => { if (attivo && cloud) useStoricoStore.getState().applicaImpostazioniAnni(cloud); })
      .catch(() => { /* offline: si lavora con i dati locali e si salva alla prossima modifica */ })
      .finally(() => { pronto = true; });

    // Salva solo dopo aver letto il cloud, per non sovrascrivere un budget inserito da un altro dispositivo
    const unsub = useStoricoStore.subscribe((st, prev) => {
      if (!pronto) return;
      if (st.budgetPerAnno === prev.budgetPerAnno && st.annoAttivo === prev.annoAttivo && st.anniChiusi === prev.anniChiusi) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        const s = useStoricoStore.getState();
        saveImpostazioniAnni({ annoAttivo: s.annoAttivo, anniChiusi: s.anniChiusi, budgetPerAnno: s.budgetPerAnno, budget: s.budget })
          .catch(() => { /* ritenta alla prossima modifica */ });
      }, 800);
    });

    return () => { attivo = false; clearTimeout(timer); unsub(); };
  }, [user]);

  return null;
}
