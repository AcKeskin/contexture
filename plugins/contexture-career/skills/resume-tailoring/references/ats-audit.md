# ATS Audit — scored resume-vs-job check

The standalone ATS audit: take a resume file (and, when available, a target job description) and produce a **scored gap report** — not prose advice. Three passes, each independently useful; run all three when a JD is present, run parse + format alone when it isn't.

Trigger: "ATS check", "will this pass ATS", "score my resume against this job", "why am I getting auto-rejected", or an explicit `--ats` on a tailoring request. Distinct from **ATS Mode** in `adaptive-modes.md` (that steers *tailoring*; this is a *diagnostic audit* that produces a report).

Before auditing, get the two inputs. The resume file is required. The job description is required for Pass 2 (keyword scoring) — if the user hasn't given one, do Pass 1 + 3 and say Pass 2 is skipped for lack of a JD, don't invent one.

## Pass 1 — Parse simulation (what an ATS actually reads)

An ATS reads the file's **text layer**, not the rendered page. Reconstruct that view and flag what gets lost.

**If the source is available, audit the source too — not just the export.** A LaTeX `.tex` (or the `.docx` before PDF export) reveals the constructs behind the rendered page that a PDF read cannot show: whether `glyphtounicode`/`\pdfgentounicode=1` is on (the switch that makes a LaTeX PDF machine-readable at all), the exact bullet definition (`\labelitemi`), and whether entries use real columns (`paracol`, `tabularx`) vs. single-column spacing. Read the source when you have it, and confirm against the exported text layer — the source tells you *why* the parse is clean or broken; the export tells you *whether* it is.

1. **Extract the text layer.** Build the PDF first if only the source changed (the profile says how). Then read the real text stream: `pdftotext -layout resume.pdf -` and `pdftotext -raw resume.pdf -` (raw shows reading order), or `pandoc resume.docx -t plain` for Word. Do not judge from the source alone. If a PDF has **no selectable text** (scanned/image export), that is ATS-fatal — the ATS sees nothing. Report it as the top finding and stop Pass 1 there.
2. **Read the extracted text back in linear order** — top to bottom, single stream. This is what the ATS parses. Multi-column layouts often linearize wrong (a two-column resume can interleave a skills sidebar into the middle of a job bullet). Show the user the first place the linear order breaks meaning.
3. **Flag parse hazards** found in the text layer:
   - Text living in images/graphics/icons (invisible to the parser).
   - Multi-column / table-based layout that linearizes into garbled order.
   - Critical info (name, phone, email) in a header/footer region some ATS skip.
   - Non-standard section headings the parser can't map ("My Journey" instead of "Experience").
   - Non-standard bullet glyphs / Unicode symbols that drop or become `?`.
   - Dates in a format that won't parse into an employment timeline.

**Pass 1 output:** the linearized text the ATS sees + a list of parse hazards, each with the concrete symptom ("your two-column layout puts 'React, Go, Postgres' inside the middle of the Acme bullet").

## Pass 2 — Keyword scoring (resume vs a specific JD)

Only with a real job description. Do not score against a guessed or generic JD.

1. **Extract the JD's terms**, split into:
   - **Must-haves** — named required skills/tools/qualifications, years-of-experience thresholds, certifications, degree requirements. These are the hard gates.
   - **Nice-to-haves** — preferred/bonus terms.
   - Normalize obvious variants (`JS` / `JavaScript`, `k8s` / `Kubernetes`, `CI/CD`) — count a hit for any surface form.
2. **Match against the resume's text layer** (from Pass 1 — match what the ATS actually sees, not the rendered page).
3. **Score:**
   - **Must-have coverage** = matched must-haves / total must-haves, as a percentage. This is the headline number.
   - **Nice-to-have coverage** = same for the preferred set.
   - List every **missing must-have** explicitly — this is the actionable core.
   - Flag **context-free keyword stuffing** if a term appears only in a skills-list dump with no supporting bullet (ATS may match it, but a human screen won't back it up — call it out honestly, don't reward it).

**Pass 2 output:** must-have coverage %, nice-to-have coverage %, the explicit missing-must-have list, and any stuffed-but-unsupported terms.

## Pass 3 — Format compliance (parseability rules)

The deterministic format checklist. Applies with or without a JD.

- **Selectable text only** — no content in images/graphics; a clean text layer throughout.
- **Single-column reading order** — multi-column and layout tables can linearize badly. A small side column for dates and places (LaTeX `paracol`, `tabularx`) is usually fine: pass it when the `-raw` text keeps each date next to its role, flag it when dates or skills land inside another entry's bullets.
- **Standard section headings** — "Experience", "Education", "Skills", "Projects" — not creative alternatives.
- **Critical info in the body** — name and contact in the document body, not in a header/footer.
- **Extractable fonts** — embedded fonts whose text extracts cleanly (check with `pdffonts`; any standard LaTeX or Office font passes). Flag only when extracted text has wrong or missing characters, ligatures like `ﬁ` split words, or `pdffonts` shows a Type 3 font.
- **Standard bullets** — plain bullet characters, not Unicode symbols/emoji.
- **Parseable dates** — a consistent, standard date format for every role.
- **File format** — `.docx` is most ATS-compatible; a **text-based** `.pdf` is acceptable; a scanned/image PDF fails.

**Pass 3 output:** a pass/flag line per rule, flags first.

## The report (output contract)

Emit one structured report, findings-first, not a wall of prose:

```
ATS AUDIT — <resume filename> vs <job title / "no JD provided">

SCORE
  Must-have keyword coverage:  N%   (X of Y)      ← headline (omit if no JD)
  Nice-to-have coverage:       N%   (X of Y)
  Format compliance:           N of 8 rules pass

TOP FIXES (ranked by impact)
  1. <the single most rejection-causing issue> — <concrete fix>
  2. ...
  3. ...

MISSING MUST-HAVES (add only if you genuinely have them)
  - <term> — <where it would honestly go, or "no evidence — don't fake it">

PARSE HAZARDS
  - <hazard> — <symptom in the linearized text>

FORMAT
  ✓ / ⚠ per rule, flags first
```

Rules for the report:
- **Rank fixes by rejection impact**, not by how easy they are. A missing must-have and an image-only text layer outrank a bullet-glyph nit.
- **Never tell the user to add a keyword they don't have.** A missing must-have they can't back up is a genuine mismatch — say so; don't coach fabrication.
- **Score honestly.** If must-have coverage is 40%, report 40% — a flattering number defeats the point of the audit.
- After the report, offer to fix: "Want me to tailor the resume to close these gaps?" — which hands back to the tailoring flow (Phases 2–5), where real experience gets repositioned to surface the missing terms it already earns.

**State what the audit can't verify.** A read of the resume is not a run through a specific vendor's parser. Say so rather than imply certainty: exact font embedding, and how a *particular* ATS (Workday, Greenhouse, Taleo, Lever) linearizes a borderline construct like a two-column entry, can't be confirmed from the file alone — a construct that parses clean in the extracted text may still be handled differently by a stricter engine. Report what the text layer shows, flag the risk-carrying constructs, and name the residual uncertainty instead of over-claiming a pass.
