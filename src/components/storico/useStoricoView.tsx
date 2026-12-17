import { fatturatoAnno } from '../../lib/storicoFormat';
import { showNotice, confirmAction } from '../ui/Feedback';
import { useState, useRef, useCallback, useEffect } from 'react';
import * as XLSX from '../../lib/spreadsheet';
import { useStoricoStore } from '../../store/storicoStore';
import { useStore } from '../../store/useStore';
import { useToast } from '../ui/ToastContext';
import { useAuth } from '../../lib/authContext';
import { saveStoricoToFirestore, loadStoricoFromFirestore, deleteStoricoFromFirestore } from '../../lib/storicoFirestore';
import { matchSearch } from '../../utils/search';
import { ChevronDown, ChevronUp, Minus } from 'lucide-react';
import type { DealSuggerito } from '../../utils/pipelineSuggestions';
import { generaDeal } from '../../utils/pipelineSuggestions';
import { detectColumns, parseCSVData } from '../../lib/storicoParse';
import { annoValido, anniConFatturato, fattAnno, quantitaAnno, stessoPeriodoAnnoPrima, toClienteRecord, unisciStorico } from '../../lib/storicoYears';
import { isPivotFormat, parsePivotData } from '../../lib/storicoPivot';
import { analyzeClientSignals } from '../../lib/storicoSignals';

