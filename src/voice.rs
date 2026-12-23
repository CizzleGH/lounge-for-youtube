use base64::{engine::general_purpose::STANDARD, Engine};
use std::{fs, io::Write, os::windows::process::CommandExt, path::PathBuf, process::Command};

fn folder() -> PathBuf {
    std::env::current_exe()
        .expect("executable path")
        .parent()
        .unwrap()
        .join("voice")
}
pub fn installed() -> bool {
    folder().join("whisper-cli.exe").is_file() && folder().join("ggml-tiny.en-q5_1.bin").is_file()
}
pub fn transcribe(encoded: &str) -> Result<String, String> {
    if !installed() {
        return Err(
            "Install the voice pack beside Lounge.exe using scripts/Install-Voice.ps1.".into(),
        );
    }
    if encoded.len() > 1_100_000 {
        return Err("Voice searches can be up to 24 seconds long.".into());
    }
    let pcm = STANDARD
        .decode(encoded)
        .map_err(|_| "Invalid microphone recording.")?;
    if pcm.len() < 6400 || pcm.len() % 2 != 0 {
        return Err("Record a longer search phrase.".into());
    }
    let temp = tempfile::tempdir().map_err(|e| e.to_string())?;
    let wav = temp.path().join("query.wav");
    let out = temp.path().join("transcript");
    let mut file = fs::File::create(&wav).map_err(|e| e.to_string())?;
    let len = pcm.len() as u32;
    let mut header = b"RIFF".to_vec();
    header.extend((36 + len).to_le_bytes());
    header.extend(b"WAVEfmt \x10\0\0\0\x01\0\x01\0");
    header.extend(16000_u32.to_le_bytes());
    header.extend(32000_u32.to_le_bytes());
    header.extend(b"\x02\0\x10\0data");
    header.extend(len.to_le_bytes());
    file.write_all(&header)
        .and_then(|_| file.write_all(&pcm))
        .map_err(|e| e.to_string())?;
    drop(file);
    let result = Command::new(folder().join("whisper-cli.exe"))
        .current_dir(folder())
        .args([
            "-m",
            "ggml-tiny.en-q5_1.bin",
            "-l",
            "en",
            "-nt",
            "-np",
            "-t",
            "4",
            "-otxt",
            "-of",
        ])
        .arg(&out)
        .arg("-f")
        .arg(wav)
        .creation_flags(0x08000000)
        .output()
        .map_err(|e| e.to_string())?;
    if !result.status.success() {
        return Err("Local transcription failed. Check the installed voice pack.".into());
    }
    let transcript = fs::read_to_string(out.with_extension("txt")).map_err(|e| e.to_string())?;
    let text = transcript.trim().trim_matches('\u{feff}').trim();
    if text.is_empty() || text.starts_with('[') {
        return Err("No speech detected. Try again.".into());
    }
    Ok(text.into())
}
