# Soundboard app plan

Dec 10, 2026

## Summary

Build a free, MIT-licensed Windows soundboard in Tauri 2 that plays sounds into Discord, games and OBS through a virtual mic, with a Discord bot as a second route.

- **Who it's for:** you and your friends first, then anyone on GitHub.
- **Core loop:** press a hotkey in a game; friends in Discord hear the clip over your voice, and you hear it on your headset.
- **Name:** not picked yet. The code uses the working name `soundboard` until you choose one before the first release. Ideas: Kodama (echo), Hibiki (resonance), Oto (sound). Check GitHub and crates.io for clashes.

**Goals for v1**

- A hotkey plays a sound into voice chat right away (target: under 50 ms to your headset), while your voice keeps going through.
- Separate volumes for your mic, the sounds friends hear, and what you hear.
- Fast library building: drag in files or paste a link (YouTube, MyInstants, TikTok, direct audio).
- Trim and volume per sound, without touching the original file.
- Boards shared with friends as one file.
- A Windows 10/11 installer on GitHub Releases that updates itself.

**Not in v1**

- macOS and Linux builds.
- Voice changer effects.
- A custom virtual audio driver: VB-Cable does that job.
- Accounts, a cloud library or an online pack store.
- A mobile app.

## Decisions

These are your answers and they set the scope; everything else in this plan is a proposal you can change.

| Topic | Decision |
| --- | --- |
| Main uses | Voice chat (Discord, games), streaming (OBS, Twitch), sharing sound packs with friends |
| Platform | Windows 10 and 11 only for v1 |
| Stack | Tauri 2: Rust core, web UI |
| Voice-chat route | Both: VB-Cable virtual mic first, Discord bot as a second mode |
| v1 features | Global hotkeys, trim and volume per sound, download from links, shareable sound packs |
| Main screen | Tile grid and compact list, with a toggle |
| Repo | Your own GitHub account, built solo, contributions welcome |
| License | MIT |

## Tech stack

Rust owns everything audio and system-level; the Vue UI only shows state and sends commands. These are proposals: swap any of them before Phase 0.

| Layer | Choice | Job |
| --- | --- | --- |
| App shell | Tauri 2 | Window, tray, installer, updater, bridge between UI and Rust |
| UI | Vue 3, TypeScript, Vite, Pinia | Screens, components, UI state |
| Styling | Tailwind CSS | Dark theme, grid and list layouts |
| UI to Rust | Tauri commands and events | UI calls `play_sound(id)`; Rust emits `playback:started` |
| Audio I/O | cpal (WASAPI) | Mic input, headset output, VB-Cable output |
| Decoding | symphonia | MP3, WAV, OGG Vorbis, FLAC, AAC/M4A to raw samples |
| Resampling | rubato | Fits clips and the mic to each device's sample rate |
| Mixer | Own Rust code with lock-free queues (ringbuf, crossbeam-channel) | Sums the playing sounds and the mic for each output |
| Storage | SQLite via rusqlite (bundled) and rusqlite_migration | Sounds, boards, settings |
| Hotkeys | tauri-plugin-global-shortcut | System-wide hotkeys |
| Trim editor | wavesurfer.js with its regions plugin | Waveform with drag handles |
| Link downloads | reqwest, plus yt-dlp fetched on first use | Links to audio files |
| Discord bot | serenity and songbird 0.6 or newer | Bot joins voice and plays clips |
| Packs | zip and serde_json crates | Export and import `.sbpack` files |
| Secrets | keyring crate (Windows Credential Manager) | Stores the bot token |
| Background and updates | Tauri tray API; autostart, single-instance and updater plugins | Runs in the tray, starts with Windows, updates from GitHub Releases |
| Quality | cargo test, clippy, rustfmt, Vitest, ESLint, Prettier | Tests and lint in CI |

Vue is picked because its templates feel closest to Blade and Alpine; React or Svelte work just as well with Tauri.

**If you know Laravel**

- Tauri commands work like controller actions: the UI calls one by name, like hitting a route.
- Tauri events work like broadcasting: Rust pushes updates and the UI listens.
- A Pinia store holds UI state, like a Livewire component's public properties.
- Migrations run in order at startup, like `php artisan migrate`.
- yt-dlp runs as a child process, like `Process::run()`.
- The Discord bot runs beside the app, like a queue worker.

