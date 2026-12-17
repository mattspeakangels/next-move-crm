import { create } from 'zustand';
import { persist } from 'zustand/middleware';

// ─── TYPES ────────────────────────────────────────────────────────────────────

/** Totali per anno: `fatturato2026`, `margine2027`… (anni non scritti nel codice, vedi lib/storicoYears). */
export type TotaliPerAnno = {
  [k: `fatturato${number}`]: number | undefined;
  [k: `margine${number}`]: number | undefined;
};

export type ProdottoRecord = TotaliPerAnno & {
  itemId: string;
  nome: string;
};

export type ClienteRecord = TotaliPerAnno & {
  clientId: number;
  nome: string;
  prodotti: ProdottoRecord[];
};

export interface StoricoBudget {
  annuale: number;
  mensile: Record<string, number>;
}

export interface OrderRecord {
  date: string;
  year: number;
  amount: number;
  margin: number;
  quantity: number;
  // Colonne aggiuntive dallo storico dettagliato "Dati uniti 2024-2026"
  mese?: string;          // es. "Aug", "Nov" — colonna Mese
  classe?: string;        // colonna Class
  productModel?: string;  // colonna Product Model
}

export interface ProdottoDettagliato {
  itemId: string;
  nome: string;
  ordini: OrderRecord[];
}

export type ClienteDettagliato = TotaliPerAnno & {
  clientId: number;
  nome: string;
  prodotti: ProdottoDettagliato[];
};

// ─── STORE ────────────────────────────────────────────────────────────────────

const BUDGET_VUOTO: StoricoBudget = { annuale: 0, mensile: {} };

interface StoricoState {
  clienti: ClienteRecord[];
  clientiDettagliati: ClienteDettagliato[];
  fileName: string;
  anni: string[];
  /** Budget dell'anno di lavoro attivo (copia di budgetPerAnno[annoAttivo]). */
  budget: StoricoBudget;
  /** Budget di ogni anno, così aprire il nuovo anno non cancella quello vecchio. */
  budgetPerAnno: Record<string, StoricoBudget>;
  /** Anno su cui si sta lavorando (si può aprire il prossimo già da dicembre). */
  annoAttivo: number;
  /** Anni chiusi con la procedura di fine anno. */
  anniChiusi: number[];

  setClienti: (clienti: ClienteRecord[]) => void;
  setClientiDettagliati: (clienti: ClienteDettagliato[]) => void;
  setFileName: (name: string) => void;
  setAnni: (anni: string[]) => void;
  setBudget: (budget: StoricoBudget | ((prev: StoricoBudget) => StoricoBudget)) => void;
  setAnnoAttivo: (anno: number) => void;
  /** Chiude `anno` e apre quello successivo come anno di lavoro. */
  chiudiAnno: (anno: number) => void;
  /** Annulla la chiusura dell'ultimo anno chiuso (per errori). */
  riapriAnno: (anno: number) => void;
  /** Riprende i dati salvati nel cloud (anni, budget per anno). */
  applicaImpostazioniAnni: (d: { annoAttivo?: number; anniChiusi?: number[]; budgetPerAnno?: Record<string, StoricoBudget>; budget?: StoricoBudget }) => void;
  /** Svuota solo i dati del file (clienti), lasciando budget e anni. */
  resetDati: () => void;
  reset: () => void;
}

// Store con persist — i dati parsati sopravvivono sia alla navigazione che al refresh.
// Vengono salvati in localStorage (chiave 'storico-storage').
// Il file originale NON viene salvato, solo i dati già elaborati (< 1MB tipicamente).
export const useStoricoStore = create<StoricoState>()(
  persist(
    (set) => ({
      clienti: [],
      clientiDettagliati: [],
      fileName: '',
      anni: [],
      budget: BUDGET_VUOTO,
      budgetPerAnno: {},
      annoAttivo: new Date().getFullYear(),
      anniChiusi: [],

      setClienti: (clienti) => set({ clienti }),
      setClientiDettagliati: (clientiDettagliati) => set({ clientiDettagliati }),
      setFileName: (fileName) => set({ fileName }),
      setAnni: (anni) => set({ anni }),
      setBudget: (budget) =>
        set((state) => {
          const next = typeof budget === 'function' ? budget(state.budget) : budget;
          return { budget: next, budgetPerAnno: { ...state.budgetPerAnno, [String(state.annoAttivo)]: next } };
        }),
      setAnnoAttivo: (anno) =>
        set((state) => ({ annoAttivo: anno, budget: state.budgetPerAnno[String(anno)] ?? BUDGET_VUOTO })),
      chiudiAnno: (anno) =>
        set((state) => {
          const nuovo = anno + 1;
          return {
            anniChiusi: [...new Set([...state.anniChiusi, anno])].sort((a, b) => a - b),
            annoAttivo: Math.max(state.annoAttivo, nuovo),
            budget: state.budgetPerAnno[String(Math.max(state.annoAttivo, nuovo))] ?? BUDGET_VUOTO,
          };
        }),
      riapriAnno: (anno) =>
        set((state) => ({
          anniChiusi: state.anniChiusi.filter(y => y !== anno),
          annoAttivo: anno,
          budget: state.budgetPerAnno[String(anno)] ?? BUDGET_VUOTO,
        })),
      applicaImpostazioniAnni: (d) =>
        set((state) => {
          const budgetPerAnno = { ...state.budgetPerAnno, ...(d.budgetPerAnno ?? {}) };
          // Dati salvati prima del budget per anno: il vecchio budget unico vale per l'anno attivo
          if (!d.budgetPerAnno && d.budget && d.budget.annuale > 0 && !budgetPerAnno[String(state.annoAttivo)]) {
            budgetPerAnno[String(state.annoAttivo)] = d.budget;
          }
          const annoAttivo = d.annoAttivo ?? state.annoAttivo;
          return {
            budgetPerAnno,
            annoAttivo,
            anniChiusi: d.anniChiusi ?? state.anniChiusi,
            budget: budgetPerAnno[String(annoAttivo)] ?? BUDGET_VUOTO,
          };
        }),
      resetDati: () => set({ clienti: [], clientiDettagliati: [], fileName: '', anni: [] }),
      reset: () =>
        set({ clienti: [], clientiDettagliati: [], fileName: '', anni: [], budget: BUDGET_VUOTO, budgetPerAnno: {}, anniChiusi: [], annoAttivo: new Date().getFullYear() }),
    }),
    {
      name: 'storico-storage',
      version: 1,
      // v0 → v1: il budget unico diventa il budget dell'anno in corso
      migrate: (persisted, version) => {
        const s = (persisted ?? {}) as Partial<StoricoState>;
        if (version < 1) {
          const anno = new Date().getFullYear();
          const budget = s.budget ?? BUDGET_VUOTO;
          return {
            ...s,
            annoAttivo: anno,
            anniChiusi: [],
            budgetPerAnno: budget.annuale > 0 || Object.keys(budget.mensile ?? {}).length > 0 ? { [String(anno)]: budget } : {},
          } as StoricoState;
        }
        return s as StoricoState;
      },
    }
  )
);
