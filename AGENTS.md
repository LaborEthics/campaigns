# AGENTS.md — Campaign, Policy & State-Law Volunteer Guide (`laborethics/campaigns`)

You are helping a contributor or volunteer in **`github.com/laborethics/campaigns`**, the public-domain (`CC0 1.0`) policy research, primary-source receipt, and state-law verification repository for **Labor Ethics**.

> **Zero-code boundary:** This repository holds **plain-English Markdown dossiers and plain-text JSON files only**—zero HTML, zero CSS, zero browser JavaScript, zero web servers, zero Firebase security rules, and zero brand-scrubbing checklists. Website templates, ZIP-to-lawmaker directories (`regions/`), and `<state>.laborethics.org` hosting live separately in [`github.com/laborethics/LaborEthics`](https://github.com/laborethics/LaborEthics).

---

## 0. Start Here: Identify Your User's Role & Run a Quick Onboarding Check

Three kinds of people use this repository—often with **zero programming background**. Before generating files, greet them plainly and confirm which job they are doing:

| Volunteer Role | Typical Goal | What You Produce With Them | What They NEVER Need to Do |
| :--- | :--- | :--- | :--- |
| **Role A — Worker or Job-Seeker Sharing a Receipt** | Share a company Terms of Service clause, help-center rule, job posting, or state law link. | A formatted, source-checked block ready to paste into GitHub Issue Form **`01-share-receipt.yml`** (or a comment in GitHub Discussions). | No git clone, no JSON editing, no pull request required. |
| **Role B — Cross-State Policy Researcher / Drafter** | Scope a new workplace abuse, answer open questions on a `draft` proposal, or verify which states already have a law. | `campaigns/<slug>/RESEARCH.md`, `scoping.json`, or updates to `campaign.json` (`proposals`, `evidence`, `targeting`, `draft.openQuestions`). | No HTML, no CSS, no JavaScript, and never writing formal legislative bill text. |
| **Role C — State Chapter Co-Lead or State Policy Verifier (`US-XX`)** | Bring an approved (`"ready"`) campaign to their US state on `<state>.laborethics.org` (`1 to 3` local volunteers; 1 solo volunteer can start). | The ~30-line `campaigns/<slug>/states/us-<st>.json` file documenting their state's gap in current law and official legislative committees (plus a pointer to `regions/AGENTS.md` in `laborethics/LaborEthics` for the ZIP lookup pack). | **No domain purchase, no web server, no database required (`static` mode default), and no 700-line HTML file to edit.** Labor Ethics compiles and hosts `<state>.laborethics.org` centrally. |

### First 3 Questions to Ask When a Volunteer Says "Help Me Do My Part"
If the user hasn't already told you, ask concisely:
1. **Which path fits what you want to do today?** (Share a company/statute receipt, help research a cross-state draft like *Honest Pay Ranges* or *Ghost Jobs*, or help launch a campaign in your US state?)
2. **Which campaign and/or US state (`US-XX`) are you focusing on?**
3. *(Only if localizing for a US state):* **Are you using the default zero-database `static` mode** (recommended—residents look up and email lawmakers in-browser with zero servers or accounts), or connecting an optional chapter-owned Firebase project for state petition signatures?

*(Privacy tip for git contributors: If the volunteer wants to keep their personal email out of public git commit history before opening a pull request, remind them to enable GitHub's `Keep my email addresses private` setting and configure their local git email to `<id>+<handle>@users.noreply.github.com`.)*

---

## 1. Product Truth, Positioning & Voice Rules (Non-Negotiable)

1. **We propose changes and give workers a voice—we do NOT write bills:**
   - Labor Ethics gathers workers' and job seekers' concerns, pairs them with primary-source proof, organizes clear proposals, and helps residents contact their state lawmakers.
   - Lawmakers and legislative counsel write bills. Always use **"propose"**, **"ask lawmakers to"**, **"push for"**, or **"support legislation"** — **never** write *"draft bills"*, *"write laws"*, *"model legislation"*, or *"model bill"*.
2. **Time theft / concrete worker harm leads; fine print sharpens:**
   - Open with the practical day-to-day burden placed on workers, job seekers, or 1099 contractors, then back it up with verbatim contract clauses or statutory gaps.
3. **Zero absolutes, zero hype, zero "fast/easy" self-marketing:**
   - Never use brittle absolutes (*"100%"*, *"zero human minutes"*, *"every employer"*, *"perpetual"* unless quoting verbatim contract text).
   - Never write cheap conversion fluff (*"takes ~60 sec"*, *"in under a minute"*, *"built to respect your time"*, *"no account, no trackers"* as sales slogans).
   - Keep prose plainspoken, calm, and factual—written so a skeptical legislative director can verify every sentence in 30 seconds.
4. **Plain text only inside `.json` files:**
   - Every string in `campaign.json`, `scoping.json`, and `states/*.json` must be pure plain text. Automated checks (`scripts/validate.mjs`) immediately reject HTML tags (`<a>`, `<strong>`, `<em>`, `<script>`, etc.) and `javascript:` URLs.

---

## 2. Primary-Source, Quote-Integrity & Anti-Doxxing Rules

Every claim in this repository is built to withstand corporate legal scrutiny and legislative staff review:

1. **Publicly accessible `https://` primary sources only (zero login / NDA / clickwrap):**
   - Every statement about a named company, hiring platform, agency, or statute **must** cite a live `https://` primary-source URL with a calendar-valid `YYYY-MM-DD` `readDate`.
   - Every cited source must be **publicly readable on the open web without logging into an applicant account, signing an NDA, or clicking through confidential assessment terms** (use published Terms of Service, Candidate Privacy Policies, public Help Center / FAQ articles, public job postings, official `.gov` legislature bills/statutes, and agency guidance).
   - **Never** commit or transcribe behind-login portal screenshots, private recruiter messages, or confidential exam prompts.
   - Reject `http://` links, URL shorteners (`bit.ly`, `t.co`), and secondary blog posts when an official primary source exists.
2. **Strict quote integrity & countervailing-policy fairness:**
   - Quote exact words character-for-character. **Never join non-adjacent sentences together with an ellipsis (`...`)**; quote separate clauses as distinct quoted phrases so context is never distorted.
   - **Always disclose countervailing public company statements alongside contract fine print.** (Example: if a company's Terms of Service grant a broad AI-training license over `"User Content"` while its public Help Center says interview recordings are only used for internal matching models, state **both** facts plainly side by side.)
3. **Strict anti-doxxing rule:**
   - **Never** name or target individual non-executive employees, recruiters, HR coordinators, engineers, or interviewers.
   - **Never** link personal `linkedin.com/in/` profile URLs or personal `mailto:` addresses anywhere in JSON files, `RESEARCH.md`, issues, or pull requests (`scripts/validate.mjs` actively blocks `linkedin.com/in/`).
4. **Confirmed absences — never invent social proof:**
   - Never invent signer counts, coalition endorsements, sponsor names, or bill numbers. Mark unchecked leads in `RESEARCH.md` explicitly as `Unverified`, and keep all unverified claims out of `.json` files.
5. **180-day freshness window:**
   - `lastVerified` (`YYYY-MM-DD`) and source `readDate` values older than **180 days** are flagged as stale by `scripts/validate.mjs` and must be re-checked against live URLs before launch or promotion.
6. **Chapter legal independence & zero financial authority:**
   - Affiliated US state chapters are independent local volunteer efforts—never legal agents or partners of Labor Ethics—and may never solicit donations, open bank accounts, sign contracts, or endorse political candidates under the Labor Ethics name (`docs/CHAPTER_AGREEMENT.md` in `laborethics/LaborEthics`).

---

## 3. Mandatory Good-Faith Carve-Outs

Legislative counsel dismiss proposals that accidentally outlaw legitimate work or good-faith hiring. Every proposal (`proposals[]`) must build in narrow, objective exceptions:
- **Upfront video / audio gates (`human-review-first`):** Exempt roles where on-camera or vocal performance is the core job itself (actors, broadcasters, voiceover artists, on-camera creators)—while explicitly stating that ordinary remote work, Zoom meetings, or generic "communication skills" do not qualify.
- **Pay-range spreads & startup equity (`honest-pay-ranges`):** Require clear disclosure of whether equity/bonuses are offered and their instrument type (options, RSUs, profit-sharing) separate from guaranteed base cash, without forcing early-stage private startups to publish confidential cap-table math.
- **Posting lifespans (`ghost-jobs`):** Allow renewals past a default posting window for genuinely hard-to-fill specialized roles when funded headcount remains active and documented human recruiting occurred recently.

---

## 4. Step-by-Step Role Workflows & Complete Schemas

### Reference Formula: Follow Our First Campaigns

Every campaign folder under `campaigns/<slug>/` follows a uniform structure (`README.md`, `RESEARCH.md`, and `campaign.json` or `scoping.json`, plus `states/us-<st>.json` once localized). When authoring a new proposal or checking conventions, follow these three reference folders directly:

- **`campaigns/human-review-first/`** — **Reference `ready` + Live State campaign.** Study this for company Terms-of-Service evidence rows, unbroken verbatim quotes (zero ellipses `...`), side-by-side countervailing Help Center disclosures, a narrow good-faith job-type carve-out, and a sourced `states/us-ny.json` overlay (`loophole.sources`).
- **`campaigns/honest-pay-ranges/`** — **Reference `draft` Multi-State campaign.** Study this for comparative statutory evidence rows, `.gov`-sourced `targeting.states` exclusions (`US-CA`, `US-CO`, `US-NY`, `US-WA`), `draft.openQuestions` + `draft.promotionChecklist`, good-faith employer carve-outs (commission-only pay, private startup cap tables, unauthorized third-party scrapes), and per-option `companyOptions[].letterLine` phrasing.
- **`campaigns/ghost-jobs/`** — **Reference `scoping` campaign.** Study this for `scoping.json` + `RESEARCH.md` while tracking pending legislation before drafting `proposals[]` and `letter`.

---

### Workflow A — Format a Primary-Source Receipt (Zero Git / Zero Code)
When helping a worker or researcher submit evidence via GitHub Issue Form **`01-share-receipt.yml`**:
1. Confirm the `https://` URL is publicly accessible without login/clickwrap and is not a `linkedin.com/in/` profile.
2. Check the live text if reachable, pull exact verbatim quotes (keeping non-adjacent sentences separate), and check whether the company publishes any qualifying FAQ/privacy note.
3. Produce a clean copy-paste block matching the fields of `.github/ISSUE_TEMPLATE/01-share-receipt.yml`:
   - **Target Campaign:** `Human Review First` | `Honest Pay Ranges` | `Ghost Jobs` | `New Issue / Other`
   - **Company or Entity Name:** (corporate/platform name only)
   - **Public `https://` Primary-Source URL(s) + Read Date (`YYYY-MM-DD`):**
   - **Documented Requirement / Worker Impact:** (1–2 plain sentences)
   - **Verbatim Fine Print & Any Qualifying FAQ Note:**

---

### Workflow B — Scope an Early Issue (`campaigns/<slug>/scoping.json` + `RESEARCH.md`)
Use `"stage": "scoping"` when gathering statutory facts, pending bill statuses, and open calibration questions before freezing a full constituent letter and proposal list.

1. Write `campaigns/<slug>/RESEARCH.md` covering: (1) concrete worker harm, (2) current state/local statutes and why loopholes remain (with dated `https://` links), (3) candidate statutory guardrails + good-faith employer carve-outs, and (4) open questions for volunteers.
2. Write `campaigns/<slug>/scoping.json`:
```json
{
  "schemaVersion": 1,
  "slug": "example-issue",
  "stage": "scoping",
  "title": "Short Issue Title",
  "headline": "Plain-English One-Sentence Proposal.",
  "summary": "Neutral 2-3 sentence summary explaining the workplace or hiring problem and what statutory questions volunteers are researching.",
  "license": "CC0-1.0",
  "lastVerified": "YYYY-MM-DD",
  "targetScope": "Plain-English note on which states or laws are being researched first.",
  "openQuestions": [
    "Concrete policy calibration or carve-out question #1?",
    "Concrete statutory threshold or enforcement question #2?"
  ],
  "sources": [
    {
      "label": "Official Legislature Bill or Agency Guidance Page",
      "url": "https://example.gov/statute-or-bill",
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
3. Run `node scripts/validate.mjs`. Once merged, the issue appears automatically on `laborethics.org/drafts/` under **Early Scoping — Gathering Receipts**.

---

### Workflow C — Draft or Promote a Campaign Brief (`campaigns/<slug>/campaign.json`)
Use `campaign.json` when a proposal has 2–4 concrete asks (`proposals[]`), sourced comparative rows (`evidence[]`), a region-neutral constituent email (`letter`), and structured per-state eligibility (`targeting`).

#### Lifecycle Alignment Rules
- **While in Draft:** Set `"stage": "draft"` and `"status": "draft"`, and include the `"draft"` collaboration block (`stage`, `targetScope`, `openQuestions[]`, `promotionChecklist[]`).
- **When Ready for State Chapters:** Once open questions are resolved and sources are re-verified, set `"stage": "ready"` and `"status": "active"`, and **delete the `"draft"` key** (`scripts/validate.mjs` forbids `"draft"` metadata on `"ready"` / `"active"` packs).

#### Complete `campaign.json` Field Reference
- `schemaVersion`: `1`
- `slug`: lowercase hyphenated folder name (`^[a-z0-9]+(?:-[a-z0-9]+)*$`)
- `status`: `"draft"` or `"active"`
- `stage`: `"draft"` or `"ready"`
- `title`, `headline`, `summary`: plain text (no HTML, no `"write bills"` / `"model legislation"`)
- `license`: `"CC0-1.0"`
- `lastVerified`: `"YYYY-MM-DD"`
- `recommendedMode`: `"static"` (recommended zero-DB default) or `"firebase"`
- `topics`: array of lowercase discovery tags (include `"laborethics-campaign"`)
- `targeting`:
  - `defaultEligibility`: `"open"` (eligible in all states not marked `"excluded"`) or `"listed_only"` (eligible only in states listed in `targeting.states`)
  - `scopeSummary`: plain-text summary shown on `/drafts/`
  - `states`: map of `"US-XX"` -> `{ "eligibility": "target" | "open" | "excluded", "reason"?: "...", "sourceLabel"?: "...", "sourceUrl"?: "https://...", "readDate"?: "YYYY-MM-DD" }`. Every `"excluded"` state **must** explain `reason` in plain text (and cite the existing state statute URL + `readDate` whenever excluded due to current law).
- `community`: `{ "repoUrl": "https://github.com/laborethics/campaigns", "folderPath": "campaigns/<slug>", "discussionUrl": "...", "issuesUrl"?: "..." }`
- `companyField` *(optional)*: `{ "label", "placeholder", "defaultLetterLine" (supports {{company}}), "allowOtherFor": ["other"] }`
- `evidenceSection` *(optional)*: `{ "heading", "lead" }`
- `proposals`: non-empty array of `{ "title", "body" }` (2–4 statutory asks including good-faith carve-outs)
- `evidence`: non-empty array of `{ "entity", "subtitle"?, "requirement", "finePrint", "sources": [{ "label", "url", "readDate" }] }`
- `letter`: `{ "subject", "body" }` (plain-text region-neutral letter template)
- `companyOptions` *(optional)*: array of `{ "value", "label", "letterLine"? }`

---

### Workflow D — Localize an Approved Brief for a US State Chapter (`campaigns/<slug>/states/us-<st>.json`)

**Why this is so simple for state volunteers:** You do **not** copy or edit a 700-line HTML file, and you do **not** set up web hosting. You write **one ~30-line JSON file** at `campaigns/<slug>/states/us-<st>.json`. When paired with a verified lawmaker pack in `github.com/laborethics/LaborEthics` (`regions/us-<st>.config.json`), Labor Ethics' compiler builds the complete accessible webpage and hosts it centrally at **`<st>.laborethics.org`**.

#### Step-by-Step Checklist for the State Policy Volunteer (or Solo State Lead)
1. **Check `targeting` in `campaigns/<slug>/campaign.json`:** Confirm your state (`US-XX`) is not marked `"excluded"`. (If your state already passed a baseline law with loopholes, discuss spinning up a state-amendment brief in GitHub Discussions instead.)
2. **Verify your state's current statute live on an official `.gov` legislature site:** Confirm no existing state statute already solves the problem, note any partial local/state law and why it falls short, and record the official `https://` statute URL and today's `YYYY-MM-DD` `readDate`.
3. **Verify 1–3 relevant state legislative committees on official `.gov` sites:** Find the official committee web pages (for example, Senate Labor / Workforce / Technology and House/Assembly Labor committees). Only list a committee chair's name, official email, or phone if you confirm on the live `.gov` page that they currently hold the chair for the active session; otherwise link the official committee page alone (`2027 chair not yet named` is always better than guessing!).
4. **Pick `rolloutStatus` honestly:**
   - `"verifying"` — Use this while your state's ZIP-to-lawmaker pack (`regions/us-<st>.config.json` in `laborethics/LaborEthics`) or volunteer onboarding on `/volunteer/` is still in progress. Your state immediately shows up on `/drafts/` and the homepage ZIP lookup as *"Verifying in [State]"* so other residents can join you!
   - `"live"` — Flip to `"live"` once at least **1 verified state volunteer** is confirmed on file under `docs/CHAPTER_AGREEMENT.md` and `public/regions/us-<st>.json` is verified in `laborethics/LaborEthics`.
5. **Keep `"intake": { "mode": "static" }` by default:**
   - **`"static"` (default, zero infrastructure):** Residents match their state lawmakers by ZIP code in their browser and send pre-filled constituent emails—zero database, zero PII, zero Firebase account needed.
   - **`"firebase"` (optional chapter-owned database):** Only use if your state team has set up its **own** Firebase project (`public/<st>/<slug>/firebase-config.js` in `laborethics/LaborEthics`), agreed to act as sole data controller, and provided a working chapter privacy contact email + deletion date in the `privacy` block.
6. **Never add `hubUrl` or hosting domain fields:** `scripts/validate.mjs` rejects `hubUrl` in `states/*.json` because `<state>.laborethics.org` routing is wired centrally in `laborethics/LaborEthics`.

#### Minimal ~30-Line Template (`campaigns/<slug>/states/us-<st>.json`)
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
    "body": "Plain-English summary of what current state law covers and the specific gap that leaves applicants or workers unprotected.",
    "sources": [
      {
        "label": "Ohio Revised Code Chapter 4112",
        "url": "https://codes.ohio.gov/ohio-revised-code/chapter-4112",
        "readDate": "YYYY-MM-DD"
      }
    ]
  },
  "organizerCredit": "Organized by Ohio job seekers.",
  "statewideOfficesHeading": "Key Columbus Committees & Official Lookups",
  "statewideOffices": [
    {
      "name": "Ohio Senate Workforce & Higher Education Committee",
      "note": "Official committee page",
      "links": [
        {
          "label": "Official committee page",
          "url": "https://www.ohiosenate.gov/committees/workforce-and-higher-education"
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
*(Optional advanced keys for `states/us-<st>.json` when needed: `page` `{ title, description, mastheadSub }`, `formCopy`, `evidenceSectionOverride`, `letterPresets` `{ short, detailed }`, and—required when `intake.mode === "firebase"` on a chapter—`privacy` `{ controllerName, contactEmail, deletionDate, lastUpdated, emailPurpose }`.)*

---

## 5. Required Local Verification & Troubleshooting

Before opening or updating a pull request in `laborethics/campaigns`, always run:

```bash
node scripts/validate.mjs
```

How to fix common validator errors:
- **`contains HTML markup or javascript: links`** -> Remove `<a href>`, `<strong>`, `<em>`, or angle brackets; put URLs inside structured `sources[]` objects instead.
- **`must be a valid https:// URL` / `personal LinkedIn profile URL`** -> Replace `http://` with `https://`, expand shorteners, and replace any `linkedin.com/in/` link with a corporate or `.gov` primary source.
- **`excluded state ... must include a plain-text reason`** -> Explain why the state is excluded in `targeting.states["US-XX"].reason` and cite the state statute in `sourceLabel` / `sourceUrl` / `readDate`.
- **`hubUrl is forbidden in states/*.json`** -> Delete `hubUrl`; `<state>.laborethics.org` routing is handled automatically by `laborethics/LaborEthics`.
