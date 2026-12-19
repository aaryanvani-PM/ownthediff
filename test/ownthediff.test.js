'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { parseDiff } = require('../src/diff');
const { generateQuestions } = require('../src/questions');
const { gradeQuiz, letterFor } = require('../src/grade');
const { markdownReport, svgReport, svgBadge } = require('../src/report');

const root = path.join(__dirname, '..');
const demoDiff = fs.readFileSync(path.join(root, 'examples/demo.diff'), 'utf8');
const demoAnswers = JSON.parse(fs.readFileSync(path.join(root, 'examples/demo-answers.json'), 'utf8'));
const run = (args, opts = {}) => execFileSync('node', [path.join(root, 'bin/ownthediff.js'), ...args], { encoding: 'utf8', ...opts });

test('parses a multi-file diff with totals, tests and risk signals', () => {
  const p = parseDiff(demoDiff);
  assert.equal(p.totals.files, 3);
  assert.equal(p.totals.testFiles, 1);
  assert.ok(p.totals.added > p.totals.removed);
  assert.equal(p.riskiest.path, 'src/payments/refundService.js');
  assert.ok(p.signals.some(s => s.id === 'payment'));
  assert.ok(p.identifiers.includes('refundCharge'));
  assert.equal(p.empty, false);
});

test('empty diff is flagged', () => {
  assert.equal(parseDiff('').empty, true);
  assert.equal(parseDiff('no diff here').empty, true);
  assert.deepEqual(generateQuestions(parseDiff('')), []);
});

test('generates exactly 5 categorised questions referencing the real diff', () => {
  const qs = generateQuestions(parseDiff(demoDiff));
  assert.equal(qs.length, 5);
  assert.deepEqual(qs.map(q => q.id), ['intent', 'riskiest', 'failure', 'verification', 'rollback']);
  assert.match(qs[1].prompt, /refundService\.js/);
  assert.match(qs[1].prompt, /refundCharge/);
  for (const q of qs) assert.ok(q.concepts.length >= 3, q.id);
});

test('question generation is deterministic', () => {
  const a = generateQuestions(parseDiff(demoDiff)).map(q => q.prompt);
  const b = generateQuestions(parseDiff(demoDiff)).map(q => q.prompt);
  assert.deepEqual(a, b);
});

test('strong answers beat weak answers beat empty answers', () => {
  const qs = generateQuestions(parseDiff(demoDiff));
  const strong = gradeQuiz(qs, demoAnswers);
  const weak = gradeQuiz(qs, qs.map(() => 'It changes the code to fix the bug and it works fine now.'));
  const empty = gradeQuiz(qs, qs.map(() => ''));
  assert.ok(strong.score >= 75, `strong=${strong.score}`);
  assert.ok(weak.score < strong.score);
  assert.ok(empty.score <= 15, `empty=${empty.score}`);
  assert.ok(strong.gaps.length >= 0);
});

test('synonyms earn credit', () => {
  const qs = generateQuestions(parseDiff(demoDiff));
  const g = gradeQuiz(qs, [
    'A retried request could pay the customer money back twice because nothing deduplicated it; now the same key returns the original refund instead of a second charge to the customer account.',
    ...demoAnswers.slice(1),
  ]);
  assert.ok(g.results[0].covered.includes('duplicate') || g.results[0].covered.includes('refund'));
});

test('keyword stuffing is capped', () => {
  const qs = generateQuestions(parseDiff(demoDiff));
  const stuffed = gradeQuiz(qs, qs.map(() => 'refund refund refund payment payment amount amount duplicate duplicate idempotency idempotency charge charge error error retry retry test test'));
  assert.ok(stuffed.score <= 60, `stuffed=${stuffed.score}`);
});

test('grade boundaries', () => {
  assert.equal(letterFor(95), 'A+');
  assert.equal(letterFor(88), 'A-');
  assert.equal(letterFor(70), 'C');
  assert.equal(letterFor(12), 'F');
});

test('markdown report contains grade, table and badge snippet', () => {
  const p = parseDiff(demoDiff);
  const md = markdownReport(p, gradeQuiz(generateQuestions(p), demoAnswers));
  assert.match(md, /OwnTheDiff report card/);
  assert.match(md, /Comprehension: \*\*[A-F][+-]?\*\*/);
  assert.match(md, /img\.shields\.io/);
  assert.match(md, /no code left this machine/);
});