## Architecture

```mermaid
flowchart LR
  hotkey["Hotkey or click"]
  library["Sound library"]
  mic["Real mic"]
  mixer["Engine / mixer<br/>48 kHz stereo f32"]
  monitor["Monitor output<br/>(your headset)"]
  cable["Virtual mic output<br/>(CABLE Input)"]
  bot["Discord bot<br/>(songbird)"]

  hotkey -- "play(sound id)" --> mixer
  library -- "decoded clips" --> mixer
  mic -- "~20 ms ring buffer" --> mixer
  mixer -- "sounds" --> monitor
  mixer -- "sounds + your voice" --> cable
  mixer -- "sounds" --> bot
```

Sounds reach every route the selector allows; your voice only ever goes to the virtual mic.

The audio paths:

- Hotkey or click to engine: `play(sound id)` through a lock-free command queue.
- Sound library to engine: clips decoded with symphonia, trimmed, gain and fades applied, resampled to 48 kHz.
- Real mic to engine: captured with cpal, resampled, held in a ring buffer of about 20 ms.
- Engine to monitor output (your headset): sounds only.
- Engine to virtual mic output (`CABLE Input`): sounds plus your voice; Discord, games and OBS read `CABLE Output`.
- Engine to Discord bot (songbird): sounds only, into your voice channel.

## v1 features

v1 does four jobs: route sounds into voice chat, trigger them with hotkeys, build the library fast, and share boards. The "Done when" checks in the build phases test each of them.

### Audio routing

- **Monitor output:** what you hear, on your headset. Own device picker and volume.
- **Virtual mic output:** written to `CABLE Input (VB-Audio Virtual Cable)`. Discord, games and OBS pick it up as `CABLE Output`. Own device picker and volume.
- **Mic passthrough:** the app captures your real mic and mixes it into the virtual mic, so friends hear you and the sounds together. Toggle, volume and level meter.
- **Route selector:** virtual mic, Discord bot, or both.
- Up to 16 sounds at once, with a limiter on each output so loud stacks don't clip.
- Mixing runs at 48 kHz stereo, 32-bit float; a device with another rate gets resampled audio.
- The mic ring buffer aims for about 20 ms of audio and drops or pads samples to stay there, because the mic and the cable run on separate clocks.
- If a device disappears, its output pauses with a warning and resumes when the device returns.

### Setup wizard

Runs on first start and can be reopened from Settings.

1. Pick your headset and your real mic.
2. Check for VB-Cable. If it's missing, show a button to vb-cable.com, explain that it's free donationware, and re-check after the install.
3. Test: play a sample sound and show both level meters.
4. Show the Discord settings to change: input device `CABLE Output`, input mode Voice Activity, noise suppression None, echo cancellation and automatic gain control off.

### Library and boards

- Import with a file picker or drag and drop: MP3, WAV, OGG, FLAC, M4A/AAC. Files are copied into the app's data folder, and the copy is never modified.
- Each sound has a name, icon (emoji or icon name), colour, hotkey, trim, gain, fades and play mode.
- A board is a named group of sounds; one sound can sit on several boards.
- An "All sounds" view with search by name.
- Waveform peaks are computed once on import and stored.
- Importing a file that's already in the library (same SHA-256) asks before adding it again.

### Main screen

- **Sidebar:** boards, All sounds, Downloads, Settings.
- **Top bar:** search, grid/list toggle (remembered per board), Stop all.
- **Grid view:** big tiles with icon, name, colour, hotkey badge and a progress ring while playing; drag to reorder; right-click to edit, set a hotkey or remove.
- **List view:** dense rows with play button, name, length, hotkey and gain; sortable columns.
- **Bottom bar:** mic passthrough toggle and meter, the three volumes, route status ("VB-Cable OK", "Bot in #general").
- Dark theme by default. Closing the window keeps the app in the tray, so hotkeys keep working.

### Hotkeys

