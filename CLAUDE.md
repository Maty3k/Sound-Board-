# soundboard (working name)

Open source Windows soundboard: Tauri 2 with a Rust core and a Vue 3 + TypeScript UI. MIT license.
The full plan is in docs/PLAN.md. Work one phase at a time and stop at each phase's "Done when" check.

## Commands
- `npm run tauri dev`: run the app
- `npm run lint` and `npm test`: UI checks
- `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings` and `cargo test` (in src-tauri/): Rust checks
- `npm run format` and `cargo fmt`: fix formatting

## Rules
- All audio work happens in Rust (src-tauri/src/audio); the UI never touches audio.
- The audio callback never blocks, allocates or takes a lock: talk to it through lock-free queues.
- Keep the audio engine free of Tauri types so it can be unit-tested.
- Never modify sound files; trims, gain and fades live in SQLite.
- Database changes go in a new migration, never an edit to an old one.
- The Discord bot token lives only in Windows Credential Manager; never log it.
- Write tests for mixer maths, pack validation, link parsing and hotkey parsing.
- Windows 10/11 only for now: no macOS or Linux code paths.
- Run the checks before every commit; keep commits small with clear messages.
