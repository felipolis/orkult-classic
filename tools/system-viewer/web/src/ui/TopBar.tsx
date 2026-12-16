// A thin bar: which flow is on (click to pick another, × to clear it) and three
// buttons — details, options and help. Everything else lives behind them.
import { ChevronDown, CircleHelp, LayoutGrid, PanelRight, Radio, SlidersHorizontal, X } from 'lucide-react';
import { domainLabels } from '../model.ts';
import { player, usePlayer } from '../playback/player.ts';

interface Props {
  onPick: () => void;
  onDetails: () => void;
  onOptions: () => void;
  onHelp: () => void;
  detailsOpen: boolean;
  optionsOpen: boolean;
}

export function TopBar({ onPick, onDetails, onOptions, onHelp, detailsOpen, optionsOpen }: Props) {
  const p = usePlayer();
  const flow = p.mode === 'flow' ? p.schedule?.flow : null;
  return (
    <header className="topbar">
      <span className="brand-mark" title="Orkult por dentro" />
      <button type="button" className="flow-switch" onClick={onPick} title="Escolher outro fluxo">
        {flow ? (
          <>
            <small>{domainLabels[flow.domain]}</small>
            <strong>{flow.title}</strong>
          </>
        ) : p.mode === 'map' ? (
          <>
            <small>Nenhuma ação escolhida</small>
            <strong>
              <LayoutGrid size={14} /> Mapa do sistema
            </strong>
          </>
        ) : (
          <>
            <small>Tudo ao mesmo tempo</small>
            <strong>
              <Radio size={14} /> Sistema vivo
            </strong>
          </>
        )}
        <ChevronDown size={16} className="flow-switch-caret" />
      </button>
      {p.mode !== 'map' && (
        <button type="button" className="icon-btn" onClick={() => player.setMode('map')} title="Limpar: ver só o mapa" aria-label="Limpar: ver só o mapa">
          <X size={16} />
        </button>
      )}

      <div className="topbar-actions">
        <button
          type="button"
          className={detailsOpen ? 'tool tool-on' : 'tool'}
          onClick={onDetails}
          disabled={p.mode === 'map' && !detailsOpen}
          title={p.mode === 'map' ? 'Escolha uma ação ou clique numa peça' : 'Todos os passos, pacotes e dados'}
        >
          <PanelRight size={16} /> <span>Detalhes</span>
        </button>
        <button type="button" className={optionsOpen ? 'tool tool-on' : 'tool'} onClick={onOptions} title="Vista, tema e cores">
          <SlidersHorizontal size={16} /> <span>Opções</span>
        </button>
        <button type="button" className="tool" onClick={onHelp} title="Como ler esta tela" aria-label="Como ler esta tela">
          <CircleHelp size={16} />
        </button>
      </div>
    </header>
  );
}
