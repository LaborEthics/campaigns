/* Zero-dependency validator for laborethics/campaigns.
   Checks every campaign.json, scoping.json, and states/*.json under campaigns/ for:
   - Schema integrity and stage/status alignment
   - Plain-text only (rejects HTML tags and javascript: links)
   - Valid https:// primary sources (blocks http://, URL shorteners, linkedin.com/in/, mailto:)
   - Calendar-valid ISO dates (YYYY-MM-DD) and 180-day freshness warnings
   - State targeting consistency and absence of hosting-coupled fields (no hubUrl)

   Run locally or in CI:
       node scripts/validate.mjs
*/

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const CAMPAIGN_SCHEMA_VERSION = 1;
export const RECOMMENDED_MAX_AGE_DAYS = 180;
export const CAMPAIGN_STATUSES = ['draft', 'active'];
export const CAMPAIGN_STAGES = ['draft', 'ready'];
export const ROLLOUT_STATUSES = ['verifying', 'live'];
export const OPERATORS = ['official', 'chapter'];
export const ELIGIBILITIES = ['target', 'open', 'excluded'];
// Decision record types, as they end a record's file name (decisions/README.md).
export const DECISION_RECORD_TYPES = ['correction', 'scoping', 'draft', 'state-launch', 'promotion', 'pause', 'governance'];

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const REGION_CODE = /^[A-Z]{2}-[A-Z0-9]{1,3}$/;
const OPTION_VALUE = /^[a-z0-9][a-z0-9_-]{0,48}$/;
const UNSAFE_MARKUP = /<\s*\/?\s*[a-z][^>]*>|javascript\s*:/i;
const PERSONAL_LINKEDIN = /(?:^|\/\/|\.)linkedin\.com\/in\//i;
const RAW_MAILTO = /^\s*mailto:/i;
const MAX_PROBLEMS = 30;

const has = (obj, key) => obj != null && Object.prototype.hasOwnProperty.call(obj, key);
const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';

export function safeHttpsUrl(value) {
  if (typeof value !== 'string' || !value.startsWith('https://')) return '';
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' && parsed.hostname ? parsed.href : '';
  } catch {
    return '';
  }
}

export function isBlockedSourceUrl(value) {
  if (typeof value !== 'string') return false;
  return PERSONAL_LINKEDIN.test(value) || RAW_MAILTO.test(value);
}

export function isValidIsoDate(value) {
  if (typeof value !== 'string' || !ISO_DATE.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(year, month - 1, day));
  return dt.getUTCFullYear() === year && dt.getUTCMonth() === month - 1 && dt.getUTCDate() === day;
}

const DECISION_RECORD_PATH = /^decisions\/(\d{4}-\d{2}-\d{2})-([a-z0-9]+(?:-[a-z0-9]+)*)\.md$/;

// Returns { path, date, type } for a well-formed decision record path, or null.
export function parseDecisionRecordPath(value) {
  if (typeof value !== 'string') return null;
  const match = DECISION_RECORD_PATH.exec(value);
  if (!match || !isValidIsoDate(match[1])) return null;
  // Longest type first, so "state-launch" is not read as a slug ending in "state" plus "launch".
  const type = [...DECISION_RECORD_TYPES]
    .sort((a, b) => b.length - a.length)
    .find((candidate) => match[2].endsWith(`-${candidate}`));
  return type ? { path: value, date: match[1], type } : null;
}

// A listed decision record has to be a file in this repository, or the brief page links nowhere.
function missingDecisionRecords(rootDir, pack) {
  const listed = Array.isArray(pack?.community?.decisions) ? pack.community.decisions : [];
  return listed
    .filter((rel) => parseDecisionRecordPath(rel) && !existsSync(join(rootDir, rel)))
    .map((rel) => `community.decisions lists "${rel}", but that file does not exist`);
}

