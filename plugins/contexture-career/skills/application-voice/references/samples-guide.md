# Voice Samples

How to keep a voice samples file. The file itself is personal: keep it next to the CV and list it in the career profile, never in a public repo.

## What To Collect

- **Own prose**: anything written before an AI rewrite. An old CV summary and bullets are the most useful, because they are the same content the skills produce.
- **A controlled pair**: the same text before and after an AI rewrite. The diff shows exactly what the rewriter does to this voice.
- **Other registers**: a work email, a thesis or report, a forum post. Label each with its register.
- **The user's own account** of how they write in each register, in their words.

## File Shape

```
## Sample A: <what it is>, <register>
> quoted text

## Register Map
| Register | Source | Sentence length | Directness | Vocabulary | Pronoun |

## Markers To Reproduce
- word choice, intensifiers, connectives, comma habits, pronoun pattern, tense habits

## Voice Versus Error
- patterns that are mistakes, not voice (agreement, articles, typos); never reproduce these

## Known Overrides
- banlist words the user writes themselves

## What The Rewriter Did
| Own version | Rewrite | Defect |

## Gaps
- registers with no sample; say how sure the calibration is
```

## Rules

- Quote samples exactly, errors included, and mark the errors in Voice Versus Error.
- Note each sample's date. Old writing shows durable word-level markers, not current rhythm.
- When a register has no sample, say so in Gaps instead of guessing.
