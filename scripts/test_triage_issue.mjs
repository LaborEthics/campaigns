/* Runs the issue intake check in scripts/triage_issue.mjs against the shared receipt-check case
   table in scripts/fixtures/receipt_check_cases.json.

   The table is a byte-for-byte copy of tests/fixtures/receipt_check_cases.json in
   laborethics/LaborEthics, where the website's own receipt checks (public/receipt-checks.js) are
   tested against it. Change both copies together. Each test prints the SHA-256 of its copy so
   the two can be compared.

   Run from the repository root, no install needed:
       node scripts/test_triage_issue.mjs

   Triage does not match the website checks everywhere. Where the two differ today, this test
   states what triage does instead of failing, so that changing either side is a decision and
   not an accident:
     - Triage always wants an https:// source. It has no requireLink option.
     - Triage sees a linkedin.com/in/ address only when it has a scheme.
     - Triage has no exemptEmailDomains option. It leaves this project's own contact domain alone.
     - Triage has no check for HTML markup or javascript: links.
     - Triage has no check for excerpts joined with an ellipsis.
   The table's safeHttpsUrl, isValidIsoDate and redactContacts sections have no counterpart in
   triage and are not run here. */

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { SHORTENER_HOSTS, inspectIssueContent } from './triage_issue.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const tableBytes = readFileSync(join(HERE, 'fixtures', 'receipt_check_cases.json'));
const table = JSON.parse(tableBytes.toString('utf8'));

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

