// One stage, one place to read. The map fills the window; the caption and the
// controls share a single card at the bottom, which folds down to one line.
// With nothing chosen ("Só o mapa") the card goes away and the map stands still. The flow list, the details and the
// options open only when asked for, over the map, and close again.
import { X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FlowPanel } from './inspect/FlowPanel.tsx';
import { LivePanel } from './inspect/LivePanel.tsx';
import { NodePanel } from './inspect/NodePanel.tsx';
import { player, usePlayer } from './playback/player.ts';
import { Camera } from './scene/camera.ts';
import { Scene } from './scene/Scene.tsx';
import { FlowPicker } from './ui/FlowPicker.tsx';
import { HowToRead, introSeen } from './ui/HowToRead.tsx';
import { CaptionLine, Narration } from './ui/Narration.tsx';
import { OptionsMenu } from './ui/OptionsMenu.tsx';
import { TopBar } from './ui/TopBar.tsx';
import { Transport } from './ui/Transport.tsx';

type Overlay = 'picker' | 'options' | 'help' | null;

export function App() {
  const camera = useMemo(() => new Camera(), []);
  const p = usePlayer();
  const [overlay, setOverlay] = useState<Overlay>(() => (introSeen() ? null : 'help'));
  const [details, setDetails] = useState(false);
  const [captionOpen, setCaptionOpen] = useState(true);
  // The key handler reads the latest overlay without re-binding.
  const overlayRef = useRef(overlay);
  useEffect(() => {
    overlayRef.current = overlay;
  }, [overlay]);
  const toggle = (which: Overlay) => setOverlay((now) => (now === which ? null : which));
  // Picking a piece on the map opens its details.
  const showDetails = (details && p.mode !== 'map') || p.selectedNode !== null;

  useEffect(() => player.start(), []);

  // Keyboard: space plays, arrows step, Esc closes the top layer only.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.target as HTMLElement).tagName === 'INPUT') {
        if (event.key === 'Escape') setOverlay(null);
        return;
      }
      if (event.code === 'Space') {
        event.preventDefault();
        player.togglePlay();
      } else if (event.key === 'ArrowRight') player.nextStep();
      else if (event.key === 'ArrowLeft') player.previousStep();
      else if (event.key === 'Escape') {
        if (overlayRef.current) setOverlay(null);
        else if (player.selectedNode) player.selectNode(null);
        else setDetails(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const closeDetails = () => {
    player.selectNode(null);
    setDetails(false);
  };

  return (
    <div className={`app${showDetails ? ' app-details' : ''}`}>
      <TopBar
        onPick={() => toggle('picker')}
        onDetails={() => (showDetails ? closeDetails() : setDetails(true))}
        onOptions={() => toggle('options')}
        onHelp={() => toggle('help')}
        detailsOpen={showDetails}
        optionsOpen={overlay === 'options'}
      />
      <main className="stage">
        <Scene camera={camera} />
        {/* Hidden, not removed: the camera keeps measuring it to frame above it. */}
        <div className={captionOpen ? 'dock' : 'dock dock-min'} hidden={p.mode === 'map'}>
          {captionOpen ? <Narration /> : <CaptionLine />}
          <Transport captionOpen={captionOpen} onToggleCaption={() => setCaptionOpen((open) => !open)} />
        </div>
      </main>

      {showDetails && (
        <aside className="drawer drawer-right" aria-label="Detalhes">
          <button type="button" className="icon-btn drawer-close" onClick={closeDetails} aria-label="Fechar detalhes">
            <X size={16} />
          </button>
          {p.selectedNode ? <NodePanel id={p.selectedNode} /> : p.mode === 'live' ? <LivePanel /> : <FlowPanel />}
        </aside>
      )}

      {overlay === 'picker' && (
        <>
          <div className="scrim" onClick={() => setOverlay(null)} />
          <FlowPicker onPicked={() => setOverlay(null)} />
        </>
      )}
      {overlay === 'options' && <OptionsMenu camera={camera} onClose={() => setOverlay(null)} />}
      {overlay === 'help' && <HowToRead onClose={() => setOverlay(null)} />}
    </div>
  );
}
