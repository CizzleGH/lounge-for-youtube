use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use keyring::Entry;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    io::{BufRead, BufReader, Write},
    net::TcpListener,
    sync::{Arc, Mutex},
    time::{Duration, Instant},
};
use url::Url;

type Result<T> = std::result::Result<T, String>;
const TOKEN_URL: &str = "https://oauth2.googleapis.com/token";
const SCOPE: &str = "https://www.googleapis.com/auth/youtube.readonly";

#[derive(Deserialize, Serialize)]
struct DesktopClient {
    client_id: String,
    client_secret: String,
}

fn packaged_client() -> Option<DesktopClient> {
    let id = option_env!("LOUNGE_GOOGLE_CLIENT_ID")?;
    let secret = option_env!("LOUNGE_GOOGLE_CLIENT_SECRET")?;
    if !id.ends_with(".apps.googleusercontent.com") || secret.is_empty() {
        return None;
    }
    Some(DesktopClient {
        client_id: id.into(),
        client_secret: secret.into(),
    })
}

fn entry(name: &str) -> Result<Entry> {
    Entry::new("Lounge for YouTube", name).map_err(|e| e.to_string())
}
fn read(name: &str) -> Result<Option<String>> {
    match entry(name)?.get_password() {
        Ok(value) => Ok(Some(value)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(format!("Windows Credential Manager: {e}")),
    }
}
fn forget(name: &str) -> Result<()> {
    match entry(name)?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}
fn random() -> Result<String> {
    let mut bytes = [0; 32];
    getrandom::getrandom(&mut bytes).map_err(|e| e.to_string())?;
    Ok(URL_SAFE_NO_PAD.encode(bytes))
}

pub struct Google {
    http: ureq::Agent,
    access: Mutex<Option<(String, Instant)>>,
    changes: Mutex<()>,
}

impl Google {
    pub fn new() -> Self {
        let tls = native_tls::TlsConnector::new().expect("Windows TLS");
        Self {
            http: ureq::AgentBuilder::new()
                .tls_connector(Arc::new(tls))
                .timeout(Duration::from_secs(20))
                .build(),
            access: Mutex::new(None),
            changes: Mutex::new(()),
        }
    }

    pub fn status(&self) -> Result<Value> {
        Ok(
            json!({"configured": read("desktop-client")?.is_some() || packaged_client().is_some(), "signedIn": read("refresh")?.is_some()}),
        )
    }

    pub fn configure(&self, data: &Value) -> Result<Value> {
        let _guard = self
            .changes
            .try_lock()
            .map_err(|_| "Finish signing in first.")?;
        if read("refresh")?.is_some() {
            return Err("Disconnect the account before changing clients.".into());
        }
        let client: DesktopClient = serde_json::from_value(data["installed"].clone())
            .map_err(|_| "Choose the client JSON downloaded for a Desktop app in Google Cloud.")?;
        if !client.client_id.ends_with(".apps.googleusercontent.com")
            || client.client_secret.is_empty()
        {
            return Err("The desktop client ID or client secret is missing.".into());
        }
        entry("desktop-client")?
            .set_password(&serde_json::to_string(&client).unwrap())
            .map_err(|e| e.to_string())?;
        self.status()
    }
    fn client(&self) -> Result<DesktopClient> {
        if let Some(raw) = read("desktop-client")? {
            serde_json::from_str(&raw).map_err(|_| "Re-import the desktop client JSON.".into())
        } else {
            packaged_client()
                .ok_or_else(|| "Import a Google desktop OAuth client in Account first.".into())
        }
    }

    pub fn signin(&self) -> Result<Value> {
        let _guard = self
            .changes
            .try_lock()
            .map_err(|_| "Sign-in is already in progress.")?;
        let client = self.client()?;
        let listener = TcpListener::bind(("127.0.0.1", 0)).map_err(|e| e.to_string())?;
        let redirect = format!("http://{}/", listener.local_addr().unwrap());
        let state = random()?;
        let verifier = random()?;
        let challenge = URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()));
        let mut url = Url::parse("https://accounts.google.com/o/oauth2/v2/auth").unwrap();
        url.query_pairs_mut().extend_pairs([
            ("client_id", &*client.client_id),
            ("redirect_uri", &redirect),
            ("response_type", "code"),
            ("scope", SCOPE),
            ("access_type", "offline"),
            ("prompt", "consent select_account"),
            ("state", &state),
            ("code_challenge", &challenge),
            ("code_challenge_method", "S256"),
        ]);
        open::that_detached(url.as_str()).map_err(|_| "Could not open the default browser.")?;
        listener.set_nonblocking(true).map_err(|e| e.to_string())?;
        let deadline = Instant::now() + Duration::from_secs(180);
        let code = loop {
            if Instant::now() >= deadline {
                return Err("Google sign-in timed out. Try again.".into());
            }
            let (mut stream, _) = match listener.accept() {
                Ok(connection) => connection,
                Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                    std::thread::sleep(Duration::from_millis(100));
                    continue;
                }
                Err(e) => return Err(e.to_string()),
            };
            stream.set_read_timeout(Some(Duration::from_secs(2))).ok();
            let mut request = String::new();
            use std::io::Read;
            if BufReader::new((&stream).take(8192))
                .read_line(&mut request)
                .is_err()
            {
                continue;
            }
            let mut parts = request.split_whitespace();
            if parts.next() != Some("GET") {
                continue;
            }
            let Some(target) = parts.next().filter(|s| s.starts_with("/?")) else {
                continue;
            };
            let Ok(callback) = Url::parse(&format!("http://localhost{target}")) else {
                continue;
            };
            let params: std::collections::HashMap<_, _> = callback.query_pairs().collect();
            if params.get("state").map(|s| s.as_ref()) != Some(state.as_str()) {
                let _ = stream.write_all(
                    b"HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\nInvalid sign-in state.",
                );
                continue;
            }
            let _ = stream.write_all(b"HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\nCache-Control: no-store\r\nConnection: close\r\n\r\nReturn to Lounge to finish.");
            break params
                .get("code")
                .ok_or("Google sign-in was cancelled.")?
                .to_string();
        };
        let reply = self.exchange(
            &[
                ("grant_type", "authorization_code"),
                ("code", &code),
                ("redirect_uri", &redirect),
                ("code_verifier", &verifier),
            ],
            &client,
        )?;
        let refresh = reply["refresh_token"]
            .as_str()
            .ok_or("Google did not return an offline token. Try signing in again.")?;
        let mut access = self.access.lock().unwrap();
        entry("refresh")?
            .set_password(refresh)
            .map_err(|e| e.to_string())?;
        *access = Some(token(&reply)?);
        self.status()
    }

    fn exchange(&self, fields: &[(&str, &str)], client: &DesktopClient) -> Result<Value> {
        let mut form = fields.to_vec();
        form.extend([
            ("client_id", client.client_id.as_str()),
            ("client_secret", client.client_secret.as_str()),
        ]);
        self.http
            .post(TOKEN_URL)
            .send_form(&form)
            .map_err(|e| match e {
                ureq::Error::Status(400, _) => {
                    "Google rejected the credentials or grant. Disconnect and sign in again.".into()
                }
                _ => "Could not reach Google's token service.".to_string(),
            })?
            .into_json()
            .map_err(|_| "Invalid response from Google.".into())
    }
    fn bearer(&self) -> Result<String> {
        let mut access = self.access.lock().unwrap();
        if let Some((token, until)) = &*access {
            if *until > Instant::now() {
                return Ok(token.clone());
            }
        }
        let refresh = read("refresh")?.ok_or("Sign in to search all of YouTube.")?;
        let reply = self.exchange(
            &[("refresh_token", &refresh), ("grant_type", "refresh_token")],
            &self.client()?,
        )?;
        let new = token(&reply)?;
        let result = new.0.clone();
        *access = Some(new);
        Ok(result)
    }
    pub fn signout(&self) -> Result<Value> {
        let _guard = self
            .changes
            .try_lock()
            .map_err(|_| "Finish signing in first.")?;
        let mut access = self.access.lock().unwrap();
        let refresh = read("refresh")?;
        forget("refresh")?;
        *access = None;
        drop(access);
        let revoked = refresh.map_or(true, |r| {
            self.http
                .post("https://oauth2.googleapis.com/revoke")
                .send_form(&[("token", &r)])
                .is_ok()
        });
        Ok(json!({"revoked":revoked}))
    }

    pub fn list(&self, kind: &str, input: &str, page: &str) -> Result<Value> {
        let mut query = vec![("part", "snippet"), ("maxResults", "24")];
        let resource = match kind {
            "search" => {
                query.extend([("type", "video"), ("q", input), ("videoEmbeddable", "true")]);
                "search"
            }
            "popular" => {
                query.extend([("chart", "mostPopular"), ("regionCode", "US")]);
                if matches!(input, "1" | "10" | "20" | "28") {
                    query.push(("videoCategoryId", input));
                }
                "videos"
            }
            "subscriptions" => {
                query.extend([("mine", "true"), ("order", "alphabetical")]);
                "subscriptions"
            }
            "playlists" => {
                query.push(("mine", "true"));
                "playlists"
            }
            "playlist" => {
                query.push(("playlistId", input));
                "playlistItems"
            }
            "channel" => {
                query.extend([
                    ("id", input),
                    ("fields", "items/contentDetails/relatedPlaylists/uploads"),
                ]);
                query[0].1 = "contentDetails";
                "channels"
            }
            _ => return Err("Unknown collection.".into()),
        };
        if !page.is_empty() {
            query.push(("pageToken", page));
        }
        let mut req = self
            .http
            .get(&format!("https://www.googleapis.com/youtube/v3/{resource}"))
            .set("Authorization", &format!("Bearer {}", self.bearer()?));
        for (key, val) in query {
            req = req.query(key, val);
        }
        match req.call() {
            Ok(reply) => reply
                .into_json()
                .map_err(|_| "Unreadable YouTube response.".into()),
            Err(ureq::Error::Status(_, reply)) => {
                let error: Value = reply.into_json().unwrap_or_default();
                Err(error
                    .pointer("/error/message")
                    .and_then(Value::as_str)
                    .unwrap_or("YouTube declined the request.")
                    .into())
            }
            Err(_) => Err("Could not reach YouTube. Check the connection and try again.".into()),
        }
    }
}
fn token(v: &Value) -> Result<(String, Instant)> {
    let value = v["access_token"]
        .as_str()
        .ok_or("Google returned an incomplete token.")?;
    let lifetime = v["expires_in"]
        .as_u64()
        .unwrap_or(3600)
        .min(86400)
        .saturating_sub(60);
    Ok((value.into(), Instant::now() + Duration::from_secs(lifetime)))
}
