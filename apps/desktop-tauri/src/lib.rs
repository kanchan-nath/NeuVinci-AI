use tauri::menu::{Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::Emitter;

#[tauri::command]
fn get_sidecar_url() -> String {
    "http://localhost:8430".to_string()
}

pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![get_sidecar_url])
        .setup(|app| {
            let handle = app.handle();

            // Authentic DaVinci Resolve Native macOS Top Menu Bar
            let app_menu = Submenu::with_items(
                handle,
                "NeuVinci AI",
                true,
                &[
                    &PredefinedMenuItem::about(handle, Some("About NeuVinci AI"), None)?,
                    &PredefinedMenuItem::separator(handle)?,
                    &PredefinedMenuItem::quit(handle, Some("Quit NeuVinci AI"))?,
                ],
            )?;

            let file_menu = Submenu::with_items(
                handle,
                "File",
                true,
                &[
                    &MenuItem::with_id(handle, "file_save", "Save & Sync project.json", true, Some("CmdOrCtrl+S"))?,
                    &MenuItem::with_id(handle, "file_export", "Deliver / Export...", true, Some("CmdOrCtrl+E"))?,
                ],
            )?;

            let edit_menu = Submenu::with_items(
                handle,
                "Edit",
                true,
                &[
                    &MenuItem::with_id(handle, "edit_undo", "Undo", true, Some("CmdOrCtrl+Z"))?,
                    &MenuItem::with_id(handle, "edit_redo", "Redo", true, Some("CmdOrCtrl+Shift+Z"))?,
                    &PredefinedMenuItem::separator(handle)?,
                    &MenuItem::with_id(handle, "edit_blade", "Razor / Blade Split", true, Some("CmdOrCtrl+B"))?,
                ],
            )?;

            let trim_menu = Submenu::with_items(handle, "Trim", true, &[])?;
            let timeline_menu = Submenu::with_items(handle, "Timeline", true, &[])?;
            let clip_menu = Submenu::with_items(handle, "Clip", true, &[])?;
            let mark_menu = Submenu::with_items(handle, "Mark", true, &[])?;
            let view_menu = Submenu::with_items(handle, "View", true, &[])?;
            let playback_menu = Submenu::with_items(handle, "Playback", true, &[])?;
            let fairlight_menu = Submenu::with_items(handle, "Fairlight", true, &[])?;
            let workspace_menu = Submenu::with_items(handle, "Workspace", true, &[])?;
            let help_menu = Submenu::with_items(handle, "Help", true, &[])?;

            let menu = Menu::with_items(
                handle,
                &[
                    &app_menu,
                    &file_menu,
                    &edit_menu,
                    &trim_menu,
                    &timeline_menu,
                    &clip_menu,
                    &mark_menu,
                    &view_menu,
                    &playback_menu,
                    &fairlight_menu,
                    &workspace_menu,
                    &help_menu,
                ],
            )?;
            app.set_menu(menu)?;

            app.on_menu_event(|app_handle, event| {
                let _ = app_handle.emit("neuvinci:menu", event.id().as_ref());
            });

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running NeuVinci AI");
}
