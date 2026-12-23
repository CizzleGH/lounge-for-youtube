import { icon } from "./icons.js";
import { call, native } from "./bridge.js";
import { installControls, keys, defaults } from "./controls.js";
import { record } from "./voice.js";

const $ = (s) => document.querySelector(s);
const main = $("#main"),
  rail = $("#rail"),
  dialog = $("#dialog"),
  content = $("#dialog-content");
const escape = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const action = (label, cmd, symbol = "", primary = false) =>
  '<button class="action ' +
  (primary ? "primary" : "") +
  '" data-act="' +
  escape(cmd) +
  '">' +
  (symbol ? icon(symbol) : "") +
  escape(label) +
  "</button>";
const empty = (text) => '<p class="empty">' + escape(text) + "</p>";
const box = (title, text, buttons = "", symbol = "") =>
  '<section class="box">' +
  (symbol ? icon(symbol) : "") +
  "<h2>" +
  escape(title) +
  "</h2><p>" +
  escape(text) +
  '</p><div class="actions">' +
  buttons +
  "</div></section>";
const heading = (title, extra = "") =>
  '<div class="heading"><h1>' + escape(title) + "</h1>" + extra + "</div>";
const groupIcon = {
  Gaming: "gaming",
  Music: "music",
  "Film & animation": "film",
  "Science & space": "space",
};
const navItems = [
  ["Account", "account"],
  ["Search", "search"],
  ["Home", "home"],
  ["Subscriptions", "subs"],
  ["Library", "library"],
  ["Music", "music"],
  ["Gaming", "gaming"],
  ["Film & animation", "film"],
  ["Settings", "settings"],
];
const catalog = await fetch("catalog.json").then((r) => r.json());
const videos = new Map(catalog.map((v) => [v.id, v]));
const shelves = ["All", ...Object.keys(groupIcon)];
let status = { signedIn: false, configured: false, voice: false };
let fullScreen = !!document.fullscreenElement;
const modeAction = () =>
  fullScreen ? "Use windowed mode" : "Enter full screen";
window.loungeWindowMode = (full) => {
  fullScreen = full;
  const label = main.querySelector('[data-act="fullscreen"]')?.lastChild;
  if (label?.nodeType === Node.TEXT_NODE) label.textContent = modeAction();
};
document.addEventListener("fullscreenchange", () => {
  if (!native) window.loungeWindowMode(!!document.fullscreenElement);
});
let page = "Home",
  filter = "All",
  query = "",
  revision = 0,
  libraryTab = "Saved",
  current = null;
let stopMic = null,
  voiceRun = 0,
  dialogType = "",
  returnFocus,
  noticeTimer;
const trail = [],
  cache = new Map();
let collection = null,
  controllerMode = false,
  remoteNext = "",
  remoteAppend = null;