export function campaignFreshness(pack, now = new Date()) {
  if (!isValidIsoDate(pack?.lastVerified)) {
    return { daysOld: null, stale: true, label: 'Unverified date' };
  }
  const [y, m, d] = pack.lastVerified.split('-').map(Number);
  const verifiedMs = Date.UTC(y, m - 1, d);
  const nowUtcMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const daysOld = Math.max(0, Math.floor((nowUtcMs - verifiedMs) / 86_400_000));
  const stale = daysOld > RECOMMENDED_MAX_AGE_DAYS;
  return {
    daysOld,
    stale,
    label: stale
      ? `Stale (${daysOld} days since ${pack.lastVerified} — re-check sources)`
      : `Verified ${pack.lastVerified} (${daysOld}d ago)`
  };
}

function makeProblemCollector() {
  const problems = [];
  const add = (message) => {
    if (problems.length < MAX_PROBLEMS) problems.push(message);
  };
  const checkPlainText = (value, where, required = true) => {
    if (!required && (value === undefined || value === null || value === '')) return;
    if (!isText(value)) {
      add(`${where} is missing or empty`);
      return;
    }
    if (UNSAFE_MARKUP.test(value)) {
      add(`${where} contains HTML markup or javascript: links (must be plain text)`);
    }
  };
  const checkPlainTextList = (value, where, allowEmpty = false) => {
    if (!Array.isArray(value) || (!allowEmpty && value.length === 0)) {
      add(`${where} must be a ${allowEmpty ? '' : 'non-empty '}list of plain-text items`);
      return;
    }
    value.forEach((entry, idx) => checkPlainText(entry, `${where}[${idx}]`));
  };
  const checkDeepPlainText = (value, where) => {
    if (typeof value === 'string') {
      if (UNSAFE_MARKUP.test(value)) {
        add(`${where} contains HTML markup or javascript: links (must be plain text)`);
      }
      return;
    }
    if (Array.isArray(value)) {
      value.forEach((item, idx) => checkDeepPlainText(item, `${where}[${idx}]`));
      return;
    }
    if (isRecord(value)) {
      for (const key of Object.keys(value)) {
        checkDeepPlainText(value[key], `${where}.${key}`);
      }
    }
  };
  const checkSourceEntry = (src, where, requireReadDate = true) => {
    if (!isRecord(src)) {
      add(`${where} is not an object`);
      return;
    }
    checkPlainText(src.label, `${where}.label`);
    if (isBlockedSourceUrl(src.url)) {
      add(`${where}.url uses a personal linkedin.com/in/ profile or mailto: link (cite public policies/statutes only)`);
    } else if (!safeHttpsUrl(src.url)) {
      add(`${where}.url must be a valid https:// URL`);
    }
    if (requireReadDate) {
      if (!isValidIsoDate(src.readDate)) {
        add(`${where}.readDate must be a valid YYYY-MM-DD date`);
      }
    } else if (has(src, 'readDate') && !isValidIsoDate(src.readDate)) {
      add(`${where}.readDate must be a valid YYYY-MM-DD date`);
    }
  };
  const checkTargeting = (targeting, where = 'targeting') => {
    if (!isRecord(targeting)) {
      add(`${where} must be an object`);
      return;
    }
    if (!['open', 'listed_only'].includes(targeting.defaultEligibility)) {
      add(`${where}.defaultEligibility must be "open" or "listed_only"`);
    }
    checkPlainText(targeting.scopeSummary, `${where}.scopeSummary`);
    if (!isRecord(targeting.states)) {
      add(`${where}.states must be an object keyed by region code (e.g. "US-NY")`);
      return;
    }
    for (const regionKey of Object.keys(targeting.states)) {
      const rWhere = `${where}.states.${regionKey}`;
      if (!REGION_CODE.test(regionKey)) {
        add(`${rWhere} key must be an ISO 3166-2 region code like "US-NY"`);
      }
      const entry = targeting.states[regionKey];
      if (!isRecord(entry)) {
        add(`${rWhere} must be an object`);
        continue;
      }
      if (!ELIGIBILITIES.includes(entry.eligibility)) {
        add(`${rWhere}.eligibility must be "target", "open", or "excluded"`);
      }
      checkPlainText(entry.reason, `${rWhere}.reason`, entry.eligibility === 'excluded');
      if (has(entry, 'sourceUrl')) {
        if (isBlockedSourceUrl(entry.sourceUrl)) {
          add(`${rWhere}.sourceUrl uses a blocked personal linkedin.com/in/ or mailto: URL`);
        } else if (!safeHttpsUrl(entry.sourceUrl)) {
          add(`${rWhere}.sourceUrl must be a valid https:// URL`);
        }
        checkPlainText(entry.sourceLabel, `${rWhere}.sourceLabel`, true);
        if (!isValidIsoDate(entry.readDate)) {
          add(`${rWhere}.readDate is required and must be YYYY-MM-DD when sourceUrl is set`);
        }
      } else {
        checkPlainText(entry.sourceLabel, `${rWhere}.sourceLabel`, false);
        if (has(entry, 'readDate') && !isValidIsoDate(entry.readDate)) {
          add(`${rWhere}.readDate must be a valid YYYY-MM-DD date`);
        }
      }
    }
  };
  const checkCommunity = (community, where = 'community') => {
    if (!isRecord(community)) {
      add(`${where} must be an object`);
      return;
    }
    if (!safeHttpsUrl(community.repoUrl)) {
      add(`${where}.repoUrl must be a valid https:// URL`);
    }
    checkPlainText(community.folderPath, `${where}.folderPath`);
    if (has(community, 'discussionUrl') && !safeHttpsUrl(community.discussionUrl)) {
      add(`${where}.discussionUrl must be a valid https:// URL`);
    }
    if (has(community, 'issuesUrl') && !safeHttpsUrl(community.issuesUrl)) {
      add(`${where}.issuesUrl must be a valid https:// URL`);
    }
    // Optional GitHub Discussion thread numbers (decisions/README.md): the campaign's main thread
    // and one thread per open question, in the same order (null when a question has no thread yet).
    const isThread = (v) => Number.isInteger(v) && v > 0 && v < 1e7;
    if (has(community, 'discussionNumber') && !isThread(community.discussionNumber)) {
      add(`${where}.discussionNumber must be a positive whole number`);
    }
    if (has(community, 'openQuestionDiscussions')) {
      if (!Array.isArray(community.openQuestionDiscussions)) {
        add(`${where}.openQuestionDiscussions must be a list of positive whole numbers (or null)`);
      } else {
        community.openQuestionDiscussions.forEach((v, i) => {
          if (v !== null && !isThread(v)) add(`${where}.openQuestionDiscussions[${i}] must be a positive whole number or null`);
        });
      }
    }
    // Optional decision history (decisions/README.md): repository-relative record paths named
    // decisions/YYYY-MM-DD-<slug>-<type>.md. A path, never a URL.
    if (has(community, 'decisions')) {
      if (!Array.isArray(community.decisions)) {
        add(`${where}.decisions must be a list of decision record paths`);
      } else {
        const seen = new Set();
        community.decisions.forEach((v, i) => {
          if (!parseDecisionRecordPath(v)) {
            add(`${where}.decisions[${i}] must look like "decisions/YYYY-MM-DD-<slug>-<type>.md" with a real date and a known decision type`);
          } else if (seen.has(v)) {
            add(`${where}.decisions[${i}] repeats "${v}"`);
          }
          seen.add(v);
        });
      }
    }
  };
  return {
    problems,
    add,
    checkPlainText,
    checkPlainTextList,
    checkDeepPlainText,
    checkSourceEntry,
    checkTargeting,
    checkCommunity
  };
}

