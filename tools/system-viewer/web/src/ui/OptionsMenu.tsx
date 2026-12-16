// Every setting in one place: how to draw the flow, how it plays, the theme,
// the live mode, the still map and what the packet colours mean.
import { Focus, LayoutGrid, Map as MapIcon, Maximize2, Moon, Radio, Route, Sun } from 'lucide-react';
import type { StepKind } from '../../../model/schema.ts';
import { player, usePlayer } from '../playback/player.ts';
import type { Camera } from '../scene/camera.ts';
import { paletteOf, STEP_HINTS, STEP_NAMES } from '../theme.ts';
import { setTheme, useTheme } from './themeStore.ts';

const KINDS = Object.keys(STEP_NAMES) as StepKind[];

export function OptionsMenu({ camera, onClose }: { camera: Camera; onClose: () => void }) {
  const p = usePlayer();
  const theme = useTheme();
  const palette = paletteOf(theme);
  const flowMode = p.mode === 'flow';

  return (
    <>
      <div className="scrim scrim-clear" onClick={onClose} />
      <div className="menu" role="dialog" aria-label="Opções">
        <section>
          <h5>O que ver</h5>
          <div className="segmented">
            <button type="button" className={flowMode ? 'seg seg-on' : 'seg'} onClick={() => player.setMode('flow')}>
              <Route size={15} /> Um fluxo
            </button>
            <button type="button" className={p.mode === 'live' ? 'seg seg-on' : 'seg'} onClick={() => player.setMode('live')}>
              <Radio size={15} /> Sistema vivo
            </button>
            <button type="button" className={p.mode === 'map' ? 'seg seg-on' : 'seg'} onClick={() => player.setMode('map')}>
              <LayoutGrid size={15} /> Só o mapa
            </button>
          </div>
          {flowMode && (
            <div className="segmented">
              <button type="button" className={p.view === 'focus' ? 'seg seg-on' : 'seg'} onClick={() => player.setView('focus')}>
                <Focus size={15} /> Só as peças do fluxo
              </button>
              <button type="button" className={p.view === 'system' ? 'seg seg-on' : 'seg'} onClick={() => player.setView('system')}>
                <MapIcon size={15} /> Sistema inteiro
              </button>
            </div>
          )}
        </section>

        {flowMode && (
          <section>
            <h5>Como tocar</h5>
            <Toggle label="Pausar no começo de cada capítulo" on={p.guided} set={(on) => player.setGuided(on)} />
            <Toggle label="Câmera acompanha a história" on={p.follow} set={(on) => player.setFollow(on)} />
          </section>
        )}

        <section>
          <h5>Tela</h5>
          <div className="segmented">
            <button type="button" className={theme === 'light' ? 'seg seg-on' : 'seg'} onClick={() => setTheme('light')}>
              <Sun size={15} /> Claro
            </button>
            <button type="button" className={theme === 'dark' ? 'seg seg-on' : 'seg'} onClick={() => setTheme('dark')}>
              <Moon size={15} /> Escuro
            </button>
          </div>
          <button
            type="button"
            className="menu-row"
            onClick={() => {
              player.setFollow(false);
              const layout = player.layout;
              camera.fit(layout.bounds, 48, layout.kind === 'focus' ? 1.1 : 1);
              onClose();
            }}
          >
            <Maximize2 size={15} /> Enquadrar tudo <kbd>2 cliques no fundo</kbd>
          </button>
        </section>

        <section>
          <h5>Cores das mensagens</h5>
          <ul className="menu-legend">
            {KINDS.map((kind) => (
              <li key={kind}>
                <i style={{ background: palette.step[kind] }} />
                <b>{STEP_NAMES[kind]}</b>
                <span>{STEP_HINTS[kind]}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}

function Toggle({ label, on, set }: { label: string; on: boolean; set: (on: boolean) => void }) {
  return (
    <label className="switch">
      <input type="checkbox" checked={on} onChange={(event) => set(event.target.checked)} />
      <span className="switch-track" />
      {label}
    </label>
  );
}
