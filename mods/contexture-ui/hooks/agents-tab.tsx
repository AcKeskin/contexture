// The Work pane's Agents tab: this session's subagents as $.agent.list()
// gives them, with what each last did. Refreshed at each subagent step and
// each turn end, so a row's clock moves when its agent does.
import { atom, read, update } from 'claude-code'
import type { Elements, EngineInterface, RenderElement, RenderSurface, ResolveInput } from 'claude-code'

import type { AgentNote, AgentPeek, AgentRow, AgentView } from '../types'
import {
  CONVERGE,
  detailLine,
  headLine,
  isLive,
  isReadyToConverge,
  nextNote,
  sortRows,
  titleLine,
  transcriptLines,
  transcriptWindow,
} from './agents'
import { card, chip, isRich } from './look'
import { toolSummary } from './now'
import { fillReply } from './reply'

// `at` is when the rows were last drawn from: a row's clock counts to it.
const agents = atom(
  { plugin: 'contexture-ui', key: 'agents' } as const,
  { rows: [], at: 0, clearedAt: 0, convergedAt: 0 } as AgentView,
  { shape: 'agents-2' },
)
const notes = atom({ plugin: 'contexture-ui', key: 'agentNotes' } as const, {} as Record<string, AgentNote>, {
  shape: 'agent-notes-1',
})
const peek = atom({ plugin: 'contexture-ui', key: 'agentPeek' } as const, null as AgentPeek | null, { shape: 'agent-peek-2' })
const MAX_ROWS = 20
// Transcript lines in view at once; Older and Newer move by this much.
const PAGE = 12
// What $.ui.view answers where the session draws no main view (the desktop app).
const NO_MAIN_VIEW = 'no main view here'

async function readRows($: EngineInterface): Promise<void> {
  const { clearedAt } = await read($, agents)
  const list = await $.agent.list()
  const rows: AgentRow[] = sortRows(
    list
      .filter(a => a.startTime > clearedAt)
      .map(a => ({
        id: a.id,
        type: a.type,
        description: a.description,
        status: a.status,
        startTime: a.startTime,
        cwd: a.cwd,
        parentId: a.parentId,
        isTeammate: a.kind === 'in_process_teammate',
        hasRow: a.hasRow,
      })),
  ).slice(0, MAX_ROWS)
  const at = await $.clock.now()
  const ids = new Set(rows.map(r => r.id))
  await update($, agents, v => (JSON.stringify(v.rows) === JSON.stringify(rows) ? v : { ...v, rows, at }))
  await update($, notes, n =>
    Object.keys(n).every(id => ids.has(id)) ? n : Object.fromEntries(Object.entries(n).filter(([id]) => ids.has(id))),
  )
  await update($, peek, p => (p === null || ids.has(p.id) ? p : null))
}

// One read at a time: a call while one runs asks for one more after it and
// waits for that, so many agents stepping at once cost one list per round.
let reading: Promise<void> | undefined
let isAgain = false
export function loadAgents($: EngineInterface): Promise<void> {
  if (reading) {
    isAgain = true
    return reading
  }
  const run = async () => {
    try {
      do {
        isAgain = false
        await readRows($)
      } while (isAgain)
    } finally {
      reading = undefined
    }
  }
  reading = run()
  return reading
}

// The minute tick moves the clocks of rows still running.
export async function tickAgents($: EngineInterface): Promise<void> {
  const at = await $.clock.now()
  await update($, agents, v => (v.rows.some(r => r.status === 'running') ? { ...v, at } : v))
}

// /clear: agents started before it leave the tab.
export async function clearAgents($: EngineInterface): Promise<void> {
  const now = await $.clock.now()
  await update($, notes, () => ({}))
  await update($, peek, () => null)
  await update($, agents, () => ({ rows: [], at: now, clearedAt: now, convergedAt: now }))
}

// Open switches the main view to the agent. Where there is none (the desktop
// app), it shows the agent's transcript in the tab; a second press hides it.
async function openAgent($: EngineInterface, id: string): Promise<void> {
  if ((await read($, peek))?.id === id) {
    await update($, peek, () => null)
    return
  }
  const r = await $.ui.view({ agentId: id })
  if (r.deny === undefined) return
  if (r.deny !== NO_MAIN_VIEW) {
    $.ui.toast(`Can't open that agent: ${r.deny}`)
    return
  }
  const why = await loadPeek($, id).catch((err: unknown) => String(err))
  if (why !== undefined) $.ui.toast(`Can't open that agent: ${why}`)
}

// Reads the agent's transcript into the tab; the reason when it can't. A view
// scrolled up stays on the same lines as new ones come in.
// No `last`: the desktop app's bundled 2.1.325 does not take it.
async function loadPeek($: EngineInterface, id: string): Promise<string | undefined> {
  const found = await $.session.messages({ agentId: id })
  if ('deny' in found) return found.deny
  const lines = transcriptLines(found, toolSummary)
  await update($, peek, p => {
    const back = p?.id === id && p.back > 0 ? p.back + Math.max(0, lines.length - p.lines.length) : 0
    return { id, lines, back }
  })
  return undefined
}

async function scrollPeek($: EngineInterface, by: number): Promise<void> {
  await update($, peek, p => (p === null ? p : { ...p, back: transcriptWindow(p.lines, p.back + by, PAGE).back }))
}

