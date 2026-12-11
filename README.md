# soundboard (working name)

A free, open source soundboard for Windows 10 and 11. Press a hotkey in a game: your friends in
Discord hear the clip over your voice, and you hear it on your headset. Built with Tauri 2 (Rust
core, Vue 3 UI).

> **Status:** early development. Nothing works yet: this is the project skeleton, Phase 0 of
> [the plan](docs/PLAN.md).

## Planned for v1

- Sounds into Discord, games and OBS through a virtual mic (VB-Cable), with your voice mixed in
- A Discord bot as a second route
- Global hotkeys, and trim and volume per sound
- Add sounds by drag and drop or from a link (YouTube, MyInstants, TikTok, direct audio)
- Share boards with friends as one file

## Development

You need:

- Windows 10 or 11, with WebView2 (built into Windows 11)
- [Node.js](https://nodejs.org/) 26 (see `.nvmrc`)
- [Rust](https://rustup.rs/) via rustup; `rust-toolchain.toml` picks the version
- [Microsoft C++ Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) with the
  "Desktop development with C++" workload

```sh
npm install
npm run tauri dev    # run the app
npm run lint         # ESLint, Prettier check, type check
npm test             # Vitest
npm run format       # fix formatting

cd src-tauri
cargo fmt --check
cargo clippy --all-targets -- -D warnings
cargo test
```

## License

[MIT](LICENSE)
