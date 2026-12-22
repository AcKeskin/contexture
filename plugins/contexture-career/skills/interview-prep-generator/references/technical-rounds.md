# Technical Rounds

Read for a coding, system design, debugging or mixed round. First ask the recruiter what
the round is. Formats differ a lot, more so outside US big tech: many EU companies use a
take-home task, pair programming on real code, or a code review instead of puzzle
questions. Prepare for the format they name, not a generic one.

## Coding Round Method

Use the same steps on every problem, so nerves have nothing to decide:

1. Read the problem back in your own words.
2. Ask about input size, edge cases and what to return on bad input.
3. Write one or two test cases of your own.
4. Say a brute-force solution with its time and space cost.
5. Name the bottleneck, then one or two better approaches with their cost.
6. Pick one, then code it.
7. Walk your test cases through the code by hand.

About half the time goes to steps 1 to 5. Once the approach is clear, writing the code is
short. Talk the whole way; silence gives them nothing to grade.

## Coding Study Plan

For puzzle-style rounds (LeetCode-like):

1. **One core list as a textbook, not a test.** For example Neetcode 150. Try each problem
   for about 20 minutes; when stuck, read the solution and study it until you can write it
   again without looking.
2. **Patterns over answers.** One flashcard per problem: problem and input on the front,
   the approach in a few bullets on the back. The goal is a starting point for a new
   problem, not recall of an old one.
3. **A second list with categories hidden** (Blind 75, Grind 75, Striver's SDE sheet) to check
   you can spot the pattern yourself.
4. **Company-tagged problems** from the last 3 to 6 months, if the company runs these rounds.
5. **Timed mocks.** The most skipped step. Use mock mode below, a site, or a friend.

Scale the plan to the time left before the round. With one week, skip to 4 and 5.

## System Design

They grade how you drive the talk, not whether you reach a known answer: which features
you pick and why, the tradeoffs you name, and how you recover from a curveball.

- **Practice out loud and on paper.** Reading books and watching videos is passive. Draw
  the design, say it, and get interrupted. Mock mode can play the interviewer.
- **Know your depth.** Most mid-level rounds do not need a full reading of Designing
  Data-Intensive Applications. A short primer (for example Hello Interview's "System
  Design in a Hurry") plus practice beats more reading.
- **After each practice problem**, read a reference solution and note why it made its
  choices. Keep a list of the 10 to 15 patterns you meet (cache, queue, sharding, fan-out,
  rate limit, and so on) to adapt in the round.
- **Expect a twist.** Some rounds forbid a pattern you rely on, or add a constraint
  halfway. Practise one design with your usual tool taken away.
- **Verbal-only rounds exist.** Practise one design with no drawing at all.

## Other Round Types

- **Debugging or re-engineering:** a few hundred lines of unfamiliar code with bugs at
  several layers. Practise reading a small open-source project cold: find where data
  enters, trace one path, then fix. Say what you are checking and why.
- **Hiring manager mix:** a design talk that turns into coding the core data structure.
  Practise moving from a box diagram to working code for one part of it.
- **Domain rounds** (graphics, engines, embedded, ML): take questions from the posting's
  stack and the CV's deepest project. They will dig where the CV claims depth.

## Mocks

Offline first (mock mode, or a site's AI mock), then with people. Peer platforms are free
but uneven; paid ones cost more and are more consistent. A mock is worth it only with
honest feedback, so ask for the weakest moment, not a score.