- A hotkey per sound, recorded by pressing the keys in a hotkey field.
- Global hotkeys for Stop all and for toggling mic passthrough.
- If Windows refuses a hotkey because another app holds it, say which one failed.
- Warn when a plain letter or number key is bound, and suggest numpad keys, F13 to F24 (macro pads, Stream Deck) or Ctrl+Alt combos.
- Play mode per sound: Overlap (default), Restart, or Toggle (press again to stop).
- Sounds with hotkeys are decoded into memory at startup, so they start instantly.

### Trim and volume editor

- Opens on double-click, and by itself after a link download.
- Waveform with draggable start and end handles, zoom, and a preview that plays only on your headset.
- Gain from -24 to +12 dB with a clipping warning; Normalize sets the peak to -1 dBFS.
- Fade in and fade out, 5 ms by default to avoid clicks.
- Non-destructive: trim, gain and fades are numbers in the database.

### Download from links

- Paste a link into the URL box, or anywhere in the window.
- Direct audio links (.mp3, .wav, .ogg) download over plain HTTP.
- MyInstants pages: read the page and take its MP3 link.
- Everything else (YouTube, TikTok and the other sites yt-dlp supports) goes through yt-dlp. The app downloads yt-dlp.exe on first use after asking, keeps it in its `tools` folder, and offers an Update tools button.
- Ask yt-dlp for M4A first (`-f "bestaudio[ext=m4a]/bestaudio/best"`), which symphonia decodes without ffmpeg. Fetch ffmpeg on demand only for formats symphonia can't read, such as Opus.
- Limits: 10 minutes and 100 MB per download (`--match-filter "duration<=600"`, `--max-filesize 100M`, `--no-playlist`), a cancel button, clear errors.
- The new sound keeps its source link and opens in the trim editor.

### Sound packs

- Export one or more boards as a `.sbpack` file (rename the extension when the app gets its name).
- Import with a button, drag and drop, or double-click (file association).
- Hotkeys are never exported: they belong to each person's keyboard.
- On import: check the manifest version, block unsafe paths in the zip, cap the pack at 500 MB, accept only audio files, skip exact duplicates, and rename clashing boards ("Memes (2)").

### Discord bot mode

- You create your own bot in the Discord Developer Portal and paste its token: an open source app can't ship one. The settings page links a step-by-step guide.
- Invite scopes: `bot` and `applications.commands`. Permissions: View Channel, Connect, Speak.
- The token lives in Windows Credential Manager only, never in the database, logs or packs.
- Join from the app (pick server and voice channel) or with `/join` and `/leave`. Follow me joins the voice channel you're in, taking the bot application's owner as "you".
- Clips play through the bot with the same trim, gain and fades as on the virtual mic.
- Uses serenity and songbird 0.6 or newer, because Discord voice now requires DAVE encryption (see Risks and gotchas).
- Reconnects with backoff and shows Discord's close code if joining fails.
- Gateway intents: Guilds and Guild Voice States only, both non-privileged.

### Streaming with OBS

- No extra code in v1. OBS gets the sounds through Desktop Audio when your monitor output is the Windows default device.
- Or add `CABLE Output` in OBS as an Audio Input Capture to get your mic plus sounds; then remove your separate mic source, or your voice is captured twice.
- The README gets a short OBS section with both setups.

### Settings

- Devices and volumes, a table of all hotkeys, bot setup, tools (yt-dlp version and update), storage folder, start with Windows, close to tray, check for updates.

## Data model and pack format

One SQLite file holds the library and the sound files sit next to it, all in Tauri's app local data folder (`%LOCALAPPDATA%\<app identifier>\`): `library.db`, `sounds\`, `tools\`.

