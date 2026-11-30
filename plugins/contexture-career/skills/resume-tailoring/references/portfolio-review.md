# Portfolio & Website Review Guide

## When to Use

Apply when reviewing a developer portfolio website, personal site, or GitHub profile page. This extends the core resume tailoring flow into web presence optimization.

## Evaluation Criteria

### Above-the-Fold Clarity
- Can someone understand what you do in 5 seconds?
- Is the role/specialty immediately visible?
- Is there a clear call-to-action (contact, hire, view work)?

### Differentiation
- What makes this person non-generic?
- Is there a unique angle, niche, or signature strength?
- Does it avoid "full-stack developer who loves learning" syndrome?

### Case Study Depth
Each project should demonstrate:
- **Problem** — What needed solving?
- **Constraints** — What made it hard?
- **Tradeoffs** — What decisions were made and why?
- **Architecture** — How was it structured?
- **Outcome** — What was the result?

### Technical Credibility
- Is depth demonstrated or merely implied?
- Are there code samples, architecture diagrams, or technical writeups?
- Do project descriptions show engineering judgment, not just tool usage?

### Hiring Friction
- Would this convince someone to schedule a call?
- Is contact information easily accessible?
- Are there unnecessary barriers (broken links, slow load, confusing nav)?

## Rewrite Deliverables

When proposing portfolio changes, offer:

1. **Homepage rewrite** — Headline, subheadline, positioning statement
2. **Case study template** — Structured format for project writeups
3. **About page positioning** — Professional narrative that reinforces target role
4. **Project reframing** — Elevate hobby projects into professional demonstrations

## Common Portfolio Anti-Patterns

- Listing 20+ projects with no depth on any
- "Technologies used" without explaining what was built or why
- Generic hero text ("Passionate developer")
- No visual hierarchy — everything looks equally important
- Missing or buried contact information
- Projects listed chronologically instead of by impact

## How To Work On A Site

1. Get the live URL and the source folder. Read `CLAUDE.md` there if present.
2. Fetch the live page (`curl -sL URL`) and its CSS. Judge what visitors see, not only the source.
3. Diff live text against the source. Flag stale deploys before editing.
4. Present a plan, content fixes first, then visual fixes, and wait for a yes.
5. Edit the source. Keep the user's voice; run new prose through [application-voice](../../application-voice/SKILL.md).
6. Check after: no content lost, tags balanced, layout intact at phone and desktop width.

## Content

- Experience: action verb, what was built, with what, and the result.
- Project: problem, approach, key tech, outcome or what makes it unusual.
- Skill tags: only what the projects show. Group them (Languages, Engines, Web, Tools). No soft skills, no skill bars.
- Job titles, dates and company names must match the CV. Flag any mismatch before changing either.

## Visual

- Clear hierarchy: one heading font, one body font, a consistent spacing scale.
- At most 3 to 4 colors as CSS custom properties, WCAG AA contrast.
- Visible hover and focus states, working links, a favicon, no placeholder text.
- Be specific: name the font, size, color value or spacing to change, not "improve typography".
