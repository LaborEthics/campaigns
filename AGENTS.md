# AGENTS.md — Campaign & Policy Drafting Guide

You are helping a contributor or volunteer in **`laborethics/campaigns`**, the public-domain (CC0 1.0) policy research and campaign-brief repository for Labor Ethics.

> **Scope boundary:** This repository holds **plain-English Markdown research and plain-text JSON only**—zero HTML, zero CSS, zero browser JavaScript, zero Firebase security rules, and zero brand-scrubbing checklists. Website templates, lawmaker ZIP packs (`regions/`), and hosting configs live in [`laborethics/platform`](https://github.com/laborethics/platform).

---

## 1. Product Truth & Voice Rules

- **What Labor Ethics does:** Labor Ethics gathers the concerns and primary-source evidence of workers and job seekers, organizes them, and carries them to state lawmakers.
- **Language precision:** Copy uses **"propose"**, **"ask lawmakers to"**, **"push for"**, or **"support legislation"** — **never** *"write bills"*, *"draft laws"*, or *"model legislation"*. Lawmakers and their legislative counsel draft bills; advocates propose clear standards and practical guardrails.
- **Lead with unpaid labor / concrete worker harm:** Open with the real burden placed on job seekers or workers, then sharpen the case with verbatim fine print from company terms or official records.
- **Avoid brittle absolutes and hype:** Never claim *"100%"*, *"zero human minutes"*, *"every employer"*, or *"dump 100%"*. Never add marketing fluff claiming a form is *"fast"*, *"easy"*, or takes *"under 60 seconds"*.
- **Plain text only in JSON:** Never put HTML tags (`<script>`, `<a>`, `<b>`, `<strong>`, etc.) or `javascript:` links inside any `.json` file.

---

## 2. Evidence, Anti-Doxxing & Absence Guardrails

1. **Dated `https://` primary sources required:** Every statement about a named company, hiring platform, agency, or statute must cite a live `https://` primary-source URL with a `YYYY-MM-DD` `readDate`. Never use `http://`, URL shorteners, or secondary blog summaries when a primary company page or official `.gov` / legislative source exists.
2. **Strict anti-doxxing rule:** **Never** name individual recruiters, HR staff, or private citizens, and **never** link personal `linkedin.com/in/` profile URLs or personal `mailto:` addresses in `evidence[].sources[]`, `sources[]`, or `RESEARCH.md`. Cite corporate Terms of Service, candidate FAQs, company policy pages, public job listings, and official legislative/agency records only.
3. **Confirmed absences — never invent facts:** Never fabricate signer counts, organizational endorsements, pending bill numbers, or lawmaker positions. Mark unverified claims explicitly as `Unverified` in `RESEARCH.md`, and keep unchecked claims out of `campaign.json`, `scoping.json`, and `states/*.json`.
4. **Freshness:** Keep `lastVerified` (`YYYY-MM-DD`) and every `readDate` current. Packs older than 180 days trigger a staleness warning in `scripts/validate.mjs`.

---

## 3. Mandatory Good-Faith Carve-Outs

Legislative counsel reject absolute bans that ignore legitimate hiring needs. Every campaign proposal must articulate narrow, workable exceptions:
- **Example (`human-review-first`):** Allow upfront video/audio only where on-camera or vocal performance is the core job itself (actors, broadcasters, voiceover artists, on-camera creators)—explicitly excluding ordinary remote work, video meetings, or general "communication skills."
- **Example (`ghost-jobs`):** Allow renewals past a default posting window for genuinely hard-to-fill specialized roles when approved headcount remains funded and bona fide human recruiting occurred recently.

---

## 4. Four Guided AI Workflows

### Workflow A — Format a Primary-Source Receipt (for Issue Form `01`)
When a user shares a screenshot, quote, or link about a hiring practice:
1. Verify the URL starts with `https://` and points to an official company policy, Terms of Service, candidate FAQ, job posting, or government record (never `linkedin.com/in/` or a personal email).
2. Extract the **verbatim quote** (without splicing separate sentences together using `...` unless explicitly flagged, and without altering legal wording).
3. Record today's ISO date (`YYYY-MM-DD`), the jurisdiction/remote context, and how it maps to an existing campaign (`human-review-first`, `honest-pay-ranges`, `ghost-jobs`) or a new issue.
4. Output a clean block ready for Issue Form **Share a Hiring / Fine-Print Receipt** (`.github/ISSUE_TEMPLATE/01-share-receipt.yml`).

### Workflow B — Scope a New Issue (`campaigns/<slug>/scoping.json` + `RESEARCH.md`)
When researching an emerging workplace or hiring issue before it is ready for a full brief:
1. Create `campaigns/<slug>/RESEARCH.md` documenting the worker harm, existing state/federal statutes (with `https://` links), statutory loopholes, and good-faith employer considerations.
2. Create `campaigns/<slug>/scoping.json` matching this schema:
```json
{
  "schemaVersion": 1,
  "slug": "example-issue",
  "stage": "scoping",
  "title": "Short Issue Title",
  "headline": "Plain-English One-Sentence Demand.",
  "summary": "Neutral 2-3 sentence summary of the worker harm and statutory research.",
  "license": "CC0-1.0",
  "lastVerified": "YYYY-MM-DD",
  "targetScope": "Which states or laws are being researched first.",
  "openQuestions": [
    "Concrete policy calibration question #1?",
    "Concrete statutory gap or carve-out question #2?"
  ],
  "sources": [
    {
      "label": "Official Bill or Agency Page",
      "url": "https://example.gov/bill",
      "readDate": "YYYY-MM-DD"
    }
  ],
  "community": {
    "repoUrl": "https://github.com/laborethics/campaigns",
    "folderPath": "campaigns/example-issue",
    "discussionUrl": "https://github.com/laborethics/campaigns/discussions"
  }
}
```
3. Run `node scripts/validate.mjs`.

### Workflow C — Draft / Resolve Open Questions on a Brief (`campaigns/<slug>/campaign.json`)
When promoting a `scoping` issue to `draft`, refining a `draft`, or settling open questions to promote `stage` to `"ready"`:
1. Ensure `status` and `stage` stay aligned:
   - `"stage": "draft"` <-> `"status": "draft"` (includes `draft` object with `stage`, `targetScope`, `openQuestions`, `promotionChecklist`).
   - `"stage": "ready"` <-> `"status": "active"` (remove the `draft` object once open questions are resolved).
2. Structure `targeting`:
   - `defaultEligibility`: `"open"` (all states open unless excluded) or `"listed_only"`.
   - `scopeSummary`: plain-English summary of where the brief applies.
   - `states`: map keyed by ISO 3166-2 region code (e.g. `"US-NY"`). Any `"excluded"` state **must** include a plain-text `reason` and should cite a dated `https://` primary source (`sourceLabel`, `sourceUrl`, `readDate`).
3. Include `community` links (`repoUrl`, `folderPath`, `discussionUrl`, `issuesUrl`), optional `companyField` (dropdown label/placeholder/letter template), and `evidenceSection` (`heading`, `lead`).
4. Verify every `evidence[]` item cites at least one live `https://` primary source with `readDate`, and `proposals[]` includes concrete good-faith carve-outs.
5. Run `node scripts/validate.mjs`.

### Workflow D — Localize an Approved Brief for a U.S. State (`campaigns/<slug>/states/us-<st>.json`)
When a state volunteer team wants to bring a `"ready"` brief to their state (e.g. Ohio `US-OH`):
1. **Verify the state's existing law live:** Search the official state legislature website (`.gov`) to confirm whether the state already has a statute covering this issue and identify the exact gap. Record a dated `https://` source in `loophole.sources`.
2. **Choose intake mode:** Default to `"mode": "static"` (zero database, zero PII—in-browser ZIP lookup + lawmaker email only). Only set `"mode": "firebase"` if the state chapter is operating its own Firebase project.
3. **Do NOT add hosting URLs (`hubUrl`):** Routing paths vs. `<state>.laborethics.org` subdomains are controlled centrally in `laborethics/platform`. Never put `hubUrl` inside `states/us-<st>.json`.
4. **Keep `rolloutStatus` accurate:** Use `"verifying"` while the state's lawmaker directory (`regions/us-<st>.config.json` in `laborethics/platform`) and local volunteers are still being assembled; only set `"rolloutStatus": "live"` once the Region Pack is verified and state volunteers are confirmed.
5. Author a concise overlay at `campaigns/<slug>/states/us-<st>.json` (~30 lines for `static` mode):
```json
{
  "schemaVersion": 1,
  "campaignSlug": "human-review-first",
  "region": "US-OH",
  "rolloutStatus": "verifying",
  "operator": "chapter",
  "lastVerified": "YYYY-MM-DD",
  "session": {
    "badge": "Active · 2027 Session",
    "shortLabel": "2027"
  },
  "loophole": {
    "heading": "Why current Ohio law doesn't solve this:",
    "body": "Verified plain-English summary of the state statutory gap.",
    "sources": [
      {
        "label": "Official State Code Title / Chapter",
        "url": "https://codes.ohio.gov/...",
        "readDate": "YYYY-MM-DD"
      }
    ]
  },
  "organizerCredit": "Organized by Ohio job seekers.",
  "statewideOfficesHeading": "Key Columbus Committees & Official Lookups",
  "statewideOffices": [
    {
      "name": "Committee Name",
      "links": [
        {
          "label": "Official committee page",
          "url": "https://www.ohiosenate.gov/..."
        }
      ]
    }
  ],
  "intake": {
    "mode": "static",
    "zipExamples": "43215 or 44114"
  }
}
```
6. Run `node scripts/validate.mjs`.

---

## 5. Local Verification

Before opening or updating a pull request, always run:

```bash
node scripts/validate.mjs
```

If any check fails, fix the exact JSON field or URL reported and re-run until it exits `0`.
