/* Unit tests for scripts/consent_gate.mjs (zero external dependencies).
   Uses made-up contributor handles only.

   Run from the campaigns repository root:
       node scripts/test_consent_gate.mjs */

import assert from 'node:assert/strict';
import { createVerify, generateKeyPairSync } from 'node:crypto';

import {
  STICKY_MARKER,
  detectRequiredStageLabel,
  evaluateConsent,
  findStickyComment,
  mintGitHubAppJwt,
  parsePositionCommand,
  parseStickyState,
  renderStickyComment,
  requiresConsentGate,
  resolveSubstantivePush
} from './consent_gate.mjs';

let passed = 0;
const failures = [];
function test(name, fn) {
  try {
    fn();
    passed += 1;
  } catch (err) {
    failures.push(`${name}\n      ${String(err.message).split('\n').join('\n      ')}`);
  }
}

/* 1. Command parsing */
test('parsePositionCommand parses leading commands and rejects empty /block or indented commands', () => {
  assert.deepEqual(parsePositionCommand('/consent'), { command: 'consent', reason: '' });
  assert.deepEqual(parsePositionCommand('\n\n/stand-aside Keep monitoring NY'), {
    command: 'stand-aside',
    reason: 'Keep monitoring NY'
  });
  assert.deepEqual(parsePositionCommand('/block Cite CA DIR statute $(rm -rf /)'), {
    command: 'block',
    reason: 'Cite CA DIR statute $(rm -rf /)'
  });
  assert.deepEqual(parsePositionCommand('/block   '), { command: 'invalid-block', reason: '' });
  assert.deepEqual(parsePositionCommand('/withdraw-block fixed in commit 2'), {
    command: 'withdraw-block',
    reason: 'fixed in commit 2'
  });
  assert.equal(parsePositionCommand('Looks good!\n/consent'), null);
  assert.equal(parsePositionCommand('  /consent'), null);
  assert.equal(parsePositionCommand(''), null);
});

/* 2. Stage-transition label checks */
test('detectRequiredStageLabel enforces decision:* labels for stage moves and allows D0 edits', () => {
  assert.equal(detectRequiredStageLabel([], []).ok, true);
  assert.equal(
    detectRequiredStageLabel([{ slug: 'human-review-first', baseStage: 'ready', headStage: 'ready' }], []).ok,
    true
  );

  const missingPromo = detectRequiredStageLabel(
    [{ slug: 'honest-pay-ranges', baseStage: 'draft', headStage: 'ready' }],
    ['decision:correction']
  );
  assert.equal(missingPromo.ok, false);
  assert.match(missingPromo.violations[0], /decision:promotion/);
  assert.match(missingPromo.violations[0], /Fork contributors cannot apply labels/);

  assert.equal(
    detectRequiredStageLabel(
      [{ slug: 'ghost-jobs', baseStage: 'scoping', headStage: 'draft' }],
      ['decision:draft']
    ).ok,
    true
  );

  assert.equal(
    detectRequiredStageLabel(
      [{ slug: 'ghost-jobs', baseStage: null, headStage: 'scoping' }],
      ['decision:scoping']
    ).ok,
    true
  );

  assert.equal(
    detectRequiredStageLabel(
      [{ slug: 'human-review-first', baseStage: 'ready', headStage: 'draft' }],
      ['decision:pause']
    ).ok,
    true
  );
});

/* 3. Decision-type gating */
test('requiresConsentGate distinguishes ordinary PRs, emergency pauses, and FCP decisions', () => {
  assert.equal(requiresConsentGate({ labels: [] }).required, false);
  assert.equal(requiresConsentGate({ labels: ['decision:correction'] }).required, false);
  assert.equal(requiresConsentGate({ labels: ['decision:state-launch'] }).required, false);
  assert.equal(requiresConsentGate({ labels: ['decision:pause'] }).required, false);

  const permPause = requiresConsentGate({
    labels: ['decision:pause'],
    stageTransitions: [{ slug: 'human-review-first', baseStage: 'ready', headStage: 'draft' }]
  });
  assert.equal(permPause.required, true);
  assert.equal(permPause.baseDays, 14);

  const promo = requiresConsentGate({ labels: ['decision:promotion'] });
  assert.equal(promo.required, true);
  assert.equal(promo.baseDays, 14);

  const gov = requiresConsentGate({ labels: ['decision:governance'] });
  assert.equal(gov.required, true);
  assert.equal(gov.baseDays, 21);
});

