// The flow drawer: where to start, then every flow grouped by area, with a filter.
import { Search, Sparkles, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Flow, FlowDomain } from '../../../model/schema.ts';
import { domainLabels, flowById, flows, starterFlowIds } from '../model.ts';
import { player, usePlayer } from '../playback/player.ts';

function normalize(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

const starters = starterFlowIds.map((id) => flowById.get(id)).filter((flow): flow is Flow => flow !== undefined);

export function FlowPicker({ onPicked }: { onPicked: () => void }) {
  const [query, setQuery] = useState('');

  const grouped = useMemo(() => {
    const q = normalize(query.trim());
    const match = flows.filter((flow) => !q || normalize(`${flow.title} ${flow.teaser} ${flow.summary}`).includes(q));
    return (Object.keys(domainLabels) as FlowDomain[])
      .map((domain) => ({ domain, items: match.filter((flow) => flow.domain === domain) }))
      .filter((group) => group.items.length > 0);
  }, [query]);

  return (
    <nav className="picker drawer drawer-left" aria-label="Fluxos">
      <div className="drawer-head">
        <h3>Escolha uma ação</h3>
        <button type="button" className="icon-btn" onClick={onPicked} aria-label="Fechar">
          <X size={16} />
        </button>
      </div>
      <label className="picker-search">
        <Search size={14} />
        <input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar: cadastro, recado, Kafka…" />
      </label>
      <div className="picker-list">
        {!query && (
          <section className="picker-start">
            <h4>
              <Sparkles size={12} /> Comece por aqui
            </h4>
            {starters.map((flow, i) => (
              <Item key={flow.id} flow={flow} number={i + 1} onPicked={onPicked} />
            ))}
          </section>
        )}
        {grouped.map(({ domain, items }) => (
          <section key={domain}>
            <h4>{domainLabels[domain]}</h4>
            {items.map((flow) => (
              <Item key={flow.id} flow={flow} onPicked={onPicked} />
            ))}
          </section>
        ))}
        {grouped.length === 0 && <p className="empty">Nenhum fluxo com esse nome.</p>}
      </div>
      <div className="picker-foot">
        {flows.length} fluxos · {flows.reduce((sum, flow) => sum + flow.steps.length, 0)} passos
      </div>
    </nav>
  );
}

function Item({ flow, number, onPicked }: { flow: Flow; number?: number; onPicked: () => void }) {
  const p = usePlayer();
  const active = p.mode === 'flow' && p.flowId === flow.id;
  return (
    <button
      type="button"
      className={`picker-item${active ? ' picker-active' : ''}`}
      onClick={() => {
        player.selectFlow(flow.id, false);
        onPicked();
      }}
      title={flow.teaser}
    >
      {number !== undefined && <span className="picker-num">{number}</span>}
      <span className="picker-text">
        <span className="picker-title">{flow.title}</span>
        <span className="picker-teaser">{flow.teaser}</span>
      </span>
    </button>
  );
}
