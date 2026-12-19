#!/usr/bin/env node
'use strict';
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { execFileSync } = require('child_process');
const { parseDiff } = require('../src/diff');
const { generateQuestions } = require('../src/questions');
const { gradeQuiz } = require('../src/grade');
const { markdownReport, questionsMarkdown, svgReport, svgBadge, terminalReport } = require('../src/report');
const { parsePrUrl, fetchPrDiff } = require('../src/pr');

const VERSION = require('../package.json').version;

const HELP = `OwnTheDiff, AI wrote the PR. Can you explain it?

Usage:
  ownthediff                           Quiz on your working tree diff (interactive)
  ownthediff <github-pr-url>           Quiz on a public PR, one command
  ownthediff demo                      Prefilled synthetic example, graded instantly
  ownthediff quiz [options]            Quiz yourself on a diff (interactive)
  ownthediff questions [options]       Print the 5 questions only (PR comments)

Options:
  --base <ref>        Diff against a git ref (default: working tree vs HEAD)
  --diff-file <path>  Read a unified diff from a file ("-" for stdin)
  --answers <path>    Answers file: JSON array, or paragraphs separated by blank lines
  --json              Machine-readable output
  --out <dir>         Also write report.md, report.svg, badge.svg
  --markdown          Print the markdown report card (quiz) / questions
  -h, --help          This help
  -v, --version       Version

Privacy: everything runs locally. No network, no API key, no telemetry.
OwnTheDiff never blocks your merge. It just asks.`;

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      if (['json', 'markdown', 'help', 'version'].includes(key)) args[key] = true;
      else args[key] = argv[++i];
    } else if (a === '-h') args.help = true;
    else if (a === '-v') args.version = true;
    else args._.push(a);
  }
  return args;
}

function readDiff(args) {
  if (args['diff-file']) {
    return args['diff-file'] === '-' ? fs.readFileSync(0, 'utf8') : fs.readFileSync(args['diff-file'], 'utf8');
  }
  const git = (gitArgs) => execFileSync('git', gitArgs, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  if (args.base) return git(['diff', `${args.base}...HEAD`]);
  try {
    const staged = git(['diff', 'HEAD']);
    if (staged.trim()) return staged;
  } catch { /* not a repo or no HEAD yet; fall through */ }
  return git(['diff']);
}

function readAnswers(file) {
  const raw = fs.readFileSync(file, 'utf8').trim();
  if (raw.startsWith('[')) return JSON.parse(raw);
  return raw.split(/\n\s*\n/).map(s => s.trim()).filter(Boolean);
}

async function askInteractive(questions) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const ask = (q) => new Promise(resolve => rl.question(q, resolve));
  const answers = [];
  console.log('\nOwnTheDiff, 5 questions from your own diff. Answer in your own words.\n');
  for (const [i, q] of questions.entries()) {
    console.log(`${i + 1}. [${q.category}] ${q.prompt}`);
    answers.push(await ask('> '));
    console.log('');
  }
  rl.close();
  return answers;
}

function writeOut(dir, parsed, graded) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'report.md'), markdownReport(parsed, graded, { includeAnswers: true }));
  fs.writeFileSync(path.join(dir, 'report.svg'), svgReport(parsed, graded));
  fs.writeFileSync(path.join(dir, 'badge.svg'), svgBadge(graded));
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) { console.log(HELP); return 0; }
  if (args.version) { console.log(VERSION); return 0; }
  let command = args._[0] || 'quiz';
  let prUrl = null;
  if (parsePrUrl(command)) { prUrl = command; command = 'quiz'; }
  else if (command === 'pr') { prUrl = args._[1]; command = 'quiz'; if (!prUrl) { console.error('Usage: ownthediff pr <github-pr-url>'); return 2; } }
  if (!['demo', 'quiz', 'questions'].includes(command)) {
    console.error(`Unknown command: ${command}\n\n${HELP}`);
    return 2;
  }

  let diffText;
  let answers = null;
  if (command === 'demo') {
    const root = path.join(__dirname, '..');
    diffText = fs.readFileSync(path.join(root, 'examples', 'demo.diff'), 'utf8');
    answers = JSON.parse(fs.readFileSync(path.join(root, 'examples', 'demo-answers.json'), 'utf8'));
    if (!args.json) console.log('Demo mode: synthetic diff + sample answers. Your real diff never leaves your machine either.');
  } else if (prUrl) {
    try {
      const got = await fetchPrDiff(prUrl);
      diffText = got.diff;
      if (!args.json) console.log(`Fetched public PR diff: ${got.pr.url} (no token used)`);
    } catch (err) {
      console.error(err.message);
      return 2;
    }
    if (args.answers) answers = readAnswers(args.answers);
  } else {
    try {
      diffText = readDiff(args);
    } catch (err) {
      console.error(`Could not read a diff: ${err.message.split('\n')[0]}`);
      console.error('Try: ownthediff demo   |   ownthediff quiz --base origin/main   |   git diff | ownthediff quiz --diff-file -');
      return 2;
    }
    if (args.answers) answers = readAnswers(args.answers);
  }

  const parsed = parseDiff(diffText);
  if (parsed.empty) {
    console.error('That diff is empty, nothing to quiz you on.');
    console.error('Make a change first, pass --base <ref>, paste a PR URL, or run: ownthediff demo');
    return 2;
  }
  const questions = generateQuestions(parsed);

  if (command === 'questions') {
    if (args.json) console.log(JSON.stringify({ diff: parsed.totals, riskiest: parsed.riskiest?.path, questions: questions.map(({ concepts, ...q }) => q) }, null, 2));
    else if (args.markdown) process.stdout.write(questionsMarkdown(parsed, questions));
    else questions.forEach((q, i) => console.log(`${i + 1}. [${q.category}] ${q.prompt}`));
    return 0;
  }

  if (!answers) {
    if (!process.stdin.isTTY) {
      console.error('No answers provided and stdin is not a terminal. Use --answers <file>, or run interactively.');
      return 2;
    }
    answers = await askInteractive(questions);
  }

  const graded = gradeQuiz(questions, answers);
  if (args.out) writeOut(args.out, parsed, graded);
  if (args.json) {
    console.log(JSON.stringify({
      score: graded.score, grade: graded.grade, verdict: graded.verdict, gaps: graded.gaps,
      diff: parsed.totals, riskiest: parsed.riskiest?.path || null,
      signals: parsed.signals.map(s => s.id),
      results: graded.results.map(({ answer, ...r }) => r),
    }, null, 2));
  } else if (args.markdown) {
    process.stdout.write(markdownReport(parsed, graded));
  } else {
    if (command === 'demo') {
      console.log('\nQuestions OwnTheDiff asked:');
      questions.forEach((q, i) => console.log(`  ${i + 1}. [${q.category}] ${q.prompt}`));
    }
    console.log(terminalReport(parsed, graded));
    if (args.out) console.log(`  Wrote report.md, report.svg, badge.svg to ${args.out}\n`);
  }
  return 0;
}

main().then(code => { process.exitCode = code; }).catch(err => {
  console.error(`ownthediff: ${err.message}`);
  process.exitCode = 1;
});