/* 4. Bootstrap mode (< 3 active chapters) */
test('evaluateConsent runs bootstrap interim council when fewer than 3 active chapters exist', () => {
  const baseTime = '2026-12-01T12:00:00Z';
  const after14d = '2026-12-16T12:00:00Z';

  // Not started yet
  const awaiting = evaluateConsent({
    decisionType: 'decision:promotion',
    fcpStartedAt: null,
    now: baseTime,
    chapters: { 'US-NY': ['ny-lead-a'] },
    maintainers: ['maintainer-a'],
    policyReviewers: ['reviewer-a', 'reviewer-b']
  });
  assert.equal(awaiting.state, 'pending');
  assert.equal(awaiting.phase, 'awaiting-fcp-start');
  assert.equal(awaiting.isBootstrap, true);

  // Active FCP with Ring 2 /block ignored and Ring 1 consents tallied
  const active = evaluateConsent({
    decisionType: 'decision:promotion',
    fcpStartedAt: baseTime,
    now: '2026-12-10T12:00:00Z',
    chapters: { 'US-NY': ['ny-lead-a'] },
    maintainers: ['maintainer-a'],
    policyReviewers: ['reviewer-a', 'reviewer-b'],
    lastActivityByUser: {
      'maintainer-a': '2026-12-01T00:00:00Z',
      'reviewer-a': '2026-12-01T00:00:00Z',
      'reviewer-b': '2026-12-01T00:00:00Z'
    },
    comments: [
      { id: 1, author: 'outsider-a', body: '/block I do not like this', createdAt: '2026-12-02T00:00:00Z' },
      { id: 2, author: 'maintainer-a', body: '/consent', createdAt: '2026-12-03T00:00:00Z' },
      { id: 3, author: 'reviewer-a', body: '/consent', createdAt: '2026-12-04T00:00:00Z' },
      { id: 4, author: 'reviewer-b', body: '/consent', createdAt: '2026-12-05T00:00:00Z' },
      { id: 5, author: 'consent-bot', body: `${STICKY_MARKER}\n/block fake`, createdAt: '2026-12-05T01:00:00Z' }
    ]
  });
  assert.equal(active.state, 'pending');
  assert.equal(active.phase, 'active');
  assert.equal(active.fcpLabel, 'fcp:active');
  assert.equal(active.consents.length, 3);
  assert.equal(active.blocks.length, 0);
  assert.equal(active.communitySignals.length, 1);

  const passedEval = evaluateConsent({
    decisionType: 'decision:promotion',
    fcpStartedAt: baseTime,
    now: after14d,
    chapters: { 'US-NY': ['ny-lead-a'] },
    maintainers: ['maintainer-a'],
    policyReviewers: ['reviewer-a', 'reviewer-b'],
    lastActivityByUser: {
      'maintainer-a': '2026-12-01T00:00:00Z',
      'reviewer-a': '2026-12-01T00:00:00Z',
      'reviewer-b': '2026-12-01T00:00:00Z'
    },
    comments: [
      { id: 2, author: 'maintainer-a', body: '/consent', createdAt: '2026-12-03T00:00:00Z' },
      { id: 3, author: 'reviewer-a', body: '/consent', createdAt: '2026-12-04T00:00:00Z' },
      { id: 4, author: 'reviewer-b', body: '/consent', createdAt: '2026-12-05T00:00:00Z' }
    ]
  });
  assert.equal(passedEval.state, 'success');
  assert.equal(passedEval.phase, 'passed');
  assert.equal(passedEval.fcpLabel, 'fcp:passed');
});

