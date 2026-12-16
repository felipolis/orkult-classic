// Right panel in flow mode: the story as chapters, each with its steps. The
// step being told opens with its full explanation, the package it carries and
// what it changed where it landed.
import { ArrowRight, Check, Play } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { domainLabels, nodeOf } from '../model.ts';
import { player, usePlayer } from '../playback/player.ts';
import { paletteOf, STEP_NAMES } from '../theme.ts';
import { Glossed } from '../ui/Glossed.tsx';
import { useTheme } from '../ui/themeStore.ts';
import { EffectView } from './EffectView.tsx';
import { Json } from './Json.tsx';

export function FlowPanel() {
  const p = usePlayer();
  const theme = useTheme();
  const palette = paletteOf(theme);
  const listRef = useRef<HTMLDivElement>(null);
  const schedule = p.schedule;
  const time = p.time;

  // The step being told: the one picked, else the latest that has left.
  const started = schedule ? schedule.steps.filter((entry) => entry.start <= time) : [];
  const focus = p.selectedStep ?? started.at(-1)?.index ?? null;

  useEffect(() => {
    if (focus === null) return;
    listRef.current?.querySelector(`[data-step="${focus}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [focus]);

  if (!schedule) return null;
  const { flow } = schedule;

  return (
    <div className="panel-body">
      <div className="panel-head">
        <span className="chip">{domainLabels[flow.domain]}</span>
        <h2>{flow.title}</h2>
        <p className="teaser">{flow.teaser}</p>
        <p className="summary">
          <Glossed text={flow.summary} />
        </p>
      </div>
      <div ref={listRef} className="chapters">
        {schedule.chapters.map((chapter, c) => {
          const entries = schedule.steps.filter((entry) => entry.chapter === c);
          const done = entries.every((entry) => time >= entry.end);
          const now = !done && entries.some((entry) => time >= entry.start);
          return (
            <section key={chapter.first} className={`chapter${done ? ' chapter-done' : ''}${now ? ' chapter-now' : ''}`}>
              <button type="button" className="chapter-head" onClick={() => player.playChapter(c)} title="Tocar este capítulo">
                <span className="chapter-num">{done ? <Check size={13} /> : c + 1}</span>
                <span className="chapter-title">{chapter.title}</span>
                <span className="chapter-play">
                  <Play size={12} />
                </span>
              </button>
              <ol className="steps">
                {entries.map((entry) => {
                  const { step } = entry;
                  const status = time >= entry.arrive ? 'done' : time >= entry.start ? 'active' : 'pending';
                  const open = focus === entry.index;
                  const color = palette.step[step.kind];
                  return (
                    <li key={entry.index} data-step={entry.index} className={`step step-${status}${open ? ' step-open' : ''}`}>
                      <button
                        type="button"
                        className="step-row"
                        onClick={() => (open && p.selectedStep !== null ? p.selectStep(null) : p.jumpToStep(entry.index))}
                      >
                        <span className="step-num" style={{ borderColor: color, color }}>
                          {entry.index + 1}
                        </span>
                        <span className="step-main">
                          <span className="step-route">
                            {nodeOf(step.from).label}
                            <ArrowRight size={11} />
                            {nodeOf(step.to).label}
                          </span>
                          <span className="step-label">{step.label}</span>
                        </span>
                        <span className="step-kind" style={{ color }}>
                          {STEP_NAMES[step.kind]}
                        </span>
                      </button>
                      {open && (
                        <div className="step-detail">
                          <p>
                            <Glossed text={step.detail} />
                          </p>
                          {step.payload !== undefined && (
                            <details className="disclosure">
                              <summary>O que vai no pacote</summary>
                              <Json value={step.payload} />
                            </details>
                          )}
                          {step.effect && (
                            <details className="disclosure" open>
                              <summary>O que muda em {nodeOf(step.to).label}</summary>
                              <EffectView effect={step.effect} />
                            </details>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
            </section>
          );
        })}
      </div>
    </div>
  );
}
