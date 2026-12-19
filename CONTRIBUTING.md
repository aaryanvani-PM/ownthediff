# Contributing to OwnTheDiff

OwnTheDiff gets better with every question pack, risk signal, and synonym map.
The bar: a contribution must make the exam harder to fake or fairer to pass.

## Good first contributions

- **Question packs**, risk signals + concepts for a stack OwnTheDiff handles poorly
  (Python, Go, Rust, SQL migrations, Terraform, mobile). See `src/diff.js`
  (`RISK_SIGNALS`) and `src/questions.js` (`SYNONYMS`).
- **Synonym maps**, correct answers phrased unusually should still earn credit.
  Add the phrasing, with a test answer that uses it.
- **Risk signals**, a class of change OwnTheDiff under-ranks (e.g. cron schedules,
  feature-flag flips, dependency major bumps).
- **Skill rubric**, sharper follow-ups in `skills/ownthediff/`.

## Rules

- Zero runtime dependencies. Node >= 18 built-ins only. This is a feature:
  `npx github:aaryanvani-PM/ownthediff` must stay instant and auditable.
- No network calls, no telemetry, no API keys in the CLI/Action. Privacy is
  the pitch; do not break it.
- Every behaviour change needs a test in `test/ownthediff.test.js`. `npm test`
  must pass on Node 18/20/22.
- Honest labelling: heuristics are heuristics. Do not add copy that claims
  OwnTheDiff "understands" code or guarantees merge safety.
- Never make OwnTheDiff block merge by default. Opt-in gates only.

## Dev loop

```bash
npm test
node bin/ownthediff.js demo
node bin/ownthediff.js quiz --diff-file examples/demo.diff --answers examples/demo-answers.json
```
