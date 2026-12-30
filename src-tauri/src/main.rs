#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
//! Тонкая оболочка: окно, разрешение на MIDI и запасной путь к пианино мимо браузера.

mod midi;

use tauri::webview::{PermissionKind, PermissionResponse, WebviewWindowBuilder};
use tauri::{Manager, WebviewUrl};

fn main() {
    tauri::Builder::default()
        // вторая копия мешала бы первой: пианино и история у них общие
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .manage(midi::Native::default())
        .invoke_handler(tauri::generate_handler![
            midi::native_ports,
            midi::native_open,
            midi::native_close,
            midi::native_send
        ])
        .setup(|app| {
            WebviewWindowBuilder::new(app, "main", WebviewUrl::default())
                .title("Пипанина")
                .inner_size(1240.0, 860.0)
                .min_inner_size(640.0, 520.0)
                .prevent_overflow()
                .background_color(tauri::window::Color(16, 13, 16, 255))
                .on_permission_request(|_, kind| match kind {
                    PermissionKind::Midi => PermissionResponse::Allow,
                    _ => PermissionResponse::Default,
                })
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("не удалось запустить окно");
}