const storedList = (name) => {
  try {
    return JSON.parse(localStorage.getItem("lounge." + name) || "[]");
  } catch {
    return [];
  }
};
function remember(name, video) {
  const list = storedList(name).filter((v) => v.id !== video.id);
  localStorage.setItem(
    "lounge." + name,
    JSON.stringify([video, ...list].slice(0, 100)),
  );
}
function notice(text) {
  const t = $("#toast");
  t.textContent = text;
  t.classList.add("show");
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => t.classList.remove("show"), 3200);
}
function modal(type, html) {
  if (!dialog.open) returnFocus = document.activeElement;
  dialogType = type;
  content.innerHTML = '<section class="modal">' + html + "</section>";
  if (!dialog.open) dialog.showModal();
  content.querySelector("button")?.focus();
}
function dismiss() {
  voiceRun++;
  if (stopMic) {
    stopMic();
    stopMic = null;
  }
  current = null;
  dialogType = "";
  controls.cancel();
  if (dialog.open) dialog.close();
  // The dialog releases focus immediately. Keep its contents for the closing
  // transition, and let a reopened dialog own its new contents.
  const closing = content.firstElementChild;
  Promise.allSettled(dialog.getAnimations().map((animation) => animation.finished))
    .then(() => { if (!dialog.open) closing?.remove(); });
  if (returnFocus?.isConnected) returnFocus.focus();
  else drawFocus();
}
function alertBox(title, text) {
  modal(
    "info",
    "<h2>" +
      escape(title) +
      "</h2><p>" +
      escape(text) +
      "</p>" +
      action("Close", "close", "", "true"),
  );
}
function renderRail() {
  rail.innerHTML = navItems
    .map(([name, symbol], i) => {
      const selected = page === name;
      const button =
        '<button class="rail-btn ' +
        (i === 0 ? "profile " : "") +
        (selected ? "active " : "") +
        (name === "Settings" ? "rail-bottom" : "") +
        '" data-nav="' +
        escape(name) +
        '" aria-label="' +
        escape(name) +
        '" title="' +
        escape(name) +
        '" ' +
        (selected ? 'aria-current="page"' : "") +
        ">" +
        (i === 0
          ? '<i class="avatar">' + icon(symbol) + "</i>"
          : icon(symbol)) +
        "<span>" +
        escape(name) +
        "</span></button>";
      return (i === 5 ? '<hr class="rail-line">' : "") + button;
    })
    .join("");
  $("#connection").textContent = status.signedIn
    ? "Connected to YouTube"
    : "Guest mode";
}
function duration(n) {
  if (!n) return "";
  return Math.floor(n / 60) + ":" + String(n % 60).padStart(2, "0");
}
function card(v) {
  videos.set(v.id, v);
  const badge = duration(v.seconds);
  return (
    '<button class="video" data-video="' +
    escape(v.id) +
    '"><span class="cover"><img loading="lazy" alt="" src="' +
    escape(v.thumb) +
    '">' +
    (badge ? '<span class="time">' + badge + "</span>" : "") +
    '</span><span class="meta-title">' +
    escape(v.title) +
    '</span><span class="by">' +
    escape(v.channel) +
    "</span></button>"
  );
}
function shelf(title, rows, symbol = "", feature = false) {
  if (!rows.length) return "";
  return (
    '<section class="shelf ' +
    (feature ? "feature" : "") +
    '"><div class="section-head"><div class="title-line">' +
    (symbol ? '<span class="shelf-icon">' + icon(symbol) + "</span>" : "") +
    "<h2>" +
    escape(title) +
    '</h2></div><div class="shelf-tools"><button data-slide="-1" aria-label="Scroll ' +
    escape(title) +
    ' left">' +
    icon("left") +
    '</button><button data-slide="1" aria-label="Scroll ' +
    escape(title) +
    ' right">' +
    icon("right") +
    '</button></div></div><div class="track">' +
    rows.map(card).join("") +
    "</div></section>"
  );
}
function grid(rows) {
  return '<div class="grid">' + rows.map(card).join("") + "</div>";
}
function pills(items, selected, attr) {
  return (
    '<div class="pills">' +
    items
      .map(
        (x) =>
          '<button class="pill ' +
          (x === selected ? "on" : "") +
          '" aria-pressed="' +
          (x === selected) +
          '" data-' +
          attr +
          '="' +
          escape(x) +
          '">' +
          escape(x) +
          "</button>",
      )
      .join("") +
    "</div>"
  );
}
function guestHome() {
  const selected = [
    "uHGShqcAHlQ",
    "shW9i6k8cB0",
    "4NRXx6U8ABQ",
    "zSWdZVtXT7E",
    "QdBZY2fkU-0",
  ]
    .map((id) => videos.get(id))
    .filter(Boolean);
  if (filter !== "All")
    return shelf(
      filter,
      catalog.filter((v) => v.group === filter),
      groupIcon[filter],
      true,
    );
  return (
    shelf("Featured picks", selected, "", true) +
    shelf(
      "Gaming",
      catalog
        .filter((v) => v.group === "Gaming")
        .slice(1)
        .concat(catalog.filter((v) => v.id === "uHGShqcAHlQ")),
      "gaming",
    ) +
    ["Film & animation", "Music", "Science & space"]
      .map((g) =>
        shelf(
          g,
          catalog.filter((v) => v.group === g),
          groupIcon[g],
        ),
      )
      .join("")
  );
}
function syncShelves() {
  for (const el of document.querySelectorAll(".track")) {
    const update = () => {
      const btns = el.parentNode.querySelectorAll("[data-slide]");
      btns[0].disabled = el.scrollLeft < 3;
      btns[1].disabled = el.scrollLeft + el.clientWidth >= el.scrollWidth - 3;
    };
    el.onscroll = update;
    update();
  }
}
const list = (kind, input = "", page = "") =>
  call("list", { kind, input, page });
