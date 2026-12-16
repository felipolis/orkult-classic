// Right panel when a piece is picked: what it is, and what is inside it now.
// A database shows its rows, Kafka its partitions, a model what went in and
// out — all built from the packets that already reached it.
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import type { Effect, Step } from '../../../model/schema.ts';
import { groupById, nodeOf, roleOf } from '../model.ts';
import { usePlayer } from '../playback/player.ts';
import { accentOf, KIND_NAMES, LANG_NAMES, paletteOf } from '../theme.ts';
import { Glossed } from '../ui/Glossed.tsx';
import { useTheme } from '../ui/themeStore.ts';
import { EffectView } from './EffectView.tsx';

interface Seen {
  key: string;
  step: Step;
  flowTitle: string;
  index: number | null;
}

export function NodePanel({ id }: { id: string }) {
  const p = usePlayer();
  const theme = useTheme();
  const node = nodeOf(id);
  const accent = accentOf(node, theme);

  // Packets that already arrived anywhere, newest last.
  const seen: Seen[] =
    p.mode === 'flow' && p.schedule
      ? p.schedule.steps
          .filter((entry) => entry.arrive <= p.time)
          .map((entry) => ({ key: `f${entry.index}`, step: entry.step, flowTitle: p.schedule!.flow.title, index: entry.index }))
      : p.arrivals.map((arrival) => ({ key: `a${arrival.id}`, step: arrival.entry.step, flowTitle: arrival.flowTitle, index: null }));

  const incoming = seen.filter((item) => item.step.to === id);
  const outgoing = seen.filter((item) => item.step.from === id);
  const effects = incoming.filter((item) => item.step.effect).map((item) => item.step.effect!);

  return (
    <div className="panel-body">
      <div className="panel-head">
        <span className="chip" style={{ color: accent, borderColor: `${accent}55` }}>
          {KIND_NAMES[node.kind]}
          {node.lang ? ` · ${LANG_NAMES[node.lang]}` : ''}
        </span>
        <h2>{node.label}</h2>
        <p className="teaser">{roleOf(id)}</p>
        <p className="tech" style={{ color: accent }}>
          {node.tech}
        </p>
        <ul className="facts">
          {node.lines.map((line) => (
            <li key={line}>
              <Glossed text={line} />
            </li>
          ))}
          <li className="facts-group">em {groupById.get(node.group)?.label}</li>
        </ul>
      </div>

      <Inside kind={node.kind} effects={effects} />

      <section className="traffic">
        <h3>
          <ArrowDownLeft size={14} /> Chegou aqui <span className="count">{incoming.length}</span>
        </h3>
        <TrafficList items={incoming.slice(-14).reverse()} direction="from" />
        <h3>
          <ArrowUpRight size={14} /> Saiu daqui <span className="count">{outgoing.length}</span>
        </h3>
        <TrafficList items={outgoing.slice(-14).reverse()} direction="to" />
      </section>
    </div>
  );
}

function TrafficList({ items, direction }: { items: Seen[]; direction: 'from' | 'to' }) {
  const p = usePlayer();
  const palette = paletteOf(useTheme());
  if (items.length === 0) return <p className="empty">Nada ainda {p.mode === 'flow' ? 'neste fluxo' : ''}.</p>;
  return (
    <ul className="traffic-list">
      {items.map((item) => (
        <li key={item.key}>
          <button
            type="button"
            disabled={item.index === null}
            onClick={() => item.index !== null && p.jumpToStep(item.index)}
          >
            <span className="dot" style={{ background: palette.step[item.step.kind] }} />
            <span className="traffic-label">{item.step.label}</span>
            <span className="traffic-peer">
              {direction === 'from' ? 'de ' : 'para '}
              {nodeOf(direction === 'from' ? item.step.from : item.step.to).label}
            </span>
          </button>
          {p.mode === 'live' && <span className="traffic-flow">{item.flowTitle}</span>}
        </li>
      ))}
    </ul>
  );
}

/** The inside of the piece, by what it stores. */
function Inside({ kind, effects }: { kind: string; effects: Effect[] }) {
  if (effects.length === 0) {
    return (
      <section className="inside">
        <h3>Por dentro</h3>
        <p className="empty">Quando um pacote chegar aqui e mudar alguma coisa, aparece nesta área.</p>
      </section>
    );
  }

  if (kind === 'store') {
    const tables = new Map<string, Record<string, unknown>[]>();
    for (const effect of effects) {
      if (effect.type !== 'row') continue;
      const rows = tables.get(effect.table) ?? [];
      rows.push(effect.row);
      tables.set(effect.table, rows);
    }
    return (
      <section className="inside">
        <h3>Por dentro · tabelas</h3>
        {[...tables.entries()].map(([table, rows]) => {
          const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))];
          return (
            <div key={table} className="table-card">
              <div className="table-name">{table}</div>
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      {columns.map((column) => (
                        <th key={column}>{column}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row, i) => (
                      <tr key={i} className={i === rows.length - 1 ? 'row-new' : undefined}>
                        {columns.map((column) => (
                          <td key={column}>{row[column] === undefined ? '' : String(row[column])}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })}
      </section>
    );
  }

  if (kind === 'queue') {
    const topics = new Map<string, { partition: number; offset: number; key?: string }[]>();
    for (const effect of effects) {
      if (effect.type !== 'append') continue;
      const list = topics.get(effect.topic) ?? [];
      list.push(effect);
      topics.set(effect.topic, list);
    }
    return (
      <section className="inside">
        <h3>Por dentro · tópicos</h3>
        {[...topics.entries()].map(([topic, messages]) => (
          <div key={topic} className="topic-card">
            <div className="table-name">{topic}</div>
            <div className="partitions">
              {Array.from({ length: 12 }, (_, partition) => {
                const hits = messages.filter((message) => message.partition === partition);
                return (
                  <div key={partition} className={`partition${hits.length > 0 ? ' partition-hit' : ''}`}>
                    <span>p{partition}</span>
                    {hits.map((hit) => (
                      <i key={hit.offset} title={`offset ${hit.offset}`} />
                    ))}
                  </div>
                );
              })}
            </div>
            <ul className="messages">
              {messages.map((message) => (
                <li key={`${message.partition}-${message.offset}`}>
                  p{message.partition} · offset {message.offset.toLocaleString('pt-BR')}
                  {message.key ? ` · chave ${message.key}` : ''}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
    );
  }

  return (
    <section className="inside">
      <h3>Por dentro</h3>
      {effects.slice(-6).map((effect, i) => (
        <EffectView key={i} effect={effect} />
      ))}
    </section>
  );
}
