# OwnTheDiff grading rubric (skill mode)

Score each answer 0–100. Anchor on evidence in the answer, not vibes.

| Band | What it sounds like |
|---|---|
| 90–100 | Names the mechanism, the file/function, the failure it prevents, and a limit. Could teach it. |
| 75–89 | Correct mechanism, minor gaps (misses an edge, a caller, or the detection story). |
| 60–74 | Right direction, generic. Would not survive a follow-up without reading the code. |
| 40–59 | Restates the diff or the PR description. No mechanism, no failure imagination. |
| 0–39 | Wrong, empty, or "the agent handled it". |

Modifiers:
- **+5** honest "I don't know" paired with a concrete way to check.
- **−10** confident claim contradicted by the diff.
- **−10** answer pasted from an AI mid-quiz (after one gentle warning).
- Cap at **59** if the riskiest-file answer never names what the code does step by step.

Verdicts:
- ≥90 "Owns it. Merge with confidence."
- 80–89 "Owns it, with a gap or two worth a reviewer note."
- 70–79 "Mostly owns it. Close the gaps before merge."
- 60–69 "Shaky. Re-read the riskiest file and retake."
- <60 "Does not own this yet. Study, then retake."
