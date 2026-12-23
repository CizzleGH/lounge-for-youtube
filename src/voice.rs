use base64::{engine::general_purpose::STANDARD, Engine};
use std::{fs, io::Write, os::windows::process::CommandExt, process::Command};

#[cfg(not(feature = "bundled-voice"))]
fn folder() -> std::path::PathBuf {
    std::env::current_exe()
        .expect("executable path")
        .parent()
        .unwrap()
        .join("voice")
}
#[cfg(not(feature = "bundled-voice"))]
pub fn installed() -> bool {
    folder().join("whisper-cli.exe").is_file() && folder().join("ggml-tiny.en-q5_1.bin").is_file()
}

#[cfg(feature = "bundled-voice")]
pub fn installed() -> bool {
    true
}

// Whisper runs as a separate process, so Windows needs the CLI and DLLs on disk.
// Materialize only on demand. Check bytes in chunks to avoid a second model in RAM.
#[cfg(feature = "bundled-voice")]
fn prepare_voice(dir: &std::path::Path) -> std::io::Result<()> {
    use std::io::Read;
    macro_rules! asset {
        ($root:literal, $name:literal) => {
            ($name, include_bytes!(concat!($root, $name)).as_slice())
        };
    }
    let assets = [
        asset!("../target/bundle/voice/", "whisper-cli.exe"),
        asset!("../target/bundle/voice/", "whisper.dll"),
        asset!("../target/bundle/voice/", "ggml.dll"),
        asset!("../target/bundle/voice/", "ggml-base.dll"),
        asset!("../target/bundle/voice/", "ggml-cpu.dll"),
        asset!("../target/bundle/voice/", "SDL2.dll"),
        asset!("../target/bundle/voice/", "ggml-tiny.en-q5_1.bin"),
        asset!("../licenses/", "SDL2.txt"),
        asset!("../licenses/", "whisper-model.txt"),
        asset!("../licenses/", "whisper.cpp.txt"),
    ];
    fs::create_dir_all(dir)?;
    let mut buf = [0u8; 65536];
    for (name, bytes) in assets {
        let path = dir.join(name);
        if let Ok(mut file) = fs::File::open(&path) {
            if file.metadata()?.len() == bytes.len() as u64
                && bytes.chunks(buf.len()).all(|chunk| {
                    let part = &mut buf[..chunk.len()];
                    file.read_exact(part).is_ok() && part == chunk
                })
            {
                continue;
            }
        }
        let mut tmp = tempfile::NamedTempFile::new_in(dir)?;
        tmp.write_all(bytes)?;
        tmp.persist(path)?;
    }
    Ok(())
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
    #[cfg(feature = "bundled-voice")]
    let runtime = {
        let path = crate::app_directory().join("voice").join("whisper-1.8.2");
        prepare_voice(&path).map_err(|e| format!("Could not prepare voice search: {e}"))?;
        path
    };
    #[cfg(not(feature = "bundled-voice"))]
    let runtime = folder();
    let result = Command::new(runtime.join("whisper-cli.exe"))
        .current_dir(&runtime)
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

#[cfg(all(test, feature = "bundled-voice"))]
#[test]
fn voice_pack_can_be_restored_and_run_without_sidecars() {
    let dir = tempfile::tempdir().unwrap();
    prepare_voice(dir.path()).unwrap();
    let cli = dir.path().join("whisper-cli.exe");
    let model = dir.path().join("ggml-tiny.en-q5_1.bin");
    let mut broken = fs::read(&cli).unwrap();
    broken[0] ^= 1;
    fs::write(&cli, broken).unwrap();
    fs::remove_file(&model).unwrap();
    prepare_voice(dir.path()).unwrap();
    assert_eq!(fs::metadata(model).unwrap().len(), 32_166_155);
    let result = Command::new(cli)
        .current_dir(dir.path())
        .arg("--help")
        .output()
        .unwrap();
    assert!(result.status.success());
}
