// Right panel in live mode: what is running and the latest packets landing.
import { nodeOf } from '../model.ts';
import { player, usePlayer } from '../playback/player.ts';
import { paletteOf } from '../theme.ts';
import { useTheme } from '../ui/themeStore.ts';

export function LivePanel() {
  const p = usePlayer();
  const palette = paletteOf(useTheme());
  const latest = p.arrivals.slice(-40).reverse();

  return (
    <div className="panel-body">
      <div className="panel-head">
        <span className="chip">Sistema vivo</span>
        <h2>Tudo acontecendo ao mesmo tempo</h2>
        <p className="summary">
          Fluxos de todos os domínios começam sozinhos e se cruzam, como num dia normal do Orkult. Clique numa peça para
          ver o que chegou nela, ou escolha um fluxo pelo nome no topo para acompanhar um só, passo a passo.
        </p>
      </div>
      <section className="inside">
        <h3>Rodando agora</h3>
        <ul className="runs">
          {p.liveRuns.map((run) => {
            const local = p.time - run.offset;
            const done = Math.min(1, local / run.schedule.duration);
            return (
              <li key={run.id}>
                <button type="button" onClick={() => player.selectFlow(run.schedule.flow.id)}>
                  <span>{run.schedule.flow.title}</span>
                  <span className="run-bar">
                    <i style={{ width: `${done * 100}%` }} />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
      <section className="traffic">
        <h3>Últimos pacotes</h3>
        <ul className="traffic-list">
          {latest.map((arrival) => (
            <li key={arrival.id}>
              <button type="button" onClick={() => player.selectNode(arrival.entry.step.to)}>
                <span className="dot" style={{ background: palette.step[arrival.entry.step.kind] }} />
                <span className="traffic-label">{arrival.entry.step.label}</span>
                <span className="traffic-peer">
                  {nodeOf(arrival.entry.step.from).label} → {nodeOf(arrival.entry.step.to).label}
                </span>
              </button>
              <span className="traffic-flow">{arrival.flowTitle}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