export function checkCampaignPack(pack) {
  if (!isRecord(pack)) return ['The campaign pack is not an object.'];
  if (pack.schemaVersion !== CAMPAIGN_SCHEMA_VERSION) {
    return [`schemaVersion is ${JSON.stringify(pack.schemaVersion)}; expected ${CAMPAIGN_SCHEMA_VERSION}.`];
  }

  const c = makeProblemCollector();
  if (!(typeof pack.slug === 'string' && SLUG.test(pack.slug))) {
    c.add('slug must be lowercase letters, digits, and hyphens (e.g. "human-review-first")');
  }

  if (has(pack, 'status') && !CAMPAIGN_STATUSES.includes(pack.status)) {
    c.add('status must be "draft" or "active"');
  }
  if (has(pack, 'stage') && !CAMPAIGN_STAGES.includes(pack.stage)) {
    c.add('stage must be "draft" or "ready"');
  }
  const effectiveStage = has(pack, 'stage')
    ? pack.stage
    : (pack.status === 'draft' ? 'draft' : 'ready');

  if (has(pack, 'status') && has(pack, 'stage')) {
    const expectedStatus = pack.stage === 'draft' ? 'draft' : 'active';
    if (pack.status !== expectedStatus) {
      c.add(`stage "${pack.stage}" conflicts with status "${pack.status}" (expected status "${expectedStatus}")`);
    }
  }

  if (has(pack, 'draft')) {
    if (effectiveStage !== 'draft') {
      c.add('draft metadata is only allowed when stage/status is "draft"');
    } else if (!isRecord(pack.draft)) {
      c.add('draft must be an object');
    } else {
      c.checkPlainText(pack.draft.stage, 'draft.stage', false);
      c.checkPlainText(pack.draft.targetScope, 'draft.targetScope', false);
      if (has(pack.draft, 'openQuestions')) {
        c.checkPlainTextList(pack.draft.openQuestions, 'draft.openQuestions', true);
      }
      if (has(pack.draft, 'promotionChecklist')) {
        c.checkPlainTextList(pack.draft.promotionChecklist, 'draft.promotionChecklist', true);
      }
    }
  }

  c.checkPlainText(pack.title, 'title');
  c.checkPlainText(pack.headline, 'headline');
  c.checkPlainText(pack.summary, 'summary');
  c.checkPlainText(pack.license, 'license');
  c.checkPlainText(pack.recommendedMode, 'recommendedMode', false);
  if (has(pack, 'recommendedMode') && pack.recommendedMode !== 'static' && pack.recommendedMode !== 'firebase') {
    c.add('recommendedMode must be "static" or "firebase"');
  }
  if (!isValidIsoDate(pack.lastVerified)) {
    c.add('lastVerified must be a valid YYYY-MM-DD date');
  }

  if (has(pack, 'topics')) {
    if (!Array.isArray(pack.topics) || !pack.topics.every((t) => typeof t === 'string' && SLUG.test(t))) {
      c.add('topics must be a list of lowercase hyphenated tags');
    }
  }

  if (has(pack, 'targeting')) c.checkTargeting(pack.targeting);
  if (has(pack, 'community')) c.checkCommunity(pack.community);

  if (has(pack, 'companyField')) {
    if (!isRecord(pack.companyField)) {
      c.add('companyField must be an object');
    } else {
      c.checkPlainText(pack.companyField.label, 'companyField.label');
      c.checkPlainText(pack.companyField.placeholder, 'companyField.placeholder', false);
      c.checkPlainText(pack.companyField.defaultLetterLine, 'companyField.defaultLetterLine', false);
      if (has(pack.companyField, 'allowOtherFor')) {
        if (!Array.isArray(pack.companyField.allowOtherFor) || !pack.companyField.allowOtherFor.every((v) => typeof v === 'string' && OPTION_VALUE.test(v))) {
          c.add('companyField.allowOtherFor must be a list of option value identifiers');
        }
      }
    }
  }

  if (has(pack, 'evidenceSection')) {
    if (!isRecord(pack.evidenceSection)) {
      c.add('evidenceSection must be an object');
    } else {
      c.checkPlainText(pack.evidenceSection.heading, 'evidenceSection.heading');
      c.checkPlainText(pack.evidenceSection.lead, 'evidenceSection.lead', false);
    }
  }

  if (!Array.isArray(pack.proposals) || pack.proposals.length === 0) {
    c.add('proposals must be a non-empty list of policy points');
  } else {
    pack.proposals.forEach((item, idx) => {
      const where = `proposals[${idx}]`;
      if (!isRecord(item)) {
        c.add(`${where} is not an object`);
        return;
      }
      c.checkPlainText(item.title, `${where}.title`);
      c.checkPlainText(item.body, `${where}.body`);
    });
  }

  if (!Array.isArray(pack.evidence)) {
    c.add('evidence must be a list');
  } else {
    pack.evidence.forEach((row, idx) => {
      const where = `evidence[${idx}]`;
      if (!isRecord(row)) {
        c.add(`${where} is not an object`);
        return;
      }
      c.checkPlainText(row.entity, `${where}.entity`);
      c.checkPlainText(row.subtitle, `${where}.subtitle`, false);
      c.checkPlainText(row.requirement, `${where}.requirement`);
      c.checkPlainText(row.finePrint, `${where}.finePrint`);
      if (!Array.isArray(row.sources) || row.sources.length === 0) {
        c.add(`${where}.sources must include at least one primary-source https:// URL`);
      } else {
        row.sources.forEach((src, sIdx) => c.checkSourceEntry(src, `${where}.sources[${sIdx}]`, true));
      }
    });
  }

  if (!isRecord(pack.letter)) {
    c.add('letter is missing');
  } else {
    c.checkPlainText(pack.letter.subject, 'letter.subject');
    c.checkPlainText(pack.letter.body, 'letter.body');
  }

  if (has(pack, 'companyOptions')) {
    if (!Array.isArray(pack.companyOptions)) {
      c.add('companyOptions must be a list');
    } else {
      const seen = new Set();
      pack.companyOptions.forEach((opt, idx) => {
        const where = `companyOptions[${idx}]`;
        if (!isRecord(opt)) {
          c.add(`${where} is not an object`);
          return;
        }
        if (!(typeof opt.value === 'string' && OPTION_VALUE.test(opt.value))) {
          c.add(`${where}.value must be lowercase letters, digits, hyphens, or underscores`);
        } else if (seen.has(opt.value)) {
          c.add(`${where}.value "${opt.value}" is duplicated`);
        } else {
          seen.add(opt.value);
        }
        c.checkPlainText(opt.label, `${where}.label`);
        c.checkPlainText(opt.letterLine, `${where}.letterLine`, false);
      });
    }
  }

  return c.problems;
}

