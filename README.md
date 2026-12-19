# OwnTheDiff

**AI wrote the PR. Can you explain it?**

[![CI](https://github.com/aaryanvani-PM/ownthediff/actions/workflows/ci.yml/badge.svg)](https://github.com/aaryanvani-PM/ownthediff/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-171717.svg)](LICENSE)
[![Node >=18](https://img.shields.io/badge/node-%3E%3D18-1a7f37.svg)](package.json)
[![Zero dependencies](https://img.shields.io/badge/dependencies-0-c1272d.svg)](package.json)

Agents now write code faster than humans can read it. The result is
**comprehension debt**: PRs merged by authors who cannot explain them, reviewers
drowning in diffs nobody owns, and incidents where the first question, "who
understands this change?", has no answer.

OwnTheDiff is a 5-question exam generated from your own diff. It finds your riskiest
file, asks about intent, failure modes, verification, and rollback, and grades
whether you actually own the code, before merge, while it is still cheap.

![OwnTheDiff report card](docs/report-card.svg)

## Paste a PR, get quizzed

Web demo: paste any public GitHub PR URL at https://aaryanvani-pm.github.io/ownthediff/ and answer five questions anchored to its riskiest file. Fetched in your browser from GitHub, no token. Private or rate-limited PRs fall back to the prefilled synthetic demo. Terminal equivalent: `npx github:aaryanvani-PM/ownthediff <pr-url>`.

## Try it in 60 seconds

```bash
npx github:aaryanvani-PM/ownthediff demo     # synthetic diff, graded instantly, see the report card
npx github:aaryanvani-PM/ownthediff https://github.com/owner/repo/pull/123  # one command: quiz on a public PR
npx github:aaryanvani-PM/ownthediff          # quiz yourself on your working-tree diff, interactive
npx github:aaryanvani-PM/ownthediff quiz --base origin/main
```

No install, no API key, no account. **Your code never leaves your machine** -
the CLI and Action are deterministic heuristics with zero dependencies and zero
network calls.

## How it works

1. **Diff**, OwnTheDiff parses the unified diff and ranks files by blast radius:
   payments, auth, migrations, deletion, concurrency/retries, public API, config.
2. **Quiz**, five questions anchored to your real files and functions:
   intent → riskiest change → failure mode → verification → rollback.
3. **Grade**, concept coverage + answer depth → a report card (terminal,
   markdown for PR comments, shareable SVG, README badge) with the gaps named.

Example, from the demo diff (a refund-idempotency change):

> **Riskiest change.** The riskiest file here looks like
> `src/payments/refundService.js` (payments / money movement). Walk through what
> `refundCharge` and the surrounding change actually do, step by step.

A vague answer scores like a vague answer. The demo's strong sample answers
grade **B (82/100)**, OwnTheDiff is calibrated to find gaps, not to flatter.

## Three surfaces

| Surface | Install | Grading |
|---|---|---|
| **Skill**, Claude Code / Codex / Cursor | Copy [`skills/ownthediff/`](skills/ownthediff/) into your skills/rules folder, say **"ownthediff"** before merging | Socratic: your agent asks one question at a time, follows up on vague answers, grades with a rubric |
| **CLI** | `npx github:aaryanvani-PM/ownthediff quiz` | Deterministic heuristics, fully local |
| **GitHub Action** | Label a PR `ownthediff` ([example workflow](.github/workflows/ownthediff-example.yml)) | Posts the 5 questions as a PR comment; optional grade mode |

```yaml
# .github/workflows/ownthediff.yml, opt-in per PR via the "ownthediff" label
- uses: aaryanvani-PM/ownthediff@v0.1.1
  with:
    github-token: ${{ secrets.GITHUB_TOKEN }}
    mode: questions
    # fail-below: '70'   # only if your team wants a gate; off by default
```

**OwnTheDiff never blocks merge by default.** It just asks. A grade is a prompt to
re-read, not a gate, teams that want a floor can opt into `fail-below`.

## CLI reference

```text
ownthediff demo                      Prefilled synthetic example, graded instantly
ownthediff [<github-pr-url>]         One-command interactive quiz (working tree or public PR)
ownthediff quiz [--base <ref>]       Quiz on a diff (interactive)
ownthediff questions                 Print the 5 questions only
  --diff-file <path|->          Read a unified diff from file/stdin
  --answers <path>              JSON array, or paragraphs split by blank lines
  --json                        Machine-readable score/gaps
  --markdown                    Markdown report card (PR-comment ready)
  --out <dir>                   Write report.md + report.svg + badge.svg
```

Put your grade in your README:

```md
[![OwnTheDiff comprehension](https://raw.githubusercontent.com/aaryanvani-PM/ownthediff/main/docs/badge.svg)](https://github.com/aaryanvani-PM/ownthediff)
```

## Honest limitations

- CLI/Action grading is **heuristic concept coverage**, not understanding. It
  can be gamed by a determined keyword-stuffer (we cap the obvious tricks) and
  it can under-credit a correct answer phrased unusually. The **skill surface**
  is the smart examiner; the CLI is the fast, private, deterministic one.
- Questions are only as good as the diff. A 2,000-line PR gets five questions
  about its riskiest corner, not a full review. OwnTheDiff complements review; it
  does not replace it.
- English answers only, for now. Question packs per language/framework are the
  top contribution area, see [CONTRIBUTING](CONTRIBUTING.md).

## Prior art

Comprehension checks for AI-written code are an emerging category, e.g.
[Yoosseph/ownit](https://github.com/Yoosseph/ownit) debriefs after `git push`
using a hosted model. OwnTheDiff differs: it runs **before merge**, needs **no
API key or account**, and ships as an agent skill + local CLI + PR Action.
Not affiliated.

## Roadmap

- [ ] Parse `/ownthediff` answer comments in the Action and reply with the grade
- [ ] Agent Receipts module: tokens/cost/files/undo steps from agent logs
- [ ] Question packs: Python, Go, Rust, SQL migrations, Terraform
- [ ] Comprehension benchmark: anonymised grades by diff size and harness
- [ ] `npx skills add` one-command skill install

## Design notes

Token plan: metaphor = school report card meets red-pen exam; palette = paper
`#fdfdf8`, ink `#171717`, red pen `#c1272d`, ruled-line blue `#2f5aa6`, pass
green `#1a7f37`; type = Georgia serif display + ui-monospace for diffs/scores;
layout = ruled paper, sharp corners, one column; signature = the rotated grade
stamp; voice = examiner, warm but unimpressed ("Grade my answers").

## Contributing

Question packs, risk signals, synonym maps, and harness parsers welcome, see
[CONTRIBUTING.md](CONTRIBUTING.md). MIT licensed.

Built by [Aryan Vani](https://github.com/aaryanvani-PM), an AI product manager
who kept asking agents to write code and then asking himself whether he could
explain it. Usually, at first, he could not.
