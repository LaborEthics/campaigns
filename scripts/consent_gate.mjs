/* Automated Ring 1 consent gate and stage-transition label guard for laborethics/campaigns.

   Zero external dependencies (Node 20+).
   Exports pure evaluation helpers for unit tests and runs against the GitHub REST API when
   invoked directly under GitHub Actions.

   Never checks out untrusted PR head code and never shell-interpolates comment text. */

import { createSign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const STICKY_MARKER = '<!-- laborethics-consent-gate -->';
export const STICKY_STATE_PREFIX = '<!-- laborethics-consent-gate-state:';
export const STICKY_BOT_LOGINS = new Set(['github-actions[bot]']);
const BRIEF_FILE_RE = /^campaigns\/[a-z0-9-]+\/(campaign|scoping)\.json$/;
export const FCP_DAYS = {
  'decision:promotion': 14,
  'decision:pause': 14,
  'decision:governance': 21
};
export const EXTENSION_DAYS = 7;
export const BLOCK_TIMEOUT_DAYS = 30;
export const DORMANT_DAYS = 90;
export const BOOTSTRAP_CHAPTER_THRESHOLD = 3;

const MS_PER_DAY = 86_400_000;
const FCP_LABELS = ['fcp:active', 'fcp:extended', 'fcp:blocked', 'fcp:passed'];
const DECISION_LABELS = [
  'decision:correction',
  'decision:scoping',
  'decision:draft',
  'decision:state-launch',
  'decision:promotion',
  'decision:pause',
  'decision:governance'
];

function firstNonEmptyLine(text) {
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  for (const line of lines) {
    if (line.trim() !== '') return line;
  }
  return '';
}

/* Parses only the first non-empty line, starting at column 0 (after optional leading blank lines). */
export function parsePositionCommand(commentBody) {
  const line = firstNonEmptyLine(commentBody);
  if (!line || /^\s/.test(line)) return null;

  const match = line.match(/^\/(consent|stand-aside|block|withdraw-block)(?:\s+(.*))?$/);
  if (!match) return null;

  const [, cmd, rawReason = ''] = match;
  const reason = rawReason.trim();
  if (cmd === 'block' && !reason) {
    return { command: 'invalid-block', reason: '' };
  }
  return { command: cmd, reason };
}

function stageTransitionLabel(baseStage, headStage) {
  if (baseStage === headStage) return null;
  if (baseStage === 'ready' && (headStage === 'draft' || headStage === 'scoping' || headStage === null)) {
    return 'decision:pause';
  }
  if (headStage === 'scoping' && baseStage === null) {
    return 'decision:scoping';
  }
  if (headStage === 'draft' && (baseStage === 'scoping' || baseStage === null)) {
    return 'decision:draft';
  }
  if (headStage === 'ready' && (baseStage === 'draft' || baseStage === null)) {
    return 'decision:promotion';
  }
  return 'decision:promotion';
}

/* Ensures any PR modifying a brief's stage carries the matching decision:* label. */
export function detectRequiredStageLabel(changedPacks = [], prLabels = []) {
  const labelSet = new Set(prLabels);
  const violations = [];

  for (const pack of changedPacks) {
    const slug = pack.slug || 'unknown';
    const baseStage = pack.baseStage ?? null;
    const headStage = pack.headStage ?? null;
    const required = stageTransitionLabel(baseStage, headStage);
    if (!required) continue;

    if (!labelSet.has(required)) {
      violations.push(
        `Brief "${slug}" changes stage (${baseStage ?? 'none'} -> ${headStage ?? 'removed'}) and requires label \`${required}\`. Fork contributors cannot apply labels; a maintainer adds the label before merge.`
      );
    }
  }

  return {
    ok: violations.length === 0,
    violations
  };
}

export function requiresConsentGate({ labels = [], stageTransitions = [] } = {}) {
  const labelSet = new Set(labels);

  if (labelSet.has('decision:governance')) {
    return { required: true, decisionType: 'decision:governance', baseDays: FCP_DAYS['decision:governance'] };
  }
  if (labelSet.has('decision:promotion')) {
    return { required: true, decisionType: 'decision:promotion', baseDays: FCP_DAYS['decision:promotion'] };
  }
  if (labelSet.has('decision:pause')) {
    const hasFcpLabel = FCP_LABELS.some((lbl) => labelSet.has(lbl));
    const demotesReady = stageTransitions.some(
      (t) => t.baseStage === 'ready' && (t.headStage === 'draft' || t.headStage === 'scoping' || t.headStage === null)
    );
    if (hasFcpLabel || demotesReady) {
      return { required: true, decisionType: 'decision:pause', baseDays: FCP_DAYS['decision:pause'] };
    }
    return { required: false, reason: 'Emergency pause (no FCP required before merge)' };
  }

  return { required: false, reason: 'Not required for this pull request' };
}

function daysBetween(laterIso, earlierIso) {
  const laterMs = Date.parse(laterIso);
  const earlierMs = Date.parse(earlierIso);
  if (!Number.isFinite(laterMs) || !Number.isFinite(earlierMs)) return 0;
  return Math.max(0, (laterMs - earlierMs) / MS_PER_DAY);
}

export function evaluateConsent({
  decisionType,
  fcpStartedAt = null,
  substantiveCommitAt = null,
  now = new Date().toISOString(),
  chapters = {},
  maintainers = [],
  policyReviewers = [],
  lastActivityByUser = {},
  comments = []
} = {}) {
  const baseDays = FCP_DAYS[decisionType] || 14;

  // Build normalized lookup maps preserving original casing for display
  const displayByLower = new Map();
  const trackHandle = (handle) => {
    const raw = String(handle || '').trim();
    if (!raw) return '';
    const lower = raw.toLowerCase();
    if (!displayByLower.has(lower)) displayByLower.set(lower, raw);
    return lower;
  };

  const maintainerSet = new Set((maintainers || []).map(trackHandle).filter(Boolean));
  const reviewerSet = new Set((policyReviewers || []).map(trackHandle).filter(Boolean));

  const normalizedChapters = new Map();
  for (const [region, members] of Object.entries(chapters || {})) {
    const list = [...new Set((members || []).map(trackHandle).filter(Boolean))];
    if (list.length > 0) normalizedChapters.set(region, list);
  }
  const activeChapterCodes = [...normalizedChapters.keys()].sort();
  const isBootstrap = activeChapterCodes.length < BOOTSTRAP_CHAPTER_THRESHOLD;

  // Normalized activity map
  const activityMs = new Map();
  const recordActivity = (lower, iso) => {
    const ms = Date.parse(iso);
    if (!lower || !Number.isFinite(ms)) return;
    const prev = activityMs.get(lower);
    if (prev === undefined || ms > prev) activityMs.set(lower, ms);
  };
  for (const [handle, iso] of Object.entries(lastActivityByUser || {})) {
    recordActivity(trackHandle(handle), iso);
  }

  // Sort comments chronologically by createdAt, then id
  const sortedComments = [...(comments || [])]
    .filter((c) => c && !String(c.body || '').includes(STICKY_MARKER))
    .sort((a, b) => {
      const ta = Date.parse(a.createdAt || '') || 0;
      const tb = Date.parse(b.createdAt || '') || 0;
      if (ta !== tb) return ta - tb;
      return (Number(a.id) || 0) - (Number(b.id) || 0);
    });

  for (const c of sortedComments) {
    const lower = trackHandle(c.author);
    if (lower && c.createdAt) recordActivity(lower, c.createdAt);
  }

  const nowMs = Date.parse(now);
  const dormantCutoffMs = Number.isFinite(nowMs) ? nowMs - DORMANT_DAYS * MS_PER_DAY : 0;
  const isUserActive = (lower) => {
    const ms = activityMs.get(lower);
    return ms !== undefined && ms >= dormantCutoffMs;
  };

  // Build seat definitions
  const seatMemberMap = new Map(); // lowerHandle -> Set<seatId>
  const seats = [];
  if (isBootstrap) {
    const interim = [...new Set([...maintainerSet, ...reviewerSet])].sort();
    for (const lower of interim) {
      const seatId = `@${displayByLower.get(lower) || lower}`;
      seats.push({
        seatId,
        members: [lower],
        dormant: !isUserActive(lower)
      });
      seatMemberMap.set(lower, new Set([seatId]));
    }
  } else {
    for (const region of activeChapterCodes) {
      const members = normalizedChapters.get(region);
      const dormant = !members.some(isUserActive);
      seats.push({
        seatId: region,
        members,
        dormant
      });
      for (const lower of members) {
        if (!seatMemberMap.has(lower)) seatMemberMap.set(lower, new Set());
        seatMemberMap.get(lower).add(region);
      }
    }
  }

  const activeSeatsForMin = seats.filter((s) => !s.dormant);
  const minConsents = Math.min(3, activeSeatsForMin.length);

  // Track latest valid position per author
  const authorPositions = new Map(); // lowerHandle -> { command, reason, createdAt, authorDisplay }
  const invalidBlocks = [];
  const communitySignals = [];

  for (const c of sortedComments) {
    const parsed = parsePositionCommand(c.body);
    if (!parsed) continue;
    const lower = trackHandle(c.author);
    const authorDisplay = displayByLower.get(lower) || lower;

    const isSeatHolder = seatMemberMap.has(lower);
    const isStewardMaintainer = !isBootstrap && maintainerSet.has(lower);
    const isRing1 = isSeatHolder || isStewardMaintainer;

    if (!isRing1) {
      communitySignals.push({
        author: authorDisplay,
        command: parsed.command,
        reason: parsed.reason,
        createdAt: c.createdAt
      });
      continue;
    }

    if (parsed.command === 'invalid-block') {
      invalidBlocks.push({ author: authorDisplay, createdAt: c.createdAt });
      continue;
    }

    if (parsed.command === 'withdraw-block') {
      const prev = authorPositions.get(lower);
      if (prev && prev.command === 'block') {
        authorPositions.delete(lower);
      }
      continue;
    }

    // In full mode, a non-seat maintainer may cast a stewardship /block, not a chapter /consent
    if (!isSeatHolder && isStewardMaintainer && parsed.command !== 'block') {
      communitySignals.push({
        author: authorDisplay,
        command: parsed.command,
        reason: parsed.reason,
        createdAt: c.createdAt,
        note: 'Non-seat maintainer consent/stand-aside is recorded as input only'
      });
      continue;
    }

    authorPositions.set(lower, {
      command: parsed.command,
      reason: parsed.reason,
      createdAt: c.createdAt,
      authorDisplay
    });
  }

  // Collapse co-lead positions into seats + collect maintainer stewardship blocks
  const consents = [];
  const standAsides = [];
  const blocks = [];

  for (const seat of seats) {
    const memberPos = seat.members
      .map((m) => ({ member: m, pos: authorPositions.get(m) }))
      .filter((entry) => Boolean(entry.pos));

    const seatBlocks = memberPos.filter((e) => e.pos.command === 'block');
    const seatConsents = memberPos.filter((e) => e.pos.command === 'consent');
    const seatStandAsides = memberPos.filter((e) => e.pos.command === 'stand-aside');

    for (const sa of seatStandAsides) {
      standAsides.push({
        seat: seat.seatId,
        author: sa.pos.authorDisplay,
        reason: sa.pos.reason,
        createdAt: sa.pos.createdAt
      });
    }

    if (seatBlocks.length > 0) {
      // Earliest unresolved block on this seat determines block age; list all blocking co-leads
      const sortedBlocks = [...seatBlocks].sort((a, b) => Date.parse(a.pos.createdAt) - Date.parse(b.pos.createdAt));
      blocks.push({
        seat: seat.seatId,
        author: sortedBlocks.map((b) => b.pos.authorDisplay).join(', '),
        reason: sortedBlocks.map((b) => b.pos.reason).join('; '),
        createdAt: sortedBlocks[0].pos.createdAt
      });
    } else if (seatConsents.length > 0) {
      consents.push({
        seat: seat.seatId,
        author: seatConsents.map((c) => c.pos.authorDisplay).join(', '),
        createdAt: seatConsents[seatConsents.length - 1].pos.createdAt
      });
    }
  }

  // Non-seat maintainer stewardship blocks in full mode
  if (!isBootstrap) {
    for (const [lower, pos] of authorPositions.entries()) {
      if (pos.command === 'block' && !seatMemberMap.has(lower) && maintainerSet.has(lower)) {
        blocks.push({
          seat: `maintainer:@${pos.authorDisplay}`,
          author: pos.authorDisplay,
          reason: pos.reason,
          createdAt: pos.createdAt
        });
      }
    }
  }

  const baseResult = {
    decisionType,
    isBootstrap,
    baseDays,
    extensionDays: EXTENSION_DAYS,
    seatsCount: seats.length,
    dormantSeats: seats.filter((s) => s.dormant).map((s) => s.seatId),
    activeSeatsCount: activeSeatsForMin.length,
    minConsents,
    consents,
    standAsides,
    blocks,
    invalidBlocks,
    communitySignals
  };

  if (!fcpStartedAt) {
    return {
      ...baseResult,
      state: 'pending',
      phase: 'awaiting-fcp-start',
      fcpLabel: null,
      clockReset: false,
      extended: false,
      elapsedDays: 0,
      blockTimedOut: false,
      description: 'Waiting for maintainer to apply fcp:active and start FCP'
    };
  }

  const startMs = Date.parse(fcpStartedAt);
  const subMs = substantiveCommitAt ? Date.parse(substantiveCommitAt) : NaN;
  const clockReset = Number.isFinite(subMs) && Number.isFinite(startMs) && subMs > startMs;
  const effectiveStartIso = clockReset ? new Date(subMs).toISOString() : fcpStartedAt;
  const elapsedDays = daysBetween(now, effectiveStartIso);

  if (blocks.length > 0) {
    const oldestBlockDays = Math.max(...blocks.map((b) => daysBetween(now, b.createdAt)));
    const blockTimedOut = oldestBlockDays >= BLOCK_TIMEOUT_DAYS;
    return {
      ...baseResult,
      state: 'failure',
      phase: blockTimedOut ? 'blocked-expired' : 'blocked',
      fcpLabel: 'fcp:blocked',
      clockReset,
      extended: false,
      elapsedDays,
      blockTimedOut,
      description: blockTimedOut
        ? `Blocked: ${blocks.length} unresolved block(s) open >= ${BLOCK_TIMEOUT_DAYS} days (close PR as draft)`
        : `Blocked: ${blocks.length} unresolved Ring 1 block(s)`
    };
  }

  const minMet = minConsents > 0 && consents.length >= minConsents;

  if (elapsedDays < baseDays) {
    const remaining = Math.ceil(baseDays - elapsedDays);
    return {
      ...baseResult,
      state: 'pending',
      phase: 'active',
      fcpLabel: 'fcp:active',
      clockReset,
      extended: false,
      elapsedDays,
      blockTimedOut: false,
      description: `FCP active: ${consents.length}/${minConsents} consents, ${remaining}d remaining`
    };
  }

  if (minMet) {
    return {
      ...baseResult,
      state: 'success',
      phase: 'passed',
      fcpLabel: 'fcp:passed',
      clockReset,
      extended: false,
      elapsedDays,
      blockTimedOut: false,
      description: `FCP passed: ${consents.length}/${minConsents} consents, 0 unresolved blocks`
    };
  }

  if (elapsedDays < baseDays + EXTENSION_DAYS) {
    const remainingExt = Math.ceil(baseDays + EXTENSION_DAYS - elapsedDays);
    return {
      ...baseResult,
      state: 'pending',
      phase: 'extended',
      fcpLabel: 'fcp:extended',
      clockReset,
      extended: true,
      elapsedDays,
      blockTimedOut: false,
      description: `FCP extended (+7d): ${consents.length}/${minConsents} consents, ${remainingExt}d left`
    };
  }

  return {
    ...baseResult,
    state: 'failure',
    phase: 'insufficient-participation',
    fcpLabel: null,
    clockReset,
    extended: true,
    elapsedDays,
    blockTimedOut: false,
    description: `FCP closed without minimum participation (${consents.length}/${minConsents} consents after +7d extension)`
  };
}

export function findStickyComment(existingComments = [], botLogins = STICKY_BOT_LOGINS) {
  return existingComments.find(
    (c) => botLogins.has(c?.user?.login || '') && String(c?.body || '').includes(STICKY_MARKER)
  ) || null;
}

export function parseStickyState(body) {
  const text = String(body || '');
  const match = text.match(/<!-- laborethics-consent-gate-state:(\{[^\n]*\}) -->/);
  if (!match) return null;
  try {
    const parsed = JSON.parse(match[1]);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function maxIso(a, b) {
  if (!a) return b || null;
  if (!b) return a;
  return Date.parse(a) >= Date.parse(b) ? a : b;
}

export function resolveSubstantivePush({
  fcpStartedAt,
  headSha,
  prevState = null,
  changedBriefFiles = false,
  compareFailed = false,
  fallbackCommitAt = null,
  now = new Date().toISOString()
} = {}) {
  const nowIso = new Date(now).toISOString();
  const sameFcp = Boolean(fcpStartedAt && prevState && prevState.fcpStartedAt === fcpStartedAt);
  let substantivePushAt = sameFcp ? (prevState.substantivePushAt || null) : null;

  if (fcpStartedAt && sameFcp && prevState.lastSeenSha && headSha && prevState.lastSeenSha !== headSha) {
    if (compareFailed || changedBriefFiles) {
      substantivePushAt = nowIso;
    }
  }

  return {
    substantivePushAt,
    substantiveCommitAt: maxIso(fallbackCommitAt, substantivePushAt),
    nextState: {
      fcpStartedAt: fcpStartedAt || null,
      lastSeenSha: headSha || null,
      substantivePushAt
    }
  };
}

export function renderStickyComment(ev, { prNumber = null, repo = '', state = null } = {}) {
  const modeLabel = ev.isBootstrap
    ? 'Bootstrap interim council (< 3 active state chapters)'
    : 'Chapter council (1 seat per active state chapter)';

  const lines = [
    STICKY_MARKER,
    `### Consent Gate Status${prNumber ? ` — PR #${prNumber}` : ''}`,
    '',
    `- **Decision type:** \`${ev.decisionType}\` (${ev.baseDays}-day FCP, +${ev.extensionDays}-day single extension)`,
    `- **Council mode:** ${modeLabel}`,
    `- **Verdict:** **${ev.state.toUpperCase()}** (\`${ev.phase}\`) — ${ev.description}`,
    `- **Elapsed:** ${ev.elapsedDays.toFixed(1)} days${ev.clockReset ? ' (clock reset after substantive brief commit)' : ''}`,
    `- **Ring 1 tally:** ${ev.consents.length} / ${ev.minConsents} minimum consents · ${ev.standAsides.length} stand-aside(s) · ${ev.blocks.length} unresolved block(s)`
  ];

  if (ev.dormantSeats.length > 0) {
    lines.push(`- **Dormant seats (>90d inactive, excluded from minimum):** ${ev.dormantSeats.join(', ')}`);
  }

  if (ev.consents.length > 0) {
    lines.push('', '#### Consents');
    for (const c of ev.consents) {
      lines.push(`- \`${c.seat}\` (@${c.author})`);
    }
  }

  if (ev.standAsides.length > 0) {
    lines.push('', '#### Stand-Asides (Recorded Concerns)');
    for (const s of ev.standAsides) {
      lines.push(`- \`${s.seat}\` (@${s.author})${s.reason ? `: ${s.reason}` : ''}`);
    }
  }

  if (ev.blocks.length > 0) {
    lines.push('', '#### Unresolved Blocks');
    for (const b of ev.blocks) {
      lines.push(`- \`${b.seat}\` (@${b.author}): ${b.reason}`);
    }
    if (ev.blockTimedOut) {
      lines.push('', `> One or more blocks have remained unresolved for >= ${BLOCK_TIMEOUT_DAYS} days. Per \`decisions/README.md\`, close this PR as \`draft\`.`);
    }
  }

  if (ev.invalidBlocks.length > 0) {
    lines.push('', '#### Ignored `/block` Commands (Reason Required)');
    for (const inv of ev.invalidBlocks) {
      lines.push(`- @${inv.author} posted \`/block\` without a reason. Include a valid ground and explanation.`);
    }
  }

  if (ev.communitySignals.length > 0) {
    lines.push('', '#### Community Input (Not Counted Toward Decision)');
    for (const sig of ev.communitySignals) {
      lines.push(`- @${sig.author} (\`/${sig.command}\`)${sig.reason ? `: ${sig.reason}` : ''}`);
    }
  }

  if (repo) {
    lines.push('', `_Evaluated for \`${repo}\` using Ring 1 team membership._`);
  }

  if (state) {
    lines.push('', `${STICKY_STATE_PREFIX}${JSON.stringify(state)} -->`);
  }

  return lines.join('\n');
}

function base64Url(input) {
  return Buffer.from(input).toString('base64url');
}

export function mintGitHubAppJwt({ appId, privateKeyPem, nowSec = Math.floor(Date.now() / 1000) }) {
  if (!appId || !privateKeyPem) {
    throw new Error('mintGitHubAppJwt requires appId and privateKeyPem.');
  }
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = base64Url(JSON.stringify({
    iat: nowSec - 60,
    exp: nowSec + 540,
    iss: String(appId)
  }));
  const unsigned = `${header}.${payload}`;
  const signer = createSign('RSA-SHA256');
  signer.update(unsigned);
  signer.end();
  const signature = signer.sign(privateKeyPem).toString('base64url');
  return `${unsigned}.${signature}`;
}

/* ---------------- GitHub REST API client (used only by CLI run()) ---------------- */

async function ghApi(path, { method = 'GET', token, body = undefined, allow404 = false } = {}) {
  const res = await fetch(`https://api.github.com${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'laborethics-consent-gate',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {})
    },
    body: body !== undefined ? JSON.stringify(body) : undefined
  });

  if (allow404 && res.status === 404) return null;
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`GitHub API ${method} ${path} failed (${res.status}): ${text}`);
  }
  if (res.status === 204) return null;
  return res.json();
}

async function ghPaginate(path, token) {
  const items = [];
  const sep = path.includes('?') ? '&' : '?';
  for (let page = 1; page <= 20; page += 1) {
    const chunk = await ghApi(`${path}${sep}per_page=100&page=${page}`, { token });
    if (!Array.isArray(chunk) || chunk.length === 0) break;
    items.push(...chunk);
    if (chunk.length < 100) break;
  }
  return items;
}

async function fetchInstallationToken(repo, appId, privateKeyPem) {
  const jwt = mintGitHubAppJwt({ appId, privateKeyPem });
  const inst = await ghApi(`/repos/${repo}/installation`, { token: jwt });
  const access = await ghApi(`/app/installations/${inst.id}/access_tokens`, {
    method: 'POST',
    token: jwt
  });
  return access.token;
}

async function fetchJsonAtRef(repo, filePath, ref, token) {
  const data = await ghApi(`/repos/${repo}/contents/${encodeURIComponent(filePath).replace(/%2F/g, '/')}?ref=${encodeURIComponent(ref)}`, {
    token,
    allow404: true
  });
  if (!data || !data.content) return null;
  try {
    return JSON.parse(Buffer.from(data.content, 'base64').toString('utf8'));
  } catch {
    return null;
  }
}

async function detectChangedPacksForPr(repo, pr, token) {
  const files = await ghPaginate(`/repos/${repo}/pulls/${pr.number}/files`, token);
  const bySlug = new Map();

  for (const f of files) {
    const m = f.filename.match(/^campaigns\/([a-z0-9-]+)\/(campaign|scoping)\.json$/);
    if (!m) continue;
    const [, slug, kind] = m;
    const entry = bySlug.get(slug) || { slug, baseStage: null, headStage: null };

    if (f.status !== 'added') {
      const baseJson = await fetchJsonAtRef(repo, f.filename, pr.base.sha, token);
      if (baseJson) {
        entry.baseStage = kind === 'scoping' ? 'scoping' : (baseJson.stage || (baseJson.status === 'draft' ? 'draft' : 'ready'));
      }
    }
    if (f.status !== 'removed') {
      const headJson = await fetchJsonAtRef(repo, f.filename, pr.head.sha, token);
      if (headJson) {
        entry.headStage = kind === 'scoping' ? 'scoping' : (headJson.stage || (headJson.status === 'draft' ? 'draft' : 'ready'));
      }
    }
    bySlug.set(slug, entry);
  }

  return [...bySlug.values()];
}

async function postCommitStatus(repo, sha, { state, description }, token) {
  const truncated = String(description || '').slice(0, 140);
  await ghApi(`/repos/${repo}/statuses/${sha}`, {
    method: 'POST',
    token,
    body: {
      state,
      context: 'consent-gate',
      description: truncated
    }
  });
}

async function fetchRing1Teams(owner, appToken) {
  const teams = await ghPaginate(`/orgs/${owner}/teams`, appToken);
  const chapters = {};
  let maintainers = [];
  let policyReviewers = [];

  for (const team of teams) {
    const slug = String(team.slug || '').toLowerCase();
    if (slug === 'maintainers') {
      const members = await ghPaginate(`/orgs/${owner}/teams/${slug}/members`, appToken);
      maintainers = members.map((m) => m.login);
    } else if (slug === 'policy-reviewers') {
      const members = await ghPaginate(`/orgs/${owner}/teams/${slug}/members`, appToken);
      policyReviewers = members.map((m) => m.login);
    } else {
      const chMatch = slug.match(/^chapter-us-([a-z]{2})$/);
      if (chMatch) {
        const region = `US-${chMatch[1].toUpperCase()}`;
        const members = await ghPaginate(`/orgs/${owner}/teams/${slug}/members`, appToken);
        chapters[region] = members.map((m) => m.login);
      }
    }
  }

  return { chapters, maintainers, policyReviewers };
}

async function findFcpDates(repo, prNumber, token) {
  const events = await ghPaginate(`/repos/${repo}/issues/${prNumber}/events`, token);
  let fcpStartedAt = null;
  for (const ev of events) {
    if (ev.event === 'labeled' && ev.label?.name === 'fcp:active') {
      fcpStartedAt = ev.created_at;
    }
  }

  let substantiveCommitAt = null;
  if (fcpStartedAt) {
    const commits = await ghPaginate(`/repos/${repo}/pulls/${prNumber}/commits`, token);
    const startMs = Date.parse(fcpStartedAt);
    for (const c of commits) {
      const commitDate = c.commit?.committer?.date || c.commit?.author?.date;
      if (!commitDate || Date.parse(commitDate) <= startMs) continue;
      const detail = await ghApi(`/repos/${repo}/commits/${c.sha}`, { token });
      const touchesBrief = (detail.files || []).some((f) => /^campaigns\/[a-z0-9-]+\/(campaign|scoping)\.json$/.test(f.filename));
      if (touchesBrief) {
        if (!substantiveCommitAt || Date.parse(commitDate) > Date.parse(substantiveCommitAt)) {
          substantiveCommitAt = commitDate;
        }
      }
    }
  }

  return { fcpStartedAt, substantiveCommitAt };
}

async function fetchRecentActivityByUser(repo, token) {
  const since = new Date(Date.now() - DORMANT_DAYS * MS_PER_DAY).toISOString();
  const comments = await ghPaginate(`/repos/${repo}/issues/comments?since=${encodeURIComponent(since)}`, token);
  const lastActivity = {};
  for (const c of comments) {
    const login = c.user?.login;
    if (!login || !c.created_at) continue;
    if (!lastActivity[login] || Date.parse(c.created_at) > Date.parse(lastActivity[login])) {
      lastActivity[login] = c.created_at;
    }
  }
  return lastActivity;
}

async function upsertStickyComment(repo, prNumber, existingComments, body, token) {
  const sticky = findStickyComment(existingComments);
  if (sticky) {
    await ghApi(`/repos/${repo}/issues/comments/${sticky.id}`, {
      method: 'PATCH',
      token,
      body: { body }
    });
  } else {
    await ghApi(`/repos/${repo}/issues/${prNumber}/comments`, {
      method: 'POST',
      token,
      body: { body }
    });
  }
}

async function syncFcpLabels(repo, prNumber, currentLabels, targetFcpLabel, token) {
  for (const lbl of FCP_LABELS) {
    if (lbl !== targetFcpLabel && currentLabels.includes(lbl)) {
      await ghApi(`/repos/${repo}/issues/${prNumber}/labels/${encodeURIComponent(lbl)}`, {
        method: 'DELETE',
        token,
        allow404: true
      });
    }
  }
  if (targetFcpLabel && !currentLabels.includes(targetFcpLabel)) {
    await ghApi(`/repos/${repo}/issues/${prNumber}/labels`, {
      method: 'POST',
      token,
      body: { labels: [targetFcpLabel] }
    });
  }
}

async function processPullRequest(repo, pr, { githubToken, appId, privateKeyPem }) {
  const labels = (pr.labels || []).map((l) => l.name);
  const changedPacks = await detectChangedPacksForPr(repo, pr, githubToken);

  const stageCheck = detectRequiredStageLabel(changedPacks, labels);
  if (!stageCheck.ok) {
    await postCommitStatus(
      repo,
      pr.head.sha,
      { state: 'failure', description: stageCheck.violations[0] },
      githubToken
    );
    return;
  }

  const gate = requiresConsentGate({ labels, stageTransitions: stageCheck.violations.length ? [] : changedPacks });
  if (!gate.required) {
    await postCommitStatus(
      repo,
      pr.head.sha,
      { state: 'success', description: gate.reason },
      githubToken
    );
    return;
  }

  if (!appId || !privateKeyPem) {
    await postCommitStatus(
      repo,
      pr.head.sha,
      { state: 'pending', description: 'Waiting for CONSENT_APP_ID and CONSENT_APP_PRIVATE_KEY secrets' },
      githubToken
    );
    return;
  }

  const [owner] = repo.split('/');
  const appToken = await fetchInstallationToken(repo, appId, privateKeyPem);
  const { chapters, maintainers, policyReviewers } = await fetchRing1Teams(owner, appToken);
  const { fcpStartedAt, substantiveCommitAt: fallbackCommitAt } = await findFcpDates(repo, pr.number, githubToken);
  const lastActivityByUser = await fetchRecentActivityByUser(repo, githubToken);
  const rawComments = await ghPaginate(`/repos/${repo}/issues/${pr.number}/comments`, githubToken);

  const prevSticky = findStickyComment(rawComments);
  const prevState = parseStickyState(prevSticky?.body);
  let changedBriefFiles = false;
  let compareFailed = false;
  if (fcpStartedAt && prevState?.fcpStartedAt === fcpStartedAt && prevState.lastSeenSha && prevState.lastSeenSha !== pr.head.sha) {
    const compare = await ghApi(
      `/repos/${repo}/compare/${encodeURIComponent(prevState.lastSeenSha)}...${encodeURIComponent(pr.head.sha)}`,
      { token: githubToken, allow404: true }
    );
    if (!compare) {
      compareFailed = true;
    } else {
      changedBriefFiles = (compare.files || []).some((f) => BRIEF_FILE_RE.test(f.filename));
    }
  }
  const resolved = resolveSubstantivePush({
    fcpStartedAt,
    headSha: pr.head.sha,
    prevState,
    changedBriefFiles,
    compareFailed,
    fallbackCommitAt
  });

  const mappedComments = rawComments.map((c) => ({
    id: c.id,
    author: c.user?.login || '',
    body: c.body || '',
    createdAt: c.updated_at || c.created_at
  }));

  const evaluation = evaluateConsent({
    decisionType: gate.decisionType,
    fcpStartedAt,
    substantiveCommitAt: resolved.substantiveCommitAt,
    chapters,
    maintainers,
    policyReviewers,
    lastActivityByUser,
    comments: mappedComments
  });

  const stickyBody = renderStickyComment(evaluation, { prNumber: pr.number, repo, state: resolved.nextState });
  await upsertStickyComment(repo, pr.number, rawComments, stickyBody, githubToken);
  await syncFcpLabels(repo, pr.number, labels, evaluation.fcpLabel, githubToken);
  await postCommitStatus(
    repo,
    pr.head.sha,
    { state: evaluation.state, description: evaluation.description },
    githubToken
  );
}

async function run() {
  const eventName = process.env.GITHUB_EVENT_NAME || '';
  const eventPath = process.env.GITHUB_EVENT_PATH || '';
  const repo = process.env.GITHUB_REPOSITORY || '';
  const githubToken = process.env.GITHUB_TOKEN || '';
  const appId = process.env.CONSENT_APP_ID || '';
  const privateKeyPem = process.env.CONSENT_APP_PRIVATE_KEY || '';

  if (!repo || !githubToken) {
    throw new Error('Missing GITHUB_REPOSITORY or GITHUB_TOKEN.');
  }

  const event = eventPath ? JSON.parse(readFileSync(eventPath, 'utf8')) : {};
  const prs = [];

  if (eventName === 'pull_request_target' && event.pull_request) {
    prs.push(event.pull_request);
  } else if (eventName === 'issue_comment') {
    if (!event.issue?.pull_request) return;
    const pr = await ghApi(`/repos/${repo}/pulls/${event.issue.number}`, { token: githubToken });
    prs.push(pr);
  } else if (eventName === 'schedule' || eventName === 'workflow_dispatch') {
    const openPrs = await ghPaginate(`/repos/${repo}/pulls?state=open`, githubToken);
    for (const pr of openPrs) {
      const hasRelevantLabel = (pr.labels || []).some(
        (l) => DECISION_LABELS.includes(l.name) || FCP_LABELS.includes(l.name)
      );
      if (hasRelevantLabel) prs.push(pr);
    }
  } else {
    return;
  }

  for (const pr of prs) {
    await processPullRequest(repo, pr, { githubToken, appId, privateKeyPem });
  }
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) {
  run().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
