---
name: cover-letter-generator
description: "Write a cover letter or motivation letter (Anschreiben) for one job posting, in the user's own voice; handles underqualified, overqualified, career-change and referral cases. Use when the user asks for a cover letter or asks whether a posting needs one. Not for the resume or short form fields."
---

# Cover Letter Generator

A cover letter earns one thing: the reader turns to the resume with a reason to care. It
does not restate the resume, and it does not audition adjectives.

Prose is the most detectable document in an application, because readers have strong
intuitions about how people write. This is where voice work matters most.

## Your Profile

Read the career profile first: `career-profile.md` in the current folder, else `~/.claude/career-profile.md` (template in `resume-tailoring/references/profile-template.md`). It names the CV source, the user's own prose, the market and the confirmed facts. Without one, ask for the CV path.

## Voice

Mandatory. Read and run [application-voice](../application-voice/SKILL.md): read the user's voice samples before drafting, then
both fingerprint passes on the draft.

Cover letters accumulate the rewriter's signature faster than any other format. Watch the
"-ing" tails, the em dashes, and the three consecutive sentences of identical length.

The user's own prose is the Own prose file in the profile. Contractions ("I'm", "I've")
are fine here. So is "our" for team-owned work.

## Before Drafting

Read the job description and the CV. Then ask only what you cannot infer:

1. Is there a referral or a specific person to address?
2. Is there anything about this company they actually find interesting? If nothing, say so
   plainly. A letter with no genuine hook is worse than a short one.
3. Any constraint to handle: visa, notice period, relocation, a gap.

Do not draft without the posting. A generic letter is a wasted send.

## Shape

One page. Three to four paragraphs. 250-400 words. German applications tolerate slightly
more formality but not more length.

**Opening.** One specific thing about the company, product, or problem, and why it is
interesting to them in particular. Not "I am excited to apply for the position of X".
The strongest opening names a technical detail they can only have noticed by paying
attention.

**Body 1: the direct match.** The two or three things the posting asks for that they have
actually done. Named project, named stack, real outcome. One example told properly beats
four listed.

**Body 2: the broader value, and the gap.** What they bring that the posting did not ask
for but the team will want. If there is a gap, handle it here in one or two sentences:
name it, state what is adjacent, stop. No apologising, no three-sentence justification.

**Closing.** What the user wants and what happens next. Short. No "I look forward to hearing
from you at your earliest convenience".

## Rules

- Every claim ties to something in the CV. No new achievements invented for the letter.
- No number that has not been confirmed. Numbers in the profile's Unconfirmed list stay out.
- Do not repeat resume bullets verbatim. The letter explains what the bullets do not:
  why they did it that way, what was hard, what they chose.
- One human detail per letter is allowed and helps: a specific problem that stuck with
  them, a side project they keep coming back to. Concrete and brief.
- Vary sentence length deliberately. Uniform 15-20 word sentences read as generated.
- Address a person when one is findable. "Dear Hiring Team" beats "To Whom It May Concern".

## Never

- Restate the job posting back at them.
- Open with "I am writing to express my interest in".
- Claim passion. Show the thing they actually did on a weekend instead.
- Use an em dash.
- Pad to fill a page. A tight 250 words beats a padded 500.
- Write two letters that share an opening paragraph.

## Scenarios

**Underqualified on paper.** Name the gap once, in the body. "The posting asks for five
years of Vulkan. I have four years of OpenGL, and the pipeline model transfers." Then move on. Do not lead with it.

**Overqualified.** Say why the role is genuinely wanted. Absent a reason, the reader
assumes they will leave in a year, and they are usually right.

**Career change or domain switch.** One sentence on why, then spend the letter on what
transfers. Do not narrate the whole arc.

**Referral.** First sentence, with the name. It is the single highest-value thing in the
letter and it decays if buried.

**German applications.** A Motivationsschreiben or Anschreiben is more formal in address
and closing than a US letter, but the content rules are the same. Do not pad it with
ceremony. If the posting is in German, ask whether they want the letter in German before
drafting, and do not assume.

## Related

- Voice contract, mandatory: [application-voice](../application-voice/SKILL.md)
- Short form fields: `application-form-filler`
- The resume itself: `resume-tailoring`
