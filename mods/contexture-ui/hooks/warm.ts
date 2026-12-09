// Keep warm (the keepWarm option, off by default): while the session is idle,
// one silent fork shortly before the prompt cache expires reads the cached
// conversation, which renews it at a small share of writing it again.
// Pure: no $. Idea and stop rules from mortitech/agent-plugins cockpit (MIT).

import type { CacheClock, WarmState } from '../types'
import { FIVE_MIN_MS, HOUR_MS } from './cache'

export const KEEP_ALIVE =
  'Keep-alive check from the contexture-ui Keep warm option. Reply with the single word ok. You have no tools; answer straight away without thinking it over.'

// Below this a re-cache costs little: not worth a ping.
export const MIN_CONTEXT = 20_000
// Ping in the last few minutes; never in the last 20 s, where it may land cold.
// Each window is wider than the 60 s tick, so one tick always falls inside it.
const LEAD_MS = { short: 2 * 60_000, long: 3 * 60_000 }
const LATEST_MS = 20_000
// Past this much idle time the pings cost more than the re-cache they save.
const IDLE_CAP_MS = { short: HOUR_MS, long: 8 * HOUR_MS }

export const NO_WARM: WarmState = { pings: 0 }

const isShort = (c: CacheClock) => c.ttlMs <= FIVE_MIN_MS
export const expiryOf = (c: CacheClock) => c.lastRequestAt + c.ttlMs

// Whether a ping is due now. idleSince is the last request the person's turn sent.
export function isPingDue(c: CacheClock, w: WarmState, now: number, isIdle: boolean): boolean {
  if (!isIdle || w.stopped !== undefined || w.idleSince === undefined || c.lastRequestAt === 0) return false
  if (c.contextTokens < MIN_CONTEXT) return false
  const expiry = expiryOf(c)
  const left = expiry - now
  if (left > LEAD_MS[isShort(c) ? 'short' : 'long'] || left < LATEST_MS) return false
  if (w.pingedFor === expiry) return false
  return now - w.idleSince < IDLE_CAP_MS[isShort(c) ? 'short' : 'long']
}

type Usage = { input_tokens: number; cache_read_input_tokens: number; cache_creation_input_tokens: number }

// A ping renewed the cache when most of what it sent was read from it, not written again.
export function isPingHeld(u: Usage): boolean {
  return u.cache_read_input_tokens > 0 && u.cache_read_input_tokens >= u.cache_creation_input_tokens + u.input_tokens
}

// Why keep warm stopped, for one toast. undefined while it runs.
export function stopNote(w: WarmState): string | undefined {
  return w.stopped === undefined ? undefined : `Keep warm stopped: ${w.stopped}. Your next message starts it again.`
}
