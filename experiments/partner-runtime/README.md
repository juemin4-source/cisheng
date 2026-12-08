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
