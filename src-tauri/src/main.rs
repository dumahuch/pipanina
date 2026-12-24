#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
//! Тонкая оболочка: окно, разрешение на MIDI и запасной путь к пианино мимо браузера.

mod midi;

use tauri::webview::{PermissionKind, PermissionResponse, WebviewWindowBuilder};
use tauri::WebviewUrl;

fn main() {
    tauri::Builder::default()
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
                .min_inner_size(380.0, 600.0)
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