test('SVG report and badge escape hostile input', () => {
  const evil = demoDiff.replaceAll('refundService.js', '<script>alert(1)</script>.js');
  const p = parseDiff(evil);
  const graded = gradeQuiz(generateQuestions(p), demoAnswers);
  const svg = svgReport(p, graded);
  assert.ok(!svg.includes('<script>'), 'raw script tag leaked into SVG');
  assert.match(svg, /&lt;script&gt;/);
  assert.match(svg, /1200/);
  assert.match(svgBadge(graded), /OwnTheDiff comprehension/);
});

test('CLI demo exits 0 and prints a grade', () => {
  const out = run(['demo']);
  assert.match(out, /Comprehension: [A-F]/);
  assert.match(out, /synthetic/i);
});

test('CLI questions and json modes', () => {
  const q = run(['questions', '--diff-file', path.join(root, 'examples/demo.diff')]);
  assert.match(q, /Riskiest change/);
  const j = JSON.parse(run(['demo', '--json']));
  assert.ok(j.score >= 75);
  assert.equal(j.results.length, 5);
  assert.equal(j.riskiest, 'src/payments/refundService.js');
});

test('CLI --out writes report.md, report.svg, badge.svg', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ownthediff-'));
  run(['demo', '--out', dir]);
  for (const f of ['report.md', 'report.svg', 'badge.svg']) assert.ok(fs.existsSync(path.join(dir, f)), f);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('CLI empty diff fails helpfully with exit 2', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ownthediff-'));
  const empty = path.join(dir, 'empty.diff');
  fs.writeFileSync(empty, '');
  assert.throws(() => run(['quiz', '--diff-file', empty], { stdio: 'pipe' }), (err) => {
    assert.equal(err.status, 2);
    assert.match(String(err.stderr), /empty/);
    return true;
  });
  fs.rmSync(dir, { recursive: true, force: true });
});

test('skill and action files carry required structure', () => {
  const skill = fs.readFileSync(path.join(root, 'skills/ownthediff/SKILL.md'), 'utf8');
  assert.match(skill, /^---\nname: ownthediff/);
  assert.match(skill, /one question at a time/i);
  const action = fs.readFileSync(path.join(root, 'action.yml'), 'utf8');
  assert.match(action, /using: composite/);
  assert.match(action, /fail-below/);
});

test('demo page is self-contained with prefilled mock data', () => {
  const html = fs.readFileSync(path.join(root, 'docs/index.html'), 'utf8');
  assert.match(html, /AI wrote the PR\. Can you explain it\?/);
  assert.match(html, /synthetic/i);
  assert.ok(!/https?:\/\/(?!github\.com\/aaryanvani-PM\/ownthediff|api\.github\.com\/repos\/|github\.com\/owner\/repo\/pull\/123)/.test(html.replace(/href="[^"]*"/g, '')), 'external asset URL found');
  assert.match(html, /Grade my answers/);
  assert.match(html, /B \u00b7 82\/100/);
  assert.match(html, /Not graded yet/);
  assert.match(html, /Answer boxes are empty on purpose/);
  assert.match(html, /showPrDiff/);
  assert.match(html, /resetReport/);
});

const { parsePrUrl, fetchPrDiff } = require('../src/pr');
test('parses GitHub PR URLs and rejects junk', () => {
  assert.deepEqual(parsePrUrl('https://github.com/aaryanvani-PM/ownthediff/pull/1').number, 1);
  assert.equal(parsePrUrl('github.com/o/r/pull/42/files').repo, 'r');
  assert.equal(parsePrUrl('https://example.com/pull/1'), null);
  assert.equal(parsePrUrl(''), null);
});
test('fetchPrDiff handles rate limit and 404 gracefully', async () => {
  await assert.rejects(() => fetchPrDiff('https://github.com/o/r/pull/1', async () => ({ status: 403, ok: false })), /rate limit/);
  await assert.rejects(() => fetchPrDiff('https://github.com/o/r/pull/1', async () => ({ status: 404, ok: false })), /private/);
  const ok = await fetchPrDiff('https://github.com/o/r/pull/2', async () => ({ status: 200, ok: true, text: async () => demoDiff }));
  assert.equal(ok.diff, demoDiff);
});
test('CLI help shows one-command PR flow, no em dashes in shipped text', () => {
  assert.match(run(['--help']), /ownthediff <github-pr-url>/);
  for (const f of ['README.md', 'docs/index.html', 'bin/ownthediff.js', 'src/pr.js']) {
    assert.ok(!fs.readFileSync(path.join(root, f), 'utf8').includes('\u2014'), f);
  }
});
