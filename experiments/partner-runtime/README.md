# Partner Runtime — isolated experiment

This branch does not change production ArkTS, desktop code or user data. Pure JavaScript ES module, no runtime dependencies. Not a production-ready engine.

## Run
From repository root:
```sh
node experiments/partner-runtime/test.mjs
node experiments/partner-runtime/simulate.mjs
```
To use the visual debugger, serve the repository locally (do not expose this prototype on a public interface):
```sh
python -m http.server 8000 --bind 127.0.0.1
```
Open http://127.0.0.1:8000/experiments/partner-runtime/ . No real personal data; saves demo state to browser localStorage. The debugger uses UTC, virtual time, manual fact injection and explicit signals. Reset clears current event state; it retains loaded event pack and preferences.

## Files
- runtime.mjs: pure transition engine, validation, sample pack and 19 executable regressions.
- events.json: editable six-event content pack, no executable code.
- test.mjs: command-line regression runner.
- simulate.mjs: multi-profile, 30-day deterministic test harness; reports distribution, not real-world prediction.
- index.html: browser debugger; edit/validate pack, advance time, trigger sessions, reply, cancel and reload.

## V0.1–V0.2 baseline semantics / known limitations (superseded where V0.3 below adds capabilities)
- The engine returns a new JSON-serializable state; a production host must persist it atomically before presenting outputs. Browser demo storage and JSON round-trip are not a production repository or multi-device sync. No OS scheduling, notifications, audio, platform calls, real life facts, user identity or production UI.
- Facts are trusted caller input; missing facts cannot satisfy affirmative conditions. Scope checks are coarse prototype checks, not full HistoryAccess privacy enforcement. Already emitted messages are not retroactively erased on permission revoke; production retention policy must be explicit.
- Initially only say, choice, branch, schedule, end were implemented (see V0.3 extensions below). No actual business write commands. Optional events only; appointments and mandatory tasks remain outside this engine.
- Version change cancels pending instances; content version bump is required on change (not enforced by digest). No general migration or pinned multi-version storage.
- Time windows are sampled on explicit tick; jumps skip elapsed windows, follow-ups expire, day budgets are computed using caller supplied offset. No DST/timezone policy, cross-day windows, background process or missed-appointment guarantees yet.
- The prototype retains all history, scans arrays and uses no indexes; profile simulations are small. Need bounded retention/compaction, schedule index, signal idempotency receipts and full snapshot validation before production.
- A quiet state suppresses new optional starts but does not suppress an explicit response. Events with same definition+subject cannot be active simultaneously. Schedule graph is acyclic.
- 19 core regressions were executed in a JavaScript isolate before committing; actual Node/ArkTS build and browser/OS tests have not been executed. Browser lab and simulation script are additional artifacts, not verified UI deliverables.

## Text authoring (second iteration)
- events.story: human-editable DSL; @event, @trigger, @scope, @subject, @if, @cooldown, @ttl, @version, @weight, @priority; :: node, > dialogue variant, - choice id label -> node. First node is entry. Durations m/h/d. Conditions eq/gte/exists; values are JSON literals. No executable scripting.
- authoring.mjs: parser with line-level syntax errors, compiler validation, content metrics and version comparison. Orphan followups reported. authoring.test.mjs: 13 regressions. compile.mjs: CLI.
- Compile without overwriting checked-in fixture: `node experiments/partner-runtime/compile.mjs experiments/partner-runtime/events.story /tmp/partner-events.json experiments/partner-runtime/events.json`.
- `node experiments/partner-runtime/authoring.test.mjs` runs authoring regressions. Browser lab now includes DSL editor, validation, load and JSON export. Draft text is not saved automatically. New version required for changes to existing definitions via editor/CLI previous-pack comparison. Removed/re-added IDs not tracked across multiple historical packs.
- Choice submission now requires choiceId (output message ID) as well as instance and option; stale UI choices cannot answer a different node. No public production API changes.
- Verified core and authoring tests in JS isolate; 20 profiles × 30 days simulation executed with 989 instances, 1164 messages, 188 choices, no duplicate IDs, six definitions seen. Browser module syntax checked, DOM/Node CLI/ArkTS and system delivery still pending.