```sql
-- one row per clip
CREATE TABLE sounds (
  id            TEXT PRIMARY KEY,                   -- UUID v7
  name          TEXT NOT NULL,
  file_name     TEXT NOT NULL,                      -- file inside sounds\
  original_name TEXT,
  source_url    TEXT,                               -- link it was downloaded from
  sha256        TEXT NOT NULL,
  duration_ms   INTEGER NOT NULL,
  sample_rate   INTEGER NOT NULL,
  channels      INTEGER NOT NULL,
  peaks         BLOB NOT NULL,                      -- min/max pairs for the waveform
  trim_start_ms INTEGER NOT NULL DEFAULT 0,
  trim_end_ms   INTEGER,                            -- NULL = play to the end
  gain_db       REAL    NOT NULL DEFAULT 0,
  fade_in_ms    INTEGER NOT NULL DEFAULT 5,
  fade_out_ms   INTEGER NOT NULL DEFAULT 5,
  play_mode     TEXT    NOT NULL DEFAULT 'overlap', -- overlap | restart | toggle
  hotkey        TEXT UNIQUE,                        -- e.g. 'Ctrl+Alt+Numpad1'
  icon          TEXT,                               -- emoji or icon name
  color         TEXT,                               -- '#RRGGBB'
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);
CREATE INDEX sounds_sha256 ON sounds(sha256);

CREATE TABLE boards (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  icon       TEXT,
  color      TEXT,
  view_mode  TEXT NOT NULL DEFAULT 'grid',          -- grid | list
  position   INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE board_sounds (
  board_id TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  sound_id TEXT NOT NULL REFERENCES sounds(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  PRIMARY KEY (board_id, sound_id)
);

-- devices, volumes, global hotkeys, route, window state
CREATE TABLE settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL                               -- JSON
);
```

Global hotkeys (Stop all, mic toggle) live in `settings`; the app checks they don't clash with sound hotkeys.

### Sound pack file

A `.sbpack` file is a zip holding `manifest.json` and a `sounds/` folder with one audio file per sound.

```json
{
  "format": "soundboard-pack",
  "format_version": 1,
  "name": "Meme pack",
  "author": "Mati",
  "created_at": "2026-12-10T21:00:00Z",
  "app_version": "0.1.0",
  "boards": [
    {
      "name": "Memes",
      "icon": "laugh",
      "color": "#f97316",
      "view_mode": "grid",
      "sounds": ["0193b5e2-7c1a-7d4e-9f00-2b6c1e8a4d10"]
    }
  ],
  "sounds": [
    {
      "id": "0193b5e2-7c1a-7d4e-9f00-2b6c1e8a4d10",
      "file": "sounds/0193b5e2-7c1a-7d4e-9f00-2b6c1e8a4d10.m4a",
      "sha256": "<hex>",
      "name": "What a save!",
      "trim_start_ms": 120,
      "trim_end_ms": 2300,
      "gain_db": -3.0,
      "fade_in_ms": 5,
      "fade_out_ms": 20,
      "play_mode": "restart",
      "icon": "hand",
      "color": "#3b82f6",
      "source_url": null
    }
  ]
}
```

- A `format_version` newer than the app knows is refused with a prompt to update the app.
- Sound ids that clash with the library get new UUIDs on import, and board references are remapped.
- Only files under `sounds/` with an audio extension are read; anything else in the zip is ignored.
- Hotkeys are never written to a pack.

## Repo layout

One repo: the Vue UI in `src/`, the Rust core in `src-tauri/`, user guides in `docs/`. Keep the audio engine free of Tauri types so it can be unit-tested on its own.

```text
soundboard/
├── src/                      Vue 3 + TypeScript UI
│   ├── components/           SoundTile, SoundRow, TrimEditor, HotkeyField, DevicePicker, LevelMeter
│   ├── views/                BoardView, LibraryView, DownloadsView, SettingsView, SetupWizard
│   ├── stores/               Pinia: boards, sounds, audio, settings, bot
│   ├── lib/ipc.ts            typed wrappers for invoke() and events
│   └── main.ts
├── src-tauri/
│   ├── src/
│   │   ├── lib.rs            Tauri builder, plugins, tray, shared state
│   │   ├── commands/         #[tauri::command] functions the UI calls
│   │   ├── audio/            engine, mixer, devices, decode, resample, mic, meters
│   │   ├── library/          db, migrations, sounds, boards, import
│   │   ├── hotkeys.rs
│   │   ├── downloads/        direct, myinstants, ytdlp, tools
│   │   ├── packs.rs
│   │   └── discord/          bot (serenity + songbird)
│   ├── capabilities/         Tauri permission files
│   ├── icons/
│   ├── Cargo.toml
│   └── tauri.conf.json
├── docs/                     PLAN.md, setup guides (VB-Cable, Discord, bot, OBS), pack format
├── .github/workflows/        ci.yml, release.yml
├── CLAUDE.md
├── CONTRIBUTING.md
├── LICENSE                   MIT
└── README.md
```

