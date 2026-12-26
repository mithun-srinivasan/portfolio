/* ==========================================================================
   mithun — shared behaviour
   theme · scroll · copy · clock · hero typewriter · comet card · footer terminal

   One IIFE, no globals, no dependencies. Every feature is a block marked
   "---------- name ----------" and bails out early when its element is
   missing, so the same file runs on index, cv, talks and 404. Blocks:
     theme toggle ........ dark/light, saved to localStorage["theme"]
     dotted glow ......... hero canvas; static under reduced motion
     scroll progress ..... red bar under the header (--scroll)
     header height ....... keeps --header-h in sync for anchor jumps
     mobile nav .......... adds .nav-more when links overflow
     active section nav .. sets aria-current while scrolling
     clipboard ........... contact "Copy" button + toast
     clock ............... IST time in the footer
     hero typewriter ..... cycles the [data-typed] phrases
     comet card .......... portrait tilt + glare on fine pointers
     toast / back to top / project filter / spotlight / text scramble
     command palette ..... Ctrl/Cmd+K or "/", native <dialog>
     footer terminal ..... CMD_TABLE drives commands, help and Tab completion
   Safety: terminal output is escaped with esc() before linkify().
   ========================================================================== */
(() => {
  "use strict";

  const root = document.documentElement;
  /* Every page is served from the site root (including /404.html on deep URLs),
     so absolute paths are the only ones that resolve from every location. */
  const siteRoot = "/";
  const CAL_URL = "https://cal.com/mithun-srinivasan/30min";
  const themeToggle = document.getElementById("theme-toggle");
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const THEME_KEY = "theme";
  const EMAIL = "omsaimithun@gmail.com";

  const isTheme = (value) => value === "light" || value === "dark";
  const currentTheme = () => (root.dataset.theme === "light" ? "light" : "dark");

  function readSavedTheme() {
    try { return localStorage.getItem(THEME_KEY); } catch { return null; }
  }

  function syncThemeUI() {
    const dark = currentTheme() === "dark";
    if (themeMeta) themeMeta.content = dark ? "#050505" : "#f1efe9";
    if (themeToggle) {
      themeToggle.setAttribute("aria-label", dark ? "Switch to light theme" : "Switch to dark theme");
    }
  }

  /* Instant swap: pause CSS transitions for two frames so the whole page
     flips at once instead of fading colours element by element. */
  let themeSwapFrame = 0;
  function applyTheme(next, persist = true) {
    root.classList.add("theme-swap");
    root.dataset.theme = next;
    cancelAnimationFrame(themeSwapFrame);
    themeSwapFrame = requestAnimationFrame(() => {
      themeSwapFrame = requestAnimationFrame(() => root.classList.remove("theme-swap"));
    });
    if (persist) {
      try { localStorage.setItem(THEME_KEY, next); } catch { /* storage blocked */ }
    }
    syncThemeUI();
    if (persist) toast(`theme → ${next}`);
    document.dispatchEvent(new CustomEvent("themechange", { detail: { theme: next } }));
  }

  /* Dark-first. The tiny head script has already set data-theme to avoid a flash. */
  applyTheme(isTheme(root.dataset.theme) ? root.dataset.theme : "dark", false);

  /* ---------- hero-only dotted glow (inspired by Aceternity Dotted Glow Background) ---------- */
  const heroSection = document.querySelector(".hero");
  if (heroSection) {
    const glowCanvas = document.createElement("canvas");
    glowCanvas.className = "hero-dotted-glow";
    glowCanvas.setAttribute("aria-hidden", "true");
    heroSection.prepend(glowCanvas);
    const glowContext = glowCanvas.getContext("2d");
    if (glowContext) {
      const gap = 12;
      const radius = 1.6;
      const speedMin = 0.45;
      const speedMax = 1.6;
      const speedScale = 1.15;
      const opacity = 0.88;

      let width = 0;
      let height = 0;
      let ratio = 0;
      /* Drawing thousands of circles per frame halved the page's frame rate. Instead every dot
         belongs to one of a few groups, each group is drawn once into small repeating tiles,
         and a frame only fades those tiles. */
      const tileCells = 24; /* even, so the staggered rows line up where tiles meet */
      const groups = Array.from({ length: 12 }, () => ({
        phase: Math.random() * 2,
        speed: speedMin + Math.random() * (speedMax - speedMin),
        cells: [],
      }));
      for (let cell = 0; cell < tileCells * tileCells; cell++) groups[Math.floor(Math.random() * groups.length)].cells.push(cell);
      let frame = 0;
      let lastPaint = 0;
      let isVisible = true;
      let baseColor = "rgba(255, 255, 255, 0.2)";
      let glowColor = "#e23b49";

      const readColors = () => {
        const dark = currentTheme() === "dark";
        const style = getComputedStyle(root);
        const redText = style.getPropertyValue("--red-text").trim() || "#e23b49";
        baseColor = dark ? "rgba(255, 255, 255, 0.22)" : "rgba(0, 0, 0, 0.25)";
        glowColor = redText;
      };

      const makeTile = (cells, color, size) => {
        const cell = Math.round(gap * ratio);
        const side = cell * tileCells;
        const tile = document.createElement("canvas");
        tile.width = tile.height = side;
        const context = tile.getContext("2d");
        context.fillStyle = color;
        for (const index of cells) {
          const row = Math.floor(index / tileCells);
          const x = ((index % tileCells) + (row % 2 ? 0.75 : 0.25)) * cell;
          /* repeat across the side edges so a halo is not cut where tiles meet */
          for (const wrap of [-side, 0, side]) {
            context.beginPath();
            context.arc(x + wrap, (row + 0.5) * cell, size * ratio, 0, Math.PI * 2);
            context.fill();
          }
        }
        return glowContext.createPattern(tile, "repeat");
      };

      const buildTiles = () => {
        for (const group of groups) {
          group.base = makeTile(group.cells, baseColor, radius);
          group.lit = makeTile(group.cells, glowColor, radius);
          group.halo = makeTile(group.cells, glowColor, radius * 3);
        }
      };

      const paint = (now, animate) => {
        const time = (now / 1000) * speedScale;
        glowContext.clearRect(0, 0, width, height);
        const fill = (pattern, alpha) => {
          glowContext.globalAlpha = alpha * opacity;
          glowContext.fillStyle = pattern;
          glowContext.fillRect(0, 0, width, height);
        };
        for (const group of groups) {
          const mod = (time * group.speed + group.phase) % 2;
          const lin = mod < 1 ? mod : 2 - mod;
          const alpha = animate ? 0.22 + 0.58 * (0.5 - 0.5 * Math.cos(lin * Math.PI)) : 0.22;
          fill(alpha > 0.58 ? group.lit : group.base, alpha);
          if (alpha > 0.58) fill(group.halo, 0.18 * ((alpha - 0.58) / 0.22));
        }
      };

      const draw = (now) => {
        frame = 0;
        if (document.hidden || !isVisible) return;
        /* about 15 repaints a second is plenty for a slow pulse */
        if (now - lastPaint >= 64 || reduceMotion.matches) { lastPaint = now; paint(now, !reduceMotion.matches); }
        if (!reduceMotion.matches) frame = requestAnimationFrame(draw);
      };

      const start = () => {
        if (reduceMotion.matches) paint(0, false);
        else if (!document.hidden && isVisible && !frame) frame = requestAnimationFrame(draw);
      };

      let resizeFrame = 0;

      const resize = () => {
        const rect = heroSection.getBoundingClientRect();
        const nextRatio = Math.min(window.devicePixelRatio || 1, 1.5);
        /* width and height are in canvas pixels; tiles only depend on the pixel ratio and the theme */
        width = glowCanvas.width = Math.ceil(rect.width * nextRatio);
        height = glowCanvas.height = Math.ceil(rect.height * nextRatio);
        if (nextRatio !== ratio) { ratio = nextRatio; buildTiles(); }
        lastPaint = 0; /* resizing cleared the canvas, so repaint on the next frame */
        start();
      };

      const scheduleResize = () => {
        if (resizeFrame) return;
        resizeFrame = requestAnimationFrame(() => {
          resizeFrame = 0;
          resize();
        });
      };

      readColors();
      resize();

      const heroObserver = new IntersectionObserver((entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
        if (isVisible) start();
      }, { threshold: 0.05 });
      heroObserver.observe(heroSection);

      window.addEventListener("resize", scheduleResize, { passive: true });
      document.addEventListener("visibilitychange", start);
      document.addEventListener("themechange", () => { readColors(); buildTiles(); lastPaint = 0; start(); });
      reduceMotion.addEventListener?.("change", start);
    }
  }
  /* circle reveal from the toggle, kept short (220ms) so switching still feels instant */
  themeToggle?.addEventListener("click", (event) => {
    const apply = () => applyTheme(currentTheme() === "dark" ? "light" : "dark");
    if (!document.startViewTransition || reduceMotion.matches) { apply(); return; }
    const x = event.clientX || window.innerWidth - 48;
    const y = event.clientY || 48;
    const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    document.startViewTransition(apply).ready.then(() => {
      root.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
        { duration: 220, easing: "cubic-bezier(.3,0,.2,1)", pseudoElement: "::view-transition-new(root)" }
      );
    }).catch(() => {});
  });

  /* ---------- scroll progress ---------- */
  const header = document.querySelector(".site-header");
  let ticking = false;
  function updateProgress() {
    const scrollable = document.documentElement.scrollHeight - window.innerHeight;
    const progress = scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 0;
    header?.style.setProperty("--scroll", progress.toFixed(4));
    header?.classList.toggle("is-scrolled", window.scrollY > 8);
    ticking = false;
  }
  window.addEventListener("scroll", () => {
    if (!ticking) { ticking = true; requestAnimationFrame(updateProgress); }
  }, { passive: true });
  window.addEventListener("resize", updateProgress);
  updateProgress();

  /* ---------- keep anchor offsets in sync with the sticky header ---------- */
  function syncHeaderHeight() {
    if (!header) return;
    const h = header.offsetHeight;
    if (h > 0) document.documentElement.style.setProperty("--header-h", h + "px");
  }
  syncHeaderHeight();
  if (header) new ResizeObserver(syncHeaderHeight).observe(header);

  /* ---------- mobile nav: flag when more links sit off-screen ---------- */
  const nav = document.querySelector(".nav");
  if (nav) {
    const syncNavEdge = () => {
      const more = nav.scrollWidth - nav.clientWidth - nav.scrollLeft > 4;
      nav.classList.toggle("nav-more", more);
    };
    nav.addEventListener("scroll", syncNavEdge, { passive: true });
    window.addEventListener("resize", syncNavEdge);
    window.addEventListener("load", syncNavEdge);
    syncNavEdge();
  }

  /* ---------- active section nav ---------- */
  /* nav hrefs are "/#work", so match on the hash and skip links whose section is on another page */
  const navLinks = Array.from(document.querySelectorAll(".nav a[href*='#']"))
    .filter((link) => link.pathname === location.pathname.replace(/index\.html$/, "") && document.getElementById(link.hash.slice(1)));
  const navSections = navLinks.map((link) => document.getElementById(link.hash.slice(1)));

  /* on phones the nav scrolls sideways: bring the current link into view */
  const revealCurrent = () => {
    const current = nav?.querySelector("[aria-current]");
    if (!current || nav.scrollWidth <= nav.clientWidth) return;
    const box = nav.getBoundingClientRect(), item = current.getBoundingClientRect();
    nav.scrollTo({ left: nav.scrollLeft + item.left - box.left - (box.width - item.width) / 2, behavior: reduceMotion.matches ? "auto" : "smooth" });
  };
  window.addEventListener("load", revealCurrent);

  if (navSections.length) {
    const visible = new Set();
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) visible.add(entry.target.id);
        else visible.delete(entry.target.id);
      });
      const active = navSections.find((section) => visible.has(section.id));
      navLinks.forEach((link) => {
        if (active && link.hash === `#${active.id}`) link.setAttribute("aria-current", "location");
        else link.removeAttribute("aria-current");
      });
      revealCurrent();
    }, { rootMargin: "-40% 0px -55% 0px", threshold: 0 });
    navSections.forEach((section) => observer.observe(section));
  }

  /* ---------- clipboard ---------- */
  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch { /* fall through */ }

    try {
      const area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand("copy");
      area.remove();
      return ok;
    } catch {
      return false;
    }
  }

  const copyBtn = document.getElementById("copy-email");
  const copyStatus = document.getElementById("copy-status");
  let copyTimer;
  copyBtn?.addEventListener("click", async () => {
    const email = copyBtn.dataset.email || EMAIL;
    const ok = await copyText(email);
    if (copyStatus) copyStatus.textContent = ok ? `copied: ${email}` : `copy failed — select ${email}`;
    toast(ok ? `copied: ${email}` : `copy failed — select ${email}`);
    copyBtn.textContent = ok ? "Copied" : "Try again";
    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => {
      copyBtn.textContent = "Copy";
      if (copyStatus) copyStatus.textContent = "";
    }, 2600);
  });

  /* ---------- clock (IST) ---------- */
  const localTime = document.getElementById("local-time");
  function updateClock() {
    if (!localTime) return;
    const now = new Date();
    localTime.textContent = new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true
    }).format(now);
    localTime.dateTime = now.toISOString();
  }
  updateClock();
  setInterval(updateClock, 30000);

  /* ---------- hero typewriter ---------- */
  const typedEl = document.querySelector("[data-typed]");
  if (typedEl) {
    const phrases = [
      typedEl.textContent.trim(),
      "learning Linux, SQL and DevOps",
      "practising DSA in C++ and Java",
      "self-studying for JLPT N5"
    ];
    if (reduceMotion.matches) {
      typedEl.textContent = phrases[0];
    } else {
      let phrase = 0;
      let char = phrases[0].length;
      let deleting = false;
      let timer;
      const schedule = (delay) => {
        clearTimeout(timer);
        if (!document.hidden) timer = setTimeout(tick, delay);
      };
      const tick = () => {
        if (document.hidden) return;
        const text = phrases[phrase];
        typedEl.textContent = text.slice(0, char);
        if (!deleting && char < text.length) {
          char += 1;
          schedule(28);
        } else if (!deleting) {
          deleting = true;
          schedule(2600);
        } else if (char > 0) {
          char -= 1;
          schedule(14);
        } else {
          deleting = false;
          phrase = (phrase + 1) % phrases.length;
          schedule(180);
        }
      };
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) clearTimeout(timer);
        else tick();
      });
      tick();
    }
  }

  /* ---------- hero comet card (silky smooth, responsive 3D tilt & glare) ---------- */
  const comet = document.querySelector("[data-comet]");
  if (comet) {
    const tilt = comet.querySelector("[data-comet-tilt]");
    const glare = comet.querySelector("[data-comet-glare]");
    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
    const canTilt = () => finePointer.matches && !reduceMotion.matches;

    if (tilt && glare && canTilt()) {
      const ROTATE = 14;
      const TRANSLATE = 12;
      let targetX = 0;
      let targetY = 0;
      let currentX = 0;
      let currentY = 0;
      let targetScale = 1;
      let currentScale = 1;
      let active = false;
      let frame = 0;

      const clamp = (value) => Math.max(-0.5, Math.min(0.5, value));
      const paint = () => {
        frame = 0;
        // Smooth dampening factor (0.1) for high-fidelity fluid motion
        const dx = targetX - currentX;
        const dy = targetY - currentY;
        const ds = targetScale - currentScale;

        currentX += dx * 0.12;
        currentY += dy * 0.12;
        currentScale += ds * 0.12;

        if (Math.abs(dx) < 0.0001 && Math.abs(dy) < 0.0001 && Math.abs(ds) < 0.0001) {
          currentX = targetX;
          currentY = targetY;
          currentScale = targetScale;
        }

        const rotX = (currentY * -ROTATE).toFixed(3);
        const rotY = (currentX * ROTATE).toFixed(3);
        const transX = (currentX * TRANSLATE).toFixed(2);
        const transY = (currentY * TRANSLATE).toFixed(2);

        tilt.style.transform =
          `translate3d(${transX}px, ${transY}px, 0) ` +
          `rotateX(${rotX}deg) rotateY(${rotY}deg) ` +
          `scale3d(${currentScale.toFixed(3)}, ${currentScale.toFixed(3)}, 1)`;

        const gx = ((currentX + 0.5) * 100).toFixed(2);
        const gy = ((currentY + 0.5) * 100).toFixed(2);
        glare.style.setProperty("--glare-x", `${gx}%`);
        glare.style.setProperty("--glare-y", `${gy}%`);

        if (Math.abs(dx) > 0.0001 || Math.abs(dy) > 0.0001 || Math.abs(ds) > 0.0001 || active) {
          frame = requestAnimationFrame(paint);
        } else if (!active) {
          tilt.style.transform = "";
          glare.style.removeProperty("--glare-x");
          glare.style.removeProperty("--glare-y");
        }
      };

      const start = () => {
        if (!frame) frame = requestAnimationFrame(paint);
      };

      const rest = () => {
        active = false;
        targetX = 0;
        targetY = 0;
        targetScale = 1;
        comet.classList.remove("is-active");
        start();
      };

      tilt.addEventListener("pointerenter", () => {
        if (!canTilt()) return;
        active = true;
        targetScale = 1.04;
        comet.classList.add("is-active");
        start();
      });

      tilt.addEventListener("pointermove", (event) => {
        if (!canTilt()) return;
        const rect = tilt.getBoundingClientRect();
        targetX = clamp((event.clientX - rect.left) / rect.width - 0.5);
        targetY = clamp((event.clientY - rect.top) / rect.height - 0.5);
        start();
      });

      tilt.addEventListener("pointerleave", rest);
      tilt.addEventListener("pointercancel", rest);
    }
  }

  /* ---------- html escaping ---------- */
  const esc = (value) => String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

  /* ---------- toast (sonner-style, native) ---------- */
  let toastTimer;
  function toast(message) {
    let host = document.getElementById("toast");
    if (!host) {
      host = document.createElement("div");
      host.id = "toast";
      host.className = "toast";
      host.setAttribute("role", "status");
      host.setAttribute("aria-live", "polite");
      document.body.appendChild(host);
    }
    host.textContent = message;
    host.classList.add("is-on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => host.classList.remove("is-on"), 2200);
  }

  /* ---------- back to top ---------- */
  const toTop = document.createElement("button");
  toTop.type = "button";
  toTop.className = "to-top";
  toTop.setAttribute("aria-label", "Back to top");
  toTop.textContent = "↑";
  toTop.hidden = true;
  toTop.addEventListener("click", () => window.scrollTo({ top: 0, behavior: reduceMotion.matches ? "auto" : "smooth" }));
  document.body.appendChild(toTop);
  window.addEventListener("scroll", () => { toTop.hidden = window.scrollY < 700; }, { passive: true });

  /* ---------- project filter chips ---------- */
  const chipBar = document.getElementById("project-filter");
  if (chipBar) {
    chipBar.hidden = false;
    const chips = Array.from(chipBar.querySelectorAll("[data-filter]"));
    const projects = Array.from(document.querySelectorAll(".work-list .project"));
    const selectChip = (chip, moveFocus = false) => {
      if (!chip) return;
      chips.forEach((item) => {
        const selected = item === chip;
        item.setAttribute("aria-checked", String(selected));
        item.tabIndex = selected ? 0 : -1;
      });
      const wanted = chip.dataset.filter;
      projects.forEach((project) => {
        project.hidden = !(wanted === "all" || (project.dataset.lang || "").split(" ").includes(wanted));
      });
      if (moveFocus) chip.focus();
    };

    chipBar.addEventListener("click", (event) => {
      const chip = event.target.closest("[data-filter]");
      if (chip) selectChip(chip);
    });

    chipBar.addEventListener("keydown", (event) => {
      const current = event.target.closest("[data-filter]");
      if (!current) return;
      const index = chips.indexOf(current);
      let next = null;
      if (event.key === "ArrowRight" || event.key === "ArrowDown") next = chips[(index + 1) % chips.length];
      else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = chips[(index - 1 + chips.length) % chips.length];
      else if (event.key === "Home") next = chips[0];
      else if (event.key === "End") next = chips[chips.length - 1];
      if (!next) return;
      event.preventDefault();
      selectChip(next, true);
    });
  }

  /* ---------- project spotlight (red only, fine pointers) ---------- */
  if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
    document.querySelectorAll(".work-list .project").forEach((project) => {
      project.addEventListener("pointermove", (event) => {
        const rect = project.getBoundingClientRect();
        project.style.setProperty("--spot-x", `${event.clientX - rect.left}px`);
        project.style.setProperty("--spot-y", `${event.clientY - rect.top}px`);
      });
      project.addEventListener("pointerleave", () => {
        project.style.removeProperty("--spot-x");
        project.style.removeProperty("--spot-y");
      });
    });
  }

  /* ---------- text scramble on heading hover (once per hover) ---------- */
  if (!reduceMotion.matches && window.matchMedia("(hover: hover)").matches) {
    const GLYPHS = "!<>-_\\/[]{}=+*^?#";
    document.querySelectorAll(".section-head h2, .page-head h1").forEach((heading) => {
      const nodes = [];
      const walker = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) { if (walker.currentNode.nodeValue.trim()) nodes.push([walker.currentNode, walker.currentNode.nodeValue]); }
      if (!nodes.length) return;
      heading.setAttribute("aria-label", heading.textContent.replace(/\s+/g, " ").trim());
      let running = false;
      heading.addEventListener("pointerenter", () => {
        if (running) return;
        running = true;
        const frames = 14;
        let frame = 0;
        const tick = () => {
          frame += 1;
          nodes.forEach(([node, original]) => {
            node.nodeValue = original.split("").map((ch, i) => (ch === " " || ch === "\n" || i < (frame / frames) * original.length)
              ? ch : GLYPHS[Math.floor(Math.random() * GLYPHS.length)]).join("");
          });
          if (frame < frames) setTimeout(tick, 32);
          else { nodes.forEach(([node, original]) => { node.nodeValue = original; }); running = false; }
        };
        tick();
      });
    });
  }

  /* ---------- command palette (Ctrl/Cmd+K or /) ---------- */
  const home = (hash) => `${siteRoot}${hash}`;
  /* index.html is the single source for projects, experience and skills: the
     palette and terminal read it (this page, or one cached fetch of "/"). */
  let homeDocPromise;
  function homeDoc() {
    if (document.getElementById("community")) return Promise.resolve(document);
    homeDocPromise ||= fetch(siteRoot)
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(r.status))))
      .then((html) => new DOMParser().parseFromString(html, "text/html"))
      .catch(() => { homeDocPromise = null; return null; });
    return homeDocPromise;
  }
  const clean = (el) => (el?.textContent || "").replace(/\s+/g, " ").trim();
  const PROJECTS = [];
  const paletteItems = [
    ...[["work", "#work"], ["experience", "#experience"], ["community", "#community"], ["skills", "#skills"], ["contact", "#contact"]]
      .map(([name, hash]) => ({ group: "go to", label: name, run: () => { window.location.assign(home(hash)); } })),
    { group: "go to", label: "talks", run: () => window.location.assign(`${siteRoot}talks.html`) },
    { group: "go to", label: "cv", run: () => window.location.assign(`${siteRoot}cv.html`) },
    { group: "go to", label: "llms.txt (for ai)", run: () => window.location.assign(`${siteRoot}llms.txt`) },
    { group: "actions", label: "toggle theme", run: () => applyTheme(currentTheme() === "dark" ? "light" : "dark") },
    { group: "actions", label: "copy email", run: async () => { const ok = await copyText(EMAIL); toast(ok ? `copied: ${EMAIL}` : `email: ${EMAIL}`); } },
    { group: "actions", label: "book 30 minutes", run: () => window.open(CAL_URL, "_blank", "noopener") }
  ];

  /* fill PROJECTS (palette + terminal `open`) and the palette's social links from the home page */
  const loadProjects = () => homeDoc().then((doc) => {
    if (!doc || PROJECTS.length) return;
    const add = (group, label, url) => paletteItems.push({ group, label, run: () => window.open(url, "_blank", "noopener") });
    doc.querySelectorAll(".work-list .project h3 a").forEach((a) => {
      PROJECTS.push([clean(a), a.href]);
      add("projects", clean(a), a.href);
    });
    doc.querySelectorAll("#contact .social").forEach((a) => add("elsewhere", clean(a.querySelector("b")).toLowerCase(), a.href));
  });

  const fuzzy = (query, text) => {
    if (!query) return 1;
    const q = query.toLowerCase();
    const t = text.toLowerCase();
    if (t.includes(q)) return 100 - t.indexOf(q);
    let i = 0;
    for (const ch of t) { if (ch === q[i]) i += 1; if (i === q.length) return 1; }
    return 0;
  };

  if (typeof HTMLDialogElement === "function") {
    const dialog = document.createElement("dialog");
    dialog.className = "palette";
    dialog.setAttribute("aria-label", "Command palette");
    dialog.innerHTML = `
      <div class="palette-box">
        <label class="sr-only" for="palette-input">Search commands</label>
        <div class="palette-field"><span aria-hidden="true">$</span>
          <input id="palette-input" type="text" role="combobox" aria-expanded="true" aria-controls="palette-list" aria-autocomplete="list" autocomplete="off" spellcheck="false" placeholder="jump to… (esc to close)">
        </div>
        <ul id="palette-list" role="listbox" aria-label="Results"></ul>
        <p class="palette-hint">↑ ↓ to move · enter to run · esc to close</p>
      </div>`;
    document.body.appendChild(dialog);
    const input = dialog.querySelector("#palette-input");
    const list = dialog.querySelector("#palette-list");
    let results = [];
    let active = 0;

    const paint = () => {
      results = paletteItems
        .map((item) => ({ item, score: fuzzy(input.value.trim(), `${item.label} ${item.group}`) }))
        .filter((r) => r.score > 0)
        .sort((a, b) => b.score - a.score)
        .map((r) => r.item);
      active = Math.min(active, Math.max(0, results.length - 1));
      list.replaceChildren(...results.map((item, index) => {
        const li = document.createElement("li");
        li.id = `palette-opt-${index}`;
        li.setAttribute("role", "option");
        li.setAttribute("aria-selected", String(index === active));
        const group = document.createElement("span");
        group.textContent = item.group;
        li.append(item.label, group);
        li.addEventListener("click", () => run(item));
        return li;
      }));
      if (!results.length) {
        const li = document.createElement("li");
        li.className = "palette-empty";
        li.textContent = "no match";
        list.appendChild(li);
      }
      input.setAttribute("aria-activedescendant", results.length ? `palette-opt-${active}` : "");
      list.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
    };

    const run = (item) => { dialog.close(); item.run(); };
    const openPalette = () => { if (dialog.open) return; input.value = ""; active = 0; paint(); dialog.showModal(); input.focus(); loadProjects().then(() => { if (dialog.open) paint(); }); };

    input.addEventListener("input", () => { active = 0; paint(); });
    input.addEventListener("keydown", (event) => {
      if (event.key === "ArrowDown") { event.preventDefault(); active = Math.min(results.length - 1, active + 1); paint(); }
      else if (event.key === "ArrowUp") { event.preventDefault(); active = Math.max(0, active - 1); paint(); }
      else if (event.key === "Enter") { event.preventDefault(); if (results[active]) run(results[active]); }
    });
    dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });

    const isApple = /macintosh|mac intel|mac ppc|mac68k/.test((navigator.userAgentData?.platform || navigator.platform || "").toLowerCase());
    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "palette-trigger";
    trigger.setAttribute("aria-label", "Open command palette");
    trigger.innerHTML = `<span aria-hidden="true">${isApple ? "cmd k" : "ctrl k"}</span>`;
    trigger.addEventListener("click", openPalette);
    themeToggle?.before(trigger);

    document.addEventListener("keydown", (event) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || "") || document.activeElement?.isContentEditable;
      if ((event.key.toLowerCase() === "k" && (event.ctrlKey || event.metaKey)) || (event.key === "/" && !typing && !event.ctrlKey && !event.metaKey)) {
        event.preventDefault();
        if (dialog.open) dialog.close();
        else openPalette();
      }
    });
  }

  /* ---------- footer terminal ---------- */
  const term = document.getElementById("term");
  const termOut = document.getElementById("term-out");
  const termForm = document.getElementById("term-form");
  const termInput = document.getElementById("term-input");

  if (term && termOut && termForm && termInput) {
    const history = [];
    let historyIndex = 0;

    const termPrompt = term.dataset.prompt || "~/mithun $";
    const promptHTML = `<span class='term-prompt'>${esc(termPrompt)}</span>`;

    function print(html, className = "term-line") {
      const line = document.createElement("div");
      line.className = className;
      line.innerHTML = html;
      termOut.appendChild(line);
      termOut.scrollTop = termOut.scrollHeight;
    }

    const LINKS = /(https?:\/\/[^\s<]+|\b(?:github\.com|linkedin\.com|x\.com|instagram\.com|mastodon\.social|fossunited\.org|itsmithun06\.notion\.site|cal\.com)\/[^\s<]*)/g;
    function linkify(html) {
      return html.replace(LINKS, (url) => {
        const href = /^https?:/.test(url) ? url : `https://${url}`;
        return `<a href="${href}" target="_blank" rel="noopener">${url}</a>`;
      });
    }

    function text(value, className = "term-line term-out-text") {
      print(linkify(esc(value)), className);
    }

    function echo(command) {
      print(`${promptHTML} <span class="term-cmd">${esc(command)}</span>`);
    }

    function blank() {
      print("&nbsp;", "term-line");
    }

    function help() {
      print("<span class='term-ok'>shell help</span>");
      print("<span class='term-dim'>──────────────────────────────────────────────</span>");
      CMD_TABLE.forEach((cmd) => {
        const key = cmd.alias ? `${cmd.name} / ${cmd.alias}` : cmd.name;
        print(
          `<span class="term-help-key">${key.padEnd(19, " ")}</span><span class="term-help-val">${cmd.help}</span>`
        );
      });
      print("<span class='term-dim'>tip: ↑ / ↓ history · tab completes · ctrl+c clears input</span>");
    }

    const files = {
      "welcome.txt": [
        "welcome to my portfolio.",
        "AI-assisted, human-reviewed HTML, CSS and JavaScript. no framework.",
        "dark-first, dot-grid, red / white / black, terminal in the footer."
      ],
      "about.txt": [
        "Sophomore CSE Undergraduate · MSEC | BS Data Science & Applications (Foundational Level) · IITM | FOSS/Linux Enthusiast | Student Developer",
        "currently: Technical Consultant at Upfinity; FOSS United Chennai.",
        "aiming at building open-source tools in public."
      ],
      "contact.txt": [
        `email     ${EMAIL}`,
        "location  Chennai, India · IST (UTC+05:30)",
        `book      ${CAL_URL.replace(/^https?:\/\//, "")}`
      ],
      ".zshrc": [
        "export EDITOR=nvim",
        "export PAGER=less",
        "alias ll='ls -la'",
        "alias gs='git status'",
        "alias ..='cd ..'",
        "setopt autocd",
        "# red, white, black. nothing else."
      ]
    };

    const CMD_TABLE = [
      { name: "help", alias: "?", help: "this page", run: () => help() },
      { name: "whoami", help: "one-line identity", run: () => text(files["about.txt"][0], "term-line term-ok") },
      { name: "about", help: "the short bio", run: () => files["about.txt"].forEach((line) => text(line)) },
      { name: "projects", help: "things I have shipped", run: async () => { const doc = await homeDoc(); if (!doc) { text("projects: could not read the home page", "term-line term-dim"); return; } doc.querySelectorAll(".work-list .project").forEach((p) => text(`${clean(p.querySelector("h3")).padEnd(36, " ")} ${clean(p.querySelector(".project-meta"))}`)); text("run: open PROJECT / talks / cv", "term-line term-dim"); } },
      { name: "ls", help: "files in this directory", run: (arg) => { if (arg === "-la") { text("drwxr-xr-x  mithun  portfolio"); text("-rw-r--r--  mithun  welcome.txt"); text("-rw-r--r--  mithun  about.txt"); text("-rw-r--r--  mithun  contact.txt"); text("-rw-r--r--  mithun  .zshrc"); text("-rw-r--r--  mithun  talks.html"); } else { listFiles(); } } },
      { name: "cat", help: "read a file (try .zshrc)", run: (arg) => { if (!arg) { text("usage: cat <file>", "term-line term-dim"); return; } const key = arg.toLowerCase(), file = Object.hasOwn(files, key) && files[key]; if (file) file.forEach((line) => text(line)); else text(`cat: ${arg}: No such file or directory`, "term-line term-dim"); } },
      { name: "pwd", help: "print working directory", run: () => text("/home/mithun/portfolio") },
      { name: "cd", help: "move to a page", run: (arg) => { if (!arg || arg === "~" || arg === ".") { text("/home/mithun/portfolio"); } else if (/^talks(\.html)?$/.test(arg)) { text("opening talks.html …", "term-line term-dim"); window.location.assign(`${siteRoot}talks.html`); } else if (/^cv(\.html)?$/.test(arg)) { text("opening cv.html …", "term-line term-dim"); window.location.assign(`${siteRoot}cv.html`); } else { text(`cd: no such file or directory: ${arg}`, "term-line term-dim"); } } },
      { name: "talks", help: "open the talks page", run: () => { text("opening talks.html …", "term-line term-dim"); window.location.assign(`${siteRoot}talks.html`); } },
      { name: "cv", help: "open the cv", run: () => { text("opening cv.html …", "term-line term-dim"); window.location.assign(`${siteRoot}cv.html`); } },
      { name: "llms", help: "plain-text summary for ai", run: () => { text("opening llms.txt …", "term-line term-dim"); window.location.assign(`${siteRoot}llms.txt`); } },
      { name: "theme", help: "toggle or set the theme", run: (arg) => { const wanted = arg.toLowerCase(); if (wanted && !isTheme(wanted)) { text("usage: theme [dark|light]", "term-line term-dim"); return; } const next = wanted || (currentTheme() === "dark" ? "light" : "dark"); applyTheme(next); text(`theme → ${next}`); } },
      { name: "open", help: "open a project (try: open ditch)", run: async (arg) => { if (!arg) { text("usage: open PROJECT   (try: open ditch)", "term-line term-dim"); return; } await loadProjects(); const hit = PROJECTS.find(([name]) => name.startsWith(arg.toLowerCase()) || name.includes(arg.toLowerCase())); if (!hit) { text(`open: no project matches ${arg}`, "term-line term-dim"); return; } text(`opening ${hit[1]} …`, "term-line term-dim"); window.open(hit[1], "_blank", "noopener"); } },
      { name: "skills", help: "languages and tools", run: async () => { const doc = await homeDoc(); if (!doc) { text("skills: could not read the home page", "term-line term-dim"); return; } doc.querySelectorAll("#skills .skill").forEach((row) => { if (row.querySelector("dt").textContent !== "certs") text(`${clean(row.querySelector("dt")).padEnd(12, " ")}${[...row.querySelectorAll("dd .line")].map(clean).join(", ") || clean(row.querySelector("dd"))}`); }); } },
      { name: "experience", help: "the short log", run: async () => {
          const doc = await homeDoc();
          if (!doc) { text("experience: could not read the home page", "term-line term-dim"); return; }
          text("where I work and study:");
          doc.querySelectorAll("#experience .edu-item").forEach((item) => text(`${clean(item.querySelector("time")).padEnd(18, " ")}${clean(item.querySelector("b"))}`));
          blank();
          text("community (newest first):");
          doc.querySelectorAll("#community .timeline li").forEach((li) => text(`${clean(li.querySelector(".when")).padEnd(18, " ")}${clean(li.querySelector("h3"))}`));
        } },
      { name: "email", help: "copy my email address", run: () => { copyText(EMAIL).then((ok) => { text(ok ? `copied: ${EMAIL}` : `email: ${EMAIL}`, ok ? "term-line term-ok" : "term-line term-out-text"); }); } },
      { name: "contact", help: "email, location, booking", run: () => files["contact.txt"].forEach((line) => text(line)) },
      { name: "socials", help: "where else to find me", run: async () => { const doc = await homeDoc(); if (!doc) { text("socials: could not read the home page", "term-line term-dim"); return; } doc.querySelectorAll("#contact .social").forEach((a) => text(`${clean(a.querySelector("b")).toLowerCase().padEnd(11, " ")} ${a.href.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}`)); } },
      { name: "neofetch", help: "system + person info", run: () => { [ "   __  __ ____", "  |  \\/  / ___|", "  | |\\/| \\___ \\", "  | |  | |___) |", "  |_|  |_|____/", "", "  mithun", "  ----------------", "  OS        Chennai, India (IST +05:30)", "  Shell     zsh + JetBrains Mono", "  WM        whatever tiling setup works", "  Editor    nvim", "  Focus     FOSS · Linux · DevOps", "  Status    learning in public" ].forEach((line) => text(line, "term-line term-out-text")); } },
      { name: "date", help: "current time in IST", run: () => text(new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "medium" }).format(new Date()) + " IST") },
      { name: "history", help: "commands from this session", run: () => { if (!history.length) text("no commands yet", "term-line term-dim"); else history.forEach((item, index) => text(`${String(index + 1).padStart(3, " ")}  ${item}`)); } },
      { name: "clear", help: "clear the screen", run: () => termOut.replaceChildren() },
      { name: "exit", help: "exit 0", run: () => { text("exit 0"); text("logout", "term-line term-dim"); } },
      { name: "sudo", help: "permission denied, politely", run: () => text("mithun is not in the sudoers file. This incident will be reported.", "term-line term-dim") },
      { name: "rm", help: "nice try", run: () => text("nice try.", "term-line term-dim") },
      { name: "echo", help: "print text", run: (arg) => text(arg) },
      { name: "uname", help: "kernel-ish output", run: () => text("Linux portfolio 6.x-zen #1 SMP PREEMPT_DYNAMIC x86_64 GNU/Linux") },
    ];
    const COMMANDS = [...new Set(CMD_TABLE.flatMap((c) => [c.name, c.alias].filter(Boolean)))];

    function listFiles() {
      text("welcome.txt   about.txt   contact.txt   .zshrc");
    }

    function run(raw) {
      const input = raw.trim();
      if (!input) return;

      const [command, ...args] = input.split(/\s+/);
      const cmd = command.toLowerCase();
      const arg = args.join(" ");

      const match = CMD_TABLE.find((c) => c.name === cmd || c.alias === cmd);
      if (match) {
        match.run(arg);
      } else {
        text(`command not found: ${input}`, "term-line term-dim");
        text("type 'help' for the list of commands.", "term-line term-dim");
      }
    }

    termForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const value = termInput.value.trim();
      if (!value) return;
      echo(value);
      history.push(value);
      historyIndex = history.length;
      termInput.value = "";
      run(value);
    });

    termInput.addEventListener("keydown", (event) => {
      if (event.key === "ArrowUp") {
        event.preventDefault();
        if (historyIndex > 0) {
          historyIndex -= 1;
          termInput.value = history[historyIndex];
        }
      } else if (event.key === "ArrowDown") {
        event.preventDefault();
        if (historyIndex < history.length - 1) {
          historyIndex += 1;
          termInput.value = history[historyIndex];
        } else {
          historyIndex = history.length;
          termInput.value = "";
        }
      } else if (event.key === "l" && event.ctrlKey) {
        event.preventDefault();
        termOut.replaceChildren();
      } else if (event.key === "c" && event.ctrlKey && !window.getSelection()?.toString()) {
        event.preventDefault();
        echo(`${termInput.value}^C`);
        termInput.value = "";
      } else if (event.key === "Tab" && !event.shiftKey) {
        const value = termInput.value;
        if (!value.trim()) return;
        const parts = value.split(/\s+/);
        const last = parts[parts.length - 1].toLowerCase();
        const pool = parts.length === 1
          ? COMMANDS
          : parts[0].toLowerCase() === "cat" ? Object.keys(files)
          : parts[0].toLowerCase() === "open" ? PROJECTS.map(([name]) => name)
          : parts[0].toLowerCase() === "theme" ? ["dark", "light"] : [];
        const matches = pool.filter((name) => name.toLowerCase().startsWith(last));
        /* nothing to complete: let Tab move focus, so keyboard users are never trapped */
        if (!matches.length || (matches.length === 1 && parts.length > 1 && matches[0].toLowerCase() === last)) return;
        event.preventDefault();
        if (matches.length === 1) {
          parts[parts.length - 1] = matches[0];
          termInput.value = parts.join(" ") + (parts.length === 1 ? " " : "");
        } else if (matches.length > 1) {
          text(matches.join("   "), "term-line term-dim");
          let prefix = matches[0];
          matches.forEach((m) => { while (!m.toLowerCase().startsWith(prefix.toLowerCase())) prefix = prefix.slice(0, -1); });
          parts[parts.length - 1] = prefix;
          termInput.value = parts.join(" ");
        }
      }
    });

    termInput.addEventListener("focus", () => { loadProjects(); }, { once: true });

    term.addEventListener("click", (event) => {
      if (event.target.closest("a")) return;
      if (window.getSelection()?.toString()) return;
      termInput.focus();
    });

    /* Replace the “last login” timestamp without touching the rest of the log. */
    const loginLine = termOut.querySelector("[data-last-login]");
    if (loginLine) {
      const stamp = new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        dateStyle: "medium",
        timeStyle: "short"
      }).format(new Date());
      loginLine.textContent = `Last login: ${stamp} IST on ttys001`;
    }
  }
})();
