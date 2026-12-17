// "Wrapped" di fine anno: la statistica conclusiva dell'attività di un anno.
// Funzione pura (niente store, niente Firebase) così è testabile e il risultato si può salvare
// bloccato al momento della chiusura dell'anno.
import type { Activity, ActivityType, Contact, Deal, Offer, TodoItem, LostReason } from '../types';
import type { ClienteDettagliato, ClienteRecord, StoricoBudget } from '../store/storicoStore';
import { fattAnno } from './storicoYears';

export const VISITE: ActivityType[] = ['visita', 'visita-freddo', 'sopralluogo', 'demo'];
export const EVENTI: ActivityType[] = ['fiera', 'mini-fiera', 'giornata-banco'];
const CHIAMATE: ActivityType[] = ['chiamata', 'call-remota'];
/** Attività che non sono lavoro con i clienti: escluse dal conteggio. */
const INTERNE: ActivityType[] = ['smart-working', 'ufficio', 'manutenzione-auto', 'nota', 'ferie'];

export const MESI_IT = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];

const LOST_LABEL: Record<LostReason, string> = {
  prezzo: 'Prezzo', competitor: 'Concorrenza', 'progetto-annullato': 'Progetto annullato',
  'cliente-finale-negativo': 'No del cliente finale', altro: 'Altro',
};

export interface WrappedInput {
  anno: number;
  activities: Activity[];
  deals: Deal[];
  contacts: Record<string, Contact>;
  offers: Offer[];
  todos: TodoItem[];
  clienti: ClienteRecord[];
  clientiDettagliati: ClienteDettagliato[];
  budget?: StoricoBudget;
}

export interface WrappedStats {
  anno: number;
  attivita: { totale: number; visite: number; visiteFreddo: number; chiamate: number; email: number; eventi: number; formazioni: number };
  clientiVisitati: number;
  giorniSulCampo: number;
  giornoTop: { data: number; conteggio: number } | null;
  meseTop: { mese: number; conteggio: number } | null;
  clientePiuVisitato: { nome: string; visite: number } | null;
  nuoviContatti: number;
  nuoviClienti: number;
  opportunita: {
    create: number; vinte: number; valoreVinto: number; perse: number; winRate: number | null;
    piuGrande: { nome: string; valore: number } | null;
    aperte: number; valoreAperto: number;
    motivoPerditaTop: string | null;
  };
  offerte: { inviate: number; valore: number; accettate: number };
  todoFatti: number;
  vendite: {
    fatturato: number; fatturatoPrec: number; delta: number | null;
    budget: number; budgetPct: number | null;
    clientiAttivi: number; clientiNuovi: number;
    clientiRitrovati: { nome: string; fatturato: number }[];
    topCliente: { nome: string; fatturato: number } | null;
    topProdotto: { nome: string; fatturato: number } | null;
    meseMigliore: { mese: number; importo: number } | null;
  } | null;
  /** Il "profilo" dell'anno, scelto dai numeri. */
  profilo: { titolo: string; descrizione: string };
}

const nelAnno = (ts: number | undefined, anno: number) =>
  typeof ts === 'number' && Number.isFinite(ts) && new Date(ts).getFullYear() === anno;

const giornoKey = (ts: number) => { const d = new Date(ts); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };

function maxEntry<K>(m: Map<K, number>): [K, number] | null {
  let best: [K, number] | null = null;
  for (const e of m) if (!best || e[1] > best[1]) best = e;
  return best;
}

/** Mese (0-11) da una data storico "gg-mm-aaaa". */
function meseDaData(s: string): number | null {
  const m = /^(\d{1,2})-(\d{1,2})-(\d{4})$/.exec(s);
  if (!m) return null;
  const mese = Number(m[2]) - 1;
  return mese >= 0 && mese <= 11 ? mese : null;
}