## Build phases

Eight phases, in order; finish and test each one before Claude Code starts the next. The virtual mic comes early because it is the hardest part and the reason the app exists.

1. **Phase 0: Skeleton**
   - Create the Tauri 2 app (Vue + TypeScript); add Tailwind, Pinia, ESLint, Prettier, rustfmt and clippy settings.
   - Add LICENSE (MIT), a README stub, CLAUDE.md and `.gitignore`.
   - GitHub Actions on `windows-latest`: clippy with warnings as errors, `cargo test`, lint, Vitest and a debug build.
   - Done when: `npm run tauri dev` opens an empty dark window and CI is green on the first push.
2. **Phase 1: Library and playback on your headset**
   - SQLite with migrations; import by picker and drag and drop; probe length; store waveform peaks.
   - Audio engine: decode, resample, mix, monitor output with a device picker.
   - Boards: create, rename, delete, reorder; grid and list views with the toggle; search; Stop all.
   - Done when: 10 dropped files show up as tiles, each plays on the chosen headset when clicked, and everything is still there after a restart.
3. **Phase 2: Virtual mic**
   - VB-Cable detection and the setup wizard.
   - Mic capture, ring buffer with drift handling, mix into `CABLE Input`; three volume sliders and level meters.
   - Unplugging and replugging a device doesn't crash the app.
   - Done when: with Discord's input set to `CABLE Output`, a friend hears your voice and the sounds together, with no crackles over a 30-minute call.
4. **Phase 3: Hotkeys and the trim editor**
   - Hotkey field, register and unregister on change, conflict errors, warnings for plain keys, Stop-all and mic-toggle hotkeys, play modes, preloading.
   - Trim editor: waveform, handles, preview, gain, fades, Normalize.
   - Done when: in a fullscreen game, a numpad hotkey plays the trimmed clip into Discord, and changing the trim changes what friends hear.
5. **Phase 4: Download from links**
   - URL box and paste handling; the direct, MyInstants and yt-dlp paths; tool download with consent and an update button; progress, cancel, limits.
   - Done when: a YouTube, a MyInstants, a TikTok and a direct MP3 link each become a playable sound, and a broken link shows a clear error.
6. **Phase 5: Sound packs**
   - Export, import, the `.sbpack` file association, validation, duplicate handling.
   - Done when: a board exported on one PC imports on another with the same trims and gains, and a zip with `../` paths is rejected.
7. **Phase 6: Discord bot mode**
   - Token field (Credential Manager), bot guide, connect, channel picker, `/join` and `/leave`, Follow me, route selector, reconnects.
   - Done when: the bot joins your voice channel, plays a clip on a hotkey with the same trim and gain, and stays connected for an hour.
8. **Phase 7: Polish and first release**
   - Tray, close to tray, start with Windows, single instance, app icon, NSIS installer.
   - Updater with signed update files on GitHub Releases; release workflow on `v*` tags.
   - README with screenshots and the setup guides, CONTRIBUTING.md, issue templates, CHANGELOG.
   - Done when: v0.1.0 installs from GitHub Releases on a clean Windows 11 PC, works end to end, and updates itself to v0.1.1.

## Risks and gotchas

The biggest technical risk is Discord's encryption rule for the bot; most of the rest are settings users must change, so the setup wizard and README carry them.

