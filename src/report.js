'use strict';

function escXml(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}
function bar(score, width = 20) {
  const filled = Math.round((score / 100) * width);
  return '█'.repeat(filled) + '░'.repeat(width - filled);
}
function gradeColor(score) {
  if (score >= 80) return '#1a7f37';
  if (score >= 70) return '#9a6700';
  if (score >= 60) return '#bc4c00';
  return '#c1272d';
}

function markdownReport(parsed, graded, opts = {}) {
  const { score, grade, verdict, results, gaps } = graded;
  const lines = [
    '<!-- ownthediff -->',
    '## OwnTheDiff report card',
    '',
    `### Comprehension: **${grade}** (${score}/100)`,
    '',
    `> ${verdict}`,
    '',
    `\`${bar(score)}\` ${score}%`,
    '',
    `Diff: ${parsed.totals.files} file(s), +${parsed.totals.added}/-${parsed.totals.removed}` +
      (parsed.riskiest ? ` · riskiest: \`${parsed.riskiest.path}\`` : '') +
      (parsed.signals.length ? ` · signals: ${parsed.signals.map(s => s.label).join(', ')}` : ''),
    '',
    '| # | Category | Score | Covered | Missing |',
    '|---|----------|-------|---------|---------|',
    ...results.map((r, i) => `| ${i + 1} | ${r.category} | ${r.score} | ${r.covered.join(', ') || '-'} | ${r.missing.join(', ') || '-'} |`),
    '',
  ];
  if (gaps.length) lines.push(`**Gaps to close:** ${gaps.join(' · ')}`, '');
  if (opts.includeAnswers) {
    lines.push('<details><summary>Answers</summary>', '');
    for (const r of results) lines.push(`**${r.category}.** ${r.prompt}`, '', `> ${r.answer || '(no answer)'}`, '');
    lines.push('</details>', '');
  }
  lines.push(
    '---',
    '_Graded locally by [OwnTheDiff](https://github.com/aaryanvani-PM/ownthediff), heuristic concept coverage, no code left this machine. ' +
    'A grade is a prompt to re-read, not a merge gate._',
    '',
    '```md',
    `[![OwnTheDiff comprehension: ${grade}](https://img.shields.io/badge/OwnTheDiff_comprehension-${encodeURIComponent(grade)}-${gradeColor(score).slice(1)})](https://github.com/aaryanvani-PM/ownthediff)`,
    '```',
  );
  return lines.join('\n') + '\n';
}

function questionsMarkdown(parsed, questions) {
  return [
    '<!-- ownthediff -->',
    '## OwnTheDiff: can you explain this PR?',
    '',
    `AI may have written it. Before merge, prove you own it, ${questions.length} questions from your own diff ` +
      `(${parsed.totals.files} file(s), +${parsed.totals.added}/-${parsed.totals.removed}` +
      (parsed.riskiest ? `, riskiest: \`${parsed.riskiest.path}\`` : '') + ').',
    '',
    ...questions.flatMap((q, i) => [`**${i + 1}. ${q.category}.** ${q.prompt}`, '', `_${q.why}_`, '']),
    'Answer in a comment, or run locally: `npx github:aaryanvani-PM/ownthediff quiz` (nothing leaves your machine).',
    '',
    '_OwnTheDiff never blocks merge by default. It just asks._',
  ].join('\n') + '\n';
}

