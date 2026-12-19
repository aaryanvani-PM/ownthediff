'use strict';
// Parse a GitHub pull request URL and fetch its diff. Public PRs need no token.
function parsePrUrl(input) {
  if (!input || typeof input !== 'string') return null;
  const m = input.trim().match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+)\/pull\/(\d+)(?:[/?#].*)?$/i);
  if (!m) return null;
  const [, owner, repo, num] = m;
  return {
    owner, repo, number: Number(num),
    url: `https://github.com/${owner}/${repo}/pull/${num}`,
    apiUrl: `https://api.github.com/repos/${owner}/${repo}/pulls/${num}`,
    diffUrl: `https://github.com/${owner}/${repo}/pull/${num}.diff`,
  };
}
async function fetchPrDiff(input, fetchImpl) {
  const pr = parsePrUrl(input);
  if (!pr) throw new Error('That does not look like a GitHub PR URL. Example: https://github.com/owner/repo/pull/123');
  const doFetch = fetchImpl || globalThis.fetch;
  if (!doFetch) throw new Error('This Node version has no fetch. Use Node 18 or newer, or pass --diff-file.');
  let res;
  try {
    res = await doFetch(pr.apiUrl, { headers: { Accept: 'application/vnd.github.v3.diff', 'User-Agent': 'ownthediff' } });
  } catch (e) {
    throw new Error(`Could not reach GitHub (${e.message}). Check your connection, or run: ownthediff demo`);
  }
  if (res.status === 404) throw new Error('PR not found. It may be private (public PRs only, no token used) or the URL is wrong.');
  if (res.status === 403 || res.status === 429) throw new Error('GitHub rate limit hit for unauthenticated requests. Wait a few minutes, or run: ownthediff demo');
  if (!res.ok) throw new Error(`GitHub returned ${res.status} for that PR. Try again, or run: ownthediff demo`);
  const text = await res.text();
  if (!text.trim()) throw new Error('That PR has an empty diff, nothing to quiz you on.');
  return { pr, diff: text };
}
module.exports = { parsePrUrl, fetchPrDiff };
