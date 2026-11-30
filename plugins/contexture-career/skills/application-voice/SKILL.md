---
name: application-voice
description: "Shared voice contract for job-search prose: a pass that makes generated text sound like the user from their samples, then a pass that strips AI fingerprints. Library-only, read as a file by the resume, cover letter, form, interview and salary skills; never auto-fires."
user-invocable: false
---

# Application Voice

Job-search prose has to clear two bars:

1. **Positive pass.** Does this sound like the person whose name is on it?
2. **Negative pass.** Does it read as machine-written?

A banned-word list only solves the second. Stripping "leverage" and "robust" does not make text sound like anyone; it makes it sound like nobody. Run both passes, in this order.

## Sources

Read the career profile (`career-profile.md` in the current folder, else `~/.claude/career-profile.md`). Then read what it names:

- **Own prose**: text the user wrote before any AI rewrite (an old CV, a letter). If a later AI-rewritten version of the same text exists, the diff between the two is the best record of what the rewriter does to this voice. Read it.
- **Voice samples**: more of the user's writing, with notes on markers to keep. Format in [references/samples-guide.md](references/samples-guide.md).
- **Base voice file** (optional): a house style the user already keeps, such as a `VOICE.md`. Read it directly, do not copy it here.

If there are no samples, say so. A generic voice is a floor, not a fingerprint. Offer to collect samples instead of claiming a match.

## Register

Sentence length depends on register, not on the person. Written applications are the work-email register: short, direct, plain words. Spoken answers (interviews, negotiation calls) run longer and allow more hedging. Academic samples are good for word choice and connectives, wrong for sentence length.

Short and direct never means cold. Keep the warmth the samples show.

## Application Register

An application is written to a stranger deciding whether to hire you, not to teammates.

- "I" for what the user owned, "we" or "our" for shared work, in the same paragraph. The contrast makes the "I" credible. Flattening everything to "I" is the generic-rewrite tell.
- Lead with the claim, then the evidence.
- Cut decorative hedges. Keep the honest one when the subject is a real gap: "the posting says five years, I am at four".
- Plain verbs: designed, built, implemented, reworked. Not architected, engineered, spearheaded, drove.

## Negative Pass

Run [references/fingerprint-scan.md](references/fingerprint-scan.md) on every generated document before showing it. If you run only three checks:

1. Sentences or bullets ending in an "-ing" analysis phrase.
2. Three consecutive sentences of similar length or shape.
3. Em dashes, when the samples have none.

The samples beat the banlist: a word the user demonstrably writes is voice, not AI texture.

## Never

- Show text that only had the negative pass.
- Reproduce the user's grammar errors as "voice". Clean English in their voice is the target.
- Add a number the user has not confirmed.
- Smooth specific detail into generality because it reads better. The specificity is the voice.