function svgReport(parsed, graded) {
  const { score, grade, verdict, results, gaps } = graded;
  const color = gradeColor(score);
  const rows = results.map((r, i) => {
    const y = 300 + i * 52;
    const w = Math.round(360 * r.score / 100);
    return `<text x="80" y="${y}" font-family="ui-monospace,monospace" font-size="21" fill="#171717">${escXml(r.category)}</text>` +
      `<rect x="430" y="${y - 20}" width="360" height="22" fill="none" stroke="#171717" stroke-width="2"/>` +
      `<rect x="430" y="${y - 20}" width="${w}" height="22" fill="${gradeColor(r.score)}"/>` +
      `<text x="810" y="${y}" font-family="ui-monospace,monospace" font-size="21" fill="#171717">${r.score}</text>`;
  }).join('');
  const gapText = gaps.length ? `Gaps: ${gaps.slice(0, 5).join(' · ')}` : 'No gaps flagged.';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" role="img" aria-label="OwnTheDiff comprehension grade ${escXml(grade)}, ${score} out of 100">
<rect width="1200" height="630" fill="#fdfdf8"/>
${Array.from({ length: 12 }, (_, i) => `<line x1="0" y1="${90 + i * 48}" x2="1200" y2="${90 + i * 48}" stroke="#2f5aa6" stroke-opacity="0.25" stroke-width="1"/>`).join('')}
<line x1="64" y1="0" x2="64" y2="630" stroke="#c1272d" stroke-opacity="0.45" stroke-width="2"/>
<text x="80" y="86" font-family="Georgia,serif" font-size="54" font-weight="bold" fill="#171717">OwnTheDiff report card</text>
<text x="80" y="132" font-family="ui-monospace,monospace" font-size="23" fill="#444444">AI wrote the PR. Can you explain it?</text>
<text x="80" y="196" font-family="ui-monospace,monospace" font-size="24" fill="#171717">${parsed.totals.files} files · +${parsed.totals.added}/-${parsed.totals.removed}${parsed.riskiest ? ` · riskiest: ${escXml(parsed.riskiest.path)}` : ''}</text>
<text x="80" y="240" font-family="Georgia,serif" font-size="30" font-style="italic" fill="#171717">${escXml(verdict)}</text>
${rows}
<text x="80" y="592" font-family="ui-monospace,monospace" font-size="21" fill="#444444">${escXml(gapText)}</text>
<g transform="rotate(-10 1010 180)">
<circle cx="1010" cy="180" r="104" fill="none" stroke="${color}" stroke-width="7"/>
<circle cx="1010" cy="180" r="88" fill="none" stroke="${color}" stroke-width="2"/>
<text x="1010" y="196" text-anchor="middle" font-family="Georgia,serif" font-size="82" font-weight="bold" fill="${color}">${escXml(grade)}</text>
<text x="1010" y="238" text-anchor="middle" font-family="ui-monospace,monospace" font-size="24" fill="${color}">${score}/100</text>
</g>
<text x="1120" y="592" text-anchor="end" font-family="ui-monospace,monospace" font-size="20" fill="#444444">github.com/aaryanvani-PM/ownthediff</text>
</svg>
`;
}

function svgBadge(graded) {
  const label = 'OwnTheDiff comprehension';
  const value = graded.grade;
  const lw = 190, vw = 44, h = 20;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${lw + vw}" height="${h}" role="img" aria-label="${label}: ${escXml(value)}">
<rect width="${lw}" height="${h}" fill="#171717"/><rect x="${lw}" width="${vw}" height="${h}" fill="${gradeColor(graded.score)}"/>
<text x="${lw / 2}" y="14" text-anchor="middle" font-family="Verdana,sans-serif" font-size="11" fill="#ffffff">${label}</text>
<text x="${lw + vw / 2}" y="14" text-anchor="middle" font-family="Verdana,sans-serif" font-size="11" font-weight="bold" fill="#ffffff">${escXml(value)}</text>
</svg>
`;
}

function terminalReport(parsed, graded) {
  const { score, grade, verdict, results, gaps } = graded;
  const lines = [
    '',
    '  OwnTheDiff report card',
    '  ' + '-'.repeat(52),
    `  Comprehension: ${grade}  (${score}/100)  ${bar(score)}`,
    `  ${verdict}`,
    `  Diff: ${parsed.totals.files} file(s) +${parsed.totals.added}/-${parsed.totals.removed}` +
      (parsed.riskiest ? `  riskiest: ${parsed.riskiest.path}` : ''),
    '',
    ...results.map(r => `  ${r.category.padEnd(24)} ${String(r.score).padStart(3)}  ${bar(r.score, 14)}` +
      (r.missing.length ? `  missing: ${r.missing.join(', ')}` : '')),
  ];
  if (gaps.length) lines.push('', `  Gaps to close: ${gaps.join(' · ')}`);
  lines.push('');
  return lines.join('\n');
}

module.exports = { markdownReport, questionsMarkdown, svgReport, svgBadge, terminalReport, escXml, gradeColor };
