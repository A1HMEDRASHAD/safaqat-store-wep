/* تجربة فيزياء صفحة تطبيق SAAD منقولة للموقع:
 * انعدام جاذبية بقصور ذاتي (نابض مخمّد) + بارالاكس فأرة/لمس + إمالة جهاز،
 * وسحب أفقي بالماوس للقوائم الأفقية (اللمس يبقى تمريراً أصلياً).
 * لا اهتزاز: تحويلات transform فقط، أبعاد ثابتة، توقف عند الإخفاء/تقليل الحركة. */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function initPhysics() {
  if (window.__safaqatPhysics) return;
  window.__safaqatPhysics = true;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  let bodies = [];
  let tx = 0, ty = 0, cx = 0, cy = 0, vx = 0, vy = 0, raf = null, gyro = false;
  const t0 = performance.now();

  function scan() {
    const seen = new Map(bodies.map((b) => [b.el, b]));
    bodies = [...document.querySelectorAll("[data-physics]")].map((el, i) => {
      if (seen.has(el)) return seen.get(el);
      const b = { el, depth: Number(el.dataset.physicsDepth || 12), drift: Number(el.dataset.physicsDrift || 6),
        tilt: Number(el.dataset.physicsTilt || 5), px: i * 1.17 + .4, py: i * .89 + 1.2,
        sx: .00055 + (i % 4) * .00012, sy: .00048 + (i % 3) * .00014, rx: 0, ry: 0, trx: 0, try_: 0, vis: true };
      el.addEventListener("pointermove", (e) => {
        if (reduced.matches || e.pointerType === "touch") return;
        const r = el.getBoundingClientRect(); if (!r.width) return;
        b.try_ = ((e.clientX - r.left) / r.width - .5) * b.tilt * 2;
        b.trx = (.5 - (e.clientY - r.top) / r.height) * b.tilt * 2;
      }, { passive: true });
      el.addEventListener("pointerleave", () => { b.trx = 0; b.try_ = 0; });
      return b;
    });
    bindDragScroll();
  }

  function step(now) {
    raf = null;
    if (reduced.matches || document.hidden) return;
    bodies = bodies.filter((b) => b.el.isConnected);
    if (bodies.length === 0) return; // صفر حلقات rAF خاملة عند غياب عناصر الفيزياء
    vx = (vx + (tx - cx) * .055) * .80; vy = (vy + (ty - cy) * .055) * .80;
    cx += vx; cy += vy;
    const t = now - t0, scale = (innerWidth < 1024 ? .55 : 1) * (navigator.connection?.saveData ? .35 : 1) * ((navigator.hardwareConcurrency||8) <= 4 ? .6 : 1);
    let anyVisible = false;
    for (const b of bodies) {
      const r = b.el.getBoundingClientRect();
      if (r.bottom < -80 || r.top > innerHeight + 80) continue;
      anyVisible = true;
      const dx = Math.sin(t * b.sx + b.px) * b.drift * scale - cx * b.depth * scale;
      const dy = Math.cos(t * b.sy + b.py) * b.drift * scale - cy * b.depth * scale;
      b.rx += (b.trx - b.rx) * .12; b.ry += (b.try_ - b.ry) * .12;
      b.el.style.transform = `translate3d(${dx.toFixed(2)}px,${dy.toFixed(2)}px,0) perspective(900px) rotateX(${b.rx.toFixed(2)}deg) rotateY(${b.ry.toFixed(2)}deg)`;
    }
    if (anyVisible) raf = requestAnimationFrame(step);
  }
  const start = () => { if (!raf && !reduced.matches && !document.hidden && bodies.length > 0) raf = requestAnimationFrame(step); };
  const stop = () => { if (raf) cancelAnimationFrame(raf); raf = null; bodies.forEach((b) => { b.el.style.transform = ""; }); };
  addEventListener("scroll", () => { if (bodies.length > 0) start(); }, { passive: true });

  addEventListener("pointermove", (e) => {
    if (reduced.matches || gyro || e.pointerType === "touch") return;
    tx = clamp(e.clientX / Math.max(innerWidth, 1) * 2 - 1, -1, 1);
    ty = clamp(e.clientY / Math.max(innerHeight, 1) * 2 - 1, -1, 1);
  }, { passive: true });

  const onOrient = (e) => {
    if (reduced.matches || e.gamma == null || e.beta == null) return;
    gyro = true;
    tx = clamp(e.gamma / 32, -1, 1);
    ty = clamp((e.beta - 42) / 36, -1, 1);
  };
  /* إمالة تلقائية ذكية بلا زر: مباشرة حيث لا إذن، وأول لمسة/نقرة حيث يشترط النظام إذناً */
  if ("DeviceOrientationEvent" in window && !reduced.matches) {
    if (typeof DeviceOrientationEvent.requestPermission === "function") {
      const ask = async () => {
        removeEventListener("pointerdown", ask, true);
        try { if (await DeviceOrientationEvent.requestPermission() === "granted") addEventListener("deviceorientation", onOrient, { passive: true }); } catch (_) {}
      };
      addEventListener("pointerdown", ask, { capture: true, once: true, passive: true });
    } else {
      addEventListener("deviceorientation", onOrient, { passive: true });
    }
  }

  /* سحب أفقي بالماوس/القلم للقوائم الأفقية، مع كبح النقر بعد سحب فعلي */
  function bindDragScroll() {
    document.querySelectorAll(".pills-strip,.store-dock,.sa-quick-chips,[data-drag-scroll]").forEach((el) => {
      if (el.dataset.dragScroll === "1") return;
      el.dataset.dragScroll = "1";
      el.classList.add("drag-scroll");
      let down = false, sx = 0, sl = 0, moved = false;
      el.addEventListener("pointerdown", (e) => {
        if (e.pointerType === "touch" || e.button !== 0) return;
        down = true; moved = false; sx = e.clientX; sl = el.scrollLeft;
      });
      el.addEventListener("pointermove", (e) => {
        if (!down) return;
        const dx = e.clientX - sx;
        if (Math.abs(dx) > 6) { moved = true; el.classList.add("dragging-scroll"); }
        if (moved) el.scrollLeft = sl - dx;
      }, { passive: true });
      const end = () => { down = false; el.classList.remove("dragging-scroll"); };
      el.addEventListener("pointerup", end); el.addEventListener("pointercancel", end); el.addEventListener("pointerleave", end);
      el.addEventListener("click", (e) => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
      el.addEventListener("wheel", (e) => {
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && el.scrollWidth > el.clientWidth) {
          const before = el.scrollLeft; el.scrollLeft += e.deltaY;
          if (el.scrollLeft !== before) e.preventDefault();
        }
      }, { passive: false });
    });
  }

  let scanTimer = null;
  const obsTarget = document.getElementById("store-view") || document.body;
  new MutationObserver(() => { clearTimeout(scanTimer); scanTimer = setTimeout(() => { scan(); start(); }, 180); })
    .observe(obsTarget, { childList: true, subtree: true });
  document.addEventListener("visibilitychange", () => document.hidden ? stop() : start());
  reduced.addEventListener?.("change", () => reduced.matches ? stop() : start());
  scan(); start();
}
