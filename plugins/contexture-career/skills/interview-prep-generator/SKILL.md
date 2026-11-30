---
name: interview-prep-generator
description: "Prepare for a job interview from the CV and the posting: a STAR story bank, likely questions, a tell-me-about-yourself script, questions to ask, and handling for hard ones. Use when the user has an interview coming, wants practice questions or STAR stories, or asks how to answer a hard question. Not for written form answers."
---

# Interview Prep Generator

Preparation is a story bank plus a map of what they are likely to ask. Not a script to
recite. The goal is that no question lands on an empty shelf.

## Your Profile

Read the career profile first: `career-profile.md` in the current folder, else `~/.claude/career-profile.md` (template in `resume-tailoring/references/profile-template.md`). It names the CV source, the user's own prose, the market and the confirmed facts. Without one, ask for the CV path.

## Voice

Read and run [application-voice](../application-voice/SKILL.md), using the register map in the user's voice samples if there is one.

**Spoken answers are longer and looser than written ones.** Do not compress a spoken
answer to written length, and do not polish it into written cadence. People do not talk in
parallel clauses.

Unless the voice samples include speech (a transcript, a recorded answer), say that the
spoken register is not calibrated rather than implying the output is voice-matched.

Practically: keep the user's plain verbs, the we/I split and their usual connectives, and
allow more hedging than written prose, because hedging is normal in speech.

## Inputs

- The CV source and the user's own prose, from the profile.
- The job posting. Without it, predicted questions are generic and close to worthless.
- The round: recruiter screen, hiring manager, technical, system design, panel, final.
  These ask different things. Ask which one if not stated.

## Flow

**1. Role analysis.** From the posting, extract what they will actually probe: the two or
three competencies the role is built around, the seniority signal, and anything in the CV
that invites a question (a gap, a short stint, a domain switch).

**2. Story bank.** Build six to eight stories from real work. See
[references/star-bank.md](references/star-bank.md). Each story should cover more than one
competency, because interviewers ask the same underlying thing in different words.

**3. Predicted questions.** Split into high probability, where they should be fluent, and
medium, where a bullet outline is enough. Tie each to a story in the bank.

**4. Tell me about yourself.** A 60 to 90 second script. Current role, the thread through
prior work, why this role. Same shape as the written version but looser.

**5. Questions to ask them.** Real ones, tied to what the user actually wants to know.

## Story Bank Rules

- Real projects only: the CV and the profile's Story Material.
- "I" for what they owned, "we" for what the team did. The contrast is what makes the "I"
  credible. Interviewers probe exactly here.
- Every story needs a real outcome. Where there is no number, a qualitative outcome is
  fine: "maintenance got much simpler and we stopped shipping per-platform fixes".
- Never generate a metric the user has not confirmed (see the profile's Unconfirmed list). In a written application an invented
  number is a risk; in an interview it is a trap, because they will ask how it was measured.
- Include one genuine failure story. It gets asked, and a sanitized one is transparent.

## Hard Questions

**"What is your greatest weakness?"** A real one, with what they do about it. Not a
strength in costume. The answer is credible when the mitigation is specific.

**"Why are you leaving?"** Forward-looking, never negative about the current employer. What
they want to do next that they cannot do there. Keep it short; a long answer sounds like a grievance.

**"Tell me about a time you failed."** Real failure, their own decision, what changed
afterwards. Ends on the change, not on the excuse.

**"Where do you see yourself in five years?"** Direction, not a title ladder.

**Salary questions in a first round.** Deflect once, politely, then give a range if
pressed. Do not improvise the number. See `salary-negotiation-prep`, which covers the
German market specifics, before the conversation happens.

**Gaps or short stints.** One sentence, factual, no defensiveness. Then back to the work.

## Questions To Ask Them

Good ones are specific and show they read something. What does the first ninety days
look like. How does the team decide what to build. What is the thing about the codebase
that everyone complains about. Who owns the release process.

Avoid: anything answerable from the careers page, and anything about vacation or hours in
an early round.

## Never

- Write a full script for every answer. Bullets and a story bank; scripts make people
  sound recited.
- Invent metrics or projects.
- Produce a "greatest weakness" that is a humblebrag.
- Polish spoken answers into written prose.

## Related

- Voice contract: [application-voice](../application-voice/SKILL.md)
- Written versions of behavioural answers: `application-form-filler`
- Compensation conversations: `salary-negotiation-prep`
