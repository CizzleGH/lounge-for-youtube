#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod google;
mod tv;
mod voice;
#[cfg(feature = "github-updates")]
mod updates;

use include_dir::{include_dir, Dir};
use serde::Deserialize;
use serde_json::{json, Value};
use std::{
    borrow::Cow,
    fs,
    io::Write,
    path::{Path, PathBuf},
    sync::Arc,
};
use tao::{
    dpi::LogicalSize,
    event::{Event, WindowEvent},
    event_loop::{ControlFlow, EventLoopBuilder},
    platform::windows::{IconExtWindows, WindowBuilderExtWindows},
    window::{Fullscreen, Icon, WindowBuilder},
};
use wry::{
    http::Response, NewWindowResponse, WebContext, WebViewBuilder, WebViewBuilderExtWindows,
    WebViewExtWindows,
};

static UI: Dir = include_dir!("$CARGO_MANIFEST_DIR/ui");
const HOME: &str = "https://lounge.localhost/";
#[derive(Deserialize)]
struct Call {
    id: u32,
    method: String,
    #[serde(default)]
    args: Value,
}
enum Message {
    Reply(u32, Result<Value, String>),
    Fullscreen(Option<u32>),
    WindowMode(u32),
    Desktop(&'static str),
    DesktopReady(u32),
    ShowTv(Call),
    TvKeys(Call),
    TvReady,
    TvIdle(bool),
    TvLoaded,
    Played(String),
    CheckStartup,
}

fn dispatch(google: &google::Google, call: &Call) -> Result<Value, String> {
    let arg = |key: &str| call.args[key].as_str().unwrap_or_default();
    match call.method.as_str() {
        "status" => {
            let mut status = google.status()?;
            status["voice"] = json!(voice::installed());
            Ok(status)
        }
        "configure" => google.configure(&call.args),
        "signin" => google.signin(),
        "signout" => google.signout(),
        "list" => google.list(arg("kind"), arg("input"), arg("page")),
        "transcribe" => voice::transcribe(arg("pcm")).map(Value::String),
        _ => Err("Unknown app command.".into()),
    }
}
fn save_window_mode(directory: &Path, fullscreen: bool) -> std::io::Result<()> {
    fs::create_dir_all(directory)?;
    let mut file = tempfile::NamedTempFile::new_in(directory)?;
    write!(file, "{fullscreen}")?;
    file.persist(directory.join("fullscreen"))?;
    Ok(())
}

fn build_desktop(
    window: &tao::window::Window,
    context: &mut WebContext,
    proxy: tao::event_loop::EventLoopProxy<Message>,
    google: Arc<google::Google>,
    visible: bool,
) -> wry::Result<wry::WebView> {
    WebViewBuilder::new_with_web_context(context)
        .with_visible(visible)
        .with_focused(visible)
        .with_https_scheme(true)
        .with_background_color((16, 16, 16, 255))
        .with_custom_protocol("lounge".into(), |_, req| {
            let path = req.uri().path().trim_start_matches('/');
            let path = if path.is_empty() { "index.html" } else { path };
            let host = req.uri().host().unwrap_or("");
            let file = if host == "localhost" {
                UI.get_file(path)
            } else {
                None
            };
            let mime = match path.rsplit('.').next() {
                Some("html") => "text/html; charset=utf-8",
                Some("css") => "text/css",
                Some("js") => "text/javascript",
                Some("json") => "application/json",
                Some("webp") => "image/webp",
                Some("ico") => "image/x-icon",
                _ => "application/octet-stream",
            };
            Response::builder()
                .status(if file.is_some() { 200 } else { 404 })
                .header("Content-Type", mime)
                .header("Referrer-Policy", "strict-origin-when-cross-origin")
                .header("X-Content-Type-Options", "nosniff")
                .body(Cow::Borrowed(
                    file.map(|f| f.contents()).unwrap_or(b"Not found"),
                ))
                .unwrap()
        })
        .with_navigation_handler(|url| url == HOME || url == format!("{HOME}index.html"))
        .with_new_window_req_handler(|url, _| {
            if let Ok(u) = url::Url::parse(&url) {
                if u.scheme() == "https"
                    && matches!(
                        u.host_str(),
                        Some(
                            "www.youtube.com"
                                | "youtube.com"
                                | "support.google.com"
                                | "accounts.google.com"
                        )
                    )
                {
                    let _ = open::that_detached(u.as_str());
                }
            }
            NewWindowResponse::Deny
        })
        .with_ipc_handler(move |req| {
            if req.uri().scheme_str() != Some("https")
                || req.uri().host() != Some("lounge.localhost")
                || req.body().len() > 1_200_000
            {
                return;
            }
            let Ok(call) = serde_json::from_str::<Call>(req.body()) else {
                return;
            };
            let proxy = proxy.clone();
            if call.method == "desktopReady" {
                let _ = proxy.send_event(Message::DesktopReady(call.id));
                return;
            }
            if call.method == "tv" || call.method == "tvKeys" {
                let event = if call.method == "tv" {
                    Message::ShowTv(call)
                } else {
                    Message::TvKeys(call)
                };
                let _ = proxy.send_event(event);
                return;
            }
            if call.method == "fullscreen" {
                let _ = proxy.send_event(Message::Fullscreen(Some(call.id)));
                return;
            }
            if call.method == "windowMode" {
                let _ = proxy.send_event(Message::WindowMode(call.id));
                return;
            }
            let google = google.clone();
            std::thread::spawn(move || {
                let result = dispatch(&google, &call);
                let _ = proxy.send_event(Message::Reply(call.id, result));
            });
        })
        .with_url(HOME)
        .build(window)
}

fn app_directory() -> PathBuf {
    PathBuf::from(std::env::var_os("LOCALAPPDATA").expect("Local application data"))
        .join("LoungeForYouTube")
}

fn main() -> wry::Result<()> {
    let events = EventLoopBuilder::<Message>::with_user_event().build();
    let proxy = events.create_proxy();
    let directory = app_directory();
    let start_fullscreen = !matches!(
        fs::read_to_string(directory.join("fullscreen")).as_deref(),
        Ok("false")
    );
    let window = WindowBuilder::new()
        .with_title("Lounge for YouTube    ·    F10 Desktop tools")
        .with_window_icon(Icon::from_resource(101, Some((32, 32).into())).ok())
        .with_taskbar_icon(Icon::from_resource(101, Some((64, 64).into())).ok())
        .with_inner_size(LogicalSize::new(1280, 720))
        .with_min_inner_size(LogicalSize::new(720, 480))
        .with_fullscreen(start_fullscreen.then_some(Fullscreen::Borderless(None)))
        .build(&events)
        .expect("Create Lounge window");
    let profile = directory.join("WebView");
    let mut context = WebContext::new(Some(profile));
    let google = Arc::new(google::Google::new());
    let start_tools = std::env::args().any(|arg| arg == "--desktop-tools");
    let mut tools_open = start_tools;
    let mut tv_ready = false;
    let mut pending_search: Option<String> = None;
    let keys_file = directory.join("tv-shortcuts.json");
    // An existing profile gets one local-origin read to import its saved shortcuts.
    let saved_bindings = fs::read(&keys_file)
        .ok()
        .and_then(|v| serde_json::from_slice::<Value>(&v).ok())
        .filter(Value::is_object);
    let mut bindings = saved_bindings.clone().unwrap_or_else(|| json!({}));
    let mut web = if start_tools || saved_bindings.is_none() {
        Some(build_desktop(
            &window,
            &mut context,
            proxy.clone(),
            google.clone(),
            start_tools,
        )?)
    } else {
        None
    };
    let mut desktop_ready = false;
    let mut pending_desktop = None;
    let mut migration_only = !start_tools && web.is_some();
    let mut minimized = false;
    let mut tv_idle = false;
    let tv = tv::build(&window, &mut context, events.create_proxy(), !start_tools)?;
    if start_tools {
        let _ = tv.set_memory_usage_level(wry::MemoryUsageLevel::Low);
    }
    let reporting = events.create_proxy();
    let timer = events.create_proxy();
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_secs(20));
        let _ = timer.send_event(Message::CheckStartup);
    });
    #[cfg(feature = "github-updates")]
    updates::start(directory.clone());
    events.run(move |event, _, flow| {
        *flow = ControlFlow::Wait;
        if let Event::WindowEvent {
            event: WindowEvent::Resized(_) | WindowEvent::Focused(_),
            ..
        } = &event
        {
            let now = window.is_minimized();
            if now != minimized {
                minimized = now;
                let level = if now || (!tools_open && tv_idle) {
                    wry::MemoryUsageLevel::Low
                } else {
                    wry::MemoryUsageLevel::Normal
                };
                if let Some(active) = if tools_open { web.as_ref() } else { Some(&tv) } {
                    let _ = active.set_memory_usage_level(level);
                }
            }
        }
        let (id, reply) = match event {
            Event::WindowEvent {
                event: WindowEvent::Resized(size),
                ..
            } if size.width > 0 && size.height > 0 => {
                // The TV and settings views share this window. Resize both,
                // including the hidden view that may be shown on the next input.
                let bounds = wry::Rect {
                    size: size.into(),
                    ..Default::default()
                };
                if let Some(web) = &web {
                    let _ = web.set_bounds(bounds);
                }
                let _ = tv.set_bounds(bounds);
                return;
            }
            Event::WindowEvent {
                event: WindowEvent::CloseRequested,
                ..
            } => {
                *flow = ControlFlow::Exit;
                return;
            }
            Event::UserEvent(Message::Reply(id, result)) => (id, result),
            Event::UserEvent(Message::TvLoaded) => {
                let proxy = reporting.clone();
                let _ = tv.evaluate_script_with_callback("!!window.loungeTV", move |ok| {
                    if ok != "true" {
                        let _ = proxy.send_event(Message::Desktop("unavailable"));
                    }
                });
                return;
            }
            Event::UserEvent(Message::Played(id)) => {
                if let Some(web) = &web {
                    let _ = web.evaluate_script(&format!("window.loungeStarted?.({})", json!(id)));
                }
                return;
            }
            Event::UserEvent(Message::TvReady) => {
                tv_ready = true;
                tv_idle = false;
                if !tools_open && !minimized {
                    let _ = tv.set_memory_usage_level(wry::MemoryUsageLevel::Normal);
                }
                let _ = tv.evaluate_script(&format!("window.loungeTV?.setKeys({bindings})"));
                if let Some(phrase) = pending_search.take() {
                    let _ =
                        tv.evaluate_script(&format!("window.loungeTV?.search({})", json!(phrase)));
                }
                return;
            }
            Event::UserEvent(Message::TvIdle(idle)) => {
                tv_idle = idle;
                if !tools_open && !minimized {
                    let level = if idle {
                        wry::MemoryUsageLevel::Low
                    } else {
                        wry::MemoryUsageLevel::Normal
                    };
                    let _ = tv.set_memory_usage_level(level);
                }
                return;
            }
            Event::UserEvent(Message::TvKeys(call)) => {
                let mut keys = serde_json::Map::new();
                for name in ["search", "voice", "fullscreen", "home"] {
                    if let Some(value) = call.args[name]
                        .as_str()
                        .filter(|v| !v.is_empty() && v.len() <= 32)
                    {
                        keys.insert(name.into(), json!(value));
                    }
                }
                let next = Value::Object(keys);
                if next != bindings || !keys_file.exists() {
                    if let Ok(mut tmp) = tempfile::NamedTempFile::new_in(&directory) {
                        if serde_json::to_writer(&mut tmp, &next).is_ok() {
                            let _ = tmp.persist(&keys_file);
                        }
                    }
                }
                bindings = next;
                let _ = tv.evaluate_script(&format!("window.loungeTV?.setKeys({bindings})"));
                if migration_only && keys_file.is_file() {
                    migration_only = false;
                    web.take();
                    return;
                }
                (call.id, Ok(Value::Null))
            }
            Event::UserEvent(Message::DesktopReady(id)) => {
                desktop_ready = true;
                (id, Ok(json!(pending_desktop.take())))
            }
            Event::UserEvent(Message::CheckStartup) => {
                if !tools_open
                    && !tv_ready
                    && !tv.url().unwrap_or_default().starts_with("https://consent.")
                {
                    let _ = reporting.send_event(Message::Desktop("unavailable"));
                }
                return;
            }
            Event::UserEvent(Message::Desktop(reason)) => {
                if tools_open {
                    return;
                }
                migration_only = false;
                if web.is_none() {
                    match build_desktop(&window, &mut context, proxy.clone(), google.clone(), true)
                    {
                        Ok(view) => web = Some(view),
                        Err(_) => return,
                    }
                }
                let desktop = web.as_ref().unwrap();
                tools_open = true;
                if reason == "unavailable" {
                    tv_ready = false;
                }
                let _ = tv.evaluate_script("window.loungeTV?.activate(false)");
                let _ = tv.set_visible(false);
                let _ = tv.set_memory_usage_level(wry::MemoryUsageLevel::Low);
                let _ = desktop.set_memory_usage_level(wry::MemoryUsageLevel::Normal);
                let _ = desktop.set_visible(true);
                let _ = desktop.focus();
                if desktop_ready {
                    let _ =
                        desktop.evaluate_script(&format!("window.loungeDesktop?.('{}')", reason));
                } else {
                    pending_desktop = Some(reason);
                }
                return;
            }
            Event::UserEvent(Message::ShowTv(call)) => {
                let result = (|| -> Result<(), String> {
                    let mut query = None;
                    match call.args["action"].as_str().unwrap_or("resume") {
                        "resume" if tv_ready => {}
                        "retry" | "resume" => tv.load_url(tv::HOME).map_err(|e| e.to_string())?,
                        "video" => {
                            let id = call.args["id"].as_str().unwrap_or("");
                            if id.len() != 11
                                || !id
                                    .bytes()
                                    .all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
                            {
                                return Err("Invalid video.".into());
                            }
                            tv.load_url(&format!("{}?v={id}", tv::HOME))
                                .map_err(|e| e.to_string())?;
                        }
                        "search" => {
                            let phrase = call.args["query"].as_str().unwrap_or("");
                            if phrase.chars().count() > 256 {
                                return Err("Search is too long.".into());
                            }
                            if tv_ready {
                                query = Some(phrase);
                            } else {
                                tv.load_url(tv::HOME).map_err(|e| e.to_string())?;
                                pending_search = Some(phrase.to_owned());
                            }
                        }
                        _ => return Err("Unknown TV action.".into()),
                    }
                    tools_open = false;
                    if let Some(desktop) = &web {
                        let _ = desktop.set_visible(false);
                        let _ = desktop.set_memory_usage_level(wry::MemoryUsageLevel::Low);
                    }
                    let _ = tv.set_memory_usage_level(wry::MemoryUsageLevel::Normal);
                    let _ = tv.set_visible(true);
                    let _ = tv.focus();
                    let _ = tv.evaluate_script("window.loungeTV?.activate(true)");
                    if let Some(phrase) = query {
                        tv.evaluate_script(&format!(
                            "requestAnimationFrame(()=>window.loungeTV?.search({}))",
                            json!(phrase)
                        ))
                        .map_err(|e| e.to_string())?;
                    }
                    Ok(())
                })();
                (call.id, result.map(|_| Value::Null))
            }
            Event::UserEvent(Message::WindowMode(id)) => {
                (id, Ok(json!(window.fullscreen().is_some())))
            }
            Event::UserEvent(Message::Fullscreen(id)) => {
                if id.is_none() && tools_open {
                    return;
                }
                let full = window.fullscreen().is_none();
                window
                    .set_fullscreen(full.then(|| Fullscreen::Borderless(window.current_monitor())));
                if let Some(active) = if tools_open { web.as_ref() } else { Some(&tv) } {
                    let _ = active.focus();
                }
                let saved = save_window_mode(&directory, full);
                if let Some(web) = &web {
                    let _ = web.evaluate_script(&format!("window.loungeWindowMode?.({full})"));
                }
                let Some(id) = id else { return };
                (
                    id,
                    saved
                        .map(|_| json!(full))
                        .map_err(|e| format!("Window mode changed, but could not be saved: {e}")),
                )
            }
            _ => return,
        };
        let (value, error) = match reply {
            Ok(v) => (v, Value::Null),
            Err(e) => (Value::Null, json!(e)),
        };
        if let Some(web) = &web {
            let _ = web.evaluate_script(&format!("window.loungeReply?.({id},{value},{error})"));
        }
    });
}
