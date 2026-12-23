use crate::Message;
use tao::{event_loop::EventLoopProxy, window::Window};
use wry::{NewWindowResponse, WebContext, WebView, WebViewBuilder, WebViewBuilderExtWindows};

pub const HOME: &str = "https://www.youtube.com/tv";
// Request the living-room interface. No console credentials or device identifiers are used.
const USER_AGENT: &str = "Mozilla/5.0 (SMART-TV; Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36 Lounge/0.2";

fn is_tv(url: &url::Url) -> bool {
    url.scheme() == "https"
        && url.host_str() == Some("www.youtube.com")
        && (url.path() == "/tv" || url.path().starts_with("/tv/"))
}

pub fn build(
    window: &Window,
    context: &mut WebContext,
    events: EventLoopProxy<Message>,
    visible: bool,
) -> wry::Result<WebView> {
    let navigation = events.clone();
    let loaded = events.clone();
    WebViewBuilder::new_with_web_context(context)
        .with_visible(visible)
        .with_focused(visible)
        .with_background_color((15, 15, 15, 255))
        .with_browser_accelerator_keys(false)
        .with_user_agent(USER_AGENT)
        .with_https_scheme(true)
        .with_custom_protocol("lounge-preview".into(), |_, request| {
            let found = request.uri().host() == Some("localhost")
                && request.uri().path() == "/card"
                && request.method() == wry::http::Method::GET;
            wry::http::Response::builder()
                .status(if found { 200 } else { 404 })
                .header("Content-Type", "text/html; charset=utf-8")
                .header("Referrer-Policy", "strict-origin-when-cross-origin")
                .header("Content-Security-Policy", "default-src 'none'; script-src 'unsafe-inline' https://www.youtube.com https://s.ytimg.com; style-src 'unsafe-inline'; frame-src https://www.youtube.com; frame-ancestors https://www.youtube.com; base-uri 'none'")
                .body(if found { include_bytes!("preview.html").as_slice() } else { b"" }.into())
                .unwrap()
        })
        .with_on_page_load_handler(move |event, raw| {
            if matches!(event, wry::PageLoadEvent::Finished)
                && url::Url::parse(&raw).is_ok_and(|u| is_tv(&u))
            {
                let _ = loaded.send_event(Message::TvLoaded);
            }
        })
        .with_initialization_script(include_str!("tv-input.js"))
        .with_initialization_script(include_str!("tv-appearance.js"))
        .with_initialization_script(include_str!("tv-previews.js"))
        .with_navigation_handler(move |raw| {
            let Ok(url) = url::Url::parse(&raw) else {
                return false;
            };
            if is_tv(&url)
                || (url.scheme() == "https"
                    && matches!(
                        url.host_str(),
                        Some("consent.youtube.com" | "consent.google.com")
                    ))
            {
                return true;
            }
            if url.scheme() == "about" && url.path() == "blank" {
                return true;
            }
            let _ = navigation.send_event(Message::Desktop("unavailable"));
            false
        })
        .with_new_window_req_handler(|raw, _| {
            if let Ok(url) = url::Url::parse(&raw) {
                if url.scheme() == "https"
                    && matches!(
                        url.host_str(),
                        Some(
                            "www.youtube.com"
                                | "support.google.com"
                                | "accounts.google.com"
                                | "policies.google.com"
                                | "yt.be"
                        )
                    )
                {
                    let _ = open::that_detached(url.as_str());
                }
            }
            NewWindowResponse::Deny
        })
        .with_ipc_handler(move |request| {
            let Ok(origin) = url::Url::parse(&request.uri().to_string()) else {
                return;
            };
            if !is_tv(&origin) {
                return;
            }
            // The remote page can only request view changes. Private operations belong to the local origin.
            let event = match request.body().as_str() {
                "settings" => Message::Desktop("settings"),
                "dictation" => Message::Desktop("dictation"),
                "fullscreen" => Message::Fullscreen(None),
                "ready" => Message::TvReady,
                "memory:idle" => Message::TvIdle(true),
                "memory:active" => Message::TvIdle(false),
                raw if raw.strip_prefix("played:").is_some_and(|id| {
                    id.len() == 11
                        && id
                            .bytes()
                            .all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
                }) =>
                {
                    Message::Played(raw[7..].to_owned())
                }
                _ => return,
            };
            let _ = events.send_event(event);
        })
        .with_url(if visible { HOME } else { "about:blank" })
        .build(window)
}
