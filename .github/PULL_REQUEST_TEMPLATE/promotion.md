## Promotion or governance decision

<!-- Use this template for decision:promotion, permanent decision:pause, or decision:governance PRs.
     Open with: ?template=promotion.md  —  see decisions/README.md for the full process. -->

**Decision label:** `decision:promotion` / `decision:pause` / `decision:governance`
**Campaign:** `campaigns/<slug>/`
**Champion:** @<handle>

### Checklist (draft → ready)

- [ ] Every open question is resolved; each resolution is written into the brief and links its Discussion thread.
- [ ] Resolved questions removed from `draft.openQuestions`; `draft` block removed; `stage` set to `"ready"`, `status` to `"active"`.
- [ ] Multi-state pull: live in 1 state + 2 chapters asking to adopt, **or** 3 chapters co-sponsoring (while fewer than 3 chapters exist: 2 forming or active state teams asking).
- [ ] All `https://` sources re-verified within 180 days; `lastVerified` updated.
- [ ] Countervailing public company statements noted next to contract clauses.
- [ ] `node scripts/validate.mjs` passes.
- [ ] Decision record added at `decisions/YYYY-MM-DD-<slug>-<type>.md`.

### Final comment period

Maintainers fill this in when the FCP notice is posted.

- **FCP notice:** <link to Announcements discussion>
- **Starts:** YYYY-MM-DD · **Ends:** YYYY-MM-DD

Chapter seats: post `/consent`, `/stand-aside <reason>`, or `/block <reason>` at the start of a comment. Everyone else is welcome to comment; only chapter seats are counted.