/* 5. Full chapter council (>= 3 active chapters), co-lead collapse, dormancy, extension & blocks */
test('evaluateConsent enforces co-lead protective blocks, withdraw-block, maintainer block, and extensions', () => {
  const chapters = {
    'US-NY': ['ny-lead-a', 'ny-lead-b'],
    'US-CA': ['ca-lead'],
    'US-WA': ['wa-lead'],
    'US-OH': ['oh-dormant']
  };
  const activity = {
    'ny-lead-a': '2026-12-01T00:00:00Z',
    'ny-lead-b': '2026-12-01T00:00:00Z',
    'ca-lead': '2026-12-01T00:00:00Z',
    'wa-lead': '2026-12-01T00:00:00Z',
    'oh-dormant': '2026-07-01T00:00:00Z' // > 90 days before Dec 16
  };

  // Co-lead disagreement: ny-lead-a consents, ny-lead-b blocks -> seat blocked
  const coLeadBlocked = evaluateConsent({
    decisionType: 'decision:promotion',
    fcpStartedAt: '2026-12-01T00:00:00Z',
    now: '2026-12-16T00:00:00Z',
    chapters,
    maintainers: ['maintainer-a'],
    lastActivityByUser: activity,
    comments: [
      { id: 1, author: 'ny-lead-a', body: '/consent', createdAt: '2026-12-02T00:00:00Z' },
      { id: 2, author: 'ny-lead-b', body: '/block Missing NYSDOL P687 citation', createdAt: '2026-12-03T00:00:00Z' },
      { id: 3, author: 'ca-lead', body: '/consent', createdAt: '2026-12-04T00:00:00Z' },
      { id: 4, author: 'wa-lead', body: '/consent', createdAt: '2026-12-05T00:00:00Z' }
    ]
  });
  assert.equal(coLeadBlocked.isBootstrap, false);
  assert.deepEqual(coLeadBlocked.dormantSeats, ['US-OH']);
  assert.equal(coLeadBlocked.minConsents, 3);
  assert.equal(coLeadBlocked.state, 'failure');
  assert.equal(coLeadBlocked.fcpLabel, 'fcp:blocked');
  assert.equal(coLeadBlocked.blocks[0].seat, 'US-NY');

  // After ny-lead-b withdraws block -> 3 consents pass
  const withdrawn = evaluateConsent({
    decisionType: 'decision:promotion',
    fcpStartedAt: '2026-12-01T00:00:00Z',
    now: '2026-12-16T00:00:00Z',
    chapters,
    maintainers: ['maintainer-a'],
    lastActivityByUser: activity,
    comments: [
      { id: 1, author: 'ny-lead-a', body: '/consent', createdAt: '2026-12-02T00:00:00Z' },
      { id: 2, author: 'ny-lead-b', body: '/block Missing NYSDOL P687 citation', createdAt: '2026-12-03T00:00:00Z' },
      { id: 3, author: 'ca-lead', body: '/consent', createdAt: '2026-12-04T00:00:00Z' },
      { id: 4, author: 'wa-lead', body: '/consent', createdAt: '2026-12-05T00:00:00Z' },
      { id: 5, author: 'ny-lead-b', body: '/withdraw-block Citation added', createdAt: '2026-12-06T00:00:00Z' }
    ]
  });
  assert.equal(withdrawn.state, 'success');
  assert.equal(withdrawn.phase, 'passed');

  // Maintainer stewardship /block blocks in full mode; maintainer /consent is input only
  const maintBlocked = evaluateConsent({
    decisionType: 'decision:promotion',
    fcpStartedAt: '2026-12-01T00:00:00Z',
    now: '2026-12-16T00:00:00Z',
    chapters,
    maintainers: ['steward-a'],
    lastActivityByUser: activity,
    comments: [
      { id: 1, author: 'ny-lead-a', body: '/consent', createdAt: '2026-12-02T00:00:00Z' },
      { id: 2, author: 'ca-lead', body: '/consent', createdAt: '2026-12-04T00:00:00Z' },
      { id: 3, author: 'wa-lead', body: '/consent', createdAt: '2026-12-05T00:00:00Z' },
      { id: 4, author: 'steward-a', body: '/block Legal risk in section 2', createdAt: '2026-12-07T00:00:00Z' }
    ]
  });
  assert.equal(maintBlocked.state, 'failure');
  assert.equal(maintBlocked.blocks[0].seat, 'maintainer:@steward-a');

  // 7-day extension then failure if minimum not met
  const extended = evaluateConsent({
    decisionType: 'decision:promotion',
    fcpStartedAt: '2026-12-01T00:00:00Z',
    now: '2026-12-17T00:00:00Z',
    chapters,
    lastActivityByUser: activity,
    comments: [
      { id: 1, author: 'ny-lead-a', body: '/consent', createdAt: '2026-12-02T00:00:00Z' },
      { id: 2, author: 'ca-lead', body: '/stand-aside Prefer 10% cap', createdAt: '2026-12-03T00:00:00Z' }
    ]
  });
  assert.equal(extended.state, 'pending');
  assert.equal(extended.phase, 'extended');
  assert.equal(extended.fcpLabel, 'fcp:extended');
  assert.equal(extended.standAsides.length, 1);

  const expiredMin = evaluateConsent({
    decisionType: 'decision:promotion',
    fcpStartedAt: '2026-12-01T00:00:00Z',
    now: '2026-12-23T00:00:00Z',
    chapters,
    lastActivityByUser: activity,
    comments: [{ id: 1, author: 'ny-lead-a', body: '/consent', createdAt: '2026-12-02T00:00:00Z' }]
  });
  assert.equal(expiredMin.state, 'failure');
  assert.equal(expiredMin.phase, 'insufficient-participation');

  // Substantive commit resets clock
  const resetClock = evaluateConsent({
    decisionType: 'decision:promotion',
    fcpStartedAt: '2026-12-01T00:00:00Z',
    substantiveCommitAt: '2026-12-12T00:00:00Z',
    now: '2026-12-16T00:00:00Z',
    chapters,
    lastActivityByUser: activity,
    comments: [
      { id: 1, author: 'ny-lead-a', body: '/consent', createdAt: '2026-12-02T00:00:00Z' },
      { id: 2, author: 'ca-lead', body: '/consent', createdAt: '2026-12-04T00:00:00Z' },
      { id: 3, author: 'wa-lead', body: '/consent', createdAt: '2026-12-05T00:00:00Z' }
    ]
  });
  assert.equal(resetClock.clockReset, true);
  assert.equal(resetClock.state, 'pending');
  assert.equal(resetClock.phase, 'active');

  // 21-day governance window
  const govPending = evaluateConsent({
    decisionType: 'decision:governance',
    fcpStartedAt: '2026-12-01T00:00:00Z',
    now: '2026-12-18T00:00:00Z',
    chapters,
    lastActivityByUser: activity,
    comments: [
      { id: 1, author: 'ny-lead-a', body: '/consent', createdAt: '2026-12-02T00:00:00Z' },
      { id: 2, author: 'ca-lead', body: '/consent', createdAt: '2026-12-04T00:00:00Z' },
      { id: 3, author: 'wa-lead', body: '/consent', createdAt: '2026-12-05T00:00:00Z' }
    ]
  });
  assert.equal(govPending.state, 'pending');
  assert.equal(govPending.baseDays, 21);

  // 30-day block timeout + sticky rendering
  const timedOut = evaluateConsent({
    decisionType: 'decision:promotion',
    fcpStartedAt: '2026-12-01T00:00:00Z',
    now: '2027-01-05T00:00:00Z',
    chapters,
    lastActivityByUser: activity,
    comments: [
      { id: 1, author: 'ca-lead', body: '/block Unresolved statutory conflict', createdAt: '2026-12-02T00:00:00Z' },
      { id: 2, author: 'wa-lead', body: '/block', createdAt: '2026-12-03T00:00:00Z' }
    ]
  });
  assert.equal(timedOut.blockTimedOut, true);
  assert.equal(timedOut.invalidBlocks.length, 1);
  const md = renderStickyComment(timedOut, { prNumber: 12, repo: 'laborethics/campaigns' });
  assert.ok(md.startsWith(STICKY_MARKER));
  assert.match(md, /PR #12/);
  assert.match(md, /Unresolved Blocks/);
  assert.match(md, /Ignored `\/block` Commands/);
});

/* 6. GitHub App JWT minting */
test('mintGitHubAppJwt creates a valid RS256 token verifiable with the public key', () => {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
  });

  const jwt = mintGitHubAppJwt({ appId: '99999', privateKeyPem: privateKey, nowSec: 1700000000 });
  const parts = jwt.split('.');
  assert.equal(parts.length, 3);
  const [headerB64, payloadB64, sigB64] = parts;

  const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8'));
  const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
  assert.equal(header.alg, 'RS256');
  assert.equal(payload.iss, '99999');
  assert.equal(payload.exp - payload.iat, 600);

  const verifier = createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  assert.equal(verifier.verify(publicKey, Buffer.from(sigB64, 'base64url')), true);
});

