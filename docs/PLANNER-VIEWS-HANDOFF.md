# Planner views — implementation handoff

Date: 2026-11-30. Base: `origin/main` at `f9196775e9b8b2c8535e79cc446395bd7812b5da`. Branch: `codex/planner-usecase-views`.

## Scope and status

Implemented and locally tested: four fictional Planner use cases, canonical plan/team/channel relationships, shared and personal plans, reused house/Teams compositions, a pure projection model, web/light German Planner views, portable examples, CLI/MCP discovery and component export. No changes to the original Module 3 PowerPoint, no merge, and no deployment/restart of the connected renderer.

The attempted GitHub branch push was blocked by automatic approval review: the reviewer did not consider transfer of this code and training material to the external repository explicitly authorised. No workaround or indirect upload was attempted. The implementation was retained locally at that checkpoint. The user subsequently answered the push question with “Yes”; the follow-up permits pushing this review branch to the same repository. Merge and connected-service deployment remain separate actions.

The connected MCP reported capability **6**, host `linuc`, base commit above. The local updated MCP advertises **8**. Version 7 is already used by the separate account-switcher PR; this branch does not include that feature. Reconcile the two branches before deploying a combined release; capability 8 alone does not establish that the account-switcher profile exists. Read the advertised profiles, not just the maximum version.

## Contract

Existing `planner` scenes without `view` keep their old rendering. For new scenes use capabilityVersion 8:

```json
{"id":"sc-plan","profile":"planner","team":"Campus: Team-Pendenzen","state":"before","view":"board","groupBy":"progress","asOf":"2026-11-30"}
```

- `view`: `board`, `grid`, `schedule`, `charts`.
- `groupBy`: `bucket`, `progress`, `owner`; only applies to a board.
- `filterOwner`: an existing person ID. View selection only; no permission/privacy semantics.
- `calendarMonth`: `YYYY-MM`, required by schedule. Monday-first month with five or six weeks.
- `asOf`: explicit ISO date for overdue calculations. No dependence on the host date.
- Task snapshot fields: `dueDate` and optional `startDate` as valid ISO dates, priority (`urgent|important|medium|low`), up to three short labels, and up to two existing document IDs.
- `dueDate` is canonical across compiled projections; legacy `due` display text remains supported when no ISO date exists.
- Calendar uses **due dates**, not start-to-end durations, timeline dependencies or resource loading. Tasks without a due date and outside the selected month are counted, not assigned invented dates.
- Four columns / four cards per column / eight visible tasks are teaching-image limits, not Microsoft product limits. Actual overflow also blocks rendering. A crowded month must be simplified rather than silently clipped.
- New task attachments are fictional document labels, not working SharePoint links or an access grant.
- Charts are a simplified teaching reconstruction, not a pixel-identical Microsoft dashboard. Three progress categories sum to the task total; overdue is shown separately as a subset. Task counts do not measure capacity.

Component type remains `planner.board` for backward compatibility. `view: "board"` exports the whole app with the scene’s selected Planner view. New component `view: "content"` crops the work area. `view: "bucket"` requires a board grouped by bucket. Task ID anchors work for cards, raster rows and visible calendar events; charts have no task anchors.

The project form preserves view fields and describes the active view/filter; these options are currently edited through JSON, not a full new configuration form. Web, CLI and MCP load the same scripts/styles and model.

## House, plan and access context

`plannerPlans` defines 1–4 stable plan IDs. A `scope:group` plan references `root` (a workspace team) and `channel` (its standard-channel access point). A `scope:personal` plan references only `owner`. It cannot also reference a team or channel. Task snapshot `planId` selects the plan; personal-plan tasks require `list:personal` and the same owner. Scenes reference `plan` and `viewer`; the viewer must be a team member or the personal-plan owner. A person filter does not change these relationships.

`planner` supports `surface:web|teams` with explicit context. The Teams surface reuses the existing Teams renderer and embeds the same Planner projection. `planner-placement` composes that scene next to the existing house renderer; for a personal plan it uses an explicitly personal area instead of a locked room in the team house. `get_example(kind:"planner-placement")` demonstrates both plus a second project house in six scenes. All four use-case examples now declare their own plan/team/channel context as well.

Reference pass: official Microsoft Support board, grid, My Plans and Teams-tab screenshots observed 2026-11-30. Updated navigation, pill-shaped view selectors, card hierarchy and whitespace apply only to capability-8 Planner views; old projects keep their previous rendering. This is a teaching reconstruction, not proof of the UniBas client's exact rollout. Final PPTX composition and tenant visual acceptance remain open.

## Reproduce

```bash
node check-worlds.mjs
node --test tests/*.test.mjs
node tests/planner-views-browser.mjs
node tests/render-fixture.mjs
node tools/cli.mjs example --kind planner-team-meeting --out /tmp/planner.json
node tools/cli.mjs component /tmp/planner.json --scene sc-grid --view content --out /tmp/planner-screen
node tools/build-planner-review.mjs
```

Browser commands require Chromium on PATH or `CHROMIUM=/absolute/path/to/chrome`. Local evidence used Node 24.22.3 and Chrome for Testing headless 158.0.8127.88 on Linux. Existing project dependencies were reused; no package or lockfile changes.

Validation completed: 96 unit/data tests; 18 browser/MCP checks including all five university worlds in scene/principle/presentation, all 30 new scenes, escaped task text, MCP discovery, shared/personal compositions and all four component views. Full render baseline: 16 projects / 85 slides, including 30 new slides. Existing 55 pre-Planner-extension slide fingerprints are unchanged. Linux evidence only; macOS CI and acceptance in the actual UniBas Planner tenant remain open.

Sources, teaching limits and slide placement: [concept](PLANNER-USE-CASES-2026-11-30.md). Never connect credentials or run third-party flows merely to use these fictional training images.
