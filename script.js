(() => {
  "use strict";

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reducedMotion) return;

  const SELECTOR = [
    ".logo", ".tag", "main h1", "main > p", ".feature-btn",
    "#about h2", ".about-card", ".founder", ".about-ending"
  ].join(",");

  const HOLD_MS = 480;
  const DRAG_THRESHOLD = 7;
  const FRICTION = 0.92;
  const BOUNCE = 0.48;

  const canvas = document.createElement("canvas");
  canvas.className = "moonside-particle-layer";
  Object.assign(canvas.style, {
    position: "fixed", inset: "0", width: "100%", height: "100%",
    pointerEvents: "none", zIndex: "9999"
  });
  document.body.appendChild(canvas);

  const ctx = canvas.getContext("2d", { alpha: true });
  let width = 0, height = 0, dpr = 1;
  const particles = [];
  const bodies = new Map();
  let activePointer = null;
  let raf = 0;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener("resize", resize, { passive: true });
  resize();

  function getBody(el) {
    let body = bodies.get(el);
    if (!body) {
      body = {
        el, x: 0, y: 0, vx: 0, vy: 0, dragging: false,
        lastX: 0, lastY: 0, lastT: 0, samples: [],
        originalOpacity: el.style.opacity
      };
      bodies.set(el, body);
      el.classList.add("moonside-physics-object");
      el.style.setProperty("--moonside-x", "0px");
      el.style.setProperty("--moonside-y", "0px");
    }
    return body;
  }

  function applyPosition(body) {
    body.el.style.setProperty("--moonside-x", `${body.x}px`);
    body.el.style.setProperty("--moonside-y", `${body.y}px`);
  }

  function bounds(body) {
    const rect = body.el.getBoundingClientRect();
    return {
      minX: body.x - Math.max(0, rect.left),
      maxX: body.x + Math.min(0, width - rect.right),
      minY: body.y - Math.max(0, rect.top),
      maxY: body.y + Math.min(0, height - rect.bottom)
    };
  }

  function addParticles(rect) {
    const area = Math.max(1, rect.width * rect.height);
    const count = Math.min(420, Math.max(65, Math.round(area / 95)));
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    for (let i = 0; i < count; i++) {
      const x = rect.left + Math.random() * rect.width;
      const y = rect.top + Math.random() * rect.height;
      const angle = Math.atan2(y - cy, x - cx) + (Math.random() - 0.5) * 0.8;
      const speed = 1.2 + Math.random() * 4.2;
      particles.push({
        x, y,
        vx: Math.cos(angle) * speed + (Math.random() - 0.5) * 1.2,
        vy: Math.sin(angle) * speed + (Math.random() - 0.5) * 1.2,
        size: 0.7 + Math.random() * 1.8,
        life: 1,
        decay: 0.012 + Math.random() * 0.014,
        alpha: 0.45 + Math.random() * 0.55
      });
    }
    startLoop();
  }

  function disintegrate(body) {
    const el = body.el;
    if (el.dataset.disintegrating === "true") return;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    el.dataset.disintegrating = "true";
    addParticles(rect);
    el.classList.add("moonside-disintegrating");
    body.vx = body.vy = 0;

    window.setTimeout(() => {
      el.classList.remove("moonside-disintegrating");
      delete el.dataset.disintegrating;
      body.x = body.y = 0;
      applyPosition(body);
    }, 1350);
  }

  function startLoop() {
    if (!raf) raf = requestAnimationFrame(tick);
  }

  function tick() {
    raf = 0;
    ctx.clearRect(0, 0, width, height);

    for (const body of bodies.values()) {
      if (body.dragging || body.el.dataset.disintegrating === "true") continue;
      if (Math.abs(body.vx) < 0.025 && Math.abs(body.vy) < 0.025) {
        body.vx = body.vy = 0;
        continue;
      }

      body.x += body.vx;
      body.y += body.vy;
      body.vx *= FRICTION;
      body.vy *= FRICTION;

      const b = bounds(body);
      if (body.x < b.minX || body.x > b.maxX) {
        body.x = Math.max(b.minX, Math.min(b.maxX, body.x));
        body.vx *= -BOUNCE;
      }
      if (body.y < b.minY || body.y > b.maxY) {
        body.y = Math.max(b.minY, Math.min(b.maxY, body.y));
        body.vy *= -BOUNCE;
      }
      applyPosition(body);
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vx *= 0.985;
      p.vy = p.vy * 0.985 + 0.018;
      p.life -= p.decay;

      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = p.life * p.alpha;
      ctx.fillStyle = "#fff";
      ctx.fillRect(p.x, p.y, p.size, p.size);
    }
    ctx.globalAlpha = 1;

    if (particles.length || [...bodies.values()].some(b =>
      !b.dragging && (Math.abs(b.vx) >= 0.025 || Math.abs(b.vy) >= 0.025)
    )) {
      raf = requestAnimationFrame(tick);
    }
  }

  document.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || activePointer) return;
    const el = event.target.closest(SELECTOR);
    if (!el || el.dataset.disintegrating === "true") return;

    const body = getBody(el);
    activePointer = {
      body, id: event.pointerId, startX: event.clientX, startY: event.clientY,
      lastX: event.clientX, lastY: event.clientY, moved: false,
      holdFired: false, timer: null
    };
    body.vx = body.vy = 0;

    activePointer.timer = window.setTimeout(() => {
      if (!activePointer || activePointer.moved) return;
      activePointer.holdFired = true;
      disintegrate(body);
    }, HOLD_MS);
  }, true);

  document.addEventListener("pointermove", (event) => {
    const state = activePointer;
    if (!state || event.pointerId !== state.id || state.holdFired) return;

    const dx = event.clientX - state.startX;
    const dy = event.clientY - state.startY;
    if (!state.moved && Math.hypot(dx, dy) > DRAG_THRESHOLD) {
      state.moved = true;
      clearTimeout(state.timer);
      state.body.dragging = true;
      state.body.el.classList.add("moonside-dragging");
      state.body.samples = [];
    }
    if (!state.moved) return;

    const now = performance.now();
    const body = state.body;
    body.x += event.clientX - state.lastX;
    body.y += event.clientY - state.lastY;
    body.samples.push({ x: event.clientX, y: event.clientY, t: now });
    if (body.samples.length > 5) body.samples.shift();
    state.lastX = event.clientX;
    state.lastY = event.clientY;
    applyPosition(body);
  }, { passive: true });

  function finishPointer(event) {
    const state = activePointer;
    if (!state || (event && event.pointerId !== state.id)) return;
    clearTimeout(state.timer);

    const body = state.body;
    if (state.moved) {
      const samples = body.samples;
      if (samples.length >= 2) {
        const first = samples[0];
        const last = samples[samples.length - 1];
        const dt = Math.max(12, last.t - first.t);
        body.vx = Math.max(-22, Math.min(22, (last.x - first.x) / dt * 16));
        body.vy = Math.max(-22, Math.min(22, (last.y - first.y) / dt * 16));
      }
      body.dragging = false;
      body.el.classList.remove("moonside-dragging");
      startLoop();
    } else if (state.holdFired && event) {
      // Prevent a long-press on a link from also navigating.
      body.el.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopImmediatePropagation();
      }, { capture: true, once: true });
    }
    activePointer = null;
  }

  document.addEventListener("pointerup", finishPointer, { passive: true });
  document.addEventListener("pointercancel", finishPointer, { passive: true });
  window.addEventListener("blur", () => finishPointer(null));

  // Avoid native image dragging and text selection while moving an object.
  document.addEventListener("dragstart", (event) => {
    if (event.target.closest(SELECTOR)) event.preventDefault();
  });
})();
