'use strict';

const RISK_SIGNALS = [
  { id: 'payment', label: 'payments / money movement', weight: 5, pattern: /\b(payment|refund|charge|invoice|billing|checkout|price|amount|currency|stripe|payout)\b/i,
    concepts: ['refund', 'payment', 'amount', 'idempotency', 'duplicate'] },
  { id: 'auth', label: 'auth / permissions', weight: 5, pattern: /\b(auth|login|session|token|password|permission|role|acl|oauth|jwt|credential)\b/i,
    concepts: ['permission', 'session', 'token', 'unauthorized', 'access'] },
  { id: 'crypto', label: 'cryptography / secrets', weight: 5, pattern: /\b(encrypt|decrypt|hash|secret|private[_-]?key|signature|hmac)\b/i,
    concepts: ['secret', 'hash', 'signature', 'rotation', 'leak'] },
  { id: 'migration', label: 'database migration / schema', weight: 5, pattern: /\b(migration|alter table|create table|drop table|schema|backfill)\b/i,
    concepts: ['migration', 'backfill', 'rollback', 'downtime', 'existing rows'] },
  { id: 'deletion', label: 'data deletion', weight: 4, pattern: /\b(delete|destroy|purge|truncate|drop)\b/i,
    concepts: ['delete', 'irreversible', 'backup', 'restore', 'scope'] },
  { id: 'concurrency', label: 'concurrency / retries', weight: 4, pattern: /\b(async|await|promise|retry|queue|lock|race|idempot|webhook|timeout)\b/i,
    concepts: ['retry', 'duplicate', 'race', 'timeout', 'idempotency'] },
  { id: 'error-handling', label: 'error handling', weight: 3, pattern: /\b(catch|throw|error|exception|fallback|rescue)\b/i,
    concepts: ['error', 'fallback', 'failure', 'retry', 'user sees'] },
  { id: 'public-api', label: 'public API surface', weight: 3, pattern: /\b(export|public|endpoint|route|api|handler|controller)\b/i,
    concepts: ['caller', 'contract', 'backward compatible', 'response', 'breaking'] },
  { id: 'config', label: 'config / environment', weight: 3, pattern: /\b(process\.env|config|feature[_-]?flag|env var|\.env)\b/i,
    concepts: ['config', 'environment', 'default', 'flag', 'rollout'] },
  { id: 'todo', label: 'unfinished work markers', weight: 2, pattern: /\b(TODO|FIXME|XXX|HACK)\b/,
    concepts: ['todo', 'follow-up', 'known gap', 'owner'] },
];

const TEST_RE = /(^|\/)(test|tests|__tests__|spec|fixtures?)(\/|\.)|\.(test|spec)\.[a-z]+$/i;
const CONFIG_RE = /(^|\/)(\.github|config|migrations?)(\/|$)|\.(ya?ml|toml|ini|env|json)$/i;
const LANG = { js:'JavaScript', mjs:'JavaScript', cjs:'JavaScript', ts:'TypeScript', tsx:'TypeScript', jsx:'JavaScript',
  py:'Python', rb:'Ruby', go:'Go', rs:'Rust', java:'Java', kt:'Kotlin', swift:'Swift', php:'PHP', cs:'C#',
  sql:'SQL', md:'Markdown', html:'HTML', css:'CSS', sh:'Shell' };

function languageOf(path) {
  const ext = (path.split('.').pop() || '').toLowerCase();
  return LANG[ext] || 'Other';
}

function splitIdentifier(name) {
  return name.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').toLowerCase().split(/\s+/).filter(Boolean);
}

function extractIdentifiers(lines) {
  const counts = new Map();
  const decl = /(?:function|class|def|func|const|let|var|export\s+(?:async\s+)?function)\s+([A-Za-z_$][\w$]*)/g;
  const call = /\b([a-z][a-zA-Z0-9]{3,})\s*\(/g;
  for (const line of lines) {
    let m;
    while ((m = decl.exec(line))) counts.set(m[1], (counts.get(m[1]) || 0) + 3);
    while ((m = call.exec(line))) counts.set(m[1], (counts.get(m[1]) || 0) + 1);
  }
  const stop = new Set(['return','require','console','await','async','function','describe','expect','assert','length','push','map','filter','then','catch','error','string','number','object','array','promise','parse','stringify','test','it']);
  return [...counts.entries()].filter(([n]) => !stop.has(n.toLowerCase()))
    .sort((a, b) => b[1] - a[1]).map(([n]) => n);
}

function parseDiff(text) {
  const files = [];
  let current = null;
  for (const raw of String(text || '').split(/\r?\n/)) {
    const git = raw.match(/^diff --git a\/(.+?) b\/(.+)$/);
    if (git) {
      current = { path: git[2], oldPath: git[1], added: 0, removed: 0, hunks: 0, addedLines: [], removedLines: [] };
      files.push(current);
      continue;
    }
    if (!current) {
      // Tolerate plain unified diffs without the git header.
      const plus = raw.match(/^\+\+\+ b\/(.+)$/);
      if (plus) { current = { path: plus[1], oldPath: plus[1], added: 0, removed: 0, hunks: 0, addedLines: [], removedLines: [] }; files.push(current); }
      continue;
    }
    if (/^@@/.test(raw)) { current.hunks += 1; continue; }
    if (/^\+\+\+/.test(raw) || /^---/.test(raw)) continue;
    if (raw.startsWith('+')) { current.added += 1; current.addedLines.push(raw.slice(1)); }
    else if (raw.startsWith('-')) { current.removed += 1; current.removedLines.push(raw.slice(1)); }
  }

  for (const f of files) {
    f.language = languageOf(f.path);
    f.isTest = TEST_RE.test(f.path);
    f.isConfig = CONFIG_RE.test(f.path);
    f.identifiers = extractIdentifiers([...f.addedLines, ...f.removedLines]).slice(0, 8);
    const body = [...f.addedLines, ...f.removedLines].join('\n');
    f.signals = RISK_SIGNALS.filter(s => s.pattern.test(body) || s.pattern.test(f.path)).map(s => s.id);
    f.riskScore = f.signals.reduce((sum, id) => sum + (RISK_SIGNALS.find(s => s.id === id)?.weight || 0), 0)
      + Math.min(6, Math.floor((f.added + f.removed) / 40))
      + (f.isTest ? -4 : 0);
    delete f.addedLines; delete f.removedLines;
    f._body = body;
  }

  const totals = {
    files: files.length,
    added: files.reduce((s, f) => s + f.added, 0),
    removed: files.reduce((s, f) => s + f.removed, 0),
    testFiles: files.filter(f => f.isTest).length,
  };
  const signalIds = [...new Set(files.flatMap(f => f.signals))];
  const signals = signalIds.map(id => RISK_SIGNALS.find(s => s.id === id)).filter(Boolean)
    .sort((a, b) => b.weight - a.weight);
  const riskiest = [...files].sort((a, b) => b.riskScore - a.riskScore)[0] || null;
  const identifiers = [...new Set(files.flatMap(f => f.identifiers))].slice(0, 10);
  for (const f of files) delete f._body;
  return { files, totals, signals, riskiest, identifiers, empty: files.length === 0 || (totals.added + totals.removed === 0) };
}

module.exports = { parseDiff, RISK_SIGNALS, splitIdentifier, languageOf };