/* 7. Sticky comment ownership & anti-backdating state */
test('findStickyComment ignores non-bot comments carrying STICKY_MARKER', () => {
  const spoofed = { id: 1, user: { login: 'someone-else' }, body: `${STICKY_MARKER}\nfake` };
  const bot = { id: 2, user: { login: 'github-actions[bot]' }, body: `${STICKY_MARKER}\nreal` };
  assert.equal(findStickyComment([spoofed]), null);
  assert.equal(findStickyComment([spoofed, bot])?.id, 2);
});

test('renderStickyComment and parseStickyState round-trip state and ignore corrupt markers', () => {
  const ev = evaluateConsent({
    decisionType: 'decision:promotion',
    fcpStartedAt: '2026-12-01T00:00:00Z',
    now: '2026-12-02T00:00:00Z',
    chapters: { 'US-NY': ['ny-lead'] },
    lastActivityByUser: { 'ny-lead': '2026-12-01T00:00:00Z' },
    comments: []
  });
  const state = {
    fcpStartedAt: '2026-12-01T00:00:00Z',
    lastSeenSha: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    substantivePushAt: '2026-12-02T00:00:00.000Z'
  };
  const md = renderStickyComment(ev, { prNumber: 7, repo: 'laborethics/campaigns', state });
  assert.ok(md.startsWith(STICKY_MARKER));
  assert.deepEqual(parseStickyState(md), state);
  assert.equal(parseStickyState(`${STICKY_MARKER}\nno state`), null);
  assert.equal(parseStickyState('<!-- laborethics-consent-gate-state:{not-json} -->'), null);
});