// Stato e calcoli della vista Storico (dati, filtri, ordinamento, finestra Pipeline).
export function useStoricoView() {
  // ── Stato persistente (Zustand store con persist su localStorage) ──
  const { clienti, clientiDettagliati, fileName, anni, budget, budgetPerAnno, annoAttivo, anniChiusi, setClienti, setClientiDettagliati, setFileName, setAnni, setBudget, setAnnoAttivo, applicaImpostazioniAnni, resetDati, reset } = useStoricoStore();
  const { contacts, addDeal } = useStore();
  const { showToast } = useToast();
  const { user } = useAuth();

  // ── Stato locale di UI (non serve che sopravviva alla navigazione) ──
  const [loading, setLoading] = useState(false);
  const [firestoreLoading, setFirestoreLoading] = useState(false);
  const [budgetMode, setBudgetMode] = useState<'annuale' | 'mensile'>('annuale');
  const [activeTab, setActiveTab] = useState<'storico' | 'riepilogo' | 'budget' | 'pipeline'>('storico');
  const [riepilogoSearch, setRiepilogoSearch] = useState('');
  // 'prev' = anno precedente, 'corr' = anno di confronto corrente
  const [sortField, setSortField] = useState<'id' | 'prev' | 'corr' | 'delta'>('corr');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [filterDormienti, setFilterDormienti] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedClientId, setExpandedClientId] = useState<number | null>(null);
  const [page, setPage] = useState(0);
  const PAGE_SIZE = 50;
  const fileRef = useRef<HTMLInputElement>(null);

  // ── Caricamento da Firestore al primo accesso (sync cross-device) ──
  useEffect(() => {
    if (!user || clienti.length > 0) return;
    setFirestoreLoading(true);
    loadStoricoFromFirestore()
      .then(data => {
        if (data) {
          setClienti(data.clienti ?? []);
          setClientiDettagliati(data.clientiDettagliati ?? []);
          setFileName(data.fileName ?? '');
          setAnni(data.anni ?? []);
          applicaImpostazioniAnni(data);
        }
      })
      .catch(() => { /* fallback silenzioso: mostra upload prompt */ })
      .finally(() => setFirestoreLoading(false));
  }, [user]); // eslint-disable-line react-hooks/exhaustive-deps

  // Svuota solo i clienti del file: budget di ogni anno e anni chiusi restano
  const handleReset = useCallback(async () => {
    if (!(await confirmAction('Svuotare lo storico vendite caricato? Budget e anni chiusi restano. Per aggiornare i dati non serve: usa "Carica nuovo file".'))) return;
    resetDati();
    if (user) {
      deleteStoricoFromFirestore().catch(() => {});
    }
  }, [user, resetDati]);

  // ── Analisi ordini dal passato ──
  const clientiSignals = clientiDettagliati.map(c => analyzeClientSignals(c, new Date())).filter(s => s.score > 0).sort((a, b) => b.score - a.score);

  // ── Pipeline modal ──
  const [pipelineModal, setPipelineModal] = useState<DealSuggerito | null>(null);
  const [pmContactId, setPmContactId] = useState('');
  const [pmValue, setPmValue] = useState(0);

  // Normalizza nome per confronto fuzzy: maiuscolo, no spazi doppi, no punteggiatura
  const normName = (s: string) =>
    s.toUpperCase().trim().replace(/[^A-Z0-9 ]/g, ' ').replace(/\s+/g, ' ');

  const findContactByName = (nomeStorico: string) => {
    const key = normName(nomeStorico);
    const all = Object.values(contacts);
    // Match esatto
    const exact = all.find(c => normName(c.company) === key);
    if (exact) return exact;
    // Match parziale: uno contiene l'altro (min 6 caratteri per sicurezza)
    if (key.length >= 6) {
      return all.find(c => {
        const cn = normName(c.company);
        return cn.length >= 6 && (cn.includes(key) || key.includes(cn));
      });
    }
    return undefined;
  };

  const openPipelineModal = (deal: DealSuggerito) => {
    setPipelineModal(deal);
    const matched = findContactByName(deal.nomeCliente);
    setPmContactId(matched?.id ?? '');
    setPmValue(deal.valoreStimato);
  };

  const confirmAddToPipeline = () => {
    if (!pipelineModal) return;
    const now = Date.now();
    const prodStr = pipelineModal.prodottiSuggeriti.length > 0
      ? `\nProdotti suggeriti: ${pipelineModal.prodottiSuggeriti.join(', ')}`
      : '';
    addDeal({
      id: `deal_storico_${now}`,
      contactId: pmContactId,
      value: pmValue,
      probability: pipelineModal.priorita === 'alta' ? 70 : pipelineModal.priorita === 'media' ? 50 : 30,
      products: pipelineModal.prodottiSuggeriti,
      stage: 'lead',
      nextAction: pipelineModal.motivazione,
      nextActionDeadline: now + 7 * 24 * 60 * 60 * 1000, // +7 giorni
      nextActionType: 'chiama',
      nextActionPriority: pipelineModal.priorita === 'alta' ? 'alta' : pipelineModal.priorita === 'media' ? 'media' : 'bassa',
      notes: `[Da Storico] Cliente #${pipelineModal.clientId} — ${pipelineModal.motivazione}${prodStr}`,
      nomeStorico: pipelineModal.nomeCliente,
      createdAt: now,
      updatedAt: now,
    });
    showToast('Deal aggiunto alla Pipeline! ✅', 'success');
    setPipelineModal(null);
  };

  /** Legge il file e lo unisce allo storico. Restituisce true se ha caricato qualcosa. */
  const handleFile = useCallback(async (file: File): Promise<boolean> => {
    setLoading(true);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array', cellDates: true });

      // Prova ogni foglio in ordine e usa il primo con colonne valide
      let rows: string[][] = [];
      for (const sheetName of wb.SheetNames) {
        const ws = wb.Sheets[sheetName];
        const candidate = XLSX.utils.sheet_to_json<string[]>(ws, { header: 1, defval: '' }) as string[][];
        const cols = detectColumns(candidate);
        const valid = cols.colCustomerName >= 0 && cols.colItemId >= 0 && cols.colItemName >= 0 && cols.colDate >= 0
          && (cols.yearAmountCols.length > 0 || cols.colAmount >= 0);
        if (valid) { rows = candidate; break; }
      }
      if (rows.length === 0) {
        // Fallback al primo foglio
        rows = XLSX.utils.sheet_to_json<string[]>(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' }) as string[][];
      }

      const letti = isPivotFormat(rows) ? parsePivotData(rows) : parseCSVData(rows);
      if (letti.length === 0) {
        showNotice('Nel file non ho trovato vendite da caricare: lo storico attuale resta com\'era.');
        setLoading(false);
        return false;
      }

      // Il nuovo file aggiorna gli anni che contiene; gli anni che non contiene restano dallo storico già caricato
      let prima = useStoricoStore.getState().clientiDettagliati;
      // Dispositivo senza storico locale: si parte da quello nel cloud, altrimenti gli anni vecchi andrebbero persi
      if (prima.length === 0 && user) {
        try {
          const cloud = await loadStoricoFromFirestore();
          if (cloud?.clientiDettagliati?.length) prima = cloud.clientiDettagliati;
        } catch {
          showNotice('Non riesco a leggere lo storico già salvato nel cloud: riprova quando sei online, così gli anni precedenti non vanno persi.');
          setLoading(false);
          return false;
        }
      }
      const merge = unisciStorico(prima, letti);
      const anniFinali = anniConFatturato(merge.clienti).filter(y => annoValido(y)).map(String);
      const parsedRecords = merge.clienti.map(toClienteRecord);

      setFileName(file.name);
      setAnni(anniFinali);
      setClientiDettagliati(merge.clienti);
      setClienti(parsedRecords);

      if (prima.length > 0) {
        const tenuti = merge.anniTenuti.length > 0 ? ` · tenuti dallo storico precedente: ${merge.anniTenuti.join(', ')}` : '';
        const nuovi = merge.clientiNuovi > 0 ? ` · ${merge.clientiNuovi} clienti nuovi` : '';
        showToast(`Storico aggiornato: anni dal file ${merge.anniNuovi.join(', ')}${tenuti}${nuovi}`, 'success');
      }

      // Sync su Firestore per renderlo disponibile su tutti i dispositivi
      if (user && parsedRecords.length > 0) {
        const st = useStoricoStore.getState();
        saveStoricoToFirestore(parsedRecords, anniFinali, file.name, st.budget, merge.clienti,
          { annoAttivo: st.annoAttivo, anniChiusi: st.anniChiusi, budgetPerAnno: st.budgetPerAnno })
          .then(() => showToast('Storico sincronizzato sul cloud ✅', 'success'))
          .catch(() => showToast('Sync cloud fallita — dati salvati localmente', 'error'));
      }
      setLoading(false);
      return true;
    } catch (e) {
      showNotice('Errore nel leggere il file. Assicurati sia un file Excel o CSV valido.');
    }
    setLoading(false);
    return false;
  }, [user, showToast]); // eslint-disable-line react-hooks/exhaustive-deps

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  }, [handleFile]);

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
  };

  // Anni da confrontare: l'anno di lavoro attivo (se ha già vendite) contro il precedente
  const anniConDatiKPI = anniConFatturato(clienti);
  const ultimoConDati = anniConDatiKPI.length > 0 ? anniConDatiKPI[anniConDatiKPI.length - 1] : annoAttivo - 1;
  const annoCorr: number = anniConDatiKPI.includes(annoAttivo) ? annoAttivo : Math.min(ultimoConDati, annoAttivo);
  const annoPrev: number = annoCorr - 1;
  const totCorr = clienti.reduce((s, c) => s + fatturatoAnno(c, annoCorr), 0);
  const totPrev = clienti.reduce((s, c) => s + fatturatoAnno(c, annoPrev), 0);
  // Anno di riferimento per il budget: l'anno prima di quello di lavoro
  const annoRifBudget = annoAttivo - 1;
  const totRifBudget = clienti.reduce((s, c) => s + fatturatoAnno(c, annoRifBudget), 0);
  // Fatturato già fatto nell'anno di lavoro (per l'avanzamento del budget)
  const totAnnoAttivo = clienti.reduce((s, c) => s + fatturatoAnno(c, annoAttivo), 0);
  // Anno in corso: confronto con lo stesso periodo dell'anno prima, non con l'anno intero
  const periodo = annoCorr >= new Date().getFullYear() ? stessoPeriodoAnnoPrima(clientiDettagliati, annoCorr) : null;
  const totPrevConfronto = periodo ? periodo.totale : totPrev;
  const deltaYoY = totPrevConfronto > 0 ? ((totCorr - totPrevConfronto) / totPrevConfronto * 100) : 0;
  const dormienti = clienti.filter(c => fatturatoAnno(c, annoPrev) > 0 && fatturatoAnno(c, annoCorr) === 0);
  const nuoviCorr = clienti.filter(c => fatturatoAnno(c, annoPrev) === 0 && fatturatoAnno(c, annoCorr) > 0);

  // Budget calculations
  const budgetAnnuale = budget.annuale || 0;
  const budgetMensileBase = budgetAnnuale / 12;
  const deals = clientiDettagliati.length > 0 ? generaDeal(clientiDettagliati) : [];
  const totalePipeline = deals.reduce((s, d) => s + d.valoreStimato, 0);
  const gapBudget = Math.max(0, budgetAnnuale - totAnnoAttivo);

  // Sort clienti
  const clientiSorted = [...clienti]
    .filter(c => !filterDormienti || (fatturatoAnno(c, annoPrev) > 0 && fatturatoAnno(c, annoCorr) === 0))
    .filter(c => matchSearch(searchQuery, [c.nome]))
    .sort((a, b) => {
      let va = 0, vb = 0;
      if (sortField === 'id') { va = a.clientId; vb = b.clientId; }
      else if (sortField === 'prev') { va = fatturatoAnno(a, annoPrev); vb = fatturatoAnno(b, annoPrev); }
      else if (sortField === 'corr') { va = fatturatoAnno(a, annoCorr); vb = fatturatoAnno(b, annoCorr); }
      else if (sortField === 'delta') {
        const aPrev = fatturatoAnno(a, annoPrev);
        const aCorr = fatturatoAnno(a, annoCorr);
        const bPrev = fatturatoAnno(b, annoPrev);
        const bCorr = fatturatoAnno(b, annoCorr);
        va = aPrev > 0 ? (aCorr - aPrev) / aPrev : 0;
        vb = bPrev > 0 ? (bCorr - bPrev) / bPrev : 0;
      }
      return sortDir === 'desc' ? vb - va : va - vb;
    });

  // Chart data
  const topClientiChart = [...clienti]
    .sort((a, b) => fatturatoAnno(b, annoCorr) - fatturatoAnno(a, annoCorr))
    .slice(0, 12)
    .map(c => ({
      name: c.nome ? (c.nome.length > 15 ? c.nome.substring(0, 15) + '…' : c.nome) : `#${c.clientId}`,
      [`${annoPrev}`]: Math.round(fatturatoAnno(c, annoPrev)),
      [`${annoCorr}`]: Math.round(fatturatoAnno(c, annoCorr)),
    }));

  // ── RIEPILOGO PER CLIENTE ──────────────────────────────────────────────────
  // Replica del foglio "Riepilogo per cliente": fatturato + quantità per anno,
  // totale e variazioni %. Calcolato dai dati dettagliati (stessa fonte del foglio).
  // Ultimi 3 anni (fino all'anno di confronto), come il foglio originale 2024 · 2025 · 2026
  const anniRiepilogo = [annoCorr - 2, annoCorr - 1, annoCorr];
  const riepilogoRows = clienti
    .map(c => {
      const d = clientiDettagliati.find(x => x.nome === c.nome);
      const f = anniRiepilogo.map(y => fattAnno(c, y));
      const q = anniRiepilogo.map(y => quantitaAnno(d, y));
      return {
        nome: c.nome || `#${c.clientId}`,
        f, q,
        totale: f.reduce((s, x) => s + x, 0),
        var1: f[0] > 0 ? (f[1] - f[0]) / f[0] : null,
        var2: f[1] > 0 ? (f[2] - f[1]) / f[1] : null,
      };
    })
    .filter(r => matchSearch(riepilogoSearch, [r.nome]))
    .sort((a, b) => b.totale - a.totale);

  const riepilogoTotali = riepilogoRows.reduce(
    (acc, r) => ({
      f: acc.f.map((x, i) => x + r.f[i]),
      q: acc.q.map((x, i) => x + r.q[i]),
      totale: acc.totale + r.totale,
    }),
    { f: [0, 0, 0], q: [0, 0, 0], totale: 0 }
  );

  const fmtPct = (v: number | null) =>
    v === null ? '—' : `${v > 0 ? '+' : ''}${(v * 100).toFixed(1)}%`;

  const toggleSort = (field: typeof sortField) => {
    if (sortField === field) setSortDir(d => d === 'desc' ? 'asc' : 'desc');
    else { setSortField(field); setSortDir('desc'); }
    setPage(0);
  };

  const SortIcon = ({ field }: { field: typeof sortField }) => (
    sortField === field
      ? (sortDir === 'desc' ? <ChevronDown size={12} /> : <ChevronUp size={12} />)
      : <Minus size={12} className="text-muted" />
  );

  return { clienti, clientiDettagliati, fileName, anni, budget, budgetPerAnno, annoAttivo, anniChiusi, setAnnoAttivo, annoRifBudget, totRifBudget, totAnnoAttivo, anniRiepilogo, setClienti, setClientiDettagliati, setFileName, setAnni, setBudget, reset, contacts, addDeal, showToast, user, loading, setLoading, firestoreLoading, setFirestoreLoading, budgetMode, setBudgetMode, activeTab, setActiveTab, riepilogoSearch, setRiepilogoSearch, sortField, setSortField, sortDir, setSortDir, filterDormienti, setFilterDormienti, searchQuery, setSearchQuery, expandedClientId, setExpandedClientId, page, setPage, PAGE_SIZE, fileRef, handleReset, clientiSignals, pipelineModal, setPipelineModal, pmContactId, setPmContactId, pmValue, setPmValue, normName, findContactByName, openPipelineModal, confirmAddToPipeline, handleFile, onDrop, onFileChange, anniConDatiKPI, annoCorr, annoPrev, totCorr, totPrev, deltaYoY, periodo, dormienti, nuoviCorr, budgetAnnuale, budgetMensileBase, deals, totalePipeline, gapBudget, clientiSorted, topClientiChart, riepilogoRows, riepilogoTotali, fmtPct, toggleSort, SortIcon };
}

export type StoricoViewModel = ReturnType<typeof useStoricoView>;