## Runtime V0.3: performance / state / context
- New opcodes: wait (1–300000ms, persisted paused state), cue (image/animation show/hide, voice/music play/stop), set (declared scalar local), random (weighted finite graph), choice saveAs, schedule carry, branch source local/fact. Mutex group applies per subject to active/scheduled instances; a scheduled child with the same mutex as an active parent is blocked. No general loops.
- Template syntax: {{fact.title|这个项目}} / {{local.reply|未知}}. Registry validated; fallback required. Resolve facts at actual emission, not scheduling; inserted strings are never reinterpreted as templates. Missing facts aren't true. Local values are only literals/explicit choice IDs, no arbitrary fact copy. Carry is opt-in per variable. Caller remains responsible for providing authorized facts.
- Asset manifest: id/kind/version only, no executable path/URL. Cue outputs contain stable ID, asset version, media and action. This is an intent protocol, not real media playback. Renderer must own playback lifecycle and deduplicate outputs, including cancellation and process death. Asset changes require version bump of referring event when using checkUpgrade. Raw direct transition callers must honor the upgrade contract.
- Wait resumes on tick at or after dueAt, rechecks scope/facts and expiry, quiet defers it; next wait is relative to actual resume. No catch-up burst through multiple waits. nextWakeAt is the earliest persisted scheduled/paused due time, not an OS alarm or guaranteed wake time; can be overdue while quiet/budget-blocked. Host must avoid busy polling and schedule expiry/permission changes separately.
- Optional context.debug emits aggregate candidate filter diagnostics without raw facts. Hard priority and window-attempt semantics unchanged: candidates not selected are considered consumed for that day, so some events may never trigger with current policies. No fairness guarantee yet.
- performance.story / performance.json: separate two-event example with cues, pauses, template, choice, carry and weighted follow-up. Browser: load performance example text, compile/load (replaces pack), then send session.finished and advance +2s. UI shows cue metadata only, no actual assets.
- Regression scripts: runtime.extended.test.mjs (16), performance.test.mjs (5), runtime.diagnostics.test.mjs (4). Along with 19 original runtime + 13 original authoring tests, total 57. Executed in JS isolate, not native build. stress.mjs generates 500 synthetic events and runs four profiles for 30 days. Results: {"definitions":500,"profiles":4,"days":30,"starts":333,"uniqueDefinitions":183,"duplicateOutputs":0,"maxAttemptsPerProfile":8800}. Coverage is limited by small sample and daily budget; synthetic run not real content coverage. Snapshot size/retention/indexing remain open.

Final re-read verification: all 57 regression cases executed from committed source in a JS isolate after diagnostics changes; baseline 20 × 30-day simulation remained unchanged. Browser syntax checked; no DOM or OS tests. Lab defaults debug=true for fresh demo state.

## Runtime V0.4: indexing and long-lived narrative state
- prepare(pack) compiles, deep-freezes, and indexes signal names, hourly buckets, nodes, assets, flags. compile remains editable; transition rebuilds indexes for unprepared packs. Per-transition sets/maps index recent starts, active instances and output/signal IDs. No native performance benchmark.
- Automatically prune daily attempts before the earliest possible local date at current monotonic timestamp (supported offset ±14h); prune start timestamps only when no supported local day can still use them. Retains full instances/inbox/signal receipts; no loss of cooldown/cancellation semantics. This is limited compaction, NOT full snapshot compaction. Subject bags/flags and old signals/history still grow. No time regression support.
- say shuffle: persistent bag per definition/version/subject/node, each distinct authored variant once per cycle and no consecutive same variant across cycle boundary when 2+ variants. Template substitutions can still yield identical rendered text. Old-version bags cleared. Default remains legacy random.
- context.selectionPolicy='balanced': within hard priority band, effective weight = base × (4+missed credit capped at 20) × (100+sum of matching salience bonuses); silence scaled by 400. Credit per definition/version (not subject), increments on eligible draws, reset on selected. Not a starvation guarantee, lower priority still excluded, budget/quiet unchanged. Default legacy preserves prior behavior.
- @flag ID scope global/subject JSON-array; boolean or short enum tokens only. mark sets/clears; @if and branch can read flag.ID. State key includes scope, subject kind and stable subject ID. Host must use non-recycled subject IDs and manage deletion/privacy revocation; flags remain stored on scope revoke but inaccessible to normal authorized flow until re-enabled. No implicit AI, fact mutation or arbitrary text capture. Declared flag schema immutable across adjacent pack upgrades; do not reuse retired flag IDs. No general snapshot integrity validator yet.
- DSL: @salience 50 active eq true; :: a say shuffle -> z; :: b mark bookmark "left" -> z; :: b mark bookmark clear -> z. Longterm.story demonstrates independent cross-year events. In lab, load longterm text, compile/load, end session, choose bookmark, advance a year, signal resume. Separate pack replaces previous definitions. Debugger is syntax checked only.
- 73 regressions (57 prior, 12 deeper runtime, 4 DSL). Executed in JS isolate from fetched source plus compiler patch; Node/ArkTS/browser DOM still pending. stress.mjs compares both policies on 500 synthetic definitions × 4 profiles × 30 days: legacy 333 starts / 183 distinct / 0 duplicate outputs / 300 max retained attempts; balanced 333 / 194 / 0 / 300. V0.3 max retained attempts was 8800. Baseline 20 × 30-day simulation still 989 instances, 1164 outputs, 188 choices. Synthetic coverage is not production content coverage; don't extrapolate from four profiles.