test('resolveSubstantivePush catches backdated brief pushes and fails closed on missing compare', () => {
  const prevState = {
    fcpStartedAt: '2026-12-01T00:00:00Z',
    lastSeenSha: '1111111111111111111111111111111111111111',
    substantivePushAt: null
  };
  const pushed = resolveSubstantivePush({
    fcpStartedAt: '2026-12-01T00:00:00Z',
    headSha: '2222222222222222222222222222222222222222',
    prevState,
    changedBriefFiles: true,
    fallbackCommitAt: '2025-01-01T00:00:00Z',
    now: '2026-12-13T12:00:00.000Z'
  });
  assert.equal(pushed.substantivePushAt, '2026-12-13T12:00:00.000Z');
  assert.equal(pushed.substantiveCommitAt, '2026-12-13T12:00:00.000Z');

  const forcePushed = resolveSubstantivePush({
    fcpStartedAt: '2026-12-01T00:00:00Z',
    headSha: '3333333333333333333333333333333333333333',
    prevState,
    compareFailed: true,
    now: '2026-12-14T00:00:00.000Z'
  });
  assert.equal(forcePushed.substantivePushAt, '2026-12-14T00:00:00.000Z');

  const docsOnly = resolveSubstantivePush({
    fcpStartedAt: '2026-12-01T00:00:00Z',
    headSha: '4444444444444444444444444444444444444444',
    prevState: pushed.nextState,
    changedBriefFiles: false,
    now: '2026-12-15T00:00:00.000Z'
  });
  assert.equal(docsOnly.substantivePushAt, '2026-12-13T12:00:00.000Z');

  const sameHead = resolveSubstantivePush({
    fcpStartedAt: '2026-12-01T00:00:00Z',
    headSha: docsOnly.nextState.lastSeenSha,
    prevState: docsOnly.nextState,
    changedBriefFiles: true,
    now: '2026-12-16T00:00:00.000Z'
  });
  assert.equal(sameHead.substantivePushAt, '2026-12-13T12:00:00.000Z');
});

if (failures.length) {
  console.error(`\n${failures.length} consent gate test(s) FAILED:\n  - ${failures.join('\n  - ')}`);
  console.error(`\n${passed} passed, ${failures.length} failed.`);
  process.exit(1);
}
console.log(`All ${passed} consent gate tests passed.`);
