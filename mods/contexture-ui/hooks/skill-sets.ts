// /skill-cost and /skill-set: what the skill listing costs per request, and a
// session that lists one set of contexture's skills (the others stay callable by name).

import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { SkillSetState } from '../types'
import { costText, dropFor, filterListing, oursOf, SKILL_SETS, type SkillCost } from './skills'

const skillSet = atom({ plugin: 'contexture-ui', key: 'skillSet' } as const, { name: null, drop: [] } as SkillSetState, {
  shape: 'skill-set-1',
})

async function listing($: EngineInterface) {
  const usage = await $.session.usage({ breakdown: 'summary' })
  return usage.context.breakdown?.skills
}

// Called from register.tsx's session.start (one session.start hook per module).
export async function registerSkillCommands($: EngineInterface): Promise<void> {
  await $.command.register({ name: 'skill-cost', description: 'Show what the skill listing costs on every request, per skill' })
  await $.command.register({ name: 'skill-set', description: `List only one set of contexture's skills this session: ${Object.keys(SKILL_SETS).join(', ')}, or off` })
}

export function registerSkillSets(on: Parameters<Register>[0]): void {
  on('command.run', { command: 'skill-cost' }, async $ => {
    const skills = await listing($)
    if (!skills) return { text: 'This session lists no skills.' }
    const rows: SkillCost[] = skills.skillFrontmatter.map(s => ({ name: s.name, tokens: s.tokens, ...(s.pluginName ? { pluginName: s.pluginName } : {}) }))
    const text = costText(rows, skills.tokens, skills.includedSkills, skills.totalSkills)
    // The breakdown counts the listing before the set filters it.
    const set = await read($, skillSet)
    return { text: set.name ? `${text}\nSkill set ${set.name} is on: these numbers are before it leaves out ${set.drop.length} contexture skills.` : text }
  })

  on('command.run', { command: 'skill-set' }, async ($, e) => {
    const name = e.args.trim()
    if (!name) {
      const current = (await read($, skillSet)).name
      return { text: `Skill set: ${current ?? 'off'}. Sets: ${Object.entries(SKILL_SETS).map(([k, v]) => `${k} (${v.join(', ')})`).join('; ')}.` }
    }
    if (name === 'off') {
      await update($, skillSet, () => ({ name: null, drop: [] }))
      return { text: 'Skill set off: every skill is listed again after /clear (or the next compaction).' }
    }
    if (!(name in SKILL_SETS)) return { text: `No set "${name}". Sets: ${Object.keys(SKILL_SETS).join(', ')}.` }
    const skills = await listing($)
    const drop = dropFor(name, oursOf(skills?.skillFrontmatter ?? []))
    await update($, skillSet, () => ({ name, drop }))
    // The full listing is sent only at conversation start, after /clear or compaction.
    return { text: `Skill set ${name}: ${drop.length} contexture skills leave the listing after /clear (or the next compaction). They still run by name.` }
  })

  on('prompt.attachment', { type: 'skill_listing' }, async ($, e, next) => {
    const { drop } = await read($, skillSet)
    return next(drop.length ? { ...e, text: filterListing(e.text, drop) } : e)
  })
}