export function checkScopingPack(pack) {
  if (!isRecord(pack)) return ['The scoping pack is not an object.'];
  if (pack.schemaVersion !== CAMPAIGN_SCHEMA_VERSION) {
    return [`schemaVersion is ${JSON.stringify(pack.schemaVersion)}; expected ${CAMPAIGN_SCHEMA_VERSION}.`];
  }

  const c = makeProblemCollector();
  if (!(typeof pack.slug === 'string' && SLUG.test(pack.slug))) {
    c.add('slug must be lowercase letters, digits, and hyphens');
  }
  if (pack.stage !== 'scoping') {
    c.add('scoping.json stage must be "scoping"');
  }
  c.checkPlainText(pack.title, 'title');
  c.checkPlainText(pack.headline, 'headline');
  c.checkPlainText(pack.summary, 'summary');
  c.checkPlainText(pack.license, 'license');
  if (!isValidIsoDate(pack.lastVerified)) {
    c.add('lastVerified must be a valid YYYY-MM-DD date');
  }
  c.checkPlainText(pack.targetScope, 'targetScope');
  c.checkPlainTextList(pack.openQuestions, 'openQuestions', false);

  if (!Array.isArray(pack.sources) || pack.sources.length === 0) {
    c.add('sources must include at least one primary-source https:// URL');
  } else {
    pack.sources.forEach((src, idx) => c.checkSourceEntry(src, `sources[${idx}]`, true));
  }

  if (!has(pack, 'community')) {
    c.add('community is required on scoping.json');
  } else {
    c.checkCommunity(pack.community);
  }

  if (has(pack, 'targeting')) c.checkTargeting(pack.targeting);

  return c.problems;
}

