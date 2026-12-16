// The controls under the caption: step back, play, step forward, the timeline
// (a tick per step, a taller mark per chapter), one speed button that cycles and
// the button that folds the caption away.
import { ChevronDown, ChevronUp, Pause, Play, RotateCcw, SkipBack, SkipForward } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { player, SPEEDS, usePlayer } from '../playback/player.ts';
import { paletteOf } from '../theme.ts';
import { useTheme } from './themeStore.ts';

function seconds(ms: number): string {
  return `${(ms / 1000).toFixed(1).replace('.', ',')} s`;
}

interface Props {
  captionOpen: boolean;
  onToggleCaption: () => void;
}

export function Transport({ captionOpen, onToggleCaption }: Props) {
  const p = usePlayer();
  const palette = paletteOf(useTheme());
  const fillRef = useRef<HTMLDivElement>(null);
  const clockRef = useRef<HTMLSpanElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const schedule = p.mode === 'flow' ? p.schedule : null;

  // The playhead moves every frame, outside React.
  useEffect(
    () =>
      player.onFrame(() => {
        const s = player.mode === 'flow' ? player.schedule : null;
        if (fillRef.current) fillRef.current.style.width = s ? `${(player.time / s.duration) * 100}%` : '0%';
        if (clockRef.current) clockRef.current.textContent = seconds(player.time);
      }),
    [],
  );

  const seekFrom = (clientX: number) => {
    const track = trackRef.current;
    if (!track || !schedule) return;
    const box = track.getBoundingClientRect();
    player.seek(((clientX - box.left) / box.width) * schedule.duration);
  };

  const ended = schedule !== null && p.time >= schedule.duration;

  return (
    <div className="transport">
      <div className="transport-buttons">
        <button type="button" className="icon-btn" onClick={() => player.previousStep()} disabled={!schedule} aria-label="Passo anterior">
          <SkipBack size={16} />
        </button>
        <button type="button" className="play-btn" onClick={() => player.togglePlay()} aria-label={p.playing ? 'Pausar' : 'Tocar'}>
          {p.playing ? <Pause size={18} /> : ended ? <RotateCcw size={18} /> : <Play size={18} />}
        </button>
        <button type="button" className="icon-btn" onClick={() => player.nextStep()} disabled={!schedule} aria-label="Próximo passo">
          <SkipForward size={16} />
        </button>
      </div>

      {schedule ? (
        <div
          ref={trackRef}
          className="track"
          onPointerDown={(event) => {
            (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
            seekFrom(event.clientX);
          }}
          onPointerMove={(event) => {
            if (event.buttons === 1) seekFrom(event.clientX);
          }}
        >
          <div className="track-rail" />
          <div ref={fillRef} className="track-fill" />
          {schedule.chapters.slice(1).map((chapter) => (
            <span
              key={chapter.first}
              className="track-chapter"
              style={{ left: `${(chapter.start / schedule.duration) * 100}%` }}
              title={chapter.title}
            />
          ))}
          {schedule.steps.map((entry) => (
            <span
              key={entry.index}
              className="track-tick"
              style={{ left: `${(entry.arrive / schedule.duration) * 100}%`, background: palette.step[entry.step.kind] }}
            />
          ))}
        </div>
      ) : (
        <div className="track track-live">
          <span className="live-dot" /> ao vivo · {p.liveRuns.length} fluxos rodando
        </div>
      )}

      <span ref={clockRef} className="clock">
        0,0 s
      </span>

      <button
        type="button"
        className="speed"
        onClick={() => player.setSpeed(SPEEDS[(SPEEDS.indexOf(p.speed as (typeof SPEEDS)[number]) + 1) % SPEEDS.length]!)}
        title="Velocidade"
      >
        {String(p.speed).replace('.', ',')}×
      </button>

      <button
        type="button"
        className="icon-btn"
        onClick={onToggleCaption}
        title={captionOpen ? 'Recolher a explicação' : 'Mostrar a explicação'}
        aria-label={captionOpen ? 'Recolher a explicação' : 'Mostrar a explicação'}
      >
        {captionOpen ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
      </button>
    </div>
  );
}
