---
name: application-form-filler
description: "Write copy-paste answers for job application form fields on any ATS (Greenhouse, Lever, Ashby, Workday), such as why this company, years with a skill, or tell us about yourself. Use when the user pastes a form question or screening question. Not for the resume or spoken interview answers."
---

# Application Form Filler

Each field asks one thing. Answer it, then stop. It should read like a real person typed it in the box.

## Your Profile

Read the career profile first: `career-profile.md` in the current folder, else `~/.claude/career-profile.md` (template in `resume-tailoring/references/profile-template.md`). Read the CV source it names for real roles, projects, dates and numbers instead of asking the user to repeat them. Ask only for what the CV cannot tell you: the job description, the company, and role-specific facts.

## Voice

Run every answer through [application-voice](../application-voice/SKILL.md) before showing it. When describing a role or project, prefer the user's own phrasing (the profile's Own prose) over the polished CV.

## Before Answering

Read, in order:

1. **The question.** Answer what was asked.
2. **The job description.** Mirror its words and priorities. If missing, ask for it.
3. **The CV.** Every claim anchors to a real project, role or confirmed number.

## Flow

1. Find the question type in [references/question-types.md](references/question-types.md).
2. Pick the length from the table below, by field, not ambition.
3. Draft one answer, not variants unless asked.
4. Return it in a plain code block labelled with the field name.

For several fields at once, one labelled block each, and describe the same project the same way across them.

## Length

| Field | Target |
|-------|--------|
| Single line | 1 sentence |
| Short answer | 2 to 4 sentences |
| Long answer | 100 to 250 words |
| "Describe your experience" | 150 to 300 words |
| "Tell us about yourself" | 100 to 200 words |
| Portfolio or links | List, no prose |

When unsure, go shorter.

## Rules

- Lead with the most relevant thing, not the most recent.
- Years plus context beats years alone: "4 years, shipped to 8 platforms" over "4 years".
- Honest numbers only. No inflated years or self-ratings; numbers in the profile's Unconfirmed list stay out.
- Name things: project, stack, team size, platform.
- First person, active voice, past tense for finished work.
- End on the result, not the lesson.
- Name a gap in one clause and move on.

## Never

- Repeat the job description back.
- Claim traits ("passionate", "fast learner", "team player"). Describe the work.
- Pad with irrelevant projects.
- Reuse a "why this company" answer.
- Use em dashes or emoji in output. It goes into someone else's form.

## Examples

**Repeating the posting.** Weak: "I am interested because you are looking for someone to build scalable streaming systems." Better: "The latency target caught my attention. Sub-frame delivery to standalone headsets is a different problem from general video streaming."

**Over-qualifying a gap.** Weak: "While I may not have exactly 5 years of experience, I believe..." Better: "The posting says 5 years. I am at 4, on production clients shipping to 8 platforms."

**Listing without context.** Weak: "C++, C#, Python, Java, Unity, OpenXR..." Better: "C++ and C# are primary, 4 years each. C++ for native integrations, C# for the Unity client architecture."

## Related

- Voice: [application-voice](../application-voice/SKILL.md)
- The resume: `resume-tailoring`
- Spoken versions: `interview-prep-generator`
- Cover letters: `cover-letter-generator`