function scegliProfilo(s: Omit<WrappedStats, 'profilo'>): WrappedStats['profilo'] {
  const a = s.attivita;
  if (a.totale === 0 && !s.vendite) return { titolo: 'Pronto a partire', descrizione: 'Quest\'anno Syrio ha pochi dati: il prossimo sarà quello buono.' };
  if (a.visiteFreddo >= 20 && a.visiteFreddo >= a.visite * 0.35) return { titolo: 'Il Cacciatore', descrizione: 'Porte nuove, territorio battuto palmo a palmo: hai aperto strade che prima non c\'erano.' };
  if (a.eventi >= 6) return { titolo: 'L\'Animatore', descrizione: 'Fiere, banchi e giornate in negozio: dove c\'era gente, c\'eri tu.' };
  if (s.opportunita.winRate !== null && s.opportunita.vinte >= 5 && s.opportunita.winRate >= 0.5) return { titolo: 'Il Chiusore', descrizione: 'Più della metà delle trattative chiuse sono diventate ordini.' };
  if (a.chiamate > a.visite * 1.5 && a.chiamate >= 30) return { titolo: 'Il Regista', descrizione: 'Telefono in mano e agenda sotto controllo: hai mosso tutto anche a distanza.' };
  if (s.clientiVisitati >= 30) return { titolo: 'Il Coltivatore', descrizione: 'Tanti clienti seguiti di persona, uno per uno: le relazioni sono il tuo capitale.' };
  return { titolo: 'Il Costante', descrizione: 'Un anno di lavoro regolare, settimana dopo settimana.' };
}

