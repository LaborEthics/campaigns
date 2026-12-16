# Decisions

This folder holds one short record for every decision that changes what Labor Ethics asks lawmakers for or how decisions are made. Records are plain Markdown, CC0 like the rest of this repository, and written in neutral third person with GitHub handles only (never emails or names).

> **Status: proposed.** The process below follows `docs/PARTICIPATION.md` in `laborethics/LaborEthics`. Until three state chapters are active, maintainers and policy reviewers act as the interim council and every final comment period still runs in public.

## Which changes need a record

| Label | Decision | Record required? |
|---|---|---|
| `decision:correction` | Typo, broken link, refreshed `readDate`, updated company terms quote | No |
| `decision:scoping` | New `scoping.json` brief | No |
| `decision:draft` | `scoping.json` → `campaign.json` with `stage: "draft"` | No (the PR is the record) |
| `decision:state-launch` | A state overlay moves `verifying` → `live`, or a state-only campaign launches | No (the PR is the record) |
| `decision:promotion` | `stage: "draft"` → `"ready"` (national promotion) | **Yes** |
| `decision:pause` | Permanent withdrawal or demotion (an emergency pause is recorded afterward) | **Yes** |
| `decision:governance` | Changes to decision rules, chapter agreement, or this process | **Yes** |

## Final comment period (promotion, permanent pause, governance)

1. The champion opens a PR with the `decision:*` label and adds a record file here using the template below.
2. A maintainer confirms the checklist and posts the FCP notice in the **Announcements** Discussion category. The clock starts then: **14 days** (21 for governance).
3. Active chapter seats post one position per comment, at the start of a line:
   - `/consent` — safe and accurate enough to launch
   - `/stand-aside <reason>` — concerns, but will not stop it
   - `/block <reason>` — must change first; reason must be a factual or legal error, an honesty-rule problem, harm to an active state campaign, or brand or legal risk
   - `/withdraw-block` — the problem is fixed
4. Anyone else can comment. Only chapter seats (and maintainers on the grounds above) are counted.
5. It passes when the period has elapsed, at least `min(3, seats)` seats consented, and no counted block remains. If the minimum is not met, the period extends once by 7 days.
6. A block that only affects one state can be resolved by marking that state `excluded` in `targeting` instead of blocking everyone.

## File name

```text
decisions/YYYY-MM-DD-<slug>-<type>.md
```

After the record is merged, add its path to the brief's `community.decisions` list (see [`campaigns/README.md`](../campaigns/README.md)) so the public brief page shows it.

## Template

```markdown
# <Campaign title> — <decision type> (YYYY-MM-DD)

- **Decision:** <one sentence, e.g. Promote `<slug>` from `draft` to `ready`.>
- **PR:** https://github.com/laborethics/campaigns/pull/<n>
- **FCP:** <start date> → <end date> (<days> days)
- **Final tally:** <n> consent · <n> stand aside · 0 unresolved blocks (link to the final tally comment)
- **Open questions resolved:** <one line each, linking each Discussion thread>
- **Concerns recorded (stand-asides):** <one line each>
- **State opt-outs:** <US-XX: reason, source>
```
