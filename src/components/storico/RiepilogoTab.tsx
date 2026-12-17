import { Search } from 'lucide-react';
import { fmt, fmtEur } from '../../lib/storicoFormat';
import type { StoricoViewModel } from './useStoricoView';

export function RiepilogoTab({ v }: { v: StoricoViewModel }) {
  const { riepilogoSearch, setRiepilogoSearch, riepilogoRows, riepilogoTotali, fmtPct, anniRiepilogo } = v;
  const annoInCorso = new Date().getFullYear();
  const etichetta = (y: number) => `${y}${y === annoInCorso ? ' YTD' : ''}`;
  const sigla = (y: number) => String(y).slice(2);
  const [a0, a1, a2] = anniRiepilogo;
  const varCell = (x: number | null) => `px-4 py-2.5 text-right font-mono font-bold ${x === null ? 'text-muted' : x >= 0 ? 'text-success' : 'text-danger'}`;
  return (
    <div className="space-y-6">
      {/* Header + ricerca */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h3 className="font-semibold text-foreground dark:text-foreground text-sm  ">📋 Riepilogo per Cliente</h3>
          <p className="text-xs text-muted mt-1">Fatturato e quantità per cliente · {anniRiepilogo.map(etichetta).join(' · ')} · {riepilogoRows.length} clienti</p>
        </div>
        <div className="relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input
            type="text"
            value={riepilogoSearch}
            onChange={e => setRiepilogoSearch(e.target.value)}
            placeholder="Cerca cliente…"
            className="pl-9 pr-3 py-2 text-sm rounded-md border border-line dark:border-line bg-surface dark:bg-surface text-foreground dark:text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
          />
        </div>
      </div>

      <div className="bg-surface dark:bg-surface rounded-panel border border-line dark:border-line overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm whitespace-nowrap">
            <thead>
              <tr className="border-b border-line dark:border-line text-xs font-semibold uppercase tracking-normal text-muted">
                <th className="text-left px-4 py-3">Cliente</th>
                {anniRiepilogo.map(y => <th key={`f${y}`} className="text-right px-4 py-3">Fatt. {etichetta(y)} (€)</th>)}
                <th className="text-right px-4 py-3">Totale (€)</th>
                {anniRiepilogo.map(y => <th key={`q${y}`} className="text-right px-4 py-3">Qtà {y}</th>)}
                <th className="text-right px-4 py-3">Var. {sigla(a0)}→{sigla(a1)}</th>
                <th className="text-right px-4 py-3">Var. {sigla(a1)}→{sigla(a2)}</th>
              </tr>
            </thead>
            <tbody>
              {riepilogoRows.map((r, i) => (
                <tr key={`${r.nome}-${i}`} className="border-b border-line dark:border-line/50 hover:bg-canvas dark:hover:bg-raised/40 transition-colors">
                  <td className="px-4 py-2.5 font-bold text-foreground dark:text-foreground max-w-[260px] truncate" title={r.nome}>{r.nome}</td>
                  {r.f.map((x, j) => <td key={`f${j}`} className="px-4 py-2.5 text-right font-mono text-secondary dark:text-muted">{x > 0 ? fmtEur(x) : '—'}</td>)}
                  <td className="px-4 py-2.5 text-right font-mono font-bold text-foreground dark:text-foreground">{fmtEur(r.totale)}</td>
                  {r.q.map((x, j) => <td key={`q${j}`} className="px-4 py-2.5 text-right font-mono text-secondary">{x > 0 ? fmt(x) : '—'}</td>)}
                  <td className={varCell(r.var1)}>{fmtPct(r.var1)}</td>
                  <td className={varCell(r.var2)}>{fmtPct(r.var2)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-line dark:border-line bg-canvas dark:bg-raised/40 font-semibold text-foreground dark:text-foreground">
                <td className="px-4 py-3 uppercase text-xs tracking-normal">Totale ({riepilogoRows.length})</td>
                {riepilogoTotali.f.map((x, j) => <td key={`tf${j}`} className="px-4 py-3 text-right font-mono">{fmtEur(x)}</td>)}
                <td className="px-4 py-3 text-right font-mono">{fmtEur(riepilogoTotali.totale)}</td>
                {riepilogoTotali.q.map((x, j) => <td key={`tq${j}`} className="px-4 py-3 text-right font-mono">{fmt(x)}</td>)}
                <td className="px-4 py-3 text-right font-mono text-muted">—</td>
                <td className="px-4 py-3 text-right font-mono text-muted">—</td>
              </tr>
            </tfoot>
          </table>
          {riepilogoRows.length === 0 && (
            <p className="text-center text-sm text-muted py-8">Nessun cliente trovato.</p>
          )}
        </div>
      </div>
    </div>
  );
}