function convert(items) {
  const decoder = document.createElement("textarea");
  return items
    .map((item) => {
      const s = item.snippet || {},
        thumb = s.thumbnails || {};
      const id =
        typeof item.id === "string"
          ? s.resourceId?.videoId || item.id
          : item.id.videoId;
      if (!/^[\w-]{11}$/.test(id) || !s.title || !Object.keys(thumb).length)
        return null;
      decoder.innerHTML = escape(s.title).replaceAll("&amp;", "&");
      return {
        id,
        title: decoder.value,
        channel: s.videoOwnerChannelTitle || s.channelTitle,
        thumb: (thumb.high || thumb.medium || thumb.default)?.url || "",
      };
    })
    .filter(Boolean);
}
function drawFocus() {
  syncShelves();
  const el =
    main.querySelector(".search-input") ||
    main.querySelector(".video") ||
    main.querySelector(".action, .collection, .keyrow, .pill");
  el?.focus({ preventScroll: true });
}
async function render(autofocus = true) {
  const stamp = ++revision;
  renderRail();
  remoteNext = "";
  remoteAppend = null;
  main.scrollTop = 0;
  let request = null;
  if (page === "Home") {
    main.innerHTML =
      heading("Home", pills(shelves, filter, "filter")) + guestHome();
    if (status.signedIn) request = () => popularShelf(filter, stamp);
  } else if (groupIcon[page]) {
    main.innerHTML =
      heading(page) +
      shelf(
        "Featured videos",
        catalog.filter((v) => v.group === page),
        groupIcon[page],
        true,
      );
    if (status.signedIn) request = () => popularShelf(page, stamp);
  } else if (page === "Search") {
    main.innerHTML =
      heading("Search") +
      searchForm() +
      ('<div id="results">' +
        (query ? "" : shelf("Explore videos", catalog.slice(0, 6), "", false)) +
        "</div>");
    if (query) request = () => results(stamp);
  } else if (page === "Subscriptions") {
    main.innerHTML =
      heading(page) +
      (status.signedIn
        ? empty("Loading channels…")
        : box(
            "Your subscriptions",
            "Sign in with Google to browse videos from channels you follow.",
            action("Go to account", "account", "account", true),
            "subs",
          ));
    if (status.signedIn)
      request = () => remoteCollection("subscriptions", "", stamp);
  } else if (page === "Library") {
    const tabs = [
      "Saved",
      "Recently played",
      ...(status.signedIn ? ["YouTube playlists"] : []),
    ];
    if (!tabs.includes(libraryTab)) libraryTab = "Saved";
    main.innerHTML = heading(page, pills(tabs, libraryTab, "library"));
    if (libraryTab === "YouTube playlists")
      request = () => remoteCollection("playlists", "", stamp);
    else {
      const rows = storedList(libraryTab === "Saved" ? "saved" : "history");
      main.insertAdjacentHTML(
        "beforeend",
        rows.length
          ? grid(rows)
          : box(
              libraryTab === "Saved"
                ? "Save a video for later"
                : "Your recently played videos",
              "Videos " +
                (libraryTab === "Saved"
                  ? "you save from the desktop collection appear here."
                  : "you play on this device appear here."),
              action("Browse home", "home", "home", true),
              libraryTab === "Saved" ? "bookmark" : "clock",
            ),
      );
    }
  } else if (page === "Collection") {
    main.innerHTML = heading(collection.title) + empty("Loading videos…");
    request = () => remoteCollection("playlist", collection.id, stamp);
  } else if (page === "Account") {
    main.innerHTML =
      heading("Account") +
      box(
        status.signedIn ? "Connected to YouTube" : "Watch as yourself",
        status.signedIn
          ? "Your subscriptions and playlists are available on this device."
          : "Connect your YouTube account for live search, subscriptions, and playlists. Google handles sign-in in your browser.",
        status.signedIn
          ? action("Disconnect Google", "signout", "account")
          : action(
              status.configured
                ? "Sign in with Google"
                : "Set up Google sign-in",
              status.configured ? "signin" : "setup",
              "account",
              true,
            ),
        "account",
      ) +
      (!status.signedIn && status.configured
        ? box(
            "Desktop OAuth client",
            "Replace the Google Cloud desktop client used by this copy of Lounge.",
            action("Import another client", "setup"),
          )
        : "");
  } else if (page === "Settings") {
    main.innerHTML =
      heading("Settings") +
      box(
        "Display",
        native
          ? `Press ${keys.fullscreen} or the controller’s Menu button to switch. Lounge remembers your choice for the next launch.`
          : "Choose how Lounge fills the screen.",
        action(modeAction(), "fullscreen", "full"),
        "full",
      ) +
      box(
        "Keyboard shortcuts",
        "Choose a shortcut to assign a new key.",
        action("Restore defaults", "resetkeys"),
        "keyboard",
      ) +
      box(
        "Controller",
        "Use the D-pad or left stick to navigate. A selects, B goes back, X dictates, and Y opens search. The bumpers move between shelves or seek during playback.",
        "",
        "gaming",
      ) +
      box(
        "Voice search",
        status.voice
          ? "Whisper Tiny English is installed. Audio is transcribed on this PC."
          : "Install the optional English voice pack with scripts/Install-Voice.ps1.",
        action("Dictate a search", "voice", "mic"),
        "mic",
      );
    main
      .querySelector('[data-act="resetkeys"]')
      .parentElement.insertAdjacentHTML(
        "beforebegin",
        '<div class="settings-list">' +
          Object.entries(keys)
            .map(
              ([k, v]) =>
                '<button class="keyrow" data-bind="' +
                k +
                '">' +
                {
                  search: "Open search",
                  voice: "Dictate a search",
                  fullscreen: "Toggle full screen",
                  home: "Go home",
                }[k] +
                "<kbd>" +
                escape(v) +
                "</kbd></button>",
            )
            .join("") +
          "</div>",
      );
  }
  if (autofocus) drawFocus();
  else syncShelves();
  if (request)
    try {
      await request();
      if (stamp === revision) {
        syncShelves();
        if (autofocus && !main.contains(document.activeElement) && !dialog.open)
          drawFocus();
      }
    } catch (e) {
      if (stamp === revision) {
        main.querySelector("p.empty")?.remove();
        const dest = $("#results") || main;
        dest.insertAdjacentHTML(
          "beforeend",
          box(
            "YouTube could not load",
            e.message,
            action("Try again", "retry"),
          ),
        );
      }
    }
}
function snapshot() {
  return {
    page,
    filter,
    query,
    collection,
    libraryTab,
    id: document.activeElement?.dataset.video,
    y: main.scrollTop,
  };
}
function go(target) {
  if (dialog.open) dismiss();
  if (target !== page) trail.push(snapshot());
  page = target;
  rail.classList.remove("expanded");
  render();
}
async function back() {
  if (tvDictation) return returnToTV();
  if (dialog.open) return dismiss();
  if (rail.classList.contains("expanded")) {
    rail.classList.remove("expanded");
    return drawFocus();
  }
  const prev = trail.pop();
  if (prev) {
    ({ page, filter, query, collection, libraryTab } = prev);
    await render(false);
    main.scrollTop = prev.y;
    const el = [...main.querySelectorAll("[data-video]")].find(
      (x) => x.dataset.video === prev.id,
    );
    if (el) el.focus();
    else drawFocus();
  } else if (page !== "Home") go("Home");
  else rail.querySelector('[data-nav="Home"]').focus();
}
async function popularShelf(group, stamp) {
  const category =
    {
      Gaming: "20",
      Music: "10",
      "Film & animation": "1",
      "Science & space": "28",
    }[group] || "";
  const key = "popular:" + category;
  const reply = cache.get(key) || (await list("popular", category));
  if (stamp !== revision) return;
  cache.set(key, reply);
  main
    .querySelector(".heading")
    .insertAdjacentHTML(
      "afterend",
      shelf("Popular on YouTube", convert(reply.items), "", true),
    );
}
function searchForm() {
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
    .split("")
    .map((c) => '<button data-key="' + c + '">' + c + "</button>")
    .join("");
  return (
    '<div class="heading"><p>' +
    (status.signedIn ? "Search YouTube" : "Search the guest collection") +
    '</p><p><input class="search-input" id="query" maxlength="180" type="text" autocomplete="off" placeholder="Search videos" aria-label="Search videos" value="' +
    escape(query) +
    '"></p><div class="keyboard">' +
    letters +
    '<button class="wide" data-key=" ">Space</button><button class="wide" data-act="delete">Delete</button><button class="wide" data-act="submit">Search</button></div><div class="actions">' +
    action("Voice search", "voice", "mic") +
    "</div></div>"
  );
}
async function results(stamp) {
  const q = query;
  if (!q) return;
  const host = $("#results");
  const draw = (rows) => {
    host.innerHTML =
      '<div class="section-head"><h2>Results for “' +
      escape(q) +
      "”</h2></div>" +
      (rows.length
        ? grid(rows)
        : empty("No matching videos. Try another search."));
  };
  if (!status.signedIn) {
    draw(
      catalog.filter((v) =>
        (v.title + " " + v.channel + " " + v.group)
          .toLowerCase()
          .includes(q.toLowerCase()),
      ),
    );
    host.insertAdjacentHTML(
      "beforeend",
      box(
        "Search all of YouTube",
        "Sign in with Google to search beyond the guest collection.",
        action("Go to account", "account"),
      ),
    );
    return;
  }
  host.innerHTML = empty("Searching YouTube…");
  const reply = await list("search", q);
  if (stamp !== revision) return;
  draw(convert(reply.items));
  pagination(
    reply,
    host,
    (token) => list("search", q, token),
    (rows) => rows.map(card).join(""),
    stamp,
  );
}
function submit(value) {
  if (page !== "Search") go("Search");
  query = (value ?? $("#query")?.value ?? "").trim().slice(0, 180);
  if (!query) return $("#query")?.focus();
  const stamp = ++revision;
  results(stamp)
    .then(() => {
      if (stamp === revision)
        ($("#results .video") || $("#results button"))?.focus();
    })
    .catch((e) => {
      if (stamp === revision)
        $("#results").innerHTML = box(
          "Search unavailable",
          e.message,
          action("Try again", "submit"),
        );
    });
}
function collectionCard(item, kind) {
  const s = item.snippet;
  return (
    '<button class="collection" data-kind="' +
    kind +
    '" data-collection="' +
    escape(kind === "subscriptions" ? s.resourceId.channelId : item.id) +
    '" data-title="' +
    escape(s.title) +
    '">' +
    icon(kind === "subscriptions" ? "account" : "library") +
    escape(s.title) +
    "</button>"
  );
}
function pagination(reply, host, fetchNext, paint, stamp, transform = convert) {
  remoteNext = reply.nextPageToken || "";
  if (!remoteNext) return;
  host.insertAdjacentHTML(
    "beforeend",
    '<div class="more">' + action("Load more", "more") + "</div>",
  );
  remoteAppend = async () => {
    const token = remoteNext;
    if (!token) return;
    const btn = host.querySelector(".more button");
    btn.disabled = true;
    try {
      const next = await fetchNext(token);
      if (revision !== stamp) return;
      const grid = host.querySelector(".grid"),
        old = grid.children.length;
      grid.insertAdjacentHTML("beforeend", paint(transform(next.items)));
      remoteNext = next.nextPageToken || "";
      if (!remoteNext) btn.parentElement.remove();
      grid.children[old]?.focus();
    } finally {
      if (btn.isConnected) btn.disabled = false;
    }
  };
}
async function remoteCollection(kind, input, stamp) {
  const reply = await list(kind, input);
  if (stamp !== revision) return;
  main.querySelector(".empty")?.remove();
  const col = kind !== "playlist",
    transform = col ? (x) => x : convert;
  const paint = (rows) =>
    rows.map((v) => (col ? collectionCard(v, kind) : card(v))).join("");
  const data = transform(reply.items);
  main.insertAdjacentHTML(
    "beforeend",
    data.length
      ? '<div class="grid">' + paint(data) + "</div>"
      : empty("This collection is empty."),
  );
  pagination(reply, main, (t) => list(kind, input, t), paint, stamp, transform);
}

