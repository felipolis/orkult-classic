// The caption over the stage: what is happening now, in plain words. Before a
// flow starts it says what the flow shows; at each chapter it names the chapter;
// during a step it says who talks to whom and why; at the end it sums up.
import { ArrowRight, Play, RotateCcw } from 'lucide-react';
import { nodeOf, roleOf } from '../model.ts';
import { player, usePlayer } from '../playback/player.ts';
import type { Schedule } from '../playback/schedule.ts';
import { KIND_ICONS } from '../scene/SvgMap.tsx';
import { accentOf, paletteOf, STEP_HINTS, STEP_NAMES } from '../theme.ts';
import { Glossed } from './Glossed.tsx';
import { useTheme } from './themeStore.ts';

export function Narration() {
  const p = usePlayer();
  const schedule = p.mode === 'flow' ? p.schedule : null;
  if (!schedule) return null;

  const atStart = p.time === 0 && !p.playing;
  const atEnd = p.time >= schedule.duration;
  if (atStart) return <OpeningCard schedule={schedule} />;
  if (atEnd) return <EndCard schedule={schedule} />;
  if (p.heldAtChapter !== null) return <ChapterCard schedule={schedule} index={p.heldAtChapter} />;

  const started = schedule.steps.filter((entry) => entry.start <= p.time);
  const focus = p.selectedStep ?? started.at(-1)?.index ?? 0;
  return <StepCard schedule={schedule} index={focus} />;
}

/** The folded caption: just where the story is, so a chapter stop still makes sense. */
export function CaptionLine() {
  const p = usePlayer();
  const schedule = p.mode === 'flow' ? p.schedule : null;
  if (!schedule) return null;
  const started = schedule.steps.filter((entry) => entry.start <= p.time);
  const chapter = p.heldAtChapter ?? started.at(-1)?.chapter ?? 0;
  const text =
    p.time >= schedule.duration
      ? 'Fim do fluxo'
      : `Capítulo ${chapter + 1} de ${schedule.chapters.length} · ${schedule.chapters[chapter]!.title}`;
  return <div className="caption-line">{text}</div>;
}

/** Before anything moves: the question this flow answers, and the story in short. */
function OpeningCard({ schedule }: { schedule: Schedule }) {
  return (
    <div className="narration narration-chapter">
      <div className="narration-kicker">
        {schedule.steps.length} passos em {schedule.chapters.length} capítulos
      </div>
      <h3 className="narration-chapter-title">{schedule.flow.teaser}</h3>
      <p className="narration-text">
        <Glossed text={schedule.flow.summary} />
      </p>
      <StartRow label="Começar" />
    </div>
  );
}

function ChapterCard({ schedule, index }: { schedule: Schedule; index: number }) {
  const chapter = schedule.chapters[index]!;
  const steps = schedule.steps.filter((entry) => entry.chapter === index).length;
  return (
    <div className="narration narration-chapter">
      <div className="narration-kicker">
        Capítulo {index + 1} de {schedule.chapters.length} · {steps} {steps === 1 ? 'passo' : 'passos'}
      </div>
      <h3 className="narration-chapter-title">{chapter.title}</h3>
      <StartRow label="Continuar" />
    </div>
  );
}

function StartRow({ label }: { label: string }) {
  return (
    <div className="narration-actions">
      <button type="button" className="primary-btn" onClick={() => player.togglePlay()}>
        <Play size={15} /> {label}
      </button>
      <span className="narration-keys">
        ou <kbd>espaço</kbd> · <kbd>→</kbd> um passo por vez
      </span>
    </div>
  );
}

function EndCard({ schedule }: { schedule: Schedule }) {
  const pieces = new Set(schedule.flow.steps.flatMap((step) => [step.from, step.to])).size;
  return (
    <div className="narration narration-chapter">
      <div className="narration-kicker">Fim</div>
      <h3 className="narration-chapter-title">{schedule.flow.title}</h3>
      <p className="narration-text">
        {schedule.steps.length} passos, {schedule.chapters.length} capítulos e {pieces} peças do sistema trabalharam juntas.
        Clique numa peça para ver o que ficou guardado nela, ou escolha outro fluxo à esquerda.
      </p>
      <div className="narration-actions">
        <button type="button" className="primary-btn" onClick={() => player.togglePlay()}>
          <RotateCcw size={15} /> Ver de novo
        </button>
      </div>
    </div>
  );
}

function StepCard({ schedule, index }: { schedule: Schedule; index: number }) {
  const theme = useTheme();
  const entry = schedule.steps[index]!;
  const { step } = entry;
  const color = paletteOf(theme).step[step.kind];
  const chapter = schedule.chapters[entry.chapter]!;
  return (
    <div className="narration">
      <div className="narration-kicker">
        <span>
          Capítulo {entry.chapter + 1} · {chapter.title}
        </span>
        <span className="narration-count">
          passo {index + 1} de {schedule.steps.length}
        </span>
      </div>
      <div className="narration-route">
        <Piece id={step.from} />
        <span className="narration-arrow" style={{ color }}>
          <ArrowRight size={16} />
          <span className="narration-kind" style={{ color, borderColor: color }} title={STEP_HINTS[step.kind]}>
            {STEP_NAMES[step.kind]}
          </span>
        </span>
        <Piece id={step.to} />
      </div>
      <p className="narration-text">
        <Glossed text={step.detail} />
      </p>
    </div>
  );
}

function Piece({ id }: { id: string }) {
  const theme = useTheme();
  const node = nodeOf(id);
  const Icon = KIND_ICONS[node.kind];
  const accent = accentOf(node, theme);
  return (
    <button type="button" className="narration-piece" onClick={() => player.selectNode(id)} title={roleOf(id)}>
      <span className="narration-piece-icon" style={{ color: accent }}>
        <Icon size={15} />
      </span>
      <span>
        <b>{node.label}</b>
        <small>{roleOf(id)}</small>
      </span>
    </button>
  );
}
