// The Work pane's Decisions tab: what waits on the person ("Needs you") and
// what the agent decided on its own (off plan, review, choice). Filled by the
// record_decision tool, or by the decisionsReader option at each turn's end.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, On, RenderElement, ResolveInput, SessionMessage } from 'claude-code'

import type { Decision, DecisionKind } from '../types'
import {
  aboutText,
  addDecisions,
  idsOf,
  incomingOf,
  KIND_LABEL,
  lastTurn,
  openNeeds,
  parseReader,
  READER_SCHEMA,
  readerPrompt,
  resolveDecisions,
  KINDS,
} from './decisions'
import { card, chip, isRich, label } from './look'
import type { Tone } from './look'
import { fillReply } from './reply'

const decisions = atom({ plugin: 'contexture-ui', key: 'decisions' } as const, [] as Decision[], { shape: 'decisions-1' })

// Spelled here so `claude plugin validate` reads the name at the register call.
const TOOL_SPEC = {
  name: 'record_decision',
  description:
    'Record a decision for the Decisions tab beside the chat. kind: needs = only the user can decide it (you asked, or you are waiting); ' +
    'off-plan = you left the plan or the request; review = you accepted, rejected or deferred a review finding; ' +
    'choice = you picked between options, assumed something, or took a default the user did not state. ' +
    'One short line in text, the reason in why. Pass resolves with the ids of earlier needs this settles. Skip routine steps.',
  inputSchema: {
    type: 'object',
    properties: {
      kind: { type: 'string', enum: [...KINDS] },
      text: { type: 'string', description: 'What was decided or is needed, one line.' },
      why: { type: 'string', description: 'Why, one line. Optional.' },
      resolves: { type: 'array', items: { type: 'number' }, description: 'Ids of earlier needs this settles.' },
    },
    required: ['kind', 'text'],
    additionalProperties: false,
  },
  isDeferred: false,
  title: 'Record decision',
} as const

const TONE: Record<DecisionKind, Tone> = { needs: 'warn', 'off-plan': 'warn', review: 'run', choice: 'idle' }

export async function registerDecisionTool($: EngineInterface): Promise<void> {
  await $.tool.register(TOOL_SPEC)
}

// The tool's description alone did not get it called in a live run, so one
// line in the system prompt says when. Left out while the reader fills the tab.
const NUDGE =
  'Decisions tab: when you pick something the user did not state (a format, library or default), leave the plan, settle a review finding, ' +
  'or need the user to decide, call record_decision once with one line. Skip routine steps.'

export function registerDecisions(on: On, isReader: boolean): void {
  if (!isReader) {
    on('prompt.compose', async ($, e, next) => {
      const composed = await next(e)
      return { sections: [...composed.sections, { id: 'contexture-ui:decisions', text: NUDGE, scope: 'session' as const }] }
    })
  }
  on('tool.run', { tool: 'mcp__contexture-ui__record_decision' }, async ($, e) => {
    // A tool's arguments ride flat on the call's input.
    const input = e as unknown as Record<string, unknown>
    const d = incomingOf(input)
    if (d === null) return { deny: 'kind must be needs, off-plan, review or choice, and text must not be empty.' }
    const now = await $.clock.now()
    const list = await update($, decisions, l => addDecisions(resolveDecisions(l, idsOf(input.resolves)), [d], now))
    // A repeat of an open entry is not added again: answer with that entry's id.
    const id = list.findLast(o => !o.isResolved && o.kind === d.kind && o.text.toLowerCase() === d.text.toLowerCase())?.id ?? 0
    // A plugin tool's result is a string (or content blocks): an object is refused.
    return { result: `Recorded as decision ${id}.` }
  })
}

// The decisionsReader option: a small model lists the turn's decisions. Its
// cost counts in the session's total.
export async function readDecisions($: EngineInterface, rows: readonly SessionMessage[]): Promise<void> {
  const turn = lastTurn(rows)
  if (turn === '') return
  const r = await $.model.complete({
    model: 'haiku',
    prompt: readerPrompt(turn, openNeeds(await read($, decisions))),
    schema: READER_SCHEMA,
    maxTokens: 1024,
  })
  if (!r.isAnswered) return
  const { incoming, resolved } = parseReader(r.text)
  if (incoming.length === 0 && resolved.length === 0) return
  const now = await $.clock.now()
  await update($, decisions, l => addDecisions(resolveDecisions(l, resolved), incoming, now))
}

export async function clearDecisions($: EngineInterface): Promise<void> {
  await update($, decisions, () => [])
}

// For the tab label: what waits on the person.
export async function decisionsCount($: EngineInterface): Promise<number> {
  return openNeeds(await read($, decisions)).length
}

export async function decisionsTab($: EngineInterface, e: ResolveInput<'Pane'>): Promise<RenderElement> {
  const els = $.ui.resolve(e)
  const { Box, Button, Text } = els
  const rich = isRich(e)
  const list = await read($, decisions)
  const needs = openNeeds(list)
  const settled = list.filter(d => d.kind === 'needs' && d.isResolved).length
  const decided = list.filter(d => d.kind !== 'needs').reverse()

  const row = (d: Decision, buttons: RenderElement) => (
    <Box gap={1} justifyContent="space-between" marginTop={1}>
      <Box gap={1} flexShrink={1}>
        {d.kind === 'needs' ? <Text color="warning">?</Text> : chip(els, rich, KIND_LABEL[d.kind], TONE[d.kind])}
        <Box flexDirection="column" flexShrink={1}>
          <Text weight="semibold" wrap="wrap">
            {`${d.id}. ${d.text}`}
          </Text>
          {d.why === undefined ? null : (
            <Text dimColor wrap="wrap">
              {d.why}
            </Text>
          )}
        </Box>
      </Box>
      <Box gap={1} flexShrink={0}>
        {buttons}
      </Box>
    </Box>
  )

  if (list.length === 0) {
    return (
      <Text dimColor wrap="wrap">
        No decisions yet. Claude records what it decides on its own and what needs you with record_decision; the decisionsReader
        option reads each turn instead.
      </Text>
    )
  }

  return (
    <Box flexDirection="column" gap={rich ? 1 : 0}>
      <Box flexDirection="column" {...card(rich)}>
        {label(els, needs.length === 0 ? 'Needs you · nothing waiting' : `Needs you · ${needs.length}`)}
        {needs.map(d =>
          row(
            d,
            <>
              <Button key={`answer-${d.id}`} label="Answer" onPress={() => fillReply($, aboutText(d))} />
              <Button
                key={`done-${d.id}`}
                label="Done"
                variant="secondary"
                onPress={() => update($, decisions, l => resolveDecisions(l, [d.id]))}
              />
            </>,
          ),
        )}
        {settled === 0 ? null : (
          <Text size="caption" dimColor>
            {`✓ ${settled} settled`}
          </Text>
        )}
      </Box>
      {decided.length === 0 ? null : (
        <Box flexDirection="column">
          {label(els, `Decided by Claude · ${decided.length}`)}
          {decided.map(d => row(d, <Button key={`ask-${d.id}`} label="Ask" onPress={() => fillReply($, aboutText(d))} />))}
        </Box>
      )}
    </Box>
  )
}