| Risk | What to do |
| --- | --- |
| Since 1 March 2026, Discord shuts clients and apps without DAVE encryption out of calls ([Discord](https://discord.com/blog/bringing-dave-to-all-discord-platforms)). The voice gateway closes them with code 4017, "E2EE/DAVE protocol required" ([docs](https://docs.discord.com/developers/topics/opcodes-and-status-codes)). | Use songbird 0.6.0 or newer: that release, from 5 April 2026, added DAVE ([release notes](https://github.com/serenity-rs/songbird/releases)). Test the bot in a real call early in Phase 6. |
| VB-Cable is donationware. It may be bundled unmodified only if users can see it is VB-Audio's and can donate; the A+B and C+D cables may not be bundled ([VB-Audio](https://vb-audio.com/Services/licensing.htm)). | v1 links to the official download. If you bundle it later, name www.vb-cable.com and say it is donationware. |
| A global hotkey takes its key away from other apps: a hotkey on `G` stops `G` working in games and chat. | Suggest numpad, F13 to F24 or Ctrl+Alt combos; warn on plain keys. |
| Discord's noise suppression, echo cancellation and automatic gain control can cut or squash sound effects and music. | The wizard says to turn them off for `CABLE Output`; the bot route avoids them. |
| With push to talk, Discord sends nothing unless the key is held. | Recommend Voice Activity in v1; auto push-to-talk is a later idea. |
| The mic and VB-Cable run on separate clocks, so a naive buffer crackles or drifts out of sync on long calls. | Ring buffer with a target fill that drops or pads samples; 30-minute soak test in Phase 2. |
| Sites change and yt-dlp breaks; YouTube's terms don't allow downloading most videos. | Fetch yt-dlp on demand with an update button; download only when the user asks; the README asks people to use only sounds they may use. |
| Bundling ffmpeg puts its LGPL/GPL terms into the installer. | Prefer M4A so ffmpeg isn't needed; fetch it on demand when it is. |
| Unsigned installers trigger Windows SmartScreen warnings. | Fine for friends at first; look at code signing before a wider launch. |
| A leaked bot token lets someone else control the bot. | Credential Manager only, never logged; reset it in the Developer Portal if it leaks. |
| A malicious pack could write outside its folder or fill the disk. | Path checks, a size cap, audio files only. |

## Later ideas

None of these are in v1; keep them as GitHub issues labelled `later`.

- Auto push-to-talk: hold Discord's push-to-talk key while a sound plays.
- Noise suppression for your mic inside the app (RNNoise via the `nnnoiseless` crate), so Discord's can stay off.
- A separate output for OBS, and OBS WebSocket control (switch boards with scenes).
- A Stream Deck plugin.
- Loudness matching across the library (EBU R128).
- Text-to-speech clips.
- A community pack gallery: a GitHub-hosted index of packs.
- macOS and Linux builds.
- A German UI.
- Voice effects on the mic (pitch, robot).

## Handing it to Claude Code

Export this doc as Markdown, save it in a new repo as `docs/PLAN.md`, add the `CLAUDE.md` below at the repo root, then give Claude Code the first prompt.

### CLAUDE.md starter

```markdown
# soundboard (working name)

Open source Windows soundboard: Tauri 2 with a Rust core and a Vue 3 + TypeScript UI. MIT license.
The full plan is in docs/PLAN.md. Work one phase at a time and stop at each phase's "Done when" check.

## Commands
- `npm run tauri dev`: run the app
- `npm run lint` and `npm test`: UI checks
- `cargo clippy --all-targets -- -D warnings` and `cargo test` (in src-tauri/): Rust checks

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
```

### First prompt

```text
Read docs/PLAN.md and CLAUDE.md. Then do Phase 0 only: set up the Tauri 2 + Vue 3 + TypeScript app with Tailwind and Pinia, the linters, the MIT LICENSE, a README stub and the GitHub Actions CI from the plan. Use the working name "soundboard". Show me your plan for Phase 0 before writing code, and stop when its "Done when" check passes.
```

For each later phase: "Do Phase N from docs/PLAN.md. Show me your plan first, and stop at its Done when check."

## Sources

- [Bringing DAVE to all Discord platforms](https://discord.com/blog/bringing-dave-to-all-discord-platforms), Discord blog
- [Opcodes and status codes](https://docs.discord.com/developers/topics/opcodes-and-status-codes), Discord developer docs
- [songbird releases](https://github.com/serenity-rs/songbird/releases), GitHub
- [VB-Audio licensing](https://vb-audio.com/Services/licensing.htm), VB-Audio
- [Global Shortcut plugin](https://v2.tauri.app/plugin/global-shortcut/), Tauri docs
