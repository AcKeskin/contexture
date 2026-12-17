// What the agent decided on its own, and what waits on the person, for the
// Decisions tab. Filled by the record_decision tool the agent calls, or, with
// the decisionsReader option, by a small model reading each finished turn.
// From codenotary/claude-code-decisions (MIT, read 2026-12-13).
import type { SessionMessage } from 'claude-code'

import type { Decision, DecisionKind } from '../types'

export const KINDS: readonly DecisionKind[] = ['needs', 'off-plan', 'review', 'choice']

export const KIND_LABEL: Record<DecisionKind, string> = {
  needs: 'needs you',
  'off-plan': 'off plan',
  review: 'review',
  choice: 'choice',
}


export type Incoming = { kind: DecisionKind; text: string; why?: string }

const MAX_TEXT = 300
const MAX_KEPT = 200

const clean = (s: unknown): string => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT) : '')

// One incoming entry from untrusted input (a tool call, a model reply), or null.
export function incomingOf(raw: unknown): Incoming | null {
  if (typeof raw !== 'object' || raw === null) return null
  const r = raw as Record<string, unknown>
  const kind = KINDS.find(k => k === r.kind)
  const text = clean(r.text)
  if (kind === undefined || text === '') return null
  const why = clean(r.why)
  return why === '' ? { kind, text } : { kind, text, why }
}

export function idsOf(raw: unknown): number[] {
  return Array.isArray(raw) ? raw.filter((n): n is number => Number.isInteger(n) && n > 0) : []
}

// Adds entries with the next ids; an open entry of the same kind and text is not added twice.
export function addDecisions(list: readonly Decision[], incoming: readonly Incoming[], at: number): Decision[] {
  let next = list.reduce((m, d) => Math.max(m, d.id), 0) + 1
  const out = [...list]
  for (const d of incoming) {
    if (out.some(o => !o.isResolved && o.kind === d.kind && o.text.toLowerCase() === d.text.toLowerCase())) continue
    out.push({ id: next++, ...d, at })
  }
  return out.slice(-MAX_KEPT)
}

export function resolveDecisions(list: readonly Decision[], ids: readonly number[]): Decision[] {
  return list.map(d => (ids.includes(d.id) && !d.isResolved ? { ...d, isResolved: true } : d))
}

export const openNeeds = (list: readonly Decision[]): Decision[] => list.filter(d => d.kind === 'needs' && !d.isResolved)

// What a press puts in the reply box.
export function aboutText(d: Decision): string {
  return d.kind === 'needs' ? `About decision ${d.id} (${d.text}): ` : `About decision ${d.id} (${KIND_LABEL[d.kind]}: ${d.text}): `
}

// --- the optional reader -------------------------------------------------------

const READ_CHARS = 40_000

export const READER_SCHEMA = {
  type: 'object',
  properties: {
    decisions: {
      type: 'array',
      items: {
        type: 'object',
        properties: { kind: { type: 'string', enum: [...KINDS] }, text: { type: 'string' }, why: { type: 'string' } },
        required: ['kind', 'text', 'why'],
        additionalProperties: false,
      },
    },
    resolved: { type: 'array', items: { type: 'number' } },
  },
  required: ['decisions', 'resolved'],
  additionalProperties: false,
} as const

// The last turn: the person's request and what the agent wrote and ran after it.
// The person's lines are kept so the reader can skip what they asked for.
export function lastTurn(rows: readonly SessionMessage[]): string {
  const isRequest = (r: SessionMessage) => r.role === 'user' && r.text.trim() !== '' && !r.toolResults?.length
  // No request row in view (the rows are only the newest few hundred): read them all.
  const lines = rows.slice(Math.max(0, rows.findLastIndex(isRequest))).flatMap(r => {
    if (r.role === 'user') return r.toolResults?.length ? [] : [`USER: ${r.text.trim()}`]
    return [
      ...(r.text.trim() === '' ? [] : [`AGENT: ${r.text.trim()}`]),
      ...r.toolUses.map(u => `TOOL ${u.tool}: ${JSON.stringify(u.input).slice(0, 300)}`),
    ]
  })
  const all = lines.join('\n')
  return all.length > READ_CHARS ? all.slice(-READ_CHARS) : all
}

export function readerPrompt(turn: string, open: readonly Decision[]): string {
  const needs = open.length === 0 ? 'none' : open.map(d => `${d.id}: ${d.text}`).join('\n')
  return [
    'Read one turn of a coding agent and list only the decisions it made on its own and what it waits on the user for.',
    'kinds: needs (only the user can decide; the agent asked or is waiting), off-plan (left the plan or the request),',
    'review (accepted, rejected or deferred a review finding), choice (picked an option, assumed something, took an unstated default).',
    'Skip routine steps and anything the user asked for in so many words. One short line each, why in one line.',
    'resolved: ids of the open needs below that this turn settled.',
    'Reply with JSON only: {"decisions":[{"kind","text","why"}],"resolved":[ids]}.',
    '',
    `Open needs:\n${needs}`,
    '',
    `Turn:\n${turn}`,
  ].join('\n')
}

// The reply as entries and resolved ids; a reply that is not whole JSON gives nothing.
export function parseReader(text: string): { incoming: Incoming[]; resolved: number[] } {
  try {
    const json = JSON.parse(text.replace(/^```(json)?\s*|\s*```$/g, '')) as Record<string, unknown>
    const list = Array.isArray(json.decisions) ? json.decisions : []
    return { incoming: list.map(incomingOf).filter((d): d is Incoming => d !== null), resolved: idsOf(json.resolved) }
  } catch {
    return { incoming: [], resolved: [] }
  }
}
