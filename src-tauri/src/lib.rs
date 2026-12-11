//! Soundboard core. For now only the Tauri app shell; the audio engine, library,
//! hotkeys and the rest arrive phase by phase (see docs/PLAN.md).

/// Builds and runs the Tauri app. Called from `main.rs`.
pub fn run() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
