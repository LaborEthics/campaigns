# Campaigns & Portable Campaign Packs (`campaigns/<slug>/`)

Every campaign in this repository lives in its own folder under `campaigns/<slug>/`:

| Folder | Stage | Contents |
| :--- | :--- | :--- |
| **[`human-review-first/`](./human-review-first/campaign.json)** | **Ready** (`US-NY` Live) | [`campaign.json`](./human-review-first/campaign.json) (`stage: "ready"`, `status: "active"`) + [`README.md`](./human-review-first/README.md) + [`RESEARCH.md`](./human-review-first/RESEARCH.md) + [`states/us-ny.json`](./human-review-first/states/us-ny.json) |
| **[`honest-pay-ranges/`](./honest-pay-ranges/campaign.json)** | **Draft** | [`campaign.json`](./honest-pay-ranges/campaign.json) (`stage: "draft"`, `status: "draft"`, `US-NY` excluded w/ source) + [`README.md`](./honest-pay-ranges/README.md) + [`RESEARCH.md`](./honest-pay-ranges/RESEARCH.md) |
| **[`ghost-jobs/`](./ghost-jobs/scoping.json)** | **Scoping** | [`scoping.json`](./ghost-jobs/scoping.json) (`stage: "scoping"`, NY `S8877` / `A6292A` source + open questions) + [`README.md`](./ghost-jobs/README.md) + [`RESEARCH.md`](./ghost-jobs/RESEARCH.md) |

A **Campaign Pack** (`campaign.json`) separates *what a campaign is asking for* from *the website code* (`laborethics/LaborEthics`) and *per-state chapter overlays* (`states/us-<st>.json`), so researchers and volunteers can work in plain text and JSON without touching HTML, CSS, or hosting configs.

---

## Lifecycle: Inbox → Scoping → Draft → Ready → State Live

1. **Inbox (`GitHub Discussions` / `Issue Forms`):** Receipts, company fine-print links, and new proposals arrive through [Discussions](https://github.com/laborethics/campaigns/discussions) or [Issue Forms](../.github/ISSUE_TEMPLATE/). Automated CI checks that every receipt includes a direct `https://` primary source and zero personal profile links.
2. **Scoping (`scoping.json` + `RESEARCH.md`):** Early statutory and empirical research with open questions, `targetScope`, and dated `https://` sources.
3. **Draft (`campaign.json`, `stage: "draft"`):** Structured policy asks, primary-source evidence, `targeting` exclusions, and `draft.openQuestions` open for volunteer collaboration.
4. **Ready (`campaign.json`, `stage: "ready"`):** Open questions settled and `draft` metadata removed; ready for U.S. state volunteer teams to localize.
5. **State Verifying / Live (`states/us-<st>.json`):** A concise per-state overlay verifying the state's existing statutory gap (`rolloutStatus: "verifying"` → `"live"` once the state's lawmaker directory in `laborethics/LaborEthics` and co-leads are verified).

### Who approves each move (proposed)

Each change carries a decision label that sets how much review it needs: corrections (`decision:correction`), new scoping briefs (`decision:scoping`), scoping → draft (`decision:draft`), state launches (`decision:state-launch`), draft → ready national promotion (`decision:promotion`, a 14-day final comment period with one position per active state chapter), pauses (`decision:pause`), and governance changes (`decision:governance`). See [`decisions/README.md`](../decisions/README.md) for the process and record template, and `docs/PARTICIPATION.md` in `laborethics/LaborEthics` for the full plan. This process is proposed and not yet enforced by CI.

### Linking a campaign to its discussion threads and decision records (optional)

Once a maintainer opens a campaign's thread in the **Campaign Dossiers** Discussion category and one thread per open question in **Open Questions**, add their numbers to the pack so the public brief page links to the exact threads:

```json
"community": {
  "discussionNumber": 42,
  "openQuestionDiscussions": [43, 44, null],
  "decisions": ["decisions/2027-03-01-honest-pay-ranges-promotion.md"]
}
```

`openQuestionDiscussions[i]` matches the i-th open question; use `null` for a question without a thread yet. Never list more numbers than open questions.

`decisions` lists the brief's merged decision records by path (`decisions/YYYY-MM-DD-<slug>-<type>.md`, see [`decisions/README.md`](../decisions/README.md)). The public brief page shows them as its decision history, and a `-promotion.md` record is what marks the 14-day comment period complete on its launch checklist. `scripts/validate.mjs` refuses a path that is malformed, repeated, or names a file that does not exist.

---

## Validation

Run the zero-dependency validator locally before opening or updating a pull request:

```bash
node scripts/validate.mjs
```

It enforces plain-text JSON (no HTML tags or `javascript:` links), live `https://` primary sources, calendar-valid ISO dates (`YYYY-MM-DD`), 180-day freshness warnings, state targeting consistency, and anti-doxxing rules (`linkedin.com/in/` and `mailto:` blocked in evidence sources).
