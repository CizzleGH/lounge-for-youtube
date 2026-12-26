// Presentation and pointer support for the living-room client in WebView2.
(() => {
  if (
    location.origin !== "https://www.youtube.com" ||
    !/^\/tv(?:\/|$)/.test(location.pathname)
  )
    return;

  const forcedColors = matchMedia("(forced-colors: active)");
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(`
    @media (forced-colors: none) {
      /* The generic TV profile can omit the backdrop element altogether. Paint
         below the native HUD, so text, badges and thumbnails retain their colors. */
      html:not([data-lounge-split]) ytlr-watch-default [idomkey="controlStateContainer"]::before {
        content: ""; position: absolute; inset: 0; pointer-events: none; opacity: 0;
        background: linear-gradient(to bottom, rgb(0 0 0 / 29%) 0% 40%,
          rgb(20 20 29 / 54%) 56%, rgb(28 28 38 / 77%) 78%, rgb(28 28 38 / 94%) 100%);
      }
      html:not([data-lounge-split]) ytlr-watch-default:is(.dGOiVb,.z6aaBc,.LRnN2e,
        :has(ytlr-player-actions-container[aria-hidden="false"]:not(.zylon-hidden)), :has(ytlr-pivot:focus-within))
        [idomkey="controlStateContainer"]::before {
        opacity: 1;
      }
      html:not([data-lounge-split]) ytlr-watch-default:is(.dGOiVb,.z6aaBc,.LRnN2e) .XT6t8b {
        background: transparent;
      }
      ytlr-player-actions-container [data-lounge-hover] > yt-button-container,
      ytlr-player-actions-container yt-button-container[data-lounge-hover] {
        background-color: #f4f4f4 !important; color: #0f0f0f !important;
        border-radius: 999px; box-shadow: 0 0 1.5rem rgb(255 255 255 / 14%);
      }
      ytlr-player-actions-container [data-lounge-label]:not(:has(.TamOWc))::after {
        content: attr(data-lounge-label); position: absolute; top: 100%; left: 50%;
        translate: -50% 0; padding-top: .5rem; width: max-content; max-width: 9rem;
        color: #f4f4f4; font: 500 1rem/1.375 Roboto, Arial, sans-serif;
        text-align: center; white-space: normal; text-shadow: 0 1px 3px #17171c;
        pointer-events: none;
      }
      ytlr-player-actions-container [data-lounge-hover] yt-icon,
      ytlr-player-actions-container [data-lounge-hover] yt-icon::before {
        color: #0f0f0f !important;
      }
      ytlr-player-actions-container:has([data-lounge-hover]) yt-icon-button:not([data-lounge-hover]) > .lu66D {
        background-color: rgb(255 255 255 / 10%); box-shadow: inset 0 .0625rem 0 rgb(255 255 255 / 12%);
      }
      ytlr-player-actions-container:has([data-lounge-hover]) yt-icon-button:not([data-lounge-hover]) > .gQMnc.lu66D {
        background: transparent; box-shadow: none;
      }
      ytlr-player-actions-container:has([data-lounge-hover]) yt-icon-button:not([data-lounge-hover]) .lu66D yt-icon {
        color: #f1f1f1;
      }
      ytlr-player-actions-container .clJQEe {
        border-radius: 999px; background: rgb(255 255 255 / 10%);
        box-shadow: inset 0 .0625rem 0 rgb(255 255 255 / 12%);
      }
      ytlr-watch-default ytlr-progress-bar [idomkey="slider"] {
        border-radius: 999px; overflow: hidden;
        background-color: rgb(255 255 255 / 34%);
      }
      ytlr-watch-default ytlr-progress-bar .tkZjRe { background-color: rgb(255 255 255 / 18%); }
      body.WEB_PAGE_TYPE_SHORTS:has(> [data-lounge-ambient]) :is(#container,ytlr-player-container,ytlr-player) {
        background-color: transparent !important;
      }
      [data-lounge-ambient] {
        position: fixed; inset: -8%; z-index: -1; pointer-events: none;
        background-size: cover; background-position: center;
        filter: blur(3.5vmax) saturate(1.18) brightness(.45);
      }
      [data-lounge-ambient] canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
    }
    @media (prefers-reduced-motion: no-preference) {
      @keyframes lounge-surface-in {
        from { opacity: .5; translate: 0 .65rem; }
        to { opacity: 1; translate: 0 0; }
      }
      @keyframes lounge-backdrop-in { from { opacity: 0; } to { opacity: 1; } }
      [data-lounge-ambient] { animation: lounge-backdrop-in 220ms ease-out; }
      /* Animate the content once when the TV client presents a surface.
         Virtualized cards and suggestions can then update independently. */
      ytlr-tv-surface-content-renderer,
      ytlr-classic-search-page ytlr-search-keyboard,
      ytlr-classic-search-page ytlr-section-list-renderer {
        animation: lounge-surface-in 260ms cubic-bezier(.18,.72,.2,1);
      }
      :is(ytlr-tile-header-renderer, yt-thumbnail-view-model) {
        transition: scale 210ms cubic-bezier(.18,.72,.2,1);
      }
      :is(ytlr-tile-renderer,yt-lockup-view-model):focus-within :is(ytlr-tile-header-renderer,yt-thumbnail-view-model),
      html:not([data-lounge-keys]) :is(ytlr-tile-renderer,yt-lockup-view-model):hover :is(ytlr-tile-header-renderer,yt-thumbnail-view-model) {
        scale: 1.026;
      }
      :is(yt-keyboard-key,ytlr-search-suggestions-chip) {
        transition: scale 115ms ease-out;
      }
      :is(yt-keyboard-key,ytlr-search-suggestions-chip):is(:hover,:focus-within) { scale: 1.04; }
      :is(yt-keyboard-key,ytlr-search-suggestions-chip):active { scale: .97; }
      ytlr-guide-response .XnIXw {
        transition: width 240ms cubic-bezier(.2,.72,.22,1), transform 240ms cubic-bezier(.2,.72,.22,1), opacity 170ms;
      }
      ytlr-guide-entry-renderer :is(.ToslSc,.efrBFe,.EZJGFd,.HRe9Le) {
        transition: transform 240ms cubic-bezier(.2,.72,.22,1), max-width 240ms cubic-bezier(.2,.72,.22,1), background-color 140ms;
      }
      ytlr-guide-entry-renderer .WFzqkb { transition: opacity 165ms ease-out; }
      ytlr-guide-response yt-virtual-list > div { transition: margin-top 240ms cubic-bezier(.2,.72,.22,1); }
      ytlr-guide-response yt-virtual-list > div > div:has(> ytlr-guide-entry-renderer) {
        transition: height 240ms cubic-bezier(.2,.72,.22,1), margin-bottom 240ms cubic-bezier(.2,.72,.22,1);
      }
      ytlr-watch-default yt-focus-container[idomkey="controls"] {
        transition: transform 280ms cubic-bezier(.2,.72,.22,1), top 280ms cubic-bezier(.2,.72,.22,1), opacity 150ms;
      }
      ytlr-watch-default ytlr-pivot { transition: transform 260ms ease-out, opacity 160ms; }
      ytlr-watch-default :is([idomkey="Metadata-Section"],ytlr-player-actions-container,ytlr-progress-bar),
      ytlr-watch-default [idomkey="controlStateContainer"]::before { transition: opacity 180ms ease-out; }
      ytlr-player-actions-container yt-button-container {
        transition: color 145ms, background-color 145ms, box-shadow 145ms, scale 190ms cubic-bezier(.18,.72,.2,1);
      }
      ytlr-player-actions-container yt-button-container:is(:focus-visible,[data-lounge-hover]) { scale: 1.05; }
      ytlr-player-actions-container yt-button-container:active { scale: .96; }
    }
  `);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];

  // YouTube ships both skins in the same stylesheet. Its low-detail TV class
  // replaces composited layers with opaque rectangles and removes fade states.
  function useDesktopSkin() {
    const body = document.body;
    let restored = false;
    function sync() {
      syncAmbient();
      if (forcedColors.matches) {
        if (restored) body.classList.add("app-quality-root");
        restored = false;
      } else if (body.classList.contains("app-quality-root")) {
        body.classList.remove("app-quality-root");
        restored = true;
      }
    }
    new MutationObserver(sync).observe(body, {
      attributes: true,
      attributeFilter: ["class"],
    });
    forcedColors.addEventListener("change", sync);
    document.addEventListener("visibilitychange", syncAmbient);
    sync();
  }
  // Keep this surface outside YouTube's reconciled player tree. It shares the
  // active decoder and sits beneath both the portrait video and its controls.
  let ambient = null,
    ambientTimer = 0;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  function paintAmbient() {
    const host = document.querySelector("ytlr-player-container ytlr-player");
    if (!host) return;
    if (!ambient) {
      ambient = document.createElement("div");
      ambient.setAttribute("data-lounge-ambient", "");
      ambient.setAttribute("aria-hidden", "true");
      const canvas = document.createElement("canvas");
      canvas.width = 48;
      canvas.height = 27;
      ambient.append(canvas);
      ambient.append(canvas.cloneNode());
    }
    if (!ambient.isConnected) document.body.append(ambient);
    const page = document.querySelector("ytlr-shorts-page");
    const thumbnail = [
      ...(page?.querySelectorAll(
        'ytlr-thumbnail-details[idomkey$="-thumbnail"]',
      ) || []),
    ].find((el) => {
      const rect = el.getBoundingClientRect();
      return rect.top <= innerHeight / 2 && rect.bottom > innerHeight / 2;
    });
    ambient.style.backgroundImage = thumbnail?.style.backgroundImage || "";
    const video = host.querySelector("video");
    const canvas = ambient.lastElementChild, previous = ambient.firstElementChild;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (
      reducedMotion.matches ||
      !video ||
      video.mediaKeys ||
      video.readyState < 2 ||
      !video.videoWidth
    ) {
      previous.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }
    // Sample the middle band so encoded letterboxing doesn't dominate the sides.
    const w = video.videoWidth,
      h = video.videoHeight;
    try {
      ctx.drawImage(
        video,
        0,
        h * 0.32,
        w,
        h * 0.36,
        0,
        0,
        canvas.width,
        canvas.height,
      );
      // Keep the previous sample on top while it fades into the new one.
      canvas.getAnimations().forEach((animation) => animation.cancel());
      ambient.prepend(canvas);
      previous.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 300, fill: "forwards",
      });
    } catch {
      /* The TV-supplied poster stays visible if the frame isn't drawable. */
    }
  }
  function syncAmbient() {
    if (
      !document.hidden &&
      !forcedColors.matches &&
      document.body.classList.contains("WEB_PAGE_TYPE_SHORTS")
    ) {
      if (!ambientTimer) {
        paintAmbient();
        ambientTimer = setInterval(paintAmbient, 300);
      }
    } else {
      clearInterval(ambientTimer);
      ambientTimer = 0;
      ambient?.remove();
      ambient = null;
    }
  }
  if (document.body) useDesktopSkin();
  else
    document.addEventListener("DOMContentLoaded", useDesktopSkin, {
      once: true,
    });

  // Some TV builds reposition the related shelf with an immediate scroll
  // offset. Bridge that jump using a surviving card as the visual anchor.
  const browseCard = "ytlr-tile-renderer,yt-lockup-view-model";
  // Keep separate transforms on the vertical list and its horizontal rows.
  // Reversing or turning a corner should never snap another axis to the end.
  const shifts = new Map();
  function settle(layer, anchor, before, vertical) {
    const axis = vertical ? "top" : "left";
    const prior = shifts.get(layer);
    const jump = before - anchor.getBoundingClientRect()[axis];
    if (Math.abs(jump) < (vertical ? innerHeight * .065 : 1)) return;
    prior?.cancel();
    const delta = before - anchor.getBoundingClientRect()[axis];
    if (Math.abs(delta) < 1 || Math.abs(delta) > (vertical ? innerHeight : innerWidth))
      return;
    const motion = layer.animate(
      [{ translate: vertical ? `0 ${delta}px` : `${delta}px 0` }, { translate: "0 0" }],
      { duration: prior ? 175 : vertical ? 280 : 245,
        easing: "cubic-bezier(.18,.68,.22,1)" },
    );
    shifts.set(layer, motion);
    motion.onfinish = motion.oncancel = () => {
      if (shifts.get(layer) === motion) shifts.delete(layer);
    };
  }
  reducedMotion.addEventListener("change", () => {
    if (reducedMotion.matches) {
      for (const motion of shifts.values()) motion.cancel();
      shifts.clear();
      if (ambient) paintAmbient();
    }
  });
  document.addEventListener("pointermove", (e) => {
    if ((e.movementX || e.movementY) && document.documentElement.hasAttribute("data-lounge-keys"))
      document.documentElement.removeAttribute("data-lounge-keys");
  }, { passive: true });
  let rowRequest = 0;
  function cardKey(card) {
    return (
      card.__instance?.props?.data?.contentId ||
      card.getAttribute("aria-label") ||
      card.textContent
    );
  }
  // The virtual list drops its leftmost card once it scrolls. From then on
  // its margin can be identical on every press even as the content advances.
  window.addEventListener(
    "keydown",
    (event) => {
      if (
        reducedMotion.matches ||
        !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key) ||
        !document.body?.matches(".WEB_PAGE_TYPE_BROWSE,.WEB_PAGE_TYPE_SEARCH")
      )
        return;
      document.documentElement.toggleAttribute("data-lounge-keys", true);
      const from = document.activeElement?.closest(browseCard);
      const shelf = from?.closest("ytlr-horizontal-list-renderer");
      if (!shelf) return;
      if (event.key === "ArrowUp" || event.key === "ArrowDown") {
        const section = shelf.closest("ytlr-section-list-renderer");
        const list = section?.querySelector(":scope > yt-virtual-list")?.firstElementChild
          ?? section?.querySelector(":scope > div:has(> ytlr-shelf-renderer)");
        if (!list?.contains(shelf)) return;
        const top = shelf.getBoundingClientRect().top;
        const request = ++rowRequest;
        requestAnimationFrame(() => {
          if (request !== rowRequest || reducedMotion.matches || !list.isConnected ||
              !list.contains(shelf) || !list.contains(document.activeElement)) return;
          settle(list, shelf, top, true);
        });
        return;
      }
      const source = cardKey(from);
      const positions = new Map(
        [...shelf.querySelectorAll(browseCard)].map((card) => [
          cardKey(card),
          card.getBoundingClientRect().left,
        ]),
      );
      const request = ++rowRequest;
      const deadline = performance.now() + 200;
      function afterSelection() {
        if (request !== rowRequest || reducedMotion.matches) return;
        const to = document.activeElement?.closest(browseCard);
        if (to && !shelf.contains(to)) return;
        const key = to && cardKey(to);
        // The TV client may commit keyboard focus a frame after it handles input.
        if (!key || source === key) {
          if (performance.now() < deadline)
            requestAnimationFrame(afterSelection);
          return;
        }
        const row = to.closest("yt-virtual-list")?.firstElementChild;
        if (!row || !positions.has(key)) return;
        settle(row, to, positions.get(key), false);
      }
      requestAnimationFrame(afterSelection);
    },
    true,
  );
  let shelfFrame = 0;
  function followShelf() {
    if (shelfFrame || reducedMotion.matches) return;
    const shelf = document.querySelector(
      "ytlr-watch-default:not(.zylon-hidden) ytlr-pivot",
    );
    const card = shelf?.querySelector(
      "yt-lockup-view-model,ytlr-tile-renderer",
    );
    if (!card) return;
    const before = card.getBoundingClientRect().top;
    shelfFrame = requestAnimationFrame(() => {
      shelfFrame = 0;
      if (
        !card.isConnected ||
        !shelf.getClientRects().length ||
        reducedMotion.matches
      )
        return;
      settle(shelf, card, before, true);
    });
  }
  document.addEventListener(
    "keydown",
    (event) => {
      if (["ArrowUp", "ArrowDown", "Escape", "Backspace"].includes(event.key))
        followShelf();
    },
    true,
  );
  document.addEventListener("wheel", followShelf, {
    capture: true,
    passive: true,
  });
  let hover = null;
  function clearHover() {
    if (!hover) return;
    hover.removeAttribute("data-lounge-hover");
    hover.removeAttribute("data-lounge-label");
    hover = null;
  }
  function actionLabel(button) {
    const label = button.getAttribute("aria-label") || "";
    if (button.getAttribute("idomkey") !== "like-button") return label;
    // Prefer the TV client's localized tooltip. If it only exposes an English
    // accessibility count, compact that same value for the visual fallback.
    const count = label.match(
      /\b([\d,]+(?:\.\d+)?)\s*(thousand|million|billion)?\s+(?:other )?people\b/i,
    );
    if (!count) return label;
    const unit = { thousand: "K", million: "M", billion: "B" };
    return count[1] + (unit[count[2]?.toLowerCase()] || "");
  }
  function trackPointer(event) {
    if (event.pointerType === "touch") return;
    const button = event.target.closest?.(
      "ytlr-player-actions-container yt-button-container",
    );
    if (!button || button.closest(".zylon-hidden,[inert]")) return clearHover();
    const icon = button.closest("yt-icon-button") || button;
    if (hover !== icon) {
      clearHover();
      // Nested renderers delegate focus to the outer hybrid-nav control. Focus
      // shows YouTube's real tooltip and gives the next D-pad press its origin.
      const delegate = button.closest("[disablehybridnavinsubtree]")
        ? button.closest("ytlr-button-renderer[hybridnavfocusable=true]")
        : null;
      (delegate || button).focus({ preventScroll: true });
      hover = icon;
      icon.setAttribute("data-lounge-hover", "");
    }
    // Transport has no caption in the Xbox HUD. The action cluster uses the
    // native caption when mounted and otherwise the button's accessible name.
    if (
      button.closest("ytlr-like-button-renderer") ||
      button.classList.contains("gQMnc")
    ) {
      const label = actionLabel(button);
      if (label && icon.getAttribute("data-lounge-label") !== label)
        icon.setAttribute("data-lounge-label", label);
    }
  }
  document.addEventListener("pointerover", trackPointer, true);
  document.addEventListener("pointermove", trackPointer, true);
  document.addEventListener(
    "pointerout",
    (event) => {
      if (hover && !hover.contains(event.relatedTarget)) clearHover();
    },
    true,
  );
  document.addEventListener("keydown", clearHover, true);
  window.addEventListener("blur", clearHover);
  window.addEventListener("hashchange", clearHover);
})();
