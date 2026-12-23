// A dwell preview is disposable. Selecting the card always goes through the TV client.
(() => {
  if (
    window !== top ||
    location.origin !== "https://www.youtube.com" ||
    !/^\/tv(?:\/|$)/.test(location.pathname)
  )
    return;
  const cards = "ytlr-tile-renderer,yt-lockup-view-model";
  const origin = "https://lounge-preview.localhost";
  let candidate, videoId, frame, timer, fading;
  const motion = matchMedia("(prefers-reduced-motion: no-preference)");
  function stop(fade = false) {
    clearTimeout(timer);
    if (frame || fade !== true) {
      fading?.remove();
      fading = null;
    }
    const outgoing = frame;
    frame = null;
    if (!outgoing) return;
    if (fade === true && motion.matches && outgoing.dataset.loungePreview === "playing") {
      fading = outgoing;
      outgoing.dataset.loungePreview = "leaving";
      Promise.allSettled(outgoing.getAnimations().map((a) => a.finished)).then(() => {
        outgoing.remove();
        if (fading === outgoing) fading = null;
      });
    } else outgoing.remove();
  }
  function reset(fade = false) {
    stop(fade);
    visibility.disconnect();
    candidate = videoId = null;
  }
  const visibility = new IntersectionObserver(
    (entries) => {
      if (
        entries.some(
          (e) => e.target === candidate && e.intersectionRatio < 0.45,
        )
      )
        reset();
    },
    { threshold: 0.45 },
  );
  function media(card) {
    const data = card.__instance?.props?.data;
    if (data?.contentType && data.contentType !== "TILE_CONTENT_TYPE_VIDEO")
      return null;
    const host = card.querySelector(
      "ytlr-tile-header-renderer,yt-thumbnail-view-model",
    );
    if (!host) return null;
    const thumb = host.querySelector("ytlr-thumbnail-details,img");
    const src =
      thumb?.currentSrc || thumb?.src || thumb?.style.backgroundImage || "";
    const id =
      data?.contentId || src.match(/\/vi(?:_webp)?\/([\w-]{11})\//)?.[1];
    return /^[\w-]{11}$/.test(id || "") ? { host, id } : null;
  }
  function select(target) {
    const card = target?.closest?.(cards);
    if (
      !document.body.classList.contains("WEB_PAGE_TYPE_BROWSE") ||
      document.hidden
    )
      return reset();
    if (!card) return reset(true);
    const item = media(card);
    if (!item) return reset(true);
    if (card === candidate && videoId === item.id) return;
    reset(true);
    candidate = card;
    videoId = item.id;
    visibility.observe(card);
    timer = setTimeout(() => {
      if (
        !card.isConnected ||
        media(card)?.id !== item.id ||
        !document.hasFocus()
      )
        return reset();
      const native = document.querySelector("ytlr-player video");
      if (native && !native.paused && native.readyState >= 2) return;
      frame = document.createElement("iframe");
      frame.title = "Video preview";
      frame.tabIndex = -1;
      frame.setAttribute("aria-hidden", "true");
      frame.allow = "autoplay";
      frame.referrerPolicy = "strict-origin-when-cross-origin";
      frame.dataset.loungePreview = "";
      frame.src = origin + "/card#" + item.id;
      item.host.append(frame);
      timer = setTimeout(stop, 10000);
    }, 1400);
  }
  const style = new CSSStyleSheet();
  style.replaceSync(`
    :is(ytlr-tile-header-renderer,yt-thumbnail-view-model):has(> [data-lounge-preview]) { position: relative; }
    [data-lounge-preview] {
      position: absolute; inset: 0; width: 100%; height: 100%; border: 0; z-index: 1;
      border-radius: .8rem; opacity: 0; pointer-events: none;
    }
    [data-lounge-preview="playing"] { opacity: 1; }
    @media (prefers-reduced-motion: no-preference) { [data-lounge-preview] { transition: opacity 180ms; } }
  `);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, style];
  window.addEventListener("message", (e) => {
    if (!frame || e.source !== frame.contentWindow || e.origin !== origin)
      return;
    if (!candidate.isConnected || media(candidate)?.id !== videoId)
      return reset();
    if (e.data === "lounge-preview-done") stop();
    if (e.data === "lounge-preview-playing") {
      clearTimeout(timer);
      frame.dataset.loungePreview = "playing";
    }
  });
  let pointerSelection = false;
  document.addEventListener(
    "focusin",
    (e) => {
      pointerSelection = false;
      select(e.target);
    },
    true,
  );
  document.addEventListener(
    "pointermove",
    (e) => {
      if (
        e.pointerType !== "touch" &&
        (e.movementX || e.movementY || !candidate)
      ) {
        pointerSelection = true;
        select(e.target);
      }
    },
    true,
  );
  document.addEventListener(
    "pointerout",
    (e) => {
      if (
        pointerSelection &&
        candidate?.contains(e.target) &&
        !candidate.contains(e.relatedTarget)
      )
        reset(true);
    },
    true,
  );
  document.addEventListener("pointerdown", reset, true);
  document.addEventListener(
    "playing",
    (e) => {
      if (e.target.closest?.("ytlr-player")) reset();
    },
    true,
  );
  document.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Enter" || e.key === "Escape") reset();
    },
    true,
  );
  document.addEventListener("visibilitychange", reset);
  window.addEventListener("blur", reset);
  window.addEventListener("hashchange", reset);
})();
