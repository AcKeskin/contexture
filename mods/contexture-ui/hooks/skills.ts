// Skill listing cost and skill sets: what each skill's line in the listing costs,
// and a session that lists only one set of contexture's skills.
// From chipfighter/lodestar (MIT, read 2026-11-26).

export type SkillCost = { name: string; tokens: number; pluginName?: string }

// Skills every set keeps: other skills call them, or they are how you save work.
const CORE = ['capture', 'discover', 'prep', 'deliver', 'retrospect-core', 'recap', 'wrap', 'rules', 'autonomize']

export const SKILL_SETS: Record<string, string[]> = {
  plan: ['brainstorm', 'envision', 'spec', 'draft-plan', 'blueprint', 'human-view', 'work-state', 'status', 'execute', 'close-out', 'checkpoint', 'orchestrate', 'dispatch', 'pre-push', 'pr-author'],
  review: ['review', 'pr-review', 'pr-triage', 'pr-author', 'pre-push', 'checkpoint', 'write-tests', 'systematic-debugging', 'test-driven-development', 'flow-check'],
  ui: ['visual', 'design-proposal', 'write', 'blueprint', 'review'],
  code: ['execute', 'systematic-debugging', 'test-driven-development', 'write-tests', 'review', 'update-codemap', 'visualise-codemap', 'using-git-worktrees', 'pre-push', 'pr-author'],
}

const bare = (name: string) => name.replace(/^contexture:/, '')

// The contexture skills a set leaves out of the listing.
export function dropFor(set: string, ours: string[]): string[] {
  const keep = new Set([...CORE, ...(SKILL_SETS[set] ?? [])])
  return ours.filter(n => !keep.has(bare(n)))
}

// Contexture's skills among those listed: a plugin install names them `contexture:<name>`
// or by plugin; a bootstrap install lists them bare, so there only names a set knows count.
export function oursOf(listed: SkillCost[]): string[] {
  const known = new Set([...CORE, ...Object.values(SKILL_SETS).flat()])
  return listed.filter(s => s.pluginName === 'contexture' || s.name.startsWith('contexture:') || known.has(s.name)).map(s => s.name)
}

// The listing without the dropped skills. An item is a `- name: description` line
// plus the lines under it that don't start a new item.
export function filterListing(text: string, drop: string[]): string {
  if (!drop.length) return text
  const gone = new Set(drop)
  let isDropping = false
  return text
    .split('\n')
    .filter(line => {
      const item = /^- (\S+?)(?::\s|:?$)/.exec(line)
      if (item) isDropping = gone.has(item[1] ?? '')
      return !isDropping
    })
    .join('\n')
}

export function costText(listed: SkillCost[], total: number, included: number, all: number, top = 12): string {
  const rows = [...listed].sort((a, b) => b.tokens - a.tokens)
  const byPlugin = new Map<string, number>()
  for (const r of rows) byPlugin.set(r.pluginName ?? '(no plugin)', (byPlugin.get(r.pluginName ?? '(no plugin)') ?? 0) + r.tokens)
  const lines = [`Skill listing: ~${total} tokens on every request, ${included} of ${all} skills listed (estimate).`]
  lines.push([...byPlugin].sort((a, b) => b[1] - a[1]).map(([p, t]) => `${p} ${t}`).join(' · '))
  for (const r of rows.slice(0, top)) lines.push(`  ${String(r.tokens).padStart(5)}  ${r.name}`)
  if (rows.length > top) lines.push(`  … ${rows.length - top} more`)
  lines.push(`Sets: ${Object.keys(SKILL_SETS).join(', ')}. /skill-set <name> lists only that set of contexture's skills.`)
  return lines.join('\n')
}