export function calcolaWrapped(input: WrappedInput): WrappedStats {
  const { anno } = input;
  const nomeContatto = (id: string) => input.contacts[id]?.company || 'Cliente';

  // ── Attività ──
  const att = input.activities.filter(a => nelAnno(a.date, anno) && !INTERNE.includes(a.type));
  const visite = att.filter(a => VISITE.includes(a.type));
  const conta = (types: ActivityType[]) => att.filter(a => types.includes(a.type)).length;

  const visitatiPer = new Map<string, number>();
  for (const v of visite) {
    for (const id of new Set([v.contactId, ...(v.contactIds ?? [])].filter(Boolean))) visitatiPer.set(id, (visitatiPer.get(id) ?? 0) + 1);
  }
  const perGiorno = new Map<number, number>();
  for (const a of att) perGiorno.set(giornoKey(a.date), (perGiorno.get(giornoKey(a.date)) ?? 0) + 1);
  const perMese = new Map<number, number>();
  for (const a of att) perMese.set(new Date(a.date).getMonth(), (perMese.get(new Date(a.date).getMonth()) ?? 0) + 1);
  const giorniVisita = new Set([...visite, ...att.filter(a => EVENTI.includes(a.type))].map(a => giornoKey(a.date)));

  const giornoTop = maxEntry(perGiorno);
  const meseTop = maxEntry(perMese);
  const topVisitato = maxEntry(visitatiPer);

  // ── Contatti ──
  const contatti = Object.values(input.contacts);
  const nuoviContatti = contatti.filter(c => nelAnno(c.createdAt, anno)).length;
  const nuoviClienti = contatti.filter(c => c.status === 'cliente' && nelAnno(c.createdAt, anno)).length;

  // ── Opportunità ──
  const chiusoIl = (d: Deal) => d.closedAt ?? d.updatedAt;
  const vinte = input.deals.filter(d => d.stage === 'chiuso-vinto' && nelAnno(chiusoIl(d), anno));
  const perse = input.deals.filter(d => d.stage === 'chiuso-perso' && nelAnno(chiusoIl(d), anno));
  const aperte = input.deals.filter(d => d.stage !== 'chiuso-vinto' && d.stage !== 'chiuso-perso');
  const piuGrande = vinte.reduce<Deal | null>((b, d) => (!b || d.value > b.value ? d : b), null);
  const motivi = new Map<string, number>();
  for (const d of perse) if (d.lostReason) motivi.set(d.lostReason, (motivi.get(d.lostReason) ?? 0) + 1);
  const motivoTop = maxEntry(motivi);

  // ── Offerte ──
  const offerteAnno = input.offers.filter(o => nelAnno(o.date, anno) && o.status !== 'bozza');

  // ── Vendite (storico) ──
  let vendite: WrappedStats['vendite'] = null;
  const fatturato = input.clienti.reduce((s, c) => s + fattAnno(c, anno), 0);
  if (fatturato > 0) {
    const fatturatoPrec = input.clienti.reduce((s, c) => s + fattAnno(c, anno - 1), 0);
    const attivi = input.clienti.filter(c => fattAnno(c, anno) > 0);
    const nuovi = attivi.filter(c => fattAnno(c, anno - 1) === 0 && fattAnno(c, anno - 2) === 0);
    const ritrovati = attivi
      .filter(c => fattAnno(c, anno - 1) === 0 && fattAnno(c, anno - 2) > 0)
      .map(c => ({ nome: c.nome, fatturato: fattAnno(c, anno) }))
      .sort((a, b) => b.fatturato - a.fatturato);
    const top = attivi.reduce<ClienteRecord | null>((b, c) => (!b || fattAnno(c, anno) > fattAnno(b, anno) ? c : b), null);

    const perProdotto = new Map<string, number>();
    const perMeseVendite = new Map<number, number>();
    for (const c of input.clientiDettagliati) {
      for (const p of c.prodotti) {
        for (const o of p.ordini) {
          if (o.year !== anno) continue;
          const nome = p.nome || p.itemId;
          perProdotto.set(nome, (perProdotto.get(nome) ?? 0) + o.amount);
          const m = meseDaData(o.date);
          // Le righe senza data vera hanno 01-01: non contano per il mese migliore
          if (m !== null && !o.date.startsWith('01-01-')) perMeseVendite.set(m, (perMeseVendite.get(m) ?? 0) + o.amount);
        }
      }
    }
    const topProd = maxEntry(perProdotto);
    const meseVend = maxEntry(perMeseVendite);
    const budget = input.budget?.annuale ?? 0;

    vendite = {
      fatturato, fatturatoPrec,
      delta: fatturatoPrec > 0 ? (fatturato - fatturatoPrec) / fatturatoPrec : null,
      budget, budgetPct: budget > 0 ? fatturato / budget : null,
      clientiAttivi: attivi.length, clientiNuovi: nuovi.length,
      clientiRitrovati: ritrovati.slice(0, 3),
      topCliente: top ? { nome: top.nome, fatturato: fattAnno(top, anno) } : null,
      topProdotto: topProd ? { nome: topProd[0], fatturato: topProd[1] } : null,
      meseMigliore: meseVend ? { mese: meseVend[0], importo: meseVend[1] } : null,
    };
  }

  const base: Omit<WrappedStats, 'profilo'> = {
    anno,
    attivita: {
      totale: att.length,
      visite: visite.length,
      visiteFreddo: conta(['visita-freddo']),
      chiamate: conta(CHIAMATE),
      email: conta(['email']),
      eventi: conta(EVENTI),
      formazioni: conta(['formazione']),
    },
    clientiVisitati: visitatiPer.size,
    giorniSulCampo: giorniVisita.size,
    giornoTop: giornoTop ? { data: giornoTop[0], conteggio: giornoTop[1] } : null,
    meseTop: meseTop ? { mese: meseTop[0], conteggio: meseTop[1] } : null,
    clientePiuVisitato: topVisitato ? { nome: nomeContatto(topVisitato[0]), visite: topVisitato[1] } : null,
    nuoviContatti,
    nuoviClienti,
    opportunita: {
      create: input.deals.filter(d => nelAnno(d.createdAt, anno)).length,
      vinte: vinte.length,
      valoreVinto: vinte.reduce((s, d) => s + (d.value || 0), 0),
      perse: perse.length,
      winRate: vinte.length + perse.length > 0 ? vinte.length / (vinte.length + perse.length) : null,
      piuGrande: piuGrande ? { nome: nomeContatto(piuGrande.contactId), valore: piuGrande.value } : null,
      aperte: aperte.length,
      valoreAperto: aperte.reduce((s, d) => s + (d.value || 0), 0),
      motivoPerditaTop: motivoTop ? LOST_LABEL[motivoTop[0] as LostReason] ?? motivoTop[0] : null,
    },
    offerte: {
      inviate: offerteAnno.length,
      valore: offerteAnno.reduce((s, o) => s + (o.totalAmount || 0), 0),
      accettate: offerteAnno.filter(o => o.status === 'accettata').length,
    },
    todoFatti: input.todos.filter(t => t.status === 'fatto' && nelAnno(t.completedAt, anno)).length,
    vendite,
  };
  return { ...base, profilo: scegliProfilo(base) };
}
