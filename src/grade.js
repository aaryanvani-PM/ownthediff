'use strict';

function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

function covers(answer, concept) {
  const text = ` ${String(answer || '').toLowerCase()} `;
  return concept.synonyms.some(syn => {
    const s = syn.toLowerCase();
    // Word-boundary-ish match that also tolerates plurals/verb endings.
    return new RegExp(`(^|[^a-z0-9])${escapeRe(s)}([a-z]{0,3})([^a-z0-9]|$)`).test(text);
  });
}

function gradeAnswer(question, answer) {
  const text = String(answer || '').trim();
  const words = text ? text.split(/\s+/).length : 0;
  const covered = question.concepts.filter(c => covers(text, c));
  const missing = question.concepts.filter(c => !covers(text, c));
  const coverage = question.concepts.length ? covered.length / question.concepts.length : 0;
  // Depth: a one-liner cannot prove comprehension even with the right nouns.
  const depth = Math.min(1, words / 45);
  // Keyword-stuffing guard: very low unique-word ratio caps the score.
  const uniqueRatio = words ? new Set(text.toLowerCase().split(/\s+/)).size / words : 0;
  let score = Math.round(100 * (0.82 * coverage + 0.18 * depth));
  if (words < 6) score = Math.min(score, 15);
  if (words >= 20 && uniqueRatio < 0.45) score = Math.min(score, 55);
  return {
    id: question.id, category: question.category, prompt: question.prompt,
    answer: text, words, score,
    covered: covered.map(c => c.term), missing: missing.map(c => c.term),
  };
}

function letterFor(score) {
  const table = [[93,'A+'],[90,'A'],[87,'A-'],[83,'B+'],[80,'B'],[77,'B-'],[73,'C+'],[70,'C'],[67,'C-'],[63,'D+'],[60,'D'],[0,'F']];
  return table.find(([min]) => score >= min)[1];
}

function verdictFor(score) {
  if (score >= 90) return 'Owns it. Merge with confidence.';
  if (score >= 80) return 'Owns it, with a gap or two worth a reviewer note.';
  if (score >= 70) return 'Mostly owns it. Close the gaps below before merge.';
  if (score >= 60) return 'Shaky. Re-read the riskiest file and retake.';
  return 'Does not own this yet. That is exactly what OwnTheDiff is for, study, then retake.';
}

function gradeQuiz(questions, answers) {
  const results = questions.map((q, i) => gradeAnswer(q, answers[i] || ''));
  const score = results.length ? Math.round(results.reduce((s, r) => s + r.score, 0) / results.length) : 0;
  const gaps = [...new Set(results.flatMap(r => r.missing))].slice(0, 8);
  return { score, grade: letterFor(score), verdict: verdictFor(score), results, gaps };
}

module.exports = { gradeQuiz, gradeAnswer, letterFor, verdictFor, covers };
