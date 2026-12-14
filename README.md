# Labor Ethics — Campaigns & Policy Research

Welcome to the community research and campaign-drafting repository for **Labor Ethics** ([laborethics.org](https://laborethics.org/)).

**No coding is required to contribute here.** This repository holds plain-English research dossiers, primary-source evidence, and structured policy briefs. Website code, lawmaker ZIP directories, and hosting live separately in [`laborethics/LaborEthics`](https://github.com/laborethics/LaborEthics).

---

## Three Ways to Contribute

### 1. Discuss Open Questions or Share an Experience
Have context on how a hiring practice affects workers, or thoughts on an open policy question?
- **[Open GitHub Discussions](https://github.com/laborethics/campaigns/discussions)** — Join conversations on draft proposals, share what you've seen in job postings, or weigh in on policy trade-offs.

### 2. Submit a Primary-Source Receipt or New Proposal
Found company fine print, a blocked job application, or an idea for a new issue? Use our structured forms (each takes a few fields and checks for a primary `https://` link):
- **[Share a Hiring / Fine-Print Receipt](https://github.com/laborethics/campaigns/issues/new?template=01-share-receipt.yml)** — Submit a link to company Terms of Service, a candidate FAQ, a job posting, or a state statute.
- **[Propose a New Campaign Brief](https://github.com/laborethics/campaigns/issues/new?template=02-propose-campaign.yml)** — Pitch a concrete worker/applicant harm, 2–4 practical asks for lawmakers, a good-faith exception, and primary sources.
- **[Launch an Approved Brief in My State](https://github.com/laborethics/campaigns/issues/new?template=03-launch-in-my-state.yml)** — Start localizing a `ready` campaign brief for your U.S. state (`US-XX`).

### 3. Draft or Localize With an AI Assistant
Opening this repository in Cursor, Antigravity, Claude Code, Codex, or GitHub Copilot automatically loads **[`AGENTS.md`](./AGENTS.md)**. If you are using ChatGPT, Claude, or Gemini in a browser, paste this prompt along with `AGENTS.md`:

> *"Read `AGENTS.md` in `laborethics/campaigns`. Help me [format a receipt / scope a new issue / draft answers to open questions / write a `states/us-XX.json` overlay for my state]. Keep all claims backed by dated `https://` primary sources and run `node scripts/validate.mjs` when done."*

---

## What Is Inside

| Path | What It Holds |
| :--- | :--- |
| **[`campaigns/`](./campaigns/README.md)** | One folder per issue (`human-review-first/`, `honest-pay-ranges/`, `ghost-jobs/`), including `campaign.json` or `scoping.json`, `RESEARCH.md`, and `states/us-xx.json` overlays |
| **[`AGENTS.md`](./AGENTS.md)** | Step-by-step instructions and schemas for AI-assisted research and policy drafting |
| **[`scripts/validate.mjs`](./scripts/validate.mjs)** | Zero-dependency validator (`node scripts/validate.mjs`) checking plain text, `https://` sources, ISO dates, and anti-doxxing rules |
| **[`.github/ISSUE_TEMPLATE/`](./.github/ISSUE_TEMPLATE/)** | Structured intake forms for receipts, new proposals, and state launches |

### How a Brief Moves Forward

1. **Inbox** — Receipts and ideas arrive through [GitHub Discussions](https://github.com/laborethics/campaigns/discussions) or the [three issue forms](https://github.com/laborethics/campaigns/issues/new/choose).
2. **Scoping (`scoping.json`)** — Early research, statutory tracking, and open questions gathered in `campaigns/<slug>/`.
3. **Draft (`campaign.json`, `stage: "draft"`)** — Structured asks, primary-source evidence, and target states open for volunteer collaboration.
4. **Ready (`campaign.json`, `stage: "ready"`)** — Open questions settled; ready for U.S. state volunteers to localize in `states/us-<st>.json`.
5. **State Live (`states/us-<st>.json`, `rolloutStatus: "live"`)** — Paired with a verified lawmaker directory in `laborethics/LaborEthics` and compiled onto `<state>.laborethics.org` / `laborethics.org`.

---

## Licensing

- **Campaign briefs, research dossiers, and state overlays (`campaigns/`, `README.md`, `AGENTS.md`):** Dedicated to the public domain under **[CC0 1.0 Universal](./LICENSE)** so workers, unions, nonprofits, and legislative staffers can reuse and adapt policy language freely. *(Third-party Terms of Service quotes remain the property of their respective companies and are cited for commentary and policy analysis.)*
- **Validation and triage scripts (`scripts/`):** Licensed under the **[MIT License](./LICENSE)**.
