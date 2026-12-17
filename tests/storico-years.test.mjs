// Anni dinamici dello Storico (2027 e oltre), unione del nuovo file con lo storico e Wrapped di fine anno.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
const load = async file => { const out = await build({
  entryPoints: [fileURLToPath(new URL(`../src/lib/${file}`, import.meta.url))],
  bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent',
  plugins: [{ name: 'stub-feedback', setup(b) { b.onResolve({ filter: /ui\/Feedback$/ }, () => ({ path: 'feedback', namespace: 'stub' })); b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: 'export const showNotice = () => {};' })); } }],
}); return import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`); };
const { parseCSVData } = await load('storicoParse.ts');
const { unisciStorico, toClienteRecord, anniConFatturato, fattAnno, annoValido } = await load('storicoYears.ts');
const { calcolaWrapped } = await load('yearWrapped.ts');

const prossimo = new Date().getFullYear() + 1;
const header = ['Cliente', 'Qualità', 'Prodotto', 'Data fattura', 'Anno', 'Importo (€)', 'Quantità'];

test('il file con il nuovo anno viene letto (niente anni fissi nel codice)', () => {
  const rows = [header,
    ['ROSSI SRL', '1193', 'Giacca', `15-03-${prossimo - 1}`, prossimo - 1, 1000, 10],
    ['ROSSI SRL', '1193', 'Giacca', `10-01-${prossimo}`, prossimo, 500, 5],
    ['BIANCHI SPA', 'E218', 'Pantalone', `02-02-${prossimo}`, prossimo, 300, 3],
    ['VECCHI SNC', '1193', 'Giacca', '01-01-2019', 2019, 999, 1], // prima del 2023: scartato
  ];
  const clienti = parseCSVData(rows);
  assert.equal(clienti.length, 2);
  const rossi = clienti.find(c => c.nome === 'ROSSI SRL');
  assert.equal(fattAnno(rossi, prossimo), 500);
  assert.equal(fattAnno(rossi, prossimo - 1), 1000);
  assert.deepEqual(anniConFatturato(clienti), [prossimo - 1, prossimo]);
  const rec = toClienteRecord(rossi);
  assert.equal(rec.prodotti[0][`fatturato${prossimo}`], 500);
  assert.equal(annoValido(prossimo + 1), false);
});

test('il nuovo file aggiorna i suoi anni e tiene quelli che non contiene', () => {
  const vecchio = parseCSVData([header,
    ['ROSSI SRL', '1193', 'Giacca', '15-03-2024', 2024, 800, 8],
    ['ROSSI SRL', '1193', 'Giacca', '15-03-2025', 2025, 900, 9],
    ['VERDI SRL', 'A1', 'Felpa', '15-06-2025', 2025, 400, 4],
  ]);
  const nuovo = parseCSVData([header,
    ['ROSSI SRL', '1193', 'Giacca', '15-03-2025', 2025, 950, 9], // 2025 corretto dal nuovo file
    ['ROSSI SRL', '1193', 'Giacca', '20-01-2026', 2026, 300, 3],
    ['NERI SRL', 'B2', 'Gilet', '20-02-2026', 2026, 200, 2],
  ]);
  const m = unisciStorico(vecchio, nuovo);
  assert.deepEqual(m.anniNuovi, [2025, 2026]);
  assert.deepEqual(m.anniTenuti, [2024]);
  assert.equal(m.clientiNuovi, 1);
  const rossi = m.clienti.find(c => c.nome === 'ROSSI SRL');
  assert.equal(fattAnno(rossi, 2024), 800);  // tenuto
  assert.equal(fattAnno(rossi, 2025), 950);  // sostituito, non sommato
  assert.equal(fattAnno(rossi, 2026), 300);
  // VERDI aveva solo il 2025, che il nuovo file ridefinisce: non c'è più
  assert.equal(m.clienti.some(c => c.nome === 'VERDI SRL'), false);
  assert.equal(new Set(m.clienti.map(c => c.clientId)).size, m.clienti.length);
});

test('primo caricamento: nessun cliente conteggiato come nuovo', () => {
  const nuovo = parseCSVData([header, ['ROSSI SRL', '1193', 'Giacca', '15-03-2026', 2026, 10, 1]]);
  const m = unisciStorico([], nuovo);
  assert.equal(m.clienti.length, 1);
  assert.equal(m.clientiNuovi, 0);
});

test('Wrapped: conta visite, opportunità e vendite solo dell\'anno', () => {
  const t = (s) => new Date(s).getTime();
  const contacts = {
    c1: { id: 'c1', company: 'ROSSI SRL', status: 'cliente', createdAt: t('2026-02-01') },
    c2: { id: 'c2', company: 'NUOVO SRL', status: 'potenziale', createdAt: t('2026-05-01') },
  };
  const activities = [
    { id: 'a1', contactId: 'c1', type: 'visita', date: t('2026-03-10T10:00'), outcome: '', notes: '' },
    { id: 'a2', contactId: 'c1', type: 'visita', date: t('2026-03-10T15:00'), outcome: '', notes: '' },
    { id: 'a3', contactId: 'c2', type: 'visita-freddo', date: t('2026-04-02T09:00'), outcome: '', notes: '' },
    { id: 'a4', contactId: 'c1', type: 'chiamata', date: t('2026-04-03T09:00'), outcome: '', notes: '' },
    { id: 'a5', contactId: 'c1', type: 'ufficio', date: t('2026-04-03T09:00'), outcome: '', notes: '' },
    { id: 'a6', contactId: 'c1', type: 'visita', date: t('2025-12-30T09:00'), outcome: '', notes: '' },
  ];
  const deals = [
    { id: 'd1', contactId: 'c1', value: 5000, stage: 'chiuso-vinto', createdAt: t('2026-01-05'), updatedAt: t('2026-06-01'), closedAt: t('2026-06-01') },
    { id: 'd2', contactId: 'c2', value: 2000, stage: 'chiuso-perso', lostReason: 'prezzo', createdAt: t('2026-02-05'), updatedAt: t('2026-07-01') },
    { id: 'd3', contactId: 'c2', value: 3000, stage: 'proposta', createdAt: t('2026-09-05'), updatedAt: t('2026-09-05') },
  ];
  const det = parseCSVData([header,
    ['ROSSI SRL', '1193', 'Giacca', '15-03-2024', 2024, 700, 7],
    ['ROSSI SRL', '1193', 'Giacca', '15-11-2026', 2026, 1200, 12],
    ['NERI SRL', 'B2', 'Gilet', '20-02-2025', 2025, 300, 3],
  ]);
  const s = calcolaWrapped({
    anno: 2026, activities, deals, contacts, offers: [], todos: [],
    clienti: det.map(toClienteRecord), clientiDettagliati: det, budget: { annuale: 2400, mensile: {} },
  });
  assert.equal(s.attivita.visite, 3);
  assert.equal(s.attivita.visiteFreddo, 1);
  assert.equal(s.attivita.chiamate, 1);
  assert.equal(s.attivita.totale, 4); // "ufficio" e il 2025 esclusi
  assert.equal(s.clientiVisitati, 2);
  assert.equal(s.clientePiuVisitato.nome, 'ROSSI SRL');
  assert.equal(s.giornoTop.conteggio, 2);
  assert.equal(s.meseTop.mese, 2); // marzo
  assert.equal(s.opportunita.vinte, 1);
  assert.equal(s.opportunita.valoreVinto, 5000);
  assert.equal(s.opportunita.winRate, 0.5);
  assert.equal(s.opportunita.aperte, 1);
  assert.equal(s.opportunita.motivoPerditaTop, 'Prezzo');
  assert.equal(s.nuoviContatti, 2);
  assert.equal(s.vendite.fatturato, 1200);
  assert.equal(s.vendite.budgetPct, 0.5);
  assert.deepEqual(s.vendite.clientiRitrovati.map(c => c.nome), ['ROSSI SRL']); // fermo nel 2025, attivo nel 2024
  assert.equal(s.vendite.meseMigliore.mese, 10);
  assert.ok(s.profilo.titolo.length > 0);
});

test('Wrapped di un anno senza dati non si rompe', () => {
  const s = calcolaWrapped({ anno: 2030, activities: [], deals: [], contacts: {}, offers: [], todos: [], clienti: [], clientiDettagliati: [] });
  assert.equal(s.vendite, null);
  assert.equal(s.giornoTop, null);
  assert.equal(s.opportunita.winRate, null);
});

test('anno in corso: confronto con lo stesso periodo dell\'anno prima', async () => {
  const { stessoPeriodoAnnoPrima } = await load('storicoYears.ts');
  const det = parseCSVData([header,
    ['ROSSI SRL', '1193', 'Giacca', '10-01-2026', 2026, 100, 1],
    ['ROSSI SRL', '1193', 'Giacca', '20-01-2026', 2026, 50, 1],
    ['ROSSI SRL', '1193', 'Giacca', '20-06-2026', 2026, 999, 1],
    ['ROSSI SRL', '1193', 'Giacca', '15-01-2027', 2027, 80, 1],
  ]);
  const p = stessoPeriodoAnnoPrima(det, 2027);
  assert.equal(p.totale, 100); // solo fino al 15/01
  assert.equal(p.finoAl, '15/01');
  assert.equal(stessoPeriodoAnnoPrima(det, 2030), null);
});
