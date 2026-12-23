const directions = ["left", "right", "up", "down"];
export const defaults = {
  search: "/",
  voice: "F2",
  fullscreen: "F11",
  home: "Home",
};
export const keys = {
  ...defaults,
  ...JSON.parse(localStorage.getItem("lounge.keys") || "{}"),
};

function move(direction) {
  const root = document.querySelector("dialog[open]") || document;
  const active = document.activeElement;
  const items = [
    ...root.querySelectorAll("button:not(:disabled),input:not([hidden])"),
  ].filter((el) => el.getClientRects().length && el.type !== "file");
  if (!items.includes(active)) return items[0]?.focus();
  const rect = active.getBoundingClientRect();
  const horizontal = direction === "left" || direction === "right";
  const sign = ["left", "up"].includes(direction) ? -1 : 1;
  if (horizontal && active.closest(".track")) {
    const next =
      sign > 0 ? active.nextElementSibling : active.previousElementSibling;
    if (next?.matches("button")) return next.focus();
    if (sign > 0) return;
    return document.querySelector(".rail-btn.active")?.focus();
  }
  if (active.closest("#rail") && direction === "right") {
    return (
      document.querySelector("main .on,main .video,main button,main input") ||
      document.querySelector("#search")
    ).focus();
  }
  const score = (el) => {
    const r = el.getBoundingClientRect();
    // Exclude cards hidden at the far ends of another shelf.
    if (
      el.closest(".track") &&
      (r.right < active.closest("#shell")?.getBoundingClientRect().left ||
        r.left > innerWidth - 24)
    )
      return Infinity;
    const dx = (r.left + r.right - rect.left - rect.right) / 2,
      dy = (r.top + r.bottom - rect.top - rect.bottom) / 2;
    const forward = sign * (horizontal ? dx : dy),
      cross = Math.abs(horizontal ? dy : dx);
    const overlap = horizontal
      ? Math.min(rect.bottom, r.bottom) - Math.max(rect.top, r.top)
      : Math.min(rect.right, r.right) - Math.max(rect.left, r.left);
    if (forward <= 2 || (horizontal && overlap < 0)) return Infinity;
    if (active.closest("#rail") && !horizontal && !el.closest("#rail"))
      return Infinity;
    if (!active.closest("#rail") && !horizontal && el.closest("#rail"))
      return Infinity;
    return forward + cross * (overlap > 0 ? 0.9 : 4);
  };
  const best = items
    .map((el) => [el, score(el)])
    .filter(([, s]) => Number.isFinite(s))
    .sort((a, b) => a[1] - b[1])[0];
  best?.[0].focus();
}

export function installControls(actions) {
  let binding = null;
  function action(name) {
    if (directions.includes(name)) return move(name);
    if (name === "select") return document.activeElement?.click();
    actions[name]?.();
  }
  document.addEventListener("keydown", (e) => {
    if (binding) {
      e.preventDefault();
      if (e.key === "Escape") {
        binding = null;
        return actions.back();
      }
      if (
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        e.key.length === 0 ||
        [
          "Tab",
          "Enter",
          "Backspace",
          " ",
          "Shift",
          "Control",
          "Alt",
          "Meta",
          "F10",
          ...directions.map((d) => "Arrow" + d[0].toUpperCase() + d.slice(1)),
        ].includes(e.key)
      )
        return;
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (Object.entries(keys).some(([k, v]) => k !== binding && v === key))
        return actions.notice("That key is already assigned.");
      keys[binding] = key;
      localStorage.setItem("lounge.keys", JSON.stringify(keys));
      binding = null;
      actions.bound();
      return;
    }
    if (e.altKey || e.metaKey || e.ctrlKey) return;
    const typing = e.target.matches("input:not([type=file])");
    if (e.key === "Escape") {
      e.preventDefault();
      return action("back");
    }
    if (typing && !["ArrowDown", "ArrowUp", "Enter"].includes(e.key)) return;
    if (e.key.startsWith("Arrow")) {
      e.preventDefault();
      return move(e.key.slice(5).toLowerCase());
    }
    if (e.key === "Enter" && typing) {
      e.preventDefault();
      return actions.submit();
    }
    if (!typing) {
      const name = Object.keys(keys).find(
        (n) => keys[n] === (e.key.length === 1 ? e.key.toLowerCase() : e.key),
      );
      if (name) {
        e.preventDefault();
        if (!e.repeat) action(name);
      }
    }
  });
  const last = new Map();
  function ignoreHeldButtons() {
    for (const pad of navigator.getGamepads?.() || []) {
      if (!pad) continue;
      for (const [name, index] of Object.entries({
        select: 0,
        back: 1,
        voice: 2,
        search: 3,
        tv: 8,
        fullscreen: 9,
      })) {
        if (pad.buttons[index]?.pressed) last.set(pad.index + name, Infinity);
      }
    }
  }
  function tick() {
    const pads = navigator.getGamepads?.() || [];
    if (document.hasFocus())
      for (const pad of pads) {
        if (!pad || pad.mapping !== "standard") continue;
        const held = Object.fromEntries(
          Object.entries({
            select: 0,
            back: 1,
            voice: 2,
            search: 3,
            prev: 4,
            next: 5,
            tv: 8,
            fullscreen: 9,
            up: 12,
            down: 13,
            left: 14,
            right: 15,
          }).map(([k, i]) => [k, !!pad.buttons[i]?.pressed]),
        );
        held.left ||= pad.axes[0] < -0.55;
        held.right ||= pad.axes[0] > 0.55;
        held.up ||= pad.axes[1] < -0.55;
        held.down ||= pad.axes[1] > 0.55;
        const now = performance.now();
        for (const [name, pressed] of Object.entries(held)) {
          const id = pad.index + name,
            until = last.get(id);
          if (!pressed) {
            last.delete(id);
            continue;
          }
          if (
            until === undefined ||
            (directions.includes(name) && now >= until)
          ) {
            last.set(id, now + (until === undefined ? 370 : 125));
            actions.controller();
            if (!binding || name === "back") action(name);
          }
        }
      }
    requestAnimationFrame(tick);
  }
  window.addEventListener("gamepaddisconnected", () => last.clear());
  requestAnimationFrame(tick);
  return {
    ignoreHeldButtons,
    bind: (name) => {
      binding = name;
    },
    cancel: () => {
      binding = null;
    },
  };
}