async function converge($: EngineInterface): Promise<void> {
  await fillReply($, CONVERGE)
  const now = await $.clock.now()
  await update($, agents, v => ({ ...v, convergedAt: now }))
}

// A subagent's step: note what it did, then refresh the rows. register.tsx
// calls this from its turn.step hook (one per plugin) and loadAgents at each
// turn end. A failure here is logged, never passed to the loop.
export async function agentStep(
  $: EngineInterface,
  id: string,
  uses: ReadonlyArray<{ name: string; input: unknown }>,
): Promise<void> {
  try {
    await update($, notes, n => ({ ...n, [id]: nextNote(n[id], uses, toolSummary) }))
    if ((await read($, peek))?.id === id) await loadPeek($, id)
  } catch (err) {
    $.ui.log(`contexture-ui: Agents tab: ${String(err)}`)
  }
  // Not awaited: the agent's next request needn't wait for the list.
  loadAgents($).catch(err => $.ui.log(`contexture-ui: Agents tab: ${String(err)}`))
}

// For the tab label: live agents, as the heading counts them.
export async function agentsCount($: EngineInterface): Promise<number> {
  return (await read($, agents)).rows.filter(isLive).length
}

// A live agent gets a card with a running bar; a finished one is one line.
export async function agentsTab($: EngineInterface, e: ResolveInput<'Pane'>): Promise<RenderElement> {
  const els = $.ui.resolve(e)
  const { Box, Button, Progress, Text } = els
  const rich = isRich(e)
  const { rows, at, convergedAt } = await read($, agents)
  const byId = await read($, notes)
  const peeked = await read($, peek)
  const root = await $.session.root()

  return (
    <Box flexDirection="column" gap={rich ? 1 : 0}>
      <Text weight="semibold">{headLine(rows)}</Text>
      {rows.map(row => {
        const t = titleLine(row, at)
        const detail = detailLine(row, byId[row.id], root)
        const isPeeked = peeked?.id === row.id
        const open = row.hasRow ? (
          <Button key={`view-${row.id}`} label={isPeeked ? 'Hide' : 'Open'} onPress={() => openAgent($, row.id)} />
        ) : null
        const lines = isPeeked ? transcript($, els, rich, peeked) : null
        if (!isLive(row)) {
          const isOk = row.status === 'completed'
          return (
            <Box flexDirection="column">
              <Box justifyContent="space-between" gap={1} alignItems="center">
                <Box gap={1} flexShrink={1}>
                  <Text color={isOk ? 'success' : 'error'}>{t.mark}</Text>
                  <Text wrap="truncate-end">{row.description}</Text>
                </Box>
                <Box gap={1} flexShrink={0} alignItems="center">
                  <Text dimColor>{detail === '' ? t.clock : `${t.clock} · ${detail}`}</Text>
                  {open}
                </Box>
              </Box>
              {lines}
            </Box>
          )
        }
        return (
          <Box flexDirection="column" {...card(rich)}>
            <Box justifyContent="space-between" gap={1}>
              <Box gap={1} flexShrink={1} alignItems="center">
                {chip(els, rich, row.type, row.status === 'running' ? 'run' : 'idle')}
                <Text wrap="truncate-end">{row.description}</Text>
              </Box>
              <Text color={row.status === 'running' ? 'suggestion' : undefined} dimColor={row.status !== 'running'} tabular>
                {t.clock}
              </Text>
            </Box>
            {row.status === 'running' ? <Progress label={`${row.type} ${row.description}`} color="suggestion" /> : null}
            <Box justifyContent="space-between" gap={1} alignItems="center">
              <Text dimColor mono wrap="truncate-end">
                {detail === '' ? 'starting' : detail}
              </Text>
              {open}
            </Box>
            {lines}
          </Box>
        )
      })}
      {isReadyToConverge(rows, convergedAt) ? (
        <Box>
          <Button key="converge" label="Converge" onPress={() => converge($)} />
        </Box>
      ) : null}
    </Box>
  )
}

// The agent's transcript, PAGE lines at a time, with Older and Newer to scroll.
function transcript(
  $: EngineInterface,
  els: Pick<Elements[RenderSurface], 'Box' | 'Button' | 'Text'>,
  rich: boolean,
  p: AgentPeek,
): RenderElement {
  const { Box, Button, Text } = els
  if (p.lines.length === 0) return <Text dimColor>Nothing yet.</Text>
  const w = transcriptWindow(p.lines, p.back, PAGE)
  return (
    <Box flexDirection="column" paddingLeft={rich ? 1 : 2}>
      {w.shown.map((line, i) => (
        <Text key={`line-${w.first + i}`} dimColor={!line.startsWith('›')} mono={line.startsWith('→')}>
          {line}
        </Text>
      ))}
      <Box justifyContent="space-between" gap={1} alignItems="center">
        <Text dimColor size="caption">{`lines ${w.first + 1}-${w.first + w.shown.length} of ${p.lines.length}`}</Text>
        <Box gap={1}>
          {w.hasOlder ? <Button key={`older-${p.id}`} label="Older" onPress={() => scrollPeek($, PAGE)} /> : null}
          {w.hasNewer ? <Button key={`newer-${p.id}`} label="Newer" onPress={() => scrollPeek($, -PAGE)} /> : null}
        </Box>
      </Box>
    </Box>
  )
}