export function checkStateOverlay(overlay) {
  if (!isRecord(overlay)) return ['The state overlay is not an object.'];
  if (overlay.schemaVersion !== CAMPAIGN_SCHEMA_VERSION) {
    return [`schemaVersion is ${JSON.stringify(overlay.schemaVersion)}; expected ${CAMPAIGN_SCHEMA_VERSION}.`];
  }

  const c = makeProblemCollector();
  if (has(overlay, 'hubUrl')) {
    c.add('hubUrl is forbidden in states/*.json (routing is controlled centrally in laborethics/LaborEthics)');
  }
  if (!(typeof overlay.campaignSlug === 'string' && SLUG.test(overlay.campaignSlug))) {
    c.add('campaignSlug must be lowercase letters, digits, and hyphens');
  }
  if (!(typeof overlay.region === 'string' && REGION_CODE.test(overlay.region))) {
    c.add('region must be an ISO 3166-2 region code like "US-NY"');
  }
  if (!ROLLOUT_STATUSES.includes(overlay.rolloutStatus)) {
    c.add('rolloutStatus must be "verifying" or "live"');
  }
  if (!OPERATORS.includes(overlay.operator)) {
    c.add('operator must be "official" or "chapter"');
  }
  if (has(overlay, 'intakeCampaignId') && !(typeof overlay.intakeCampaignId === 'string' && SLUG.test(overlay.intakeCampaignId))) {
    c.add('intakeCampaignId must be lowercase letters, digits, and hyphens');
  }
  if (!isValidIsoDate(overlay.lastVerified)) {
    c.add('lastVerified must be a valid YYYY-MM-DD date');
  }

  if (!isRecord(overlay.session)) {
    c.add('session is required');
  } else {
    c.checkPlainText(overlay.session.badge, 'session.badge');
    c.checkPlainText(overlay.session.shortLabel, 'session.shortLabel');
  }

  if (!isRecord(overlay.loophole)) {
    c.add('loophole is required');
  } else {
    c.checkPlainText(overlay.loophole.heading, 'loophole.heading');
    c.checkPlainText(overlay.loophole.body, 'loophole.body');
    if (has(overlay.loophole, 'sources')) {
      if (!Array.isArray(overlay.loophole.sources) || overlay.loophole.sources.length === 0) {
        c.add('loophole.sources must be a non-empty list when present');
      } else {
        overlay.loophole.sources.forEach((src, idx) => c.checkSourceEntry(src, `loophole.sources[${idx}]`, true));
      }
    }
  }

  c.checkPlainText(overlay.organizerCredit, 'organizerCredit');
  c.checkPlainText(overlay.statewideOfficesHeading, 'statewideOfficesHeading');

  if (!Array.isArray(overlay.statewideOffices) || overlay.statewideOffices.length === 0) {
    c.add('statewideOffices must be a non-empty list');
  } else {
    overlay.statewideOffices.forEach((office, idx) => {
      const where = `statewideOffices[${idx}]`;
      if (!isRecord(office)) {
        c.add(`${where} is not an object`);
        return;
      }
      c.checkPlainText(office.name, `${where}.name`);
      c.checkPlainText(office.subtitle, `${where}.subtitle`, false);
      c.checkPlainText(office.email, `${where}.email`, false);
      c.checkPlainText(office.phones, `${where}.phones`, false);
      c.checkPlainText(office.committeeName, `${where}.committeeName`, false);
      c.checkPlainText(office.committeeGreeting, `${where}.committeeGreeting`, false);
      c.checkPlainText(office.committeePurpose, `${where}.committeePurpose`, false);
      if (!Array.isArray(office.links) || office.links.length === 0) {
        c.add(`${where}.links must include at least one official https:// link`);
      } else {
        office.links.forEach((lnk, lIdx) => {
          const lWhere = `${where}.links[${lIdx}]`;
          if (!isRecord(lnk)) {
            c.add(`${lWhere} is not an object`);
            return;
          }
          c.checkPlainText(lnk.label, `${lWhere}.label`);
          if (isBlockedSourceUrl(lnk.url)) {
            c.add(`${lWhere}.url uses a blocked personal linkedin.com/in/ or mailto: URL`);
          } else if (!safeHttpsUrl(lnk.url)) {
            c.add(`${lWhere}.url must be a valid https:// URL`);
          }
        });
      }
    });
  }

  if (!isRecord(overlay.intake)) {
    c.add('intake is required');
  } else {
    if (overlay.intake.mode !== 'static' && overlay.intake.mode !== 'firebase') {
      c.add('intake.mode must be "static" or "firebase"');
    }
    c.checkPlainText(overlay.intake.zipExamples, 'intake.zipExamples', false);
    c.checkPlainText(overlay.intake.firebaseConfig, 'intake.firebaseConfig', false);
  }

  for (const optKey of ['page', 'formCopy', 'evidenceSectionOverride', 'contacts', 'letterPresets', 'privacy']) {
    if (has(overlay, optKey)) {
      if (!isRecord(overlay[optKey])) {
        c.add(`${optKey} must be an object`);
      } else {
        c.checkDeepPlainText(overlay[optKey], optKey);
      }
    }
  }

  return c.problems;
}