/* Triage reports each problem as a checklist sentence. The table names problems by code. */
const PROBLEM_CODES = [
  ['needs-https', /^Add at least one/],
  ['http-only', /^Replace `http:\/\/`/],
  ['shortener', /^Replace shortened/],
  ['linkedin', /linkedin\.com\/in\//],
  ['contact', /email addresses or phone numbers/]
];
function codeOf(problem) {
  const hit = PROBLEM_CODES.find(([, wording]) => wording.test(problem));
  assert.ok(hit, `triage reported a problem this test has no code for: ${problem}`);
  return hit[0];
}

/* The workflow passes a missing issue body as an empty string, and so does this. */
function triage(text) {
  const result = inspectIssueContent('', text || '');
  assert.deepEqual(Object.keys(result), ['ok', 'problems', 'httpsUrls'], 'return shape');
  assert.equal(result.ok, result.problems.length === 0, 'ok is true exactly when problems is empty');
  return { ok: result.ok, codes: result.problems.map(codeOf), httpsUrls: result.httpsUrls };
}

const FULL_SOURCE = 'https://terms.example.org/candidate-terms';

const ALWAYS_WANTS_A_LINK = 'triage always wants an https:// source (no requireLink option)';
const NEEDS_A_SCHEME = 'triage sees a linkedin.com/in/ address only when it has a scheme';
const NO_EXEMPT_OPTION = 'triage has no exemptEmailDomains option';

/* What triage does today for the table cases it answers differently, by case name. */
const KNOWN_DIFFERENCES = {
  inspect: {
    'no link, link optional': { why: ALWAYS_WANTS_A_LINK, ok: false, codes: ['needs-https'] },
    'http link only, link optional': { why: ALWAYS_WANTS_A_LINK, ok: false, codes: ['needs-https', 'http-only'] },
    'everything wrong at once, link optional': {
      why: ALWAYS_WANTS_A_LINK,
      ok: false,
      codes: ['needs-https', 'shortener', 'linkedin', 'contact']
    },
    'profile address typed without a scheme': { why: NEEDS_A_SCHEME, ok: true, codes: [] },
    'www profile address typed without a scheme': { why: NEEDS_A_SCHEME, ok: false, codes: ['needs-https'] },
    'profile address without a scheme inside another address': { why: NEEDS_A_SCHEME, ok: true, codes: [] },
    'caller exempts its own published contact domain': { why: NO_EXEMPT_OPTION, ok: false, codes: ['contact'] }
  },
  isPersonalLinkedin: {
    'profile address without a scheme': { why: NEEDS_A_SCHEME, reported: false },
    'www profile address without a scheme': { why: NEEDS_A_SCHEME, reported: false }
  }
};

test('case table has the sections this test reads', () => {
  assert.ok(Array.isArray(table.shortenerHosts) && table.shortenerHosts.length > 0, 'shortenerHosts');
  for (const section of ['inspect', 'isPersonalLinkedin', 'hasUnsafeMarkup', 'hasEllipsisSplice']) {
    assert.ok(Array.isArray(table[section]) && table[section].length > 0, `missing or empty section "${section}"`);
  }
});

test('every known difference names a case in the table', () => {
  for (const [section, entries] of Object.entries(KNOWN_DIFFERENCES)) {
    const names = new Set(table[section].map((c) => c.name));
    const stale = Object.keys(entries).filter((name) => !names.has(name));
    assert.deepEqual(stale, [], `KNOWN_DIFFERENCES.${section} names cases the table no longer has`);
  }
});

test('SHORTENER_HOSTS matches the table, and every host is reported over https and http', () => {
  assert.deepEqual([...SHORTENER_HOSTS].sort(), [...table.shortenerHosts].sort());
  for (const host of table.shortenerHosts) {
    for (const scheme of ['https', 'http']) {
      const short = `${scheme}://${host}/specimen`;
      assert.deepEqual(triage(short).codes, ['needs-https', 'shortener'], `${short} alone`);
      const beside = triage(`${short} and ${FULL_SOURCE}`);
      assert.deepEqual(beside.codes, ['shortener'], `${short} beside a full source`);
      assert.deepEqual(beside.httpsUrls, [FULL_SOURCE], `${short} beside a full source`);
    }
  }
});

for (const c of table.inspect) {
  const known = KNOWN_DIFFERENCES.inspect[c.name];
  test(`inspect: ${c.name}${known ? ' (known difference)' : ''}`, () => {
    const result = triage(c.text);
    const got = { ok: result.ok, codes: result.codes };
    const tableSays = { ok: c.expect.ok, codes: c.expect.codes };
    if (known) {
      assert.deepEqual(got, { ok: known.ok, codes: known.codes }, `stated triage behaviour: ${known.why}`);
      assert.notDeepEqual(got, tableSays, 'triage now agrees with the table: remove this entry from KNOWN_DIFFERENCES');
    } else {
      assert.deepEqual(got, tableSays);
    }
    assert.deepEqual(result.httpsUrls, c.expect.httpsUrls || [], 'httpsUrls');
  });
}

test('triage reads the issue title the same way as the body', () => {
  for (const c of table.inspect) {
    const text = c.text || '';
    assert.deepEqual(inspectIssueContent(text, ''), inspectIssueContent('', text), c.name);
  }
});

for (const c of table.isPersonalLinkedin) {
  const known = KNOWN_DIFFERENCES.isPersonalLinkedin[c.name];
  test(`isPersonalLinkedin: ${c.name}${known ? ' (known difference)' : ''}`, () => {
    const reported = triage(c.value).codes.includes('linkedin');
    if (known) {
      assert.equal(reported, known.reported, `stated triage behaviour: ${known.why}`);
      assert.notEqual(reported, c.expect, 'triage now agrees with the table: remove this entry from KNOWN_DIFFERENCES');
    } else {
      assert.equal(reported, c.expect);
    }
  });
}

/* Checks triage does not have. Each text the website checks would flag passes triage today
   once it carries an https:// source. */
function passesTriageWithASource(section) {
  const flagged = table[section].filter((c) => c.expect === true);
  assert.ok(flagged.length > 0, `no flagged case in ${section}`);
  for (const c of flagged) {
    assert.deepEqual(triage(`${c.text}\n${FULL_SOURCE}`).codes, [], `${section}: ${c.name}`);
  }
}

test('triage has no check for HTML markup or javascript: links', () => {
  passesTriageWithASource('hasUnsafeMarkup');
});

test('triage has no check for excerpts joined with an ellipsis', () => {
  passesTriageWithASource('hasEllipsisSplice');
});

test('triage leaves this project\'s own contact domain alone', () => {
  // Not in the shared table: the website checks name no project, so their caller passes this
  // domain in exemptEmailDomains. Any other domain here is a personal address to triage.
  assert.deepEqual(triage(`Questions go to contact@laborethics.org. Terms: ${FULL_SOURCE}`).codes, []);
  assert.deepEqual(triage(`Questions go to contact@mail.laborethics.org. Terms: ${FULL_SOURCE}`).codes, ['contact']);
});

if (failures.length) {
  console.error(`\n${failures.length} issue triage test(s) FAILED:\n  - ${failures.join('\n  - ')}`);
  console.error(`\n${passed} passed, ${failures.length} failed.`);
  process.exit(1);
}
console.log(`Case table sha256: ${createHash('sha256').update(tableBytes).digest('hex')}`);
console.log(`All ${passed} issue triage tests passed.`);
