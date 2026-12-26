// Desktop integration for YouTube's own TV document. YouTube owns all visible controls.
(() => {
  if (
    location.origin !== "https://www.youtube.com" ||
    !/^\/tv(\/|$)/.test(location.pathname)
  )
    return;
  const post = (message) => window.chrome.webview.postMessage(message);
  let shortcuts = { search: "/", voice: "F2", fullscreen: "F11", home: "Home" };
  let enabled = true;
  const quietPeriod = 10000;
  let idleAfter = performance.now() + quietPeriod, idle = false;
  function activity() {
    idleAfter = performance.now() + quietPeriod;
    if (idle) {
      idle = false;
      post("memory:active");
    }
  }
  for (const type of ["pointermove", "pointerdown", "keydown", "focusin", "scroll", "playing", "visibilitychange"]) {
    document.addEventListener(type, activity, {capture: true, passive: true});
  }
  function remoteKey(key) {
    const codes = {
      Enter: 13,
      Escape: 27,
      Backspace: 8,
      ArrowLeft: 37,
      ArrowUp: 38,
      ArrowRight: 39,
      ArrowDown: 40,
      MediaTrackPrevious: 177,
      MediaTrackNext: 176,
    };
    const target = document.activeElement || document.body;
    for (const type of ["keydown", "keyup"])
      target?.dispatchEvent(
        new KeyboardEvent(type, {
          key,
          code: key,
          keyCode: codes[key],
          which: codes[key],
          bubbles: true,
          cancelable: true,
        }),
      );
  }
  const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
  const visible = (el) =>
    !!el?.getBoundingClientRect().width && !!el?.getBoundingClientRect().height;
  function press(element) {
    const rect = element.getBoundingClientRect(),
      x = rect.x + rect.width / 2,
      y = rect.y + rect.height / 2;
    const hit = document.elementFromPoint(x, y);
    if (!hit || !element.contains(hit)) return false;
    for (const type of [
      "mouseover",
      "mousemove",
      "mousedown",
      "mouseup",
      "click",
    ]) {
      hit.dispatchEvent(
        new MouseEvent(type, {
          bubbles: true,
          cancelable: true,
          view: window,
          clientX: x,
          clientY: y,
          button: 0,
          buttons: type === "mousedown" ? 1 : 0,
          detail: 1,
        }),
      );
    }
    return true;
  }
  let searchGeneration = 0;
  async function search(query = "") {
    const generation = ++searchGeneration;
    for (let i = 0; i < 25 && (!document.hasFocus() || document.hidden); i++)
      await sleep(80);
    const keyboard = () =>
      [...document.querySelectorAll("yt-keyboard-key")].filter(visible);
    for (let i = 0; i < 24 && !keyboard().length; i++) {
      if (generation !== searchGeneration || !enabled) return;
      const bar = [...document.querySelectorAll("ytlr-search-bar")].find(
        visible,
      );
      if (bar && press(bar)) {
        await sleep(200);
        continue;
      }
      // Leave playback or a player panel through YouTube's normal Back action.
      if (i % 4 === 0 && (watching || location.hash.startsWith("#/search")))
        remoteKey("Escape");
      await sleep(120);
    }
    if (!query || !keyboard().length || generation !== searchGeneration) return;
    const buttons = keyboard();
    const clear = buttons.find(
      (el) => el.textContent.trim().toUpperCase() === "CLEAR",
    );
    if (clear) {
      clear.focus();
      remoteKey("Enter");
      await sleep(60);
    }
    for (const ch of query) {
      if (generation !== searchGeneration || !enabled || !keyboard().length)
        return;
      const code = ch.toUpperCase().charCodeAt(0);
      for (const type of ["keydown", "keyup"]) {
        document.activeElement.dispatchEvent(
          new KeyboardEvent(type, {
            key: ch,
            keyCode: code,
            which: code,
            bubbles: true,
            cancelable: true,
          }),
        );
      }
      await sleep(12);
    }
    const submit = keyboard().at(-1);
    if (submit) {
      submit.focus();
      remoteKey("Enter");
    }
  }
  const methods = {
    search: () => search(),
    voice: () => post("dictation"),
    fullscreen: () => post("fullscreen"),
    home: () => {
      location.assign("https://www.youtube.com/tv#/");
    },
  };
  window.loungeTV = {
    setKeys(keys) {
      shortcuts = { ...shortcuts, ...keys };
    },
    search,
    activate(on) {
      enabled = on;
      if (on) activity();
      if (on)
        for (const pad of navigator.getGamepads?.() || []) {
          if (pad)
            pad.buttons.forEach((b, i) => {
              if (b.pressed) held.set(pad.index + ":" + i, Infinity);
            });
        }
      if (!on) document.querySelectorAll("video").forEach((v) => v.pause());
    },
  };
  document.addEventListener(
    "keydown",
    (e) => {
      if (!enabled || e.ctrlKey || e.metaKey || e.altKey) return;
      const input = e.target?.matches("input,textarea,[contenteditable=true]");
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      const name = Object.keys(shortcuts).find((k) => shortcuts[k] === key);
      if (
        !e.isTrusted ||
        (e.key !== "F10" && (!name || (input && key.length === 1)))
      )
        return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat) return;
      if (e.key === "F10") post("settings");
      else methods[name]();
    },
    true,
  );

  const keys = [
    "Enter",
    "Escape",
    "voice",
    "search",
    "MediaTrackPrevious",
    "MediaTrackNext",
    null,
    null,
    "settings",
    "fullscreen",
    null,
    null,
    "ArrowUp",
    "ArrowDown",
    "ArrowLeft",
    "ArrowRight",
  ];
  const held = new Map();
  function poll() {
    if (enabled && document.hasFocus() && !document.hidden)
      for (const pad of navigator.getGamepads?.() || []) {
        if (!pad || pad.mapping !== "standard") continue;
        keys.forEach((key, i) => {
          if (!key) return;
          const down =
            pad.buttons[i]?.pressed ||
            (i === 12 && pad.axes[1] < -0.6) ||
            (i === 13 && pad.axes[1] > 0.6) ||
            (i === 14 && pad.axes[0] < -0.6) ||
            (i === 15 && pad.axes[0] > 0.6);
          const id = pad.index + ":" + i,
            until = held.get(id),
            now = performance.now();
          if (!down) {
            held.delete(id);
            return;
          }
          if (until !== undefined && (!key.startsWith("Arrow") || now < until))
            return;
          held.set(id, now + (until === undefined ? 400 : 135));
          activity();
          if (key === "settings") post("settings");
          else if (methods[key]) methods[key]();
          else remoteKey(key);
        });
      }
    requestAnimationFrame(poll);
  }
  window.addEventListener("gamepaddisconnected", () => held.clear());
  requestAnimationFrame(poll);
  let watching = false;
  let sidePanel = null;
  const engagementPane =
    "ytlr-engagement-panel-section-list-renderer ytlr-animated-overlay > div:has(> ytlr-engagement-panel-title-header-renderer)";
  let activePage = null;
  let pageDepth = 0;
  let overlayStage = null;
  let panelFrame = 0;
  function schedulePanel() {
    if (panelFrame) return;
    panelFrame = requestAnimationFrame(() => {
      panelFrame = 0;
      updatePlayback();
    });
  }
  const overlayChanges = new MutationObserver((records) => {
    if (
      records.some(
        ({ target }) =>
          !target.closest("ytlr-animated-overlay") ||
          target.matches("ytlr-animated-overlay") ||
          target.parentElement?.matches("ytlr-animated-overlay"),
      )
    )
      schedulePanel();
  });
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(`
    ytlr-player-container { transform-origin: 0 0!important; }
    body.WEB_PAGE_TYPE_WATCH ytlr-player-container { overflow: hidden; }
    @media (prefers-reduced-motion: no-preference) {
      ytlr-player-container {
        transition: transform 320ms cubic-bezier(.22,.72,.2,1), border-radius 320ms ease-out!important;
      }
      [data-lounge-panel]:not([data-lounge-page-slide]) { animation: lounge-panel-enter 265ms cubic-bezier(.22,.72,.2,1); }
      [data-lounge-page-slide] > * { animation: lounge-thread-slide 260ms cubic-bezier(.22,.72,.2,1); }
      [data-lounge-page-slide="forward"] { --thread-offset: calc(100% + 1.5rem); }
      [data-lounge-page-slide="back"] { --thread-offset: calc(-100% - 1.5rem); }
      @keyframes lounge-thread-slide {
        from { translate: var(--thread-offset) 0; }
        to { translate: 0 0; }
      }
      @keyframes lounge-panel-enter {
        from { opacity: 0; translate: 1.25vw 0; }
        to { opacity: 1; translate: 0 0; }
      }
    }
    html[data-lounge-split] body,html[data-lounge-split] #container {background-color:#0f0f0f!important}
    html[data-lounge-split] ytlr-player-container {
      transform:translate(2.8125vw,20.15625vh) scale(.596875)!important;
      border-radius:3.15vw!important;overflow:hidden!important;
    }
    [data-lounge-panel], body:is(.WEB_PAGE_TYPE_WATCH,.WEB_PAGE_TYPE_SHORTS) ${engagementPane} {
      top:0!important;left:auto!important;right:.9375vw!important;width:35.625vw!important;height:100vh!important;
      box-sizing:border-box!important;background:#0f0f0f!important;border-radius:0!important;
    }
    body:is(.WEB_PAGE_TYPE_WATCH,.WEB_PAGE_TYPE_SHORTS) ${engagementPane} {
      overflow:clip; transform:none!important;
    }
    body:is(.WEB_PAGE_TYPE_WATCH,.WEB_PAGE_TYPE_SHORTS) ${engagementPane} > ytlr-item-section-renderer {
      width:100%!important; box-sizing:border-box;
    }
  `);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  function updatePanel() {
    const stage = document.querySelector("yt-unified-overlay-stage");
    if (stage !== overlayStage) {
      overlayChanges.disconnect();
      overlayStage = stage;
      if (stage)
        overlayChanges.observe(stage, { childList: true, subtree: true });
    }
    // YouTube pushes a separate dialog for replies and preserves the comments
    // list underneath it. Use stack order even while focus is between dialogs.
    const pages =
      watching && stage
        ? [...stage.querySelectorAll(engagementPane)].filter(
            (el) => el.getClientRects().length && !el.closest(".zylon-hidden"),
          )
        : [];
    const page = pages.at(-1) || null;
    if (page !== activePage) {
      activePage?.removeAttribute("data-lounge-page-slide");
      if (page && activePage)
        page.dataset.loungePageSlide =
          pages.length < pageDepth ? "back" : "forward";
      activePage = page;
    }
    pageDepth = pages.length;
    let panel = null;
    // The TV shell owns focus and all controls. Only adjust the geometry of its right-hand pane.
    if (
      watching &&
      !document.body?.classList.contains("WEB_PAGE_TYPE_SHORTS")
    ) {
      panel = page;
      for (
        let el = document.activeElement;
        !panel && el && el !== document.body;
        el = el.parentElement
      ) {
        if (
          el.tagName !== "DIV" ||
          !["fixed", "absolute"].includes(getComputedStyle(el).position)
        )
          continue;
        const r = el.getBoundingClientRect();
        if (
          r.left > innerWidth * 0.55 &&
          r.width > innerWidth * 0.3 &&
          r.width < innerWidth * 0.43 &&
          r.height >= innerHeight * 0.8 &&
          r.height <= innerHeight * 1.03 &&
          r.top < innerHeight * 0.1
        ) {
          panel = el;
          break;
        }
      }
    }
    if (panel !== sidePanel) {
      sidePanel?.removeAttribute("data-lounge-panel");
      sidePanel = panel;
      panel?.setAttribute("data-lounge-panel", "");
      document.documentElement.toggleAttribute("data-lounge-split", !!panel);
    }
  }
  function updatePlayback() {
    const route = location.hash;
    const playing =
      /^#\/(?:watch|shorts|short)(?:[/?]|$)/.test(route) ||
      (visible(document.querySelector("ytlr-shorts-page")) &&
        !document.activeElement?.closest("ytlr-guide-entry-renderer"));
    watching = playing;
    if (playing && idle) activity();
    if (enabled && !idle && !document.hidden && !playing && performance.now() >= idleAfter) {
      const preview = document.querySelector("[data-lounge-preview]");
      if (preview || [...document.querySelectorAll("video")].some(v => !v.paused && !v.ended)) {
        // A playing preview blocks idle, but does not count as another
        // controller action. Recheck shortly after it finishes.
        idleAfter = performance.now() + 1000;
      } else {
        idle = true;
        post("memory:idle");
      }
    }
    updatePanel();
  }
  window.addEventListener("hashchange", updatePlayback);
  window.addEventListener("popstate", updatePlayback);
  document.addEventListener("playing", updatePlayback, true);
  document.addEventListener(
    "playing",
    (e) => {
      const id = new URLSearchParams(location.hash.split("?")[1]).get("v");
      if (e.target.tagName === "VIDEO" && /^[\w-]{11}$/.test(id || ""))
        post("played:" + id);
    },
    true,
  );
  document.addEventListener("focusin", schedulePanel);
  // YouTube also changes routes with history.replaceState().
  setInterval(updatePlayback, 350);
  window.addEventListener(
    "DOMContentLoaded",
    () => {
      post("ready");
      updatePlayback();
    },
    { once: true },
  );
})();
