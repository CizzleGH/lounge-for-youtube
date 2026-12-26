# Lounge for YouTube

Get the console YouTube experience on your Windows PC. Pick up a controller to browse from the couch, preview videos on Home, search by voice and watch in fullscreen. Keyboard and mouse controls are built in, too.

**[Download Lounge for YouTube · Windows x64 (.exe)](https://github.com/CizzleGH/lounge-for-youtube/releases/latest/download/Lounge-for-YouTube-Windows-x64.exe)** · [Release notes](https://github.com/CizzleGH/lounge-for-youtube/releases/latest)

Save the EXE in a writable folder and double-click it to start. English voice search and [automatic updates](#automatic-updates) are built in.

## Screenshots

### Find a video

Use the on-screen keyboard with your controller, or press **X** to search by voice.

![YouTube search results with a NASA space telescope broadcast selected using the controller](docs/screenshots/tv-search.jpg)

### Watch in full screen

Tap the D-pad to bring up the timeline and playback controls. Press **B** to go back.

![The dimmed playback controls and chapter timeline over NASA’s view of the Large Magellanic Cloud](preview.jpg)

### Browse as a guest

Press **View** or **F10** to explore the desktop catalog by category. Choose **Return to YouTube** to switch back to the TV interface.

![Lounge’s desktop catalog with category filters, featured videos and the Return to YouTube button](docs/screenshots/guest-catalog.jpg)

## Start watching

You'll need Windows 10 or 11 x64, Microsoft Edge WebView2 Runtime and an internet connection.

1. [Download the Windows app](https://github.com/CizzleGH/lounge-for-youtube/releases/latest/download/Lounge-for-YouTube-Windows-x64.exe) and open **Lounge-for-YouTube-Windows-x64.exe**.
2. Choose **Watch as guest** where available, or **Sign in** to use your regular YouTube account.

### Automatic updates

**Coming from v0.1.1 or earlier?** Download the latest EXE once and use it in place of your old copy. Your sign-in and settings stay on this PC.

Starting with v0.1.2, Lounge checks this GitHub repository for a newer stable release in the background at launch. It checks the Windows EXE’s size and SHA-256 against GitHub’s release metadata before replacing your copy. Keep watching and the new version will open the next time you launch Lounge.

Keep the EXE in a writable folder on a local NTFS drive. Set `LOUNGE_DISABLE_UPDATES=1` before launching to disable update checks.

If a connection drops or GitHub is still preparing a release, leave Lounge open. It retries temporary failures twice in the background, normally after 4 and 15 seconds. GitHub may request a longer wait. If the update still fails, Lounge checks again the next time you launch it.

To troubleshoot an update, open `%LOCALAPPDATA%\LoungeForYouTube` in File Explorer. The last two checks are recorded locally in `update.log` and `update.previous.log`. An installed update takes effect when you reopen Lounge.

### Who handles sign-in?

**Google and YouTube handle sign-in directly.** Lounge opens [YouTube’s TV interface](https://www.youtube.com/tv). When you scan the QR code or enter the TV code on your phone, you approve the sign-in with Google. Your password and sign-in code never pass through a Lounge server. The signed-in session is stored on your PC in a local WebView2 profile.

Lounge is an independent Windows app. You can use the TV sign-in without a separate Lounge account or developer setup. [How YouTube TV sign-in works](https://support.google.com/youtube/answer/3015415)

## Using Lounge

YouTube supplies the account picker, navigation rail, shelves, search keyboard, Shorts, player controls, comments, channel pages, library and settings. The separate [Lounge for Netflix](https://github.com/CizzleGH/lounge-for-netflix) app has its own build and viewing session.

The welcome screen, cards and available controls depend on the account, video, region and version served by YouTube.

Lounge starts in borderless full screen by default. Use **F11**, the controller’s **Menu** button, or **F10 → Settings → Display** to switch between full screen and windowed mode. Lounge remembers your choice for the next launch. **B** or **Esc** returns from a video in the same window mode.

Select a video to start playback. Use Enter or the D-pad to reveal YouTube’s controls. On videos with comments enabled, open the comment bubble to read them beside the playing video. Selecting a thread opens its replies in the same pane. Back returns to the comments list. Select the channel avatar to open the channel panel. Shorts use YouTube’s portrait viewer. Press Down to advance.

On Home, leave the pointer or controller focus on a video card for about 1.4 seconds to start a muted preview. Lounge uses YouTube’s embedded player for eligible card previews. Moving away stops the preview, and selecting the card opens the full-screen TV player. Windows’ reduced-motion setting controls navigation animations and switches the Shorts backdrop to a blurred still.

## Desktop controls

| Action | Keyboard | Standard Xbox-style controller |
| --- | --- | --- |
| Navigate | Arrow keys | D-pad or left stick |
| Select | Enter | A |
| Back | Esc | B |
| Search | / | Y |
| Local voice search | F2 | X |
| Previous or next video, where supported | Media previous or next | LB or RB |
| Toggle full screen | F11 | Menu |
| Desktop tools | F10 | View |
| Home | Home | Select Home in the rail |

YouTube also handles mouse clicks. Open **F10 → Settings** to reassign the search, dictation, full-screen and Home keys. **Return to YouTube** restores the TV session. Launching with `--desktop-tools` opens the local interface directly.

## Accounts and data

**The TV session** lives under `%LOCALAPPDATA%\LoungeForYouTube\WebView`. On a shared PC, use YouTube’s account picker to sign out when you finish watching. Google may require sign-in to play specific videos.

**The local desktop collection** remains available through F10. It includes the offline guest catalog and previously saved videos. Right-click a local video to save or remove it. Selecting a local video launches that video in the real TV client. YouTube may ask which profile to use on a fresh launch.

The optional local Data API features use a separate Google Desktop OAuth client. Enable YouTube Data API v3, configure the consent screen, create a Desktop app OAuth client, download its JSON, and import it under **Desktop tools → Account**. Sign-in opens in the system browser with a loopback callback, PKCE S256 and the read-only YouTube scope. Windows Credential Manager holds the local refresh token. Publishers can provide the Desktop client configuration at build time through `LOUNGE_GOOGLE_CLIENT_ID` and `LOUNGE_GOOGLE_CLIENT_SECRET`. [Desktop OAuth guide](https://developers.google.com/identity/protocols/oauth2/native-app)

YouTube and the local tools run in separate webviews. Only the local origin can request OAuth or transcription operations. The TV view can request presentation changes and open the local voice prompt. Credentials and recordings stay outside the TV page. Removing a TV account uses YouTube’s account picker. Disconnecting a local API account uses the desktop Account screen.

## Local voice search

Press **F2** or **X**, choose **Start recording**, speak, then select **Done**. Lounge transcribes up to 24 seconds of audio locally and enters the resulting text in YouTube’s TV search keyboard. Temporary audio and transcript files are removed after transcription.

The first time you use voice search, Lounge automatically unpacks the included Whisper model, runtime and licenses to `%LOCALAPPDATA%\LoungeForYouTube\voice`. You can move the EXE on its own.

## Build

Use Windows 10 or 11 x64, Rust stable with the MSVC toolchain, Visual Studio C++ Build Tools, a Windows SDK and the Microsoft Edge WebView2 Runtime. Run these commands in PowerShell from the repository root. Cargo downloads the locked dependencies on the first build.

```powershell
.\scripts\Build.ps1 -BundleVoice
.\dist\Lounge.exe
```

`-BundleVoice` downloads the pinned engine and model, verifies their SHA-256 checksums and embeds them in the EXE. Omit the switch for a smaller development build that uses an optional external voice pack from `.\scripts\Install-Voice.ps1`. See [voice licenses](licenses/).

Source builds leave updates off by default. Add `-GitHubUpdates` to the build command to follow this repository’s releases. Publish a higher Cargo version as a stable `vMAJOR.MINOR.PATCH` release with the asset named `Lounge-for-YouTube-Windows-x64.exe`.

## Source guide

| Source | Responsibility |
| --- | --- |
| `src/main.rs` | Windows host, view switching, local command bridge and full screen |
| `src/tv.rs` | Top-level TV webview, allowed navigation and limited TV messages |
| `src/tv-input.js` | TV input, search handoff, playback detection and split-panel proportions |
| `src/tv-appearance.js`, `src/tv-previews.js`, `src/preview.html` | TV styling, motion and muted card previews |
| `src/google.rs` | Optional desktop Google OAuth and Data API requests |
| `src/voice.rs`, `ui/voice.js` | Local dictation |
| `ui/app.js`, `ui/controls.js` | Desktop collection, settings and keyboard bindings |

YouTube delivers the living-room interface online and can update it independently of the executable.
