# Orkult por dentro · sistema animado

An animated, guided tour of the Orkult architecture, written for someone who has
never seen it. Pick an action (sign up, leave a scrap, add a friend, upload
photos, what happens when Kafka goes down…) and watch every message it causes,
told as a short story in chapters. Nothing runs for real: the flows are scenarios
written from the decisions in `docs/architecture`.

```sh
pnpm install
pnpm dev     # http://localhost:4810
pnpm typecheck   # syncs services from orkult.d2, type-checks, validates every flow
```

## What you see

One thing at a time: the map fills the window and a single card at the bottom
tells the story and holds the controls. Everything else opens only when asked:
the flow name at the top opens the list of flows, **Detalhes** opens every step
with its package and data, **Opções** holds the view, playback, theme and the
meaning of each colour, and **?** reopens the "Como ler" guide. The arrow at
the end of the controls folds the caption down to one line; the **×** beside the
flow name clears it and leaves the whole system on screen, still ("Só o mapa").

- **Five lanes, left to right**: who uses it → the door → Orkult services → data
  and the event queue → e-mail and outside services.
- **The story reveals itself**: lines appear as the first message uses them,
  and pieces not reached yet wait faintly.
- **Chapters**: the flow stops at the start of each one (switch it off in
  Opções). Dotted words show their meaning on hover.
- **Click any piece** to see its job and what landed in it: table rows, Kafka
  offsets, cache keys, files, index documents.
- In Opções: only the flow's pieces or the whole system (15 services), a live
  mode with many flows at once, light and dark themes.

## How it is built

| Folder | What it holds |
|---|---|
| `model/schema.ts` | Types: piece, group, flow (with `teaser`), step (with `chapter`), effect |
| `model/generated/services.ts` | The microservices, read from `docs/architecture/orkult.d2` by `scripts/sync-services.ts` (never edit) |
| `model/nodes.ts` | The browser pieces, the door, data, e-mail and outside services |
| `model/roles.ts` | One plain line per piece; the type forces every piece to have one |
| `model/glossary.ts` | Technical words used in the flows, each explained in one sentence |
| `model/flows/<domain>/` | One file per flow; `index.ts` of each domain lists them, simplest first |
| `web/src/layout/` | The whole-system layout and the per-flow focus layout |
| `web/src/scene/` | SVG map underneath, WebGL packets (PixiJS) on top, one camera |
| `web/src/playback/` | The clock: one flow with chapters, or the whole system live |
| `web/src/inspect/` | Right panel: the flow's chapters, or the inside of a piece |
| `web/src/ui/` | Top bar, flow drawer, options menu, caption, transport, guide, theme |

The D2 map stays the single source of the services: rename or remove one there
and every flow that uses it stops type-checking.

## Writing a flow

Copy `model/flows/scraps/send-scrap.ts`. A flow has a `teaser` (the question it
answers, ≤ 80 chars) and steps. Each step goes `from` → `to` with a `kind`
(request, response, event, consume, write, read, stream, compute), a short
`label`, a `detail` that says the plain idea first and the technical term after,
an optional example `payload` and an optional `effect` (a table row, a Kafka
offset, a cache key, a file, an index document…). Open a `chapter` on the first
step and at least every 12 steps. A step waits for the previous one; give
`after: ['id', …]` for parallel branches. `pnpm typecheck` refuses a step that
leaves from a piece the story has not reached yet.
