import { expect, test } from 'claude-code/testing'

import { costText, dropFor, filterListing, oursOf } from '../hooks/skills'

const LISTING = [
  'The following skills are available for use with the Skill tool:',
  '',
  '- contexture:review: Review code from one or more angles.',
  '- contexture:visual: Visual organ for UI projects.',
  '- contexture:orchestrate',
  '- contexture:spec: Interview the user,',
  '  then write a versioned spec.',
  '- dataviz: Use this skill whenever you are about to create a chart.',
  '- contexture:capture: Save a memory.',
].join('\n')

test('a set keeps its skills, the core and every other plugin', () => {
  const ours = oursOf([
    { name: 'contexture:review', tokens: 40, pluginName: 'contexture' },
    { name: 'contexture:visual', tokens: 30 },
    { name: 'contexture:orchestrate', tokens: 5, pluginName: 'contexture' },
    { name: 'contexture:spec', tokens: 50, pluginName: 'contexture' },
    { name: 'contexture:capture', tokens: 20, pluginName: 'contexture' },
    { name: 'dataviz', tokens: 90, pluginName: 'anthropic' },
  ])
  expect(ours).not.toContain('dataviz')
  const drop = dropFor('review', ours)
  expect(drop.sort()).toEqual(['contexture:orchestrate', 'contexture:spec', 'contexture:visual'])
  expect(filterListing(LISTING, drop)).toBe([
    'The following skills are available for use with the Skill tool:',
    '',
    '- contexture:review: Review code from one or more angles.',
    '- dataviz: Use this skill whenever you are about to create a chart.',
    '- contexture:capture: Save a memory.',
  ].join('\n'))
})

test('the plan set keeps the safety skills pre-push and pr-author', () => {
  expect(dropFor('plan', ['contexture:pre-push', 'contexture:pr-author', 'contexture:visual'])).toEqual(['contexture:visual'])
})

test('a bootstrap install lists skills bare; only names a set knows count as ours', () => {
  expect(oursOf([{ name: 'review', tokens: 1 }, { name: 'my-own-skill', tokens: 1 }])).toEqual(['review'])
  expect(filterListing(LISTING, [])).toBe(LISTING)
})

test('cost text ranks skills and sums per plugin', () => {
  const text = costText([{ name: 'a', tokens: 10, pluginName: 'contexture' }, { name: 'b', tokens: 30, pluginName: 'other' }], 40, 2, 3)
  expect(text).toContain('~40 tokens on every request, 2 of 3 skills listed (estimate)')
  expect(text).toContain('other 30 · contexture 10')
  expect(text.indexOf('  b')).toBeLessThan(text.indexOf('  a'))
})
