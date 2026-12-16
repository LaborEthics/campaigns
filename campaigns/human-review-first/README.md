# Human Review First — Ready Campaign

> **Status: `ready` (`campaign.json` `stage: "ready"`, `status: "active"`) — Live in `US-NY` via [`states/us-ny.json`](./states/us-ny.json).**  
> This is Labor Ethics' reference **`ready`** campaign pack demonstrating how primary-source Terms of Service quotes, countervailing company policy statements, good-faith carve-outs, and per-state overlays work together.

---

## 1. Core Worker Harm

Job seekers and 1099 contractors increasingly hit mandatory 20-to-40-minute AI or one-way webcam interviews before submitting an application or before any human reviews their resume. That shifts early screening labor onto unpaid applicants—and in several published Terms of Service, applicants also grant broad licenses over their recordings.

---

## 2. Three-Part Proposal (in `campaign.json`)

1. **Let people apply first (with a narrow performance exception):** No video or audio interview required just to submit a job or 1099 contractor application—except for roles where on-camera or vocal performance is the core job itself (such as actors, broadcasters, voiceover artists, or on-camera creators). Ordinary remote work, video meetings, or general "communication skills" would not qualify.
2. **Require human review before video interviews:** Prohibit automated mass video-interview requests after submission; limit recorded or AI video interviews to a genuinely shortlisted group of candidates for an active open role.
3. **Stop training AI on job interviews:** Void fine-print clauses that claim AI-training or sublicensing rights over applicant interview recordings, and require deletion within 30 days unless another law requires a restricted copy to be kept.

---

## 3. How This Pack Follows Our Evidence Rules

- **Publicly accessible `https://` primary sources only:** Every company row in [`campaign.json`](./campaign.json) cites live Terms of Service, Candidate Privacy Policies, and Help Center / FAQ pages readable without an account login, NDA, or clickwrap gate.
- **Unbroken verbatim quotes:** Non-adjacent sentences from Terms of Service (such as Alignerr's "Interview; Release" section) are quoted as separate clauses rather than joined with an ellipsis (`...`).
- **Countervailing statements disclosed side by side:** Where a company's public Help Center states narrower interview usage than its general Terms of Service (such as Mercor's help pages vs. Section 3.1 "User Content"), both are stated plainly.
- **Unverified reports kept out of `campaign.json`:** Community reports from Reddit (`Handshake AI`, `Turing`) are documented in [`RESEARCH.md`](./RESEARCH.md) as unverified leads and excluded from the public petition selector.

---

## 4. Localize for Another U.S. State

1. Verify your state's current laws and relevant legislative committees on official `.gov` websites.
2. Add a concise `campaigns/human-review-first/states/us-<st>.json` file following [`AGENTS.md`](../../AGENTS.md) Workflow D (starting with `"rolloutStatus": "verifying"` and `"intake": { "mode": "static" }`).
3. Validate locally before opening a pull request:
   ```bash
   node scripts/validate.mjs
   ```
