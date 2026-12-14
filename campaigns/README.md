# Campaigns & Portable Campaign Packs (`campaigns/<slug>/`)

Every campaign in this repository lives in its own folder under `campaigns/<slug>/`:

| Folder | Stage | Contents |
| :--- | :--- | :--- |
| **[`human-review-first/`](./human-review-first/campaign.json)** | **Ready** (`US-NY` Live) | [`campaign.json`](./human-review-first/campaign.json) (`stage: "ready"`, `status: "active"`) + [`RESEARCH.md`](./human-review-first/RESEARCH.md) + [`states/us-ny.json`](./human-review-first/states/us-ny.json) |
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

---

## Validation

Run the zero-dependency validator locally before opening or updating a pull request:

```bash
node scripts/validate.mjs
```

It enforces plain-text JSON (no HTML tags or `javascript:` links), live `https://` primary sources, calendar-valid ISO dates (`YYYY-MM-DD`), 180-day freshness warnings, state targeting consistency, and anti-doxxing rules (`linkedin.com/in/` and `mailto:` blocked in evidence sources).
