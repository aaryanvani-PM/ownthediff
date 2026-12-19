'use strict';
const { splitIdentifier } = require('./diff');

const SYNONYMS = {
  refund: ['refund', 'money back', 'reimburse'],
  payment: ['payment', 'charge', 'transaction', 'billing'],
  amount: ['amount', 'sum', 'total', 'value'],
  idempotency: ['idempotency', 'idempotent', 'same key', 'dedupe', 'deduplicate', 'only once', 'exactly once'],
  duplicate: ['duplicate', 'twice', 'double', 'again', 'repeated'],
  permission: ['permission', 'authorized', 'authorised', 'allowed', 'role', 'access control'],
  session: ['session', 'logged in', 'cookie'],
  token: ['token', 'jwt', 'credential'],
  unauthorized: ['unauthorized', 'unauthorised', 'forbidden', '401', '403', 'denied'],
  access: ['access', 'who can', 'reach'],
  secret: ['secret', 'key', 'credential'],
  hash: ['hash', 'hashed', 'digest'],
  signature: ['signature', 'signed', 'verify'],
  rotation: ['rotation', 'rotate', 'expire'],
  leak: ['leak', 'expose', 'exposed', 'log'],
  migration: ['migration', 'schema change', 'alter'],
  backfill: ['backfill', 'existing rows', 'old data', 'populate'],
  rollback: ['rollback', 'roll back', 'revert', 'undo', 'reverse'],
  downtime: ['downtime', 'lock', 'blocking', 'maintenance'],
  'existing rows': ['existing rows', 'old rows', 'current data', 'production data'],
  delete: ['delete', 'remove', 'destroy', 'purge'],
  irreversible: ['irreversible', 'cannot undo', "can't undo", 'permanent'],
  backup: ['backup', 'snapshot', 'copy'],
  restore: ['restore', 'recover', 'bring back'],
  scope: ['scope', 'only', 'limited to', 'which records'],
  retry: ['retry', 'retries', 'try again', 'reattempt'],
  race: ['race', 'concurrent', 'simultaneous', 'parallel', 'two requests'],
  timeout: ['timeout', 'timed out', 'slow', 'hang'],
  error: ['error', 'fail', 'failure', 'exception', 'throws'],
  fallback: ['fallback', 'fall back', 'degrade', 'default behaviour', 'default behavior'],
  failure: ['failure', 'fails', 'breaks', 'goes wrong', 'down'],
  'user sees': ['user sees', 'message', 'shown', 'displayed', 'notified'],
  caller: ['caller', 'client', 'consumer', 'upstream'],
  contract: ['contract', 'interface', 'shape', 'schema'],
  'backward compatible': ['backward compatible', 'backwards compatible', 'existing clients', 'old clients', 'breaking'],
  response: ['response', 'return value', 'payload', 'status code'],
  breaking: ['breaking', 'breaks', 'incompatible'],
  config: ['config', 'configuration', 'setting'],
  environment: ['environment', 'production', 'staging', 'env'],
  default: ['default', 'unset', 'missing', 'fallback'],
  flag: ['flag', 'toggle', 'switch'],
  rollout: ['rollout', 'roll out', 'gradual', 'canary', 'percentage'],
  todo: ['todo', 'fixme', 'unfinished'],
  'follow-up': ['follow-up', 'follow up', 'later', 'next pr', 'ticket'],
  'known gap': ['known gap', 'limitation', 'not handled', 'missing'],
  owner: ['owner', 'i will', 'assigned', 'responsible'],
  test: ['test', 'tested', 'spec', 'coverage'],
  verify: ['verify', 'verified', 'checked', 'confirmed', 'assert'],
  edge: ['edge case', 'boundary', 'empty', 'null', 'zero', 'invalid'],
  monitor: ['monitor', 'alert', 'metric', 'log', 'dashboard', 'observe'],
  reason: ['because', 'so that', 'in order', 'problem', 'before this'],
  behaviour: ['behaviour', 'behavior', 'now', 'instead', 'previously', 'before'],
};

function concept(term) {
  return { term, synonyms: SYNONYMS[term] || [term] };
}
function concepts(terms) {
  return [...new Set(terms.filter(Boolean))].map(concept).slice(0, 6);
}
function identifierConcepts(parsed, n = 2) {
  const words = parsed.identifiers.flatMap(splitIdentifier)
    .filter(w => w.length > 3 && !['function','return','value','data','result','config'].includes(w));
  return [...new Set(words)].slice(0, n);
}

function generateQuestions(parsed) {
  if (parsed.empty) return [];
  const risky = parsed.riskiest;
  const topSignal = parsed.signals[0];
  const secondSignal = parsed.signals[1];
  const mainId = parsed.identifiers[0] || 'the main change';
  const fileList = parsed.files.slice(0, 3).map(f => f.path).join(', ');
  const idWords = identifierConcepts(parsed, 3);
  const signalConcepts = topSignal ? topSignal.concepts : ['error', 'edge', 'verify'];
  const secondConcepts = secondSignal ? secondSignal.concepts : ['rollback', 'monitor', 'edge'];

  return [
    {
      id: 'intent', category: 'Intent',
      prompt: `In your own words: what problem does this change solve, and what behaves differently after it lands? (Touched: ${fileList}${parsed.files.length > 3 ? ` +${parsed.files.length - 3} more` : ''}.)`,
      concepts: concepts([...idWords, 'reason', 'behaviour']),
      why: 'If you cannot state the intent without reading the diff, a reviewer cannot either.',
    },
    {
      id: 'riskiest', category: 'Riskiest change',
      prompt: `The riskiest file here looks like ${risky.path}${topSignal ? ` (${topSignal.label})` : ''}. Walk through what \`${mainId}\` and the surrounding change actually do, step by step.`,
      concepts: concepts([...idWords.slice(0, 2), ...signalConcepts.slice(0, 3)]),
      why: 'Comprehension is proven on the dangerous file, not the easy ones.',
    },
    {
      id: 'failure', category: 'Failure mode',
      prompt: `What is the worst realistic way this breaks in production${topSignal ? ` given the ${topSignal.label} surface` : ''}, and what does the user or caller see when it does?`,
      concepts: concepts(['failure', ...signalConcepts.slice(0, 3), 'user sees']),
      why: 'Authors who have imagined the failure write the guardrail before the incident.',
    },
    {
      id: 'verification', category: 'Verification',
      prompt: parsed.totals.testFiles > 0
        ? `You changed ${parsed.totals.testFiles} test file(s). Which specific cases prove this works, and which edge case is still unproven?`
        : 'No test files changed in this diff. How did you verify this works, and which edge case would you test first?',
      concepts: concepts(['test', 'verify', 'edge', ...idWords.slice(0, 2)]),
      why: '"It worked on my machine" is not a verification story.',
    },
    {
      id: 'rollback', category: 'Rollback & observability',
      prompt: `If this misbehaves after merge${secondSignal ? ` (watch the ${secondSignal.label} angle)` : ''}, how do you detect it, and how do you undo it safely?`,
      concepts: concepts(['monitor', 'rollback', ...secondConcepts.slice(0, 2)]),
      why: 'Shipping is half the job; unshipping safely is the other half.',
    },
  ];
}

module.exports = { generateQuestions, SYNONYMS };
