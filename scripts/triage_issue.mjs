import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

/* Automated issue intake check for laborethics/campaigns.
   Reads untrusted issue fields strictly from process.env (never shell interpolation).
   Checks for:
   - At least one valid https:// primary-source URL (rejects http://-only and URL shorteners)
   - Zero personal linkedin.com/in/ profile URLs or raw personal email/phone patterns
   Applies either `ready-for-triage` or `needs-receipt-or-cleanup` with a polite checklist comment. */

export const TRIAGE_MARKER = '<!-- laborethics-issue-triage -->';
const TRIAGE_BOT_LOGINS = new Set(['github-actions[bot]']);

export function findTriageComment(comments = [], botLogins = TRIAGE_BOT_LOGINS) {
  return comments.find(
    (c) => botLogins.has(c?.user?.login || '') && String(c?.body || '').includes(TRIAGE_MARKER)
  ) || null;
}

export const SHORTENER_HOSTS = new Set([
  'bit.ly',
  'tinyurl.com',
  't.co',
  'goo.gl',
  'ow.ly',
  'is.gd',
  'buff.ly',
  'shorturl.at',
  'rb.gy',
  'lnkd.in',
  'cutt.ly',
  'rebrand.ly',
  'tiny.cc'
]);

const URL_MATCH = /https?:\/\/[^\s)>"'`]+/gi;
const PERSONAL_LINKEDIN = /(?:^|\/\/|\.)linkedin\.com\/in\//i;
const EMAIL_PATTERN = /(?<![a-z0-9._%+-])[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;
const PHONE_PATTERN = /(?<![A-Za-z0-9_])(?:(?:\+1[-.\s]?|1[-.\s])?(?:\(\d{3}\)[-.\s]?|\d{3}[-.\s])\d{3}[-.\s]\d{4}|\+1\d{10})(?![A-Za-z0-9_])/g;

export function inspectIssueContent(title = '', body = '') {
  const text = `${title}\n${body}`;
  const urls = text.match(URL_MATCH) || [];

  const httpsUrls = [];
  const httpOnlyUrls = [];
  const shortenerUrls = [];
  const linkedinUrls = [];

  for (const raw of urls) {
    const cleaned = raw.replace(/[.,;:!?]+$/, '');
    let parsed;
    try {
      parsed = new URL(cleaned);
    } catch {
      continue;
    }
    const host = parsed.hostname.toLowerCase().replace(/\.+$/, '').replace(/^www\./, '');
    if (PERSONAL_LINKEDIN.test(cleaned)) {
      linkedinUrls.push(cleaned);
    } else if (SHORTENER_HOSTS.has(host)) {
      shortenerUrls.push(cleaned);
    } else if (parsed.protocol === 'https:') {
      httpsUrls.push(cleaned);
    } else if (parsed.protocol === 'http:') {
      httpOnlyUrls.push(cleaned);
    }
  }

  const emails = (text.match(EMAIL_PATTERN) || []).filter(
    (addr) => !addr.toLowerCase().endsWith('@laborethics.org') && !addr.toLowerCase().endsWith('@example.org')
  );
  const phones = text.match(PHONE_PATTERN) || [];

  const problems = [];
  if (httpsUrls.length === 0) {
    problems.push('Add at least one direct `https://` primary-source link (company Terms of Service, FAQ, job posting, or official `.gov` statute/bill page).');
  }
  if (httpOnlyUrls.length > 0 && httpsUrls.length === 0) {
    problems.push('Replace `http://` links with `https://` primary-source URLs.');
  }
  if (shortenerUrls.length > 0) {
    problems.push(`Replace shortened links (${shortenerUrls.map((u) => `\`${u}\``).join(', ')}) with the direct \`https://\` destination URL.`);
  }
  if (linkedinUrls.length > 0) {
    problems.push('Remove personal `linkedin.com/in/` profile links. Cite companies, platforms, and public records—never individual recruiters.');
  }
  if (emails.length > 0 || phones.length > 0) {
    problems.push('Remove personal email addresses or phone numbers before triage.');
  }

  return { ok: problems.length === 0, problems, httpsUrls };
}

async function githubRequest(path, method, token, body) {
  const res = await fetch(`https://api.github.com${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json'
    },
    body: body ? JSON.stringify(body) : undefined
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`GitHub API ${method} ${path} failed (${res.status}): ${text}`);
  }
  return res.json();
}

async function run() {
  const title = process.env.ISSUE_TITLE || '';
  const body = process.env.ISSUE_BODY || '';
  const issueNumber = process.env.ISSUE_NUMBER;
  const repo = process.env.GITHUB_REPOSITORY;
  const token = process.env.GITHUB_TOKEN;
  const existingLabels = new Set(
    (process.env.ISSUE_LABELS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );

  const result = inspectIssueContent(title, body);

  if (!token || !repo || !issueNumber) {
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  const nextLabel = result.ok ? 'ready-for-triage' : 'needs-receipt-or-cleanup';
  const removeLabel = result.ok ? 'needs-receipt-or-cleanup' : 'ready-for-triage';

  if (existingLabels.has(removeLabel)) {
    await githubRequest(`/repos/${repo}/issues/${issueNumber}/labels/${encodeURIComponent(removeLabel)}`, 'DELETE', token);
  }
  if (!existingLabels.has(nextLabel)) {
    await githubRequest(`/repos/${repo}/issues/${issueNumber}/labels`, 'POST', token, { labels: [nextLabel] });
  }

  const comments = await githubRequest(`/repos/${repo}/issues/${issueNumber}/comments?per_page=100`, 'GET', token);
  const existingComment = findTriageComment(Array.isArray(comments) ? comments : []);

  if (!result.ok) {
    const checklist = result.problems.map((item) => `- [ ] ${item}`).join('\n');
    const comment = [
      TRIAGE_MARKER,
      'Thanks for submitting this! Before maintainers review it, please edit your issue to fix the item(s) below:',
      '',
      checklist,
      '',
      'Once updated, this automated check will re-run and mark it `ready-for-triage`.'
    ].join('\n');
    if (existingComment) {
      await githubRequest(`/repos/${repo}/issues/comments/${existingComment.id}`, 'PATCH', token, { body: comment });
    } else {
      await githubRequest(`/repos/${repo}/issues/${issueNumber}/comments`, 'POST', token, { body: comment });
    }
  } else if (existingComment) {
    const resolvedBody = `${TRIAGE_MARKER}\nAll automated intake checks now pass — marked \`ready-for-triage\`.`;
    await githubRequest(`/repos/${repo}/issues/comments/${existingComment.id}`, 'PATCH', token, { body: resolvedBody });
  }
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) {
  run().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