export function validateCampaignsDirectory(rootDir) {
  const campaignsDir = join(rootDir, 'campaigns');
  const errors = [];
  const warnings = [];
  const summary = [];

  if (!existsSync(campaignsDir)) {
    return { errors: ['Missing campaigns/ directory.'], warnings, summary };
  }

  const dirs = readdirSync(campaignsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

  if (dirs.length === 0) {
    return { errors: ['No campaign folders found under campaigns/.'], warnings, summary };
  }

  for (const slug of dirs) {
    const dirPath = join(campaignsDir, slug);
    const campaignPath = join(dirPath, 'campaign.json');
    const scopingPath = join(dirPath, 'scoping.json');
    const hasCampaign = existsSync(campaignPath);
    const hasScoping = existsSync(scopingPath);

    if (!hasCampaign && !hasScoping) {
      errors.push(`campaigns/${slug}: must contain either campaign.json or scoping.json`);
      continue;
    }
    if (hasCampaign && hasScoping) {
      errors.push(`campaigns/${slug}: cannot contain both campaign.json and scoping.json`);
      continue;
    }

    let parentTargeting = null;
    let parentStage = null;

    if (hasCampaign) {
      let pack;
      try {
        pack = JSON.parse(readFileSync(campaignPath, 'utf8'));
      } catch (err) {
        errors.push(`campaigns/${slug}/campaign.json: invalid JSON (${err.message})`);
        continue;
      }
      const problems = checkCampaignPack(pack);
      problems.push(...missingDecisionRecords(rootDir, pack));
      if (pack.slug !== slug) problems.push(`slug "${pack.slug}" does not match folder name "${slug}"`);
      if (problems.length > 0) {
        problems.forEach((p) => errors.push(`campaigns/${slug}/campaign.json: ${p}`));
      } else {
        const fresh = campaignFreshness(pack);
        if (fresh.stale) warnings.push(`campaigns/${slug}/campaign.json: ${fresh.label}`);
        parentStage = pack.stage || (pack.status === 'draft' ? 'draft' : 'ready');
        parentTargeting = pack.targeting || null;
        summary.push(`campaigns/${slug}/campaign.json [${parentStage}] — ${fresh.label}`);
      }
    }

    if (hasScoping) {
      let pack;
      try {
        pack = JSON.parse(readFileSync(scopingPath, 'utf8'));
      } catch (err) {
        errors.push(`campaigns/${slug}/scoping.json: invalid JSON (${err.message})`);
        continue;
      }
      const problems = checkScopingPack(pack);
      problems.push(...missingDecisionRecords(rootDir, pack));
      if (pack.slug !== slug) problems.push(`slug "${pack.slug}" does not match folder name "${slug}"`);
      if (problems.length > 0) {
        problems.forEach((p) => errors.push(`campaigns/${slug}/scoping.json: ${p}`));
      } else {
        const fresh = campaignFreshness(pack);
        if (fresh.stale) warnings.push(`campaigns/${slug}/scoping.json: ${fresh.label}`);
        parentStage = 'scoping';
        parentTargeting = pack.targeting || null;
        summary.push(`campaigns/${slug}/scoping.json [scoping] — ${fresh.label}`);
      }
    }

    const statesDir = join(dirPath, 'states');
    if (existsSync(statesDir)) {
      const stateFiles = readdirSync(statesDir, { withFileTypes: true })
        .filter((e) => e.isFile() && e.name.endsWith('.json'))
        .map((e) => e.name)
        .sort();

      for (const fileName of stateFiles) {
        const statePath = join(statesDir, fileName);
        let overlay;
        try {
          overlay = JSON.parse(readFileSync(statePath, 'utf8'));
        } catch (err) {
          errors.push(`campaigns/${slug}/states/${fileName}: invalid JSON (${err.message})`);
          continue;
        }
        const problems = checkStateOverlay(overlay);
        if (overlay.campaignSlug !== slug) {
          problems.push(`campaignSlug "${overlay.campaignSlug}" does not match folder "${slug}"`);
        }
        const expectedFilename = `${String(overlay.region || '').toLowerCase()}.json`;
        if (fileName !== expectedFilename) {
          problems.push(`filename "${fileName}" does not match region "${overlay.region}" (expected "${expectedFilename}")`);
        }
        if (parentStage !== 'ready' && overlay.rolloutStatus === 'live') {
          problems.push(`rolloutStatus "live" requires parent campaign stage "ready" (found "${parentStage}")`);
        }
        if (parentTargeting?.states && has(parentTargeting.states, overlay.region)) {
          if (parentTargeting.states[overlay.region]?.eligibility === 'excluded') {
            problems.push(`region "${overlay.region}" is marked "excluded" in parent targeting.states`);
          }
        }
        if (problems.length > 0) {
          problems.forEach((p) => errors.push(`campaigns/${slug}/states/${fileName}: ${p}`));
        } else {
          const fresh = campaignFreshness(overlay);
          if (fresh.stale) warnings.push(`campaigns/${slug}/states/${fileName}: ${fresh.label}`);
          summary.push(`campaigns/${slug}/states/${fileName} [${overlay.rolloutStatus}, ${overlay.operator}] — ${fresh.label}`);
        }
      }
    }
  }

  return { errors, warnings, summary };
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) {
  const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const { errors, warnings, summary } = validateCampaignsDirectory(ROOT);

  for (const line of summary) console.log(`OK   ${line}`);
  for (const warn of warnings) console.warn(`WARN ${warn}`);
  for (const err of errors) console.error(`FAIL ${err}`);

  if (errors.length > 0) {
    console.error(`\nValidation failed: ${errors.length} error(s), ${warnings.length} warning(s).`);
    process.exit(1);
  }
  console.log(`\nAll ${summary.length} pack(s) passed validation (${warnings.length} freshness warning(s)).`);
}
