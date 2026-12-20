/* Security hygiene checks for .github/workflows/*.yml in laborethics/campaigns.
   Zero external dependencies (Node 22+).

   Run from the campaigns repository root:
       node scripts/test_workflow_hygiene.mjs */

import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const WORKFLOWS_DIR = join(ROOT, '.github', 'workflows');

const indentOf = (line) => line.length - line.trimStart().length;
const isBlankOrComment = (line) => /^\s*(#.*)?$/.test(line);

function stepAround(lines, index) {
  let start = index;
  while (start > 0 && !/^\s*- /.test(lines[start])) start -= 1;
  const indent = indentOf(lines[start]);
  let end = start + 1;
  while (end < lines.length && (isBlankOrComment(lines[end]) || indentOf(lines[end]) > indent)) end += 1;
  return lines.slice(start, end);
}

function parseRunScripts(text) {
  const lines = text.split('\n');
  const scripts = [];
  const bodyLines = new Set();
  lines.forEach((line, index) => {
    const run = /^(\s*(?:- )?)run:\s*(.*)$/.exec(line);
    if (!run) return;
    const keyIndent = line.indexOf('run:');
    const rhs = run[2];
    const isBlock = /^[|>](?:\d[+-]?|[+-]?\d)?(?:\s+#.*|\s*)$/.test(rhs);
    const isEmpty = rhs.trim() === '' || /^#/.test(rhs);
    if (!isBlock && !isEmpty) {
      scripts.push([index + 1, rhs]);
      return;
    }
    const body = [];
    for (let j = index + 1; j < lines.length; j += 1) {
      if (lines[j].trim() !== '' && indentOf(lines[j]) <= keyIndent) break;
      body.push(lines[j]);
      bodyLines.add(j);
    }
    scripts.push([index + 1, body.join('\n')]);
  });
  return { scripts, bodyLines };
}

function jobBlocks(text) {
  const lines = text.split('\n');
  const jobs = [];
  for (let i = lines.findIndex((line) => /^jobs:\s*(?:#.*)?$/.test(line)) + 1; i > 0 && i < lines.length; i += 1) {
    if (isBlankOrComment(lines[i])) continue;
    if (indentOf(lines[i]) === 0) break;
    const id = /^ {2}([A-Za-z_][\w-]*):\s*(?:#.*)?$/.exec(lines[i]);
    if (id) jobs.push([id[1], []]);
    else if (jobs.length) jobs.at(-1)[1].push(lines[i]);
  }
  return jobs;
}

function findUnpinnedActions(text) {
  const found = [];
  const { bodyLines } = parseRunScripts(text);
  text.split('\n').forEach((line, index) => {
    if (bodyLines.has(index) || isBlankOrComment(line)) return;
    if (/[{,]\s*uses\s*:/.test(line)) {
      found.push(`${index + 1}  flow-style uses: mapping is not allowed`);
      return;
    }
    const uses = /^\s*(?:- )?uses:\s*(\S+)\s*(.*)$/.exec(line);
    if (!uses || uses[1].startsWith('./')) return;
    const pinned = /^[\w.-]+\/[\w./-]+@[0-9a-f]{40}$/.test(uses[1]) && /^#\s*v\d/.test(uses[2]);
    if (!pinned) found.push(`${index + 1}  ${uses[1]}`);
  });
  return found;
}

function findPermissionAndTimeoutIssues(text) {
  const issues = [];
  if (!/^permissions:\s*\{\}\s*(?:#.*)?$/m.test(text)) {
    issues.push('add "permissions: {}" at the top level');
  }
  const jobs = jobBlocks(text);
  if (jobs.length === 0) issues.push('no job could be read under "jobs:"');
  for (const [id, lines] of jobs) {
    if (!lines.some((line) => /^ {4}timeout-minutes:\s*\d+\s*(?:#.*)?$/.test(line))) {
      issues.push(`job "${id}" needs timeout-minutes`);
    }
    if (!lines.some((line) => /^ {4}permissions:/.test(line))) {
      issues.push(`job "${id}" needs explicit permissions`);
    }
  }
  return issues;
}

function findCheckoutIssues(text) {
  const issues = [];
  const lines = text.split('\n');
  const { bodyLines } = parseRunScripts(text);
  const usesPrTarget = lines.some((line, index) => (
    !bodyLines.has(index) && !isBlankOrComment(line) && /\bpull_request_target\b/.test(line.replace(/#.*$/, ''))
  ));
  lines.forEach((line, index) => {
    if (bodyLines.has(index) || isBlankOrComment(line)) return;
    if (!/^\s*(?:- )?uses:\s*actions\/checkout@/.test(line)) return;
    const step = stepAround(lines, index).filter((l) => !isBlankOrComment(l));
    if (!step.some((l) => /^\s*persist-credentials:\s*false\s*(?:#.*)?$/.test(l))) {
      issues.push(`${index + 1}  missing persist-credentials: false`);
    }
    if (usesPrTarget) {
      if (step.some((l) => /^\s*ref\s*:/.test(l))) {
        issues.push(`${index + 1}  pull_request_target checkout must not set ref:`);
      }
      if (step.some((l) => /^\s*allow-unsafe-pr-checkout\s*:/.test(l))) {
        issues.push(`${index + 1}  pull_request_target checkout must not set allow-unsafe-pr-checkout`);
      }
    }
  });
  return issues;
}

function findWorkflowRunTriggers(text) {
  const found = [];
  const { bodyLines } = parseRunScripts(text);
  text.split('\n').forEach((line, index) => {
    if (bodyLines.has(index) || isBlankOrComment(line)) return;
    if (/\bworkflow_run\b/.test(line.replace(/#.*$/, ''))) found.push(index + 1);
  });
  return found;
}

function findRunInjections(text) {
  const found = [];
  for (const [line, script] of parseRunScripts(text).scripts) {
    if (script.includes('${{')) found.push(line);
  }
  return found;
}

const workflows = existsSync(WORKFLOWS_DIR)
  ? readdirSync(WORKFLOWS_DIR)
    .filter((name) => /\.ya?ml$/.test(name))
    .sort()
    .map((name) => [`.github/workflows/${name}`, readFileSync(join(WORKFLOWS_DIR, name), 'utf8')])
  : [];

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

test('at least one workflow exists', () => {
  assert.ok(workflows.length > 0, 'no workflow files found under .github/workflows/');
});

test('every action is pinned to a full commit hash with its version in a comment', () => {
  const found = [];
  for (const [rel, text] of workflows) {
    for (const hit of findUnpinnedActions(text)) found.push(`  ${rel}:${hit}`);
  }
  assert.equal(found.length, 0, `Unpinned or flow-style actions:\n${found.join('\n')}`);
});

test('every workflow starts with permissions: {} and every job sets permissions and timeout-minutes', () => {
  const found = [];
  for (const [rel, text] of workflows) {
    for (const hit of findPermissionAndTimeoutIssues(text)) found.push(`  ${rel}: ${hit}`);
  }
  assert.equal(found.length, 0, `Permission/timeout issues:\n${found.join('\n')}`);
});

test('every checkout drops credentials and pull_request_target never checks out a PR ref', () => {
  const found = [];
  for (const [rel, text] of workflows) {
    for (const hit of findCheckoutIssues(text)) found.push(`  ${rel}:${hit}`);
  }
  assert.equal(found.length, 0, `Unsafe checkout configuration:\n${found.join('\n')}`);
});

test('no workflow uses workflow_run', () => {
  const found = [];
  for (const [rel, text] of workflows) {
    for (const line of findWorkflowRunTriggers(text)) found.push(`  ${rel}:${line}`);
  }
  assert.equal(found.length, 0, `Disallowed workflow_run trigger:\n${found.join('\n')}`);
});

test('no ${{ }} expression is interpolated inside a run: script', () => {
  const found = [];
  for (const [rel, text] of workflows) {
    for (const line of findRunInjections(text)) found.push(`  ${rel}:${line}`);
  }
  assert.equal(found.length, 0, `Shell injection risk in run: script:\n${found.join('\n')}`);
});

test('workflow security checks catch common YAML bypasses', () => {
  assert.equal(findRunInjections('steps:\n  - run: | # comment\n      echo ${{ github.head_ref }}\n').length, 1);
  assert.equal(findRunInjections('steps:\n  - run: |2\n        echo ${{ github.event.issue.title }}\n').length, 1);
  assert.equal(findRunInjections('steps:\n  - run:\n      echo ${{ github.head_ref }}\n').length, 1);
  assert.equal(findUnpinnedActions('steps:\n  - { name: x, uses: actions/checkout@v4 }\n').length, 1);
  assert.equal(findWorkflowRunTriggers('on:\n  workflow_run:\n    workflows: [Validate]\n').length, 1);
  assert.equal(
    findCheckoutIssues('on:\n  pull_request_target:\nsteps:\n  - uses: actions/checkout@' + 'a'.repeat(40) + ' # v7.0.1\n    with:\n      persist-credentials: false\n      ref: ${{ github.event.pull_request.head.sha }}\n').length,
    1
  );
  assert.equal(
    findCheckoutIssues('on:\n  pull_request_target:\nsteps:\n  - uses: actions/checkout@' + 'a'.repeat(40) + ' # v7.0.1\n    with:\n      persist-credentials: false\n      allow-unsafe-pr-checkout: true\n').length,
    1
  );
});

if (failures.length) {
  console.error(`\n${failures.length} workflow hygiene check(s) FAILED:\n  - ${failures.join('\n  - ')}`);
  console.error(`\n${passed} passed, ${failures.length} failed.`);
  process.exit(1);
}
console.log(`All ${passed} workflow hygiene checks passed.`);
