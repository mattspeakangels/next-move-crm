import { docRef, colRef } from './paths';
import { db } from './firebase';
import {
  doc, getDoc, getDocs, setDoc,
  writeBatch,
} from 'firebase/firestore';
import { ClienteRecord, ClienteDettagliato, StoricoBudget } from '../store/storicoStore';

const BATCH_LIMIT = 450;

interface StoricoMeta {
  clienti: ClienteRecord[];
  anni: string[];
  fileName: string;
  budget: StoricoBudget;
  budgetPerAnno?: Record<string, StoricoBudget>;
  annoAttivo?: number;
  anniChiusi?: number[];
  updatedAt: number;
}

/** Anno di lavoro, anni chiusi e budget di ogni anno (stanno nel documento storico/meta). */
export interface ImpostazioniAnni {
  annoAttivo: number;
  anniChiusi: number[];
  budgetPerAnno: Record<string, StoricoBudget>;
  budget: StoricoBudget;
}

/** Salva solo anni e budget, senza riscrivere i clienti (es. dopo una modifica al budget). */
export async function saveImpostazioniAnni(imp: ImpostazioniAnni) {
  await setDoc(docRef('storico', 'meta'), { ...imp, updatedAt: Date.now() }, { merge: true });
}

/** Legge solo anni e budget dal cloud (null se mai salvati). */
export async function loadImpostazioniAnni(): Promise<Partial<ImpostazioniAnni> | null> {
  const snap = await getDoc(docRef('storico', 'meta'));
  if (!snap.exists()) return null;
  const m = snap.data() as Partial<StoricoMeta>;
  return { annoAttivo: m.annoAttivo, anniChiusi: m.anniChiusi, budgetPerAnno: m.budgetPerAnno, budget: m.budget };
}

/** Riepilogo di fine anno (Wrapped) bloccato al momento della chiusura. */
export async function saveChiusuraAnno(anno: number, dati: object) {
  await setDoc(docRef('storico', `chiusura_${anno}`), { anno, chiusoIl: Date.now(), ...dati });
}

export async function loadChiusuraAnno(anno: number): Promise<Record<string, unknown> | null> {
  const snap = await getDoc(docRef('storico', `chiusura_${anno}`));
  return snap.exists() ? snap.data() : null;
}

async function runBatch(ops: { ref: ReturnType<typeof doc>; data: object | null }[]) {
  for (let i = 0; i < ops.length; i += BATCH_LIMIT) {
    const batch = writeBatch(db);
    for (const op of ops.slice(i, i + BATCH_LIMIT)) {
      if (op.data === null) batch.delete(op.ref);
      else batch.set(op.ref, op.data);
    }
    await batch.commit();
  }
}

export async function saveStoricoToFirestore(
  clienti: ClienteRecord[],
  anni: string[],
  fileName: string,
  budget: StoricoBudget,
  clientiDettagliati: ClienteDettagliato[],
  impostazioni?: Omit<ImpostazioniAnni, 'budget'>,
) {
  const meta: StoricoMeta = { clienti, anni, fileName, budget, ...(impostazioni ?? {}), updatedAt: Date.now() };
  const ids = new Set(clientiDettagliati.map(c => String(c.clientId)));
  // Clienti del file precedente non più presenti: via, altrimenti tornerebbero al prossimo caricamento
  const vecchi = await getDocs(colRef('storico_dettagliati'));
  const ops: { ref: ReturnType<typeof doc>; data: object | null }[] = [
    { ref: docRef('storico', 'meta'), data: meta as object },
    ...clientiDettagliati.map(c => ({
      ref: docRef('storico_dettagliati', String(c.clientId)),
      data: c as object,
    })),
    ...vecchi.docs.filter(d => !ids.has(d.id)).map(d => ({ ref: d.ref as ReturnType<typeof doc>, data: null })),
  ];
  await runBatch(ops);
}

export async function loadStoricoFromFirestore(): Promise<{
  clienti: ClienteRecord[];
  clientiDettagliati: ClienteDettagliato[];
  anni: string[];
  fileName: string;
  budget: StoricoBudget;
  budgetPerAnno?: Record<string, StoricoBudget>;
  annoAttivo?: number;
  anniChiusi?: number[];
} | null> {
  const metaSnap = await getDoc(docRef('storico', 'meta'));
  if (!metaSnap.exists()) return null;

  const meta = metaSnap.data() as StoricoMeta;
  const detSnap = await getDocs(colRef('storico_dettagliati'));
  const clientiDettagliati = detSnap.docs.map(d => d.data() as ClienteDettagliato);

  return {
    clienti: meta.clienti,
    anni: meta.anni,
    fileName: meta.fileName,
    budget: meta.budget,
    budgetPerAnno: meta.budgetPerAnno,
    annoAttivo: meta.annoAttivo,
    anniChiusi: meta.anniChiusi,
    clientiDettagliati,
  };
}

/** Svuota i dati del file (clienti) ma tiene anno di lavoro, anni chiusi e budget di ogni anno. */
export async function deleteStoricoFromFirestore() {
  const detSnap = await getDocs(colRef('storico_dettagliati'));
  const ops: { ref: ReturnType<typeof doc>; data: null }[] =
    detSnap.docs.map(d => ({ ref: d.ref as ReturnType<typeof doc>, data: null as null }));
  if (ops.length > 0) await runBatch(ops);
  const metaRef = docRef('storico', 'meta');
  if ((await getDoc(metaRef)).exists()) {
    await setDoc(metaRef, { clienti: [], anni: [], fileName: '', updatedAt: Date.now() }, { merge: true });
  }
}
