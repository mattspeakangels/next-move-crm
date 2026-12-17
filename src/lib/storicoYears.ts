// Anni dello Storico vendite senza anni scritti nel codice.
// I totali restano nei campi `fatturato<anno>` / `margine<anno>` (compatibili con i dati già
// salvati), ma ogni lettura e scrittura passa da qui, così un nuovo anno (2027, 2028…) funziona
// senza toccare il resto dell'app.
import type { ClienteDettagliato, ClienteRecord, OrderRecord, ProdottoRecord } from '../store/storicoStore';

/** Primo anno accettato dai file dello storico. */
export const MIN_ANNO_STORICO = 2023;

/** Ultimo anno accettato: l'anno prossimo, per poter lavorare sul nuovo anno già da dicembre. */
export function maxAnnoStorico(now: Date = new Date()): number {
  return now.getFullYear() + 1;
}

export function annoValido(y: number, now: Date = new Date()): boolean {
  return Number.isInteger(y) && y >= MIN_ANNO_STORICO && y <= maxAnnoStorico(now);
}

type ConAnni = { [key: string]: unknown };

/** Fatturato di un cliente/prodotto per l'anno (0 se manca). */
export function fattAnno(obj: object, anno: number): number {
  const v = (obj as ConAnni)[`fatturato${anno}`];
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

/** Margine % di un cliente per l'anno (0 se manca). */
export function margAnno(obj: object, anno: number): number {
  const v = (obj as ConAnni)[`margine${anno}`];
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

/** Anni con almeno un euro di fatturato, in ordine crescente. */
export function anniConFatturato(clienti: object[]): number[] {
  const set = new Set<number>();
  for (const c of clienti) {
    for (const k of Object.keys(c)) {
      const m = /^fatturato(\d{4})$/.exec(k);
      if (m && fattAnno(c, Number(m[1])) > 0) set.add(Number(m[1]));
    }
  }
  return [...set].sort((a, b) => a - b);
}

export function haFatturato(c: object): boolean {
  return anniConFatturato([c]).length > 0;
}

/** Cliente vuoto, con i soli campi base (i totali per anno si aggiungono con ricalcolaTotali). */
export function nuovoCliente(clientId: number, nome: string): ClienteDettagliato {
  return { clientId, nome, prodotti: [] } as unknown as ClienteDettagliato;
}

/**
 * Ricalcola fatturato e margine per anno dagli ordini del cliente.
 * Margine = media pesata sull'importo (stessa regola usata finora dal parser).
 */
export function ricalcolaTotali(c: ClienteDettagliato): ClienteDettagliato {
  const tot = new Map<number, { amount: number; marginPeso: number }>();
  for (const p of c.prodotti) {
    for (const o of p.ordini) {
      const t = tot.get(o.year) ?? { amount: 0, marginPeso: 0 };
      t.amount += o.amount;
      t.marginPeso += (o.margin || 0) * o.amount;
      tot.set(o.year, t);
    }
  }
  const out: ConAnni = { clientId: c.clientId, nome: c.nome, prodotti: c.prodotti };
  for (const [y, t] of tot) {
    out[`fatturato${y}`] = t.amount;
    out[`margine${y}`] = t.amount > 0 ? t.marginPeso / t.amount : 0;
  }
  return out as unknown as ClienteDettagliato;
}

/** Versione aggregata (per anno) di un cliente dettagliato. */
export function toClienteRecord(d: ClienteDettagliato): ClienteRecord {
  const out: ConAnni = { clientId: d.clientId, nome: d.nome };
  for (const y of anniConFatturato([d])) {
    out[`fatturato${y}`] = fattAnno(d, y);
    out[`margine${y}`] = margAnno(d, y);
  }
  out.prodotti = d.prodotti.map(p => {
    const rec: ConAnni = { itemId: p.itemId, nome: p.nome };
    for (const o of p.ordini) rec[`fatturato${o.year}`] = ((rec[`fatturato${o.year}`] as number) || 0) + o.amount;
    return rec as unknown as ProdottoRecord;
  });
  return out as unknown as ClienteRecord;
}

const chiaveNome = (s: string) => s.toUpperCase().trim().replace(/\s+/g, ' ');

export interface MergeResult {
  clienti: ClienteDettagliato[];
  /** Anni presi dal nuovo file (sostituiscono quelli vecchi). */
  anniNuovi: number[];
  /** Anni tenuti dal vecchio storico perché il nuovo file non li contiene. */
  anniTenuti: number[];
  clientiNuovi: number;
}

/**
 * Unisce il nuovo file allo storico già caricato.
 * - Gli anni presenti nel nuovo file sostituiscono quelli vecchi (il file aggiornato fa fede).
 * - Gli anni che il nuovo file non contiene restano com'erano: niente storico perso.
 * - I clienti si riconoscono dal nome.
 */
export function unisciStorico(vecchio: ClienteDettagliato[], nuovo: ClienteDettagliato[]): MergeResult {
  const anniNuoviSet = new Set<number>();
  for (const c of nuovo) for (const p of c.prodotti) for (const o of p.ordini) anniNuoviSet.add(o.year);

  const map = new Map<string, ClienteDettagliato>();
  const anniTenutiSet = new Set<number>();

  // Prima il vecchio storico, solo per gli anni che il nuovo file non copre
  for (const c of vecchio) {
    const prodotti = c.prodotti
      .map(p => ({ ...p, ordini: p.ordini.filter(o => !anniNuoviSet.has(o.year)) }))
      .filter(p => p.ordini.length > 0);
    if (prodotti.length === 0) continue;
    for (const p of prodotti) for (const o of p.ordini) anniTenutiSet.add(o.year);
    map.set(chiaveNome(c.nome), { ...nuovoCliente(0, c.nome), prodotti });
  }

  let clientiNuovi = 0;
  for (const c of nuovo) {
    const key = chiaveNome(c.nome);
    const esistente = map.get(key);
    const presenteNelVecchio = vecchio.some(v => chiaveNome(v.nome) === key);
    if (!presenteNelVecchio) clientiNuovi++;
    if (!esistente) {
      map.set(key, { ...nuovoCliente(0, c.nome), prodotti: c.prodotti.map(p => ({ ...p, ordini: [...p.ordini] })) });
      continue;
    }
    esistente.nome = c.nome; // il nome più recente fa fede
    for (const p of c.prodotti) {
      const prod = esistente.prodotti.find(x => x.itemId === p.itemId);
      if (prod) { prod.ordini = [...prod.ordini, ...p.ordini]; if (p.nome && p.nome !== p.itemId) prod.nome = p.nome; }
      else esistente.prodotti.push({ ...p, ordini: [...p.ordini] });
    }
  }

  const clienti = [...map.values()]
    .map((c, i) => ricalcolaTotali({ ...c, clientId: i + 1 }))
    .filter(haFatturato);

  return {
    clienti,
    anniNuovi: [...anniNuoviSet].sort((a, b) => a - b),
    anniTenuti: [...anniTenutiSet].sort((a, b) => a - b),
    clientiNuovi: vecchio.length === 0 ? 0 : clientiNuovi,
  };
}

/** Quantità vendute dal cliente nell'anno. */
export function quantitaAnno(d: ClienteDettagliato | undefined, anno: number): number {
  if (!d) return 0;
  return d.prodotti.reduce((s, p) => s + p.ordini.filter((o: OrderRecord) => o.year === anno).reduce((ss, o) => ss + (o.quantity || 0), 0), 0);
}

/**
 * Fatturato dell'anno precedente fino allo stesso giorno dell'ultima fattura dell'anno in corso
 * ("stesso periodo"), per non confrontare pochi mesi con un anno intero.
 * Restituisce null se non ci sono date utilizzabili.
 */
export function stessoPeriodoAnnoPrima(dettagliati: ClienteDettagliato[], anno: number): { totale: number; finoAl: string } | null {
  const md = (date: string) => { const m = /^(\d{1,2})-(\d{1,2})-\d{4}$/.exec(date); return m ? Number(m[2]) * 100 + Number(m[1]) : null; };
  let limite = 0;
  for (const c of dettagliati) for (const p of c.prodotti) for (const o of p.ordini) {
    // 01-01 = riga senza data vera: non sposta il limite
    if (o.year !== anno || o.date.startsWith('01-01-')) continue;
    const v = md(o.date);
    if (v !== null && v > limite) limite = v;
  }
  if (limite === 0) return null;
  let totale = 0;
  for (const c of dettagliati) for (const p of c.prodotti) for (const o of p.ordini) {
    if (o.year !== anno - 1) continue;
    const v = md(o.date);
    if (v !== null && v <= limite) totale += o.amount;
  }
  const gg = limite % 100, mm = Math.floor(limite / 100);
  return { totale, finoAl: `${String(gg).padStart(2, '0')}/${String(mm).padStart(2, '0')}` };
}
