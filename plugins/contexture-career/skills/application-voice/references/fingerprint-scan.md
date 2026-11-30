# Fingerprint Scan

Two separate passes, kept apart on purpose. Merging them is the known failure: a rewriter strips generic AI vocabulary, keeps its own signature, and the output reads as humanized while still being obviously machine-written.

Run Pass 1, then Pass 2, then re-read against the user's voice samples.

---

# Pass 1: Generic AI Texture

Every model does this. A banlist fixes it.

## Banned Words

**Dead giveaways.** delve, tapestry, multifaceted, pivotal, realm, synergy, paradigm, holistic, nuanced, foster, embark, cutting-edge, groundbreaking, seamless, myriad, testament, underscore

**Adjectives**

| Banned | Use |
|--------|-----|
| robust | strong, reliable |
| comprehensive | thorough, broad |
| innovative | new, original, or drop it |
| extensive | broad, deep, or a number |
| meticulous | careful, precise |
| diverse | varied, wide-ranging |
| significant | large, or a number |

**Verbs**

| Banned | Use |
|--------|-----|
| leverage | use, apply, draw on |
| utilize | use |
| harness | use, apply |
| spearhead | lead, start |
| foster | support, build, grow |
| facilitate | run, lead, enable |
| showcase | show |
| architect (as verb) | design, build |
| engineer (as verb) | build, write, implement |
| orchestrate | run, coordinate |
| drive | lead, run |

The last four matter most. They are standard resume vocabulary, which is exactly why they erase the author.

**Adverbs.** meticulously, notably, subsequently, remarkably, seamlessly, thereby, substantially, dramatically

**Metaphorical nouns.** tapestry, landscape, journey, realm, cornerstone, ecosystem. Literal uses are fine ("threat landscape" is a real term).

**Engineer-speak in prose.** surface (as verb), thread through, propagate, expose, wire up, plumb, hoist. Use showed, added, sent, passed, connected, moved up.

## Banned Phrases

- "proven track record"
- "passionate about" (name the specific interest)
- "demonstrated ability to" (state what you did)
- "strong foundation in", "well-versed in", "adept at"
- "I am excited to apply" (give the concrete reason)
- "In today's rapidly evolving..."
- "At the forefront of..."
- "It is worth noting that..."
- "This experience taught me..."
- "I am uniquely positioned to..."
- "at the intersection of X and Y" (name the actual intersection)

## Precedence Rule

**The user's samples beat this banlist.** A word the user demonstrably writes is voice, not AI texture, and the ban does not apply to it. Search the samples before stripping a word. The samples file can list known overrides.

## Pass 1 Checklist

1. Any dead-giveaway word?
2. Any banned adjective, verb, adverb or engineer-speak?
3. Any banned phrase?
4. Metaphorical landscape, journey, realm, ecosystem?
5. Passive voice in more than 20 percent of sentences?

---

# Pass 2: Rewriter Signature

The rewriting model's own fingerprint. Pass 1 catches none of it.

**Trailing "-ing" analysis phrase.** The strongest marker. A sentence or bullet that ends with a participle explaining what came before: "...reducing integration effort by 40 percent", "...enabling zero-install streaming". Fix: end on the result itself, or join with "so": "I reworked the client so maintenance became simpler". Ending on a plain number is fine.

**Em dash as default connective.** Humans use them; density is the tell. If the samples have none, the target is zero: replace with a comma, period, colon or parentheses.

**"It's not X, it's Y" reframe** and question-then-answer ("What makes this different? The answer is..."). Cut.

**Rule of three everywhere.** Three adjectives, three clauses, three examples. Vary: pairs, single items, four.

**Bolded lead-ins on every list item.** Fine sometimes, a signature when uniform.

**Concessive-then-pivot openers.** "While X, Y...", "Although X, Y...".

**Restating the question** as the opening sentence of a form answer. Start with the answer.

**Closing summary sentence** that restates the paragraph more abstractly. Delete it.

**Parallel structure** across consecutive sentences. Mix 8-word and 25-word sentences.

## Pass 2 Checklist

1. Any sentence or bullet ending in an "-ing" analysis phrase?
2. Any em dash the samples would not have?
3. Any "not X, it's Y" or rhetorical question-answer?
4. More than two three-item lists?
5. Bolded lead-ins on every item of a list?
6. Three or more consecutive sentences of similar length or shape?
7. A closing sentence that only restates?
8. A paragraph that opens by restating the prompt?

---

# After Both Passes

Re-read the samples and ask: does this sound like the person who wrote them?

- Is the subject present, or deleted into verb-first fragments?
- Is the we/I split right?
- Are the verbs plain?
- Do the connectives, intensifiers and comma habits match the samples?
- Is ongoing work in present tense?
- Is a limitation stated before the claim where there is one?
- Is every number one the user confirmed?

Then the counter-check: is the English clean? Samples can contain non-native or typo patterns that are not voice. Reproducing them is a defect.

If a number is not confirmed, remove it or ask. Do not ship invented precision into a document the user has to defend in an interview.
