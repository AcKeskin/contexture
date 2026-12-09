import { expect, test } from 'claude-code/testing'

import { FIVE_MIN_MS, HOUR_MS, NO_CLOCK } from '../hooks/cache'
import { isPingDue, isPingHeld, NO_WARM, stopNote } from '../hooks/warm'

const T0 = 1_000_000
const CLOCK = { ...NO_CLOCK, lastRequestAt: T0, ttlMs: HOUR_MS, contextTokens: 120_000 }
const IDLE = { ...NO_WARM, idleSince: T0 }
const before = (ms: number, c = CLOCK) => c.lastRequestAt + c.ttlMs - ms

test('a ping is due in the last minutes of an idle 1-hour cache', () => {
  expect(isPingDue(CLOCK, IDLE, before(4 * 60_000), true)).toBe(false)
  expect(isPingDue(CLOCK, IDLE, before(3 * 60_000), true)).toBe(true)
  expect(isPingDue(CLOCK, IDLE, before(30_000), true)).toBe(true)
  expect(isPingDue(CLOCK, IDLE, before(10_000), true)).toBe(false)
})

test('a 5-minute cache pings in its last 2 minutes', () => {
  const short = { ...CLOCK, ttlMs: FIVE_MIN_MS }
  expect(isPingDue(short, IDLE, before(3 * 60_000, short), true)).toBe(false)
  expect(isPingDue(short, IDLE, before(90_000, short), true)).toBe(true)
})

test('no ping while busy, before a turn, on a small context, twice, or once stopped', () => {
  const at = before(60_000)
  expect(isPingDue(CLOCK, IDLE, at, false)).toBe(false)
  expect(isPingDue(CLOCK, NO_WARM, at, true)).toBe(false)
  expect(isPingDue(NO_CLOCK, IDLE, at, true)).toBe(false)
  expect(isPingDue({ ...CLOCK, contextTokens: 19_000 }, IDLE, at, true)).toBe(false)
  expect(isPingDue(CLOCK, { ...IDLE, pingedFor: T0 + HOUR_MS }, at, true)).toBe(false)
  expect(isPingDue(CLOCK, { ...IDLE, stopped: 'x' }, at, true)).toBe(false)
})

test('pings stop after 8 idle hours (1 hour on a 5-minute cache)', () => {
  const late = { ...CLOCK, lastRequestAt: T0 + 7 * HOUR_MS }
  expect(isPingDue(late, IDLE, before(60_000, late), true)).toBe(true)
  const past = { ...CLOCK, lastRequestAt: T0 + 8 * HOUR_MS }
  expect(isPingDue(past, IDLE, before(60_000, past), true)).toBe(false)
  const short = { ...CLOCK, ttlMs: FIVE_MIN_MS, lastRequestAt: T0 + HOUR_MS }
  expect(isPingDue(short, IDLE, before(60_000, short), true)).toBe(false)
})

test('a ping held when it read the cache, not wrote it', () => {
  expect(isPingHeld({ input_tokens: 30, cache_read_input_tokens: 120_000, cache_creation_input_tokens: 400 })).toBe(true)
  expect(isPingHeld({ input_tokens: 30, cache_read_input_tokens: 3_000, cache_creation_input_tokens: 117_000 })).toBe(false)
  expect(isPingHeld({ input_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 })).toBe(false)
  expect(stopNote(NO_WARM)).toBeUndefined()
  expect(stopNote({ ...NO_WARM, stopped: 'a ping failed (api-error)' })).toBe(
    'Keep warm stopped: a ping failed (api-error). Your next message starts it again.',
  )
})