let tvDictation = false;
let pendingVideo = null;
async function play(v) {
  pendingVideo = v;
  await call("tv", { action: "video", id: v.id });
}
window.loungeStarted = (id) => {
  if (pendingVideo?.id === id) remember("history", pendingVideo);
  pendingVideo = null;
};
async function returnToTV() {
  if (dialog.open) dismiss();
  tvDictation = false;
  await call("tv", { action: "resume" });
}
window.loungeDesktop = (reason) => {
  controls.ignoreHeldButtons();
  if (dialog.open) dismiss();
  tvDictation = reason === "dictation";
  if (tvDictation) {
    modal(
      "tvVoice",
      "<h2>Dictate a YouTube search</h2><p>Record a search on this PC with Whisper.</p><div class='actions'>" +
        action("Start recording", "voice", "mic", true) +
        action("Back to YouTube", "tv") +
        "</div>",
    );
  } else {
    go("Settings");
    if (reason === "unavailable")
      alertBox(
        "YouTube could not open",
        "Check your internet connection, then choose Return to YouTube.",
      );
  }
};
document.addEventListener("contextmenu", (e) => {
  const tile = e.target.closest("[data-video]");
  if (!tile) return;
  e.preventDefault();
  current = videos.get(tile.dataset.video);
  modal(
    "bookmark",
    "<h2>" +
      escape(current.title) +
      "</h2><div class='actions'>" +
      action(
        storedList("saved").some((v) => v.id === current.id)
          ? "Remove from saved"
          : "Save to this device",
        "save",
        "bookmark",
        true,
      ) +
      action("Back", "close", "back") +
      "</div>",
  );
});
async function voice() {
  if (dialogType === "voice" && stopMic) return finishVoice();
  if (dialog.open) dismiss();
  if (!status.voice)
    return alertBox(
      "Local voice search",
      native
        ? "Install the Whisper Tiny English voice pack using scripts/Install-Voice.ps1, then reopen Lounge."
        : "Open the desktop app to dictate on this device.",
    );
  const run = ++voiceRun;
  modal(
    "voice",
    '<div class="voice-orb">' +
      icon("mic") +
      '</div><h2>Voice search</h2><p class="voice-label">Waiting for microphone access…</p><div class="actions">' +
      action("Cancel", "close") +
      "</div>",
  );
  try {
    const stop = await record(() =>
      finishVoice().catch((e) => alertBox("Voice search", e.message)),
    );
    if (voiceRun !== run) {
      stop();
      return;
    }
    stopMic = stop;
    $(".voice-label").textContent =
      "Listening. Say your search, then select Done.";
    content.querySelector(".actions").innerHTML =
      action("Done", "finishvoice", "check", true) + action("Cancel", "close");
    content.querySelector("button").focus();
  } catch (e) {
    if (voiceRun === run) alertBox("Microphone unavailable", e.message);
  }
}
async function finishVoice() {
  if (!stopMic) return;
  const run = voiceRun,
    pcm = stopMic();
  stopMic = null;
  $(".voice-label").textContent = "Transcribing on this device…";
  content.querySelector(".actions").innerHTML = action("Cancel", "close");
  content.querySelector("button").focus();
  try {
    const text = await call("transcribe", { pcm });
    if (voiceRun !== run) return;
    const phrase = text.replace(/[.!?]+$/u, "").trim();
    dismiss();
    if (tvDictation) {
      tvDictation = false;
      await call("tv", { action: "search", query: phrase });
      return;
    }
    query = "";
    go("Search");
    $("#query").value = phrase;
    submit(phrase);
  } catch (e) {
    if (voiceRun === run) alertBox("Voice search", e.message);
  }
}
function setup() {
  if (!native)
    return alertBox(
      "Desktop sign-in",
      "Open Lounge.exe to connect a Google account.",
    );
  modal(
    "setup",
    '<h2>Connect a desktop client</h2><p>In Google Cloud, enable YouTube Data API v3, configure the consent screen, and create an OAuth client of type Desktop app. Download its JSON and import it here.</p><p>Lounge stores the client configuration in Windows Credential Manager. Google will ask for read-only YouTube access in your browser.</p><input hidden id="client-file" type="file" accept=".json,application/json"><div class="actions">' +
      action("Choose client JSON", "choosefile", "account", true) +
      action("Cancel", "close") +
      "</div>",
  );
  $("#client-file").onchange = async (e) => {
    try {
      const file = e.target.files[0];
      if (!file) return;
      if (file.size > 32768)
        throw new Error("Choose a desktop OAuth client JSON file.");
      Object.assign(
        status,
        await call("configure", JSON.parse(await file.text())),
      );
      dismiss();
      go("Account");
      notice("Client imported. Select Sign in with Google.");
    } catch (err) {
      alertBox("Client import failed", err.message);
    }
  };
}
let signing = false;
async function signin() {
  if (signing) return notice("Finish sign-in in your browser.");
  signing = true;
  modal(
    "signing",
    "<h2>Continue in your browser</h2><p>Choose your Google account and review the YouTube read-only permission. This window updates when sign-in finishes.</p>" +
      action("Back to Lounge", "close", "back"),
  );
  try {
    Object.assign(status, await call("signin"));
    if (dialogType === "signing") dismiss();
    cache.clear();
    await render();
    notice("YouTube account connected.");
  } catch (e) {
    if (dialogType === "signing")
      alertBox("Sign-in could not finish", e.message);
    else notice(e.message);
  } finally {
    signing = false;
  }
}
async function fullscreen() {
  if (native) await call("fullscreen");
  else if (document.fullscreenElement) await document.exitFullscreen();
  else await document.documentElement.requestFullscreen();
}
const actions = {
  tv: returnToTV,
  close: () => (tvDictation ? returnToTV() : dismiss()),
  home: () => go("Home"),
  account: () => go("Account"),
  search: () => {
    if (page !== "Search") go("Search");
    else if (dialog.open) dismiss();
    $("#query")?.focus();
  },
  voice,
  finishvoice: finishVoice,
  fullscreen,
  back,
  notice,
  submit: () => submit(),
  retry: () => render(),
  setup,
  choosefile: () => $("#client-file")?.click(),
  signin,
  signout: () =>
    modal(
      "disconnect",
      '<h2>Disconnect Google?</h2><p>Lounge will remove the account token from Windows Credential Manager and ask Google to revoke access. Videos saved on this device stay in your library.</p><div class="actions">' +
        action("Cancel", "close") +
        action("Disconnect", "disconnect", "account") +
        "</div>",
    ),
  disconnect: async () => {
    const r = await call("signout");
    status.signedIn = false;
    cache.clear();
    collection = null;
    trail.length = 0;
    dismiss();
    go("Account");
    notice(
      r.revoked
        ? "Google account disconnected."
        : "Disconnected locally. Review access in your Google Account to finish revoking it.",
    );
  },
  save: () => {
    const list = storedList("saved"),
      saved = list.some((v) => v.id === current.id);
    if (saved)
      localStorage.setItem(
        "lounge.saved",
        JSON.stringify(list.filter((v) => v.id !== current.id)),
      );
    else remember("saved", current);
    dismiss();
    if (page === "Library") render(false);
  },
  delete: () => {
    const el = $("#query");
    el.value = el.value.slice(0, -1);
  },
  more: () => remoteAppend?.(),
  resetkeys: () => {
    Object.assign(keys, defaults);
    if (native) call("tvKeys", keys);
    localStorage.setItem("lounge.keys", JSON.stringify(keys));
    render();
    notice("Default shortcuts restored.");
  },
  bound: () => {
    if (native) call("tvKeys", keys);
    dismiss();
    render();
  },
  controller: () => {
    if (controllerMode) return;
    controllerMode = true;
    $(".guide").innerHTML =
      "<span>" +
      icon("gamepad") +
      " Controller</span><span><kbd>A</kbd> Select</span><span><kbd>B</kbd> Back</span><span><kbd>Y</kbd> Search</span>";
  },
  prev: () => jumpShelf(-1),
  next: () => jumpShelf(1),
};
function jumpShelf(delta) {
  if (dialog.open) return;
  const shelves = [...main.querySelectorAll(".shelf")];
  const index = shelves.indexOf(document.activeElement.closest(".shelf"));
  shelves[Math.max(0, Math.min(shelves.length - 1, index + delta))]
    ?.querySelector(".video")
    ?.focus();
}
const controls = installControls(actions);
document.addEventListener("click", async (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  try {
    const d = b.dataset;
    if (d.nav) return go(d.nav);
    if (d.video) return await play(videos.get(d.video));
    if (d.act) return await actions[d.act]?.();
    if (d.filter) {
      filter = d.filter;
      await render(false);
      main.querySelector(".on")?.focus();
      return;
    }
    if (d.library) {
      libraryTab = d.library;
      await render(false);
      main.querySelector(".on")?.focus();
      return;
    }
    if (d.key !== undefined) {
      const q = $("#query");
      q.value = (q.value + d.key).slice(0, 180);
      return;
    }
    if (d.slide) {
      const track = b.closest(".shelf").querySelector(".track");
      track.scrollBy({
        left:
          Number(d.slide) *
          (track.firstElementChild.getBoundingClientRect().width + 16),
        behavior: "auto",
      });
      return;
    }
    if (d.bind) {
      modal(
        "binding",
        "<h2>Assign shortcut</h2><p>Press a new key on your keyboard, or select Cancel.</p>" +
          action("Cancel", "close"),
      );
      controls.bind(d.bind);
      return;
    }
    if (d.collection) {
      const stamp = revision;
      const id =
        d.kind === "subscriptions"
          ? (await list("channel", d.collection)).items[0]?.contentDetails
              ?.relatedPlaylists?.uploads
          : d.collection;
      if (revision !== stamp) return;
      if (!id) throw new Error("This channel has no accessible uploads.");
      const next = { title: d.title, id };
      trail.push(snapshot());
      page = "Collection";
      collection = next;
      await render();
    }
  } catch (e) {
    alertBox("Lounge", e.message);
  }
});
rail.addEventListener("focusin", () => rail.classList.add("expanded"));
rail.addEventListener("focusout", (e) => {
  if (!rail.contains(e.relatedTarget)) rail.classList.remove("expanded");
});
dialog.addEventListener("cancel", (e) => {
  e.preventDefault();
  dismiss();
});
dialog.addEventListener("click", (e) => {
  if (e.target === dialog) {
    const r = dialog.getBoundingClientRect();
    if (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    )
      dismiss();
  }
});
$("#mic").innerHTML = icon("mic");
$("#mic").dataset.act = "voice";
$(".search-symbol").innerHTML = icon("search");
$("#search").dataset.act = "search";
document.addEventListener("keydown", (e) => {
  if (e.key === "F10" && !e.shiftKey) {
    e.preventDefault();
    returnToTV();
  }
});
window.addEventListener("resize", syncShelves);
if (native)
  try {
    window.loungeWindowMode(await call("windowMode"));
    await call("tvKeys", keys);
    Object.assign(status, await call("status"));
  } catch (e) {
    notice(e.message);
  }
const initialRender = render();
if (native) {
  const reason = await call("desktopReady");
  if (reason) window.loungeDesktop(reason);
}
await initialRender;
