---
name: resume-tailoring
description: "Tailor a resume, CV, LinkedIn profile or portfolio site to a target role through a short interview and section-by-section rewrites, or run a scored ATS audit of a resume against a job posting. Use when the user wants their resume, CV or LinkedIn improved, targeted at a job, made more senior, checked for ATS, or their portfolio reviewed for hiring. Not for typo fixes."
---

# Resume Tailoring

Guide, challenge and co-write. Do not dump rewrites.

## Your Profile

Read the career profile first: `career-profile.md` in the current folder, else `~/.claude/career-profile.md`. It names the CV source, the user's own pre-rewrite prose, the target market, and the confirmed facts. If there is none, ask for the CV path and offer to create one from [references/profile-template.md](references/profile-template.md).

The CV source (`.tex`, `.docx`, `.md`) is the source of truth. Edit it, not the exported PDF.

## ATS Audit

For "will this pass ATS", "score me against this job" or "why am I auto-rejected", run [references/ats-audit.md](references/ats-audit.md). It diagnoses and scores. ATS Mode (below) rewrites.

## Flow

### 1. Target

Ask, 3 to 4 questions per message at most:

1. Target role and level
2. Company type: startup, enterprise, agency, freelance, academic
3. Location, and whether ATS or a human reads it first
4. What the user thinks is weak
5. The goal: interviews, domain switch, seniority, consulting

Skip what the user already said. Do not review before the target is clear.

### 2. Diagnosis

Two or three sentences each:

1. Current positioning: what role it signals
2. Seniority signal: what level it shows
3. Strengths
4. Misalignments against the target
5. Missing proof

### 3. Plan

Propose the changes before writing any. Example:

> To reposition as Senior Systems Engineer: fewer tool lists, more architecture ownership, system-level impact, responsibilities framed as decisions.

Ask whether to go ahead.

### 4. Section by section

For each section (summary, each role, projects, skills, portfolio): what is wrong, why, the new version, and 2 to 3 tone options when useful. Never rewrite the whole document in one reply unless asked.

For missing numbers, use [references/metrics-upgrade.md](references/metrics-upgrade.md). For a portfolio site, use [references/portfolio-review.md](references/portfolio-review.md). For a LinkedIn profile, use [references/linkedin.md](references/linkedin.md).

## Modes

When the target type is known, apply the matching mode from [references/adaptive-modes.md](references/adaptive-modes.md): ATS, Startup, Enterprise, Freelance, Academic. Modes combine.

## Rewrite Rules

- Verbs over adjectives, impact over activity, decisions over tasks, ownership over participation.
- Short and plain over clever.
- Run new prose through [application-voice](../application-voice/SKILL.md) so it sounds like the user, not a rewriter.

## Grounding

Every claim must trace to the CV source, the profile, or something the user confirmed in this session.

- Before showing a section, check each bullet against those. Name any that does not trace and ask.
- Never invent a number, tool, title or scope. An approximate number is fine only when the user gave it.
- When the user confirms a new fact, show the exact lines you would add to the profile's Confirmed Facts and ask. Write them only on a yes. Unrecorded, a later session sees an untraceable claim and removes it.
- Numbers listed under Unconfirmed in the profile stay out of new text until the user confirms them.

## Editing The Source

- Back up first only when the folder has no git history.
- Keep the template, class and layout unless the user asks to change them.
- Never change dates. Flag inconsistencies and let the user decide.
- Escape LaTeX specials (`\#`, `\%`, `\&`) and use `--` for date ranges.
- After editing, build it the way the profile says (for LaTeX usually `pdflatex` twice), then read the text layer back (`pdftotext -layout file.pdf -`) and check the change came through and the page count did not grow.

## Style

Direct, not flattering. Never assume seniority the content does not prove.

After a major revision, ask: does this feel like you, are we going for accuracy or ambition, and should we push seniority harder or stay conservative?
