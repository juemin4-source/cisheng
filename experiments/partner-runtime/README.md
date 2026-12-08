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

## Semantics / known limitations
- The engine returns a new JSON-serializable state; a production host must persist it atomically before presenting outputs. Browser demo storage and JSON round-trip are not a production repository or multi-device sync. No OS scheduling, notifications, audio, platform calls, real life facts, user identity or production UI.
- Facts are trusted caller input; missing facts cannot satisfy affirmative conditions. Scope checks are coarse prototype checks, not full HistoryAccess privacy enforcement. Already emitted messages are not retroactively erased on permission revoke; production retention policy must be explicit.
- Only say, choice, branch, schedule, end are implemented. No actual business write commands. Optional events only; appointments and mandatory tasks remain outside this engine.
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
