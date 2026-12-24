//! Запасной путь: ноты прямо от Windows. Включается, только если Web MIDI не сработал,
//! потому что старая система MIDI отдаёт инструмент одной программе за раз.

use midir::{MidiInput, MidiInputConnection, MidiOutput, MidiOutputConnection};
use serde::Serialize;
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, State};

#[derive(Default)]
pub struct Native {
    inputs: Mutex<Vec<MidiInputConnection<()>>>,
    output: Mutex<Option<MidiOutputConnection>>,
}

#[derive(Serialize)]
pub struct Ports {
    inputs: Vec<String>,
    outputs: Vec<String>,
}

#[derive(Serialize, Clone)]
struct Message {
    /// Микросекунды по часам драйвера: точку отсчёта подбирает страница.
    stamp: u64,
    data: Vec<u8>,
}

fn text(e: impl std::fmt::Display) -> String {
    e.to_string()
}

#[tauri::command]
pub fn native_ports() -> Result<Ports, String> {
    let input = MidiInput::new("Pipanina").map_err(text)?;
    let output = MidiOutput::new("Pipanina").map_err(text)?;
    Ok(Ports {
        inputs: input.ports().iter().filter_map(|p| input.port_name(p).ok()).collect(),
        outputs: output.ports().iter().filter_map(|p| output.port_name(p).ok()).collect(),
    })
}

/// Открывает все входы и выход с указанным именем. Возвращает имена открытых входов.
#[tauri::command]
pub fn native_open(
    app: AppHandle,
    state: State<'_, Native>,
    output: Option<String>,
) -> Result<Vec<String>, String> {
    native_close(state.clone());
    let list = MidiInput::new("Pipanina").map_err(text)?;
    let mut opened = Vec::new();
    let mut failed = None;
    for port in list.ports() {
        let name = list.port_name(&port).map_err(text)?;
        let app = app.clone();
        let input = MidiInput::new("Pipanina").map_err(text)?;
        match input.connect(
            &port,
            "pipanina-in",
            move |stamp, data, _| {
                let _ = app.emit("midi", Message { stamp, data: data.to_vec() });
            },
            (),
        ) {
            Ok(connection) => {
                state.inputs.lock().unwrap().push(connection);
                opened.push(name);
            }
            Err(e) => failed = Some(format!("{name}: {e}")),
        }
    }
    if let Some(wanted) = output {
        let out = MidiOutput::new("Pipanina").map_err(text)?;
        let port = out
            .ports()
            .into_iter()
            .find(|p| out.port_name(p).is_ok_and(|n| n == wanted));
        if let Some(port) = port {
            *state.output.lock().unwrap() = out.connect(&port, "pipanina-out").ok();
        }
    }
    match (opened.is_empty(), failed) {
        (true, Some(e)) => Err(e),
        _ => Ok(opened),
    }
}

#[tauri::command]
pub fn native_close(state: State<'_, Native>) {
    state.inputs.lock().unwrap().clear();
    *state.output.lock().unwrap() = None;
}

#[tauri::command]
pub fn native_send(state: State<'_, Native>, data: Vec<u8>) -> Result<(), String> {
    match state.output.lock().unwrap().as_mut() {
        Some(out) => out.send(&data).map_err(text),
        None => Err("выход не открыт".into()),
    }
}
