# spec: `--no-ask`

Read first when the run has `--no-ask`. It wins over every question, confirm and offer in SKILL.md. Shared rules and the form of the last line: [the --no-ask contract](../../docs/no-ask-contract.md).

## Questions: cards, as few as possible

Read the ask, the code and any sketch first. Then collect every question that only the user can decide and that would change the spec, before you ask any of them. Only the user can decide: what is in or out of scope, names and behaviour that people see or depend on, and choices the ask says are still open. Ask those. Inner details nobody outside the code sees (file layout, parsing, wording of a message) are yours to assume.

- **Something to ask** → `AskUserQuestion` cards of at most 4 questions each, recommended answer first in every question. Put all the questions you have now in the first cards, most important first. A later card is only for questions left over, or ones that an earlier answer raised. Ask as many cards as needed, and no question twice. A full first card is no reason to assume the rest: more than 4 questions means a second card.
- **From the second card on**, every question gets `Enough, assume the rest` as its last option. Picked on any question: take the recommended answer for that question and every one still unasked, mark them *(assumed)*, and ask no more cards.
- **Everything else** is assumed: take the answer you would recommend and mark it *(assumed)* where it stands in the spec. This covers use cases, done-criteria and the prior-art base too.
- **Nothing to ask** → no card. Write `No questions asked: <why>` as the first line under Open questions.
- **No such tool, or the card comes back unanswered** → take the recommended answers and mark them *(assumed)*.

## The other gates

| Gate | Answer |
| --- | --- |
| Use-case walk, done-criteria accept | Accepted as drafted |
| Legacy `SPEC.md` | Leave it; say so under Grounded context |
| Autonomy probe, sketch offer, meta-question, questionnaire offer | Skip |
| Cold read (`--cold`) | Apply the `fix` rows; an `escalate` row becomes an open question |
| `--abandon` | The flag is the confirmation. Last line: `Saved:` with the abandoned file |
| `--questionnaire` | Write it from what the spec says about the recipient. Last line: `Saved:` with the questionnaire |
| Invalid slug, `--new` on a slug that exists | `Stopped:` |
| Close: changelog line, fresh-session advice | Skip |

## Status

The rules for `draft` and `active` stay as they are. A question the user could have answered was assumed, so it does not block the plan. A question only someone else can answer, with no safe assumption, keeps `blocks: plan`, so the spec is a `draft`. Say that in the last line.

## Last line

- `Saved: .claude/specs/<slug>/v<N>.md`
- `Saved: .claude/specs/<slug>/v<N>.md (draft: <what blocks the plan>)`
