# contexture-career

Job-search skills for Claude Code. Separate from the main contexture plugin; install it only where you want it.

```
/plugin install contexture-career@contexture
```

| Skill | Use it for |
|-------|-----------|
| `resume-tailoring` | Tailor a CV, LinkedIn profile or portfolio site to a role, section by section; scored ATS audit against a job posting |
| `cover-letter-generator` | Cover or motivation letter for one posting |
| `application-form-filler` | Copy-paste answers for application form fields |
| `interview-prep-generator` | Story bank with tags, likely questions, coding and system design prep, mock interviews, which companies to apply to first |
| `salary-negotiation-prep` | Range, counter and scripts, calibrated for Germany and the EU |
| `application-voice` | Library only: makes generated text sound like you and strips AI fingerprints |

## Your profile

The skills read one personal file: `career-profile.md` next to your CV, or `~/.claude/career-profile.md`. It names your CV source, your own pre-rewrite writing, voice samples, target market, and which CV numbers are confirmed. Start from [the template](skills/resume-tailoring/references/profile-template.md). It holds personal data, so keep it out of public repos.

Without a profile the skills still work, but they ask for your CV path and say the voice is not calibrated.

## Rules every skill follows

- Every claim traces to your CV, your profile, or something you confirmed in the session.
- No invented numbers. Numbers in the profile's Unconfirmed list stay out of new text until you confirm them.
- Plans before edits; the CV source is edited, not the exported PDF.
