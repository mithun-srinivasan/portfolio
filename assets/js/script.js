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
(() => {  // IIFE: a function that runs immediately, so its variables stay private to this file
  "use strict";  // strict mode: typos such as undeclared variables become errors

  const root = document.documentElement;  // the <html> element; the theme is stored on it as data-theme
  /* Every page is served from the site root (including /404.html on deep URLs),
     so absolute paths are the only ones that resolve from every location. */
  const siteRoot = "/";  // base address used to build links
  // booking page
  const CAL_URL = "https://cal.com/mithun-srinivasan/30min";
  // the sun/moon button (null if a page has none)
  const themeToggle = document.getElementById("theme-toggle");
  // colours the browser's own toolbar on phones
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  // the visitor's system setting; .matches is true when they want less motion
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const THEME_KEY = "theme";  // name of the localStorage entry
  const EMAIL = "omsaimithun@gmail.com";  // the one place this script keeps the address

  // is this a valid theme name?
  const isTheme = (value) => value === "light" || value === "dark";
  // read the active theme, defaulting to dark
  const currentTheme = () => (root.dataset.theme === "light" ? "light" : "dark");

  // the saved choice, or null (not called anywhere at the moment: the script in each page head reads the choice itself)
  function readSavedTheme() {
    // localStorage can throw (private mode, blocked storage), so catch it
    try { return localStorage.getItem(THEME_KEY); } catch { return null; }
  }

  function syncThemeUI() {  // bring the page's controls in line with the active theme
    const dark = currentTheme() === "dark";  // true in dark mode
    // match the phone toolbar to the page background
    if (themeMeta) themeMeta.content = dark ? "#050505" : "#f1efe9";
    if (themeToggle) {  // only if this page has the button
      // screen readers hear what a click will do
      themeToggle.setAttribute("aria-label", dark ? "Switch to light theme" : "Switch to dark theme");
    }
  }

  /* Instant swap: pause CSS transitions for two frames so the whole page
     flips at once instead of fading colours element by element. */
  let themeSwapFrame = 0;  // id of the pending frame, so it can be cancelled
  function applyTheme(next, persist = true) {  // next = "dark" or "light"; persist = remember it (default yes)
    root.classList.add("theme-swap");  // this class switches all CSS transitions off
    root.dataset.theme = next;  // the real switch: CSS reacts to data-theme
    cancelAnimationFrame(themeSwapFrame);  // drop an earlier, unfinished swap
    themeSwapFrame = requestAnimationFrame(() => {  // run before the next repaint...
      // ...and once more, then allow transitions again
      themeSwapFrame = requestAnimationFrame(() => root.classList.remove("theme-swap"));
    });
    if (persist) {  // false on page load, true when the visitor chooses
      // save it; ignore the error if storage is blocked
      try { localStorage.setItem(THEME_KEY, next); } catch { /* storage blocked */ }
    }
    syncThemeUI();  // update the button label and toolbar colour
    if (persist) toast(`theme → ${next}`);  // short on-screen message
    // announce it, so other code (the glow) can recolour itself
    document.dispatchEvent(new CustomEvent("themechange", { detail: { theme: next } }));
  }  // end of: function applyTheme(next, persist = true)

  /* Dark-first. The tiny head script has already set data-theme to avoid a flash. */
  // set up the starting theme without saving it or showing a message
  applyTheme(isTheme(root.dataset.theme) ? root.dataset.theme : "dark", false);

  /* ---------- hero-only dotted glow (inspired by Aceternity Dotted Glow Background) ---------- */
  const heroSection = document.querySelector(".hero");  // only the home page has a hero
  if (heroSection) {  // skip all of this elsewhere
    const glowCanvas = document.createElement("canvas");  // a canvas is a drawing surface for scripts
    glowCanvas.className = "hero-dotted-glow";  // style.css positions it through this class
    glowCanvas.setAttribute("aria-hidden", "true");  // decoration: hide it from screen readers
    heroSection.prepend(glowCanvas);  // insert as the hero's first child
    const glowContext = glowCanvas.getContext("2d");  // the object with the drawing functions
    if (glowContext) {  // null if canvas is unsupported
      const gap = 12;  // distance between dots, in px
      const radius = 1.6;  // dot size
      const speedMin = 0.45;  // slowest pulse
      const speedMax = 1.6;  // fastest pulse
      const speedScale = 1.15;  // overall speed multiplier
      const opacity = 0.88;  // overall strength

      let width = 0;  // canvas width, set in resize()
      let height = 0;  // canvas height
      let ratio = 0;  // canvas pixels per CSS pixel (sharp screens have more than 1)
      /* Drawing thousands of circles per frame halved the page's frame rate. Instead every dot
         belongs to one of a few groups, each group is drawn once into small repeating tiles,
         and a frame only fades those tiles. */
      // each tile is 24 by 24 dots
      const tileCells = 24; /* even, so the staggered rows line up where tiles meet */
      const groups = Array.from({ length: 12 }, () => ({  // make 12 groups of dots
        phase: Math.random() * 2,  // random starting point, so groups do not pulse together
        // random speed between min and max
        speed: speedMin + Math.random() * (speedMax - speedMin),
        cells: [],  // which grid positions belong to this group
      }));
      // hand every position to a random group
      for (let cell = 0; cell < tileCells * tileCells; cell++) groups[Math.floor(Math.random() * groups.length)].cells.push(cell);
      let frame = 0;  // id of the scheduled animation frame; 0 = none
      let lastPaint = 0;  // time of the last repaint
      let isVisible = true;  // is the hero on screen?
      let baseColor = "rgba(255, 255, 255, 0.2)";  // colour of resting dots
      let glowColor = "#e23b49";  // colour of glowing dots

      const readColors = () => {  // take the colours from the current theme
        const dark = currentTheme() === "dark";  // which theme?
        const style = getComputedStyle(root);  // the final CSS values of <html>
        // read the --red-text variable, with a fallback
        const redText = style.getPropertyValue("--red-text").trim() || "#e23b49";
        // white dots on dark, black dots on light
        baseColor = dark ? "rgba(255, 255, 255, 0.22)" : "rgba(0, 0, 0, 0.25)";
        glowColor = redText;  // glow in the theme's red
      };

      const makeTile = (cells, color, size) => {  // draw one group's dots once, as a repeatable pattern
        const cell = Math.round(gap * ratio);  // grid cell in canvas pixels
        const side = cell * tileCells;  // tile side length
        const tile = document.createElement("canvas");  // a canvas that is never added to the page
        tile.width = tile.height = side;  // square
        const context = tile.getContext("2d");  // its drawing functions
        context.fillStyle = color;  // dot colour
        for (const index of cells) {  // every dot in this group
          const row = Math.floor(index / tileCells);  // position number to row
          // position number to x; odd rows shift by half a cell
          const x = ((index % tileCells) + (row % 2 ? 0.75 : 0.25)) * cell;
          /* repeat across the side edges so a halo is not cut where tiles meet */
          for (const wrap of [-side, 0, side]) {  // draw at the left copy, the middle and the right copy
            context.beginPath();  // start a new shape
            // a full circle (2 pi = 360 degrees)
            context.arc(x + wrap, (row + 0.5) * cell, size * ratio, 0, Math.PI * 2);
            context.fill();  // colour it in
          }
        }  // end of: for (const index of cells)
        return glowContext.createPattern(tile, "repeat");  // a pattern fills any area by repeating the tile
      };  // end of: const makeTile = (cells, color, size)

      const buildTiles = () => {  // needed again after a theme or resolution change
        for (const group of groups) {  // three patterns per group
          // resting dots
          group.base = makeTile(group.cells, baseColor, radius);
          // glowing dots
          group.lit = makeTile(group.cells, glowColor, radius);
          // larger, soft ring around glowing dots
          group.halo = makeTile(group.cells, glowColor, radius * 3);
        }
      };

      const paint = (now, animate) => {  // draw one frame; now = time in milliseconds
        const time = (now / 1000) * speedScale;  // seconds, scaled
        glowContext.clearRect(0, 0, width, height);  // wipe the previous frame
        const fill = (pattern, alpha) => {  // helper: cover the canvas with one pattern
          glowContext.globalAlpha = alpha * opacity;  // transparency for what follows
          glowContext.fillStyle = pattern;  // use the pattern as the paint
          glowContext.fillRect(0, 0, width, height);  // paint everything
        };
        for (const group of groups) {  // each group has its own brightness
          // a value that runs 0 to 2, over and over
          const mod = (time * group.speed + group.phase) % 2;
          const lin = mod < 1 ? mod : 2 - mod;  // fold it: 0 up to 1 and back to 0
          // the cosine makes the pulse ease in and out; 0.22 is the resting level
          const alpha = animate ? 0.22 + 0.58 * (0.5 - 0.5 * Math.cos(lin * Math.PI)) : 0.22;
          // bright groups are red, others neutral
          fill(alpha > 0.58 ? group.lit : group.base, alpha);
          // add the ring, stronger as the group gets brighter
          if (alpha > 0.58) fill(group.halo, 0.18 * ((alpha - 0.58) / 0.22));
        }
      };  // end of: const paint = (now, animate)

      const draw = (now) => {  // the animation loop
        frame = 0;  // this frame has started, so nothing is pending
        if (document.hidden || !isVisible) return;  // do no work when nobody can see it
        /* about 15 repaints a second is plenty for a slow pulse */
        // repaint only if 64ms have passed
        if (now - lastPaint >= 64 || reduceMotion.matches) { lastPaint = now; paint(now, !reduceMotion.matches); }
        // ask to be called again, unless motion is reduced
        if (!reduceMotion.matches) frame = requestAnimationFrame(draw);
      };

      const start = () => {  // begin or resume
        if (reduceMotion.matches) paint(0, false);  // reduced motion: a single still frame
        // start only if visible and not already running
        else if (!document.hidden && isVisible && !frame) frame = requestAnimationFrame(draw);
      };

      let resizeFrame = 0;  // id of a scheduled resize

      const resize = () => {  // fit the canvas to the hero
        const rect = heroSection.getBoundingClientRect();  // the hero's current size
        // cap at 1.5: sharper is slower and hard to notice
        const nextRatio = Math.min(window.devicePixelRatio || 1, 1.5);
        /* width and height are in canvas pixels; tiles only depend on the pixel ratio and the theme */
        // setting width also clears the canvas
        width = glowCanvas.width = Math.ceil(rect.width * nextRatio);
        // same for the height
        height = glowCanvas.height = Math.ceil(rect.height * nextRatio);
        // rebuild the tiles only when the resolution changed
        if (nextRatio !== ratio) { ratio = nextRatio; buildTiles(); }
        // 0 = paint on the very next frame
        lastPaint = 0; /* resizing cleared the canvas, so repaint on the next frame */
        start();  // draw again
      };  // end of: const resize = ()

      const scheduleResize = () => {  // resize fires many times a second; handle it once per frame
        if (resizeFrame) return;  // one is already planned
        resizeFrame = requestAnimationFrame(() => {  // wait for the next frame
          resizeFrame = 0;  // allow the next one
          resize();  // do the work
        });
      };

      readColors();  // first run: colours
      resize();  // first run: size and drawing

      // calls back when the hero enters or leaves the screen
      const heroObserver = new IntersectionObserver((entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;  // ?. and ?? guard against missing data; assume visible
        if (isVisible) start();  // carry on when it returns
      }, { threshold: 0.05 });  // react when 5% is visible
      heroObserver.observe(heroSection);  // begin watching

      // passive: promises not to block scrolling
      window.addEventListener("resize", scheduleResize, { passive: true });
      // pause or resume with the browser tab
      document.addEventListener("visibilitychange", start);
      // theme changed: new colours, new tiles, new frame
      document.addEventListener("themechange", () => { readColors(); buildTiles(); lastPaint = 0; start(); });
      reduceMotion.addEventListener?.("change", start);  // the visitor changed their motion setting
    }  // end of: if (glowContext)
  }  // end of: if (heroSection)
  /* circle reveal from the toggle, kept short (220ms) so switching still feels instant */
  themeToggle?.addEventListener("click", (event) => {  // "?." does nothing if the button is missing
    // what a click does: flip the theme
    const apply = () => applyTheme(currentTheme() === "dark" ? "light" : "dark");
    // no View Transitions support, or reduced motion: just switch
    if (!document.startViewTransition || reduceMotion.matches) { apply(); return; }
    const x = event.clientX || window.innerWidth - 48;  // centre of the circle; keyboard clicks have no position, so use a corner
    const y = event.clientY || 48;  // same, vertically
    // hypot = Pythagoras: distance to the farthest corner
    const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    // the browser takes before and after pictures; .ready resolves when it can animate
    document.startViewTransition(apply).ready.then(() => {
      root.animate(  // Web Animations API: animate from JavaScript
        // the new picture is revealed by a growing circle
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
        // 220 milliseconds, applied to the picture of the new theme
        { duration: 220, easing: "cubic-bezier(.3,0,.2,1)", pseudoElement: "::view-transition-new(root)" }
      );
    }).catch(() => {});  // an interrupted transition is harmless
  });  // end of: themeToggle?.addEventListener("click", (event)

  /* ---------- scroll progress ---------- */
  const header = document.querySelector(".site-header");  // the top bar
  let ticking = false;  // is an update already planned?
  function updateProgress() {  // runs at most once per frame
    // how far the page can scroll in total
    const scrollable = document.documentElement.scrollHeight - window.innerHeight;
    // 0 at the top, 1 at the bottom, clamped to that range
    const progress = scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 0;
    // style.css draws the red line from this
    header?.style.setProperty("--scroll", progress.toFixed(4));
    // blurred background after 8px
    header?.classList.toggle("is-scrolled", window.scrollY > 8);
    ticking = false;  // ready for the next scroll
  }
  window.addEventListener("scroll", () => {  // scroll fires very often
    // so do the work once per frame ("throttling")
    if (!ticking) { ticking = true; requestAnimationFrame(updateProgress); }
  }, { passive: true });  // passive: this listener never blocks scrolling
  window.addEventListener("resize", updateProgress);  // page length changes when the window does
  updateProgress();  // set the starting state

  /* ---------- keep anchor offsets in sync with the sticky header ---------- */
  function syncHeaderHeight() {  // the header's height depends on the screen
    if (!header) return;  // page without a header
    const h = header.offsetHeight;  // real height in px
    // hand it to CSS as --header-h
    if (h > 0) document.documentElement.style.setProperty("--header-h", h + "px");
  }
  syncHeaderHeight();  // now
  // and whenever the header changes size
  if (header) new ResizeObserver(syncHeaderHeight).observe(header);

  /* ---------- mobile nav: flag when more links sit off-screen ---------- */
  const nav = document.querySelector(".nav");  // the main menu
  if (nav) {  // only if present
    const syncNavEdge = () => {  // are links hidden on the right?
      // total width minus visible width minus what is already scrolled past
      const more = nav.scrollWidth - nav.clientWidth - nav.scrollLeft > 4;
      nav.classList.toggle("nav-more", more);  // add or remove the class
    };
    // while swiping the menu
    nav.addEventListener("scroll", syncNavEdge, { passive: true });
    window.addEventListener("resize", syncNavEdge);  // when the window changes
    window.addEventListener("load", syncNavEdge);  // when fonts have loaded (they change widths)
    syncNavEdge();  // and right now
  }  // end of: if (nav)

  /* ---------- active section nav ---------- */
  /* nav hrefs are "/#work", so match on the hash and skip links whose section is on another page */
  // menu links with a "#"; Array.from turns the result into a real array
  const navLinks = Array.from(document.querySelectorAll(".nav a[href*='#']"))
    // keep those that point to a section on this page
    .filter((link) => link.pathname === location.pathname.replace(/index\.html$/, "") && document.getElementById(link.hash.slice(1)));
  // the sections, in the same order
  const navSections = navLinks.map((link) => document.getElementById(link.hash.slice(1)));

  /* on phones the nav scrolls sideways: bring the current link into view */
  const revealCurrent = () => {  // centre the current link in the swipeable menu
    const current = nav?.querySelector("[aria-current]");  // the highlighted link
    // nothing to do if everything fits
    if (!current || nav.scrollWidth <= nav.clientWidth) return;
    // positions on screen
    const box = nav.getBoundingClientRect(), item = current.getBoundingClientRect();
    // scroll so that the link ends up in the middle
    nav.scrollTo({ left: nav.scrollLeft + item.left - box.left - (box.width - item.width) / 2, behavior: reduceMotion.matches ? "auto" : "smooth" });
  };
  window.addEventListener("load", revealCurrent);  // after loading

  if (navSections.length) {  // pages without sections skip this
    const visible = new Set();  // a Set holds each id at most once
    // called when sections cross the watched strip
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {  // only sections that changed are in the list
        // came in
        if (entry.isIntersecting) visible.add(entry.target.id);
        else visible.delete(entry.target.id);  // went out
      });
      // the first visible one, in page order
      const active = navSections.find((section) => visible.has(section.id));
      navLinks.forEach((link) => {  // update every link
        // mark the matching link; CSS underlines it
        if (active && link.hash === `#${active.id}`) link.setAttribute("aria-current", "location");
        else link.removeAttribute("aria-current");  // unmark the others
      });
      revealCurrent();  // keep it in view on phones
    }, { rootMargin: "-40% 0px -55% 0px", threshold: 0 });  // watch a thin strip slightly above the middle of the screen
    // watch every section
    navSections.forEach((section) => observer.observe(section));
  }  // end of: if (navSections.length)

  /* ---------- clipboard ---------- */
  async function copyText(text) {  // async: may wait for things with await; returns true or false
    try {  // first try the modern way
      if (navigator.clipboard && window.isSecureContext) {  // it exists only on https or localhost
        await navigator.clipboard.writeText(text);  // wait until it is copied
        return true;  // done
      }
    } catch { /* fall through */ }  // blocked: try the old way

    try {  // old way: select text in a hidden field
      const area = document.createElement("textarea");  // temporary field
      area.value = text;  // put the text in
      area.setAttribute("readonly", "");  // stops the phone keyboard from opening
      area.style.position = "fixed";  // stay out of the page layout
      area.style.opacity = "0";  // invisible
      document.body.appendChild(area);  // it must be in the page to be selected
      area.select();  // select its text
      const ok = document.execCommand("copy");  // outdated, but works in older browsers
      area.remove();  // clean up
      return ok;  // did it work?
    } catch {  // even that failed
      return false;  // tell the caller
    }
  }  // end of: async function copyText(text)

  const copyBtn = document.getElementById("copy-email");  // the "Copy" button
  // the message line under it
  const copyStatus = document.getElementById("copy-status");
  let copyTimer;  // timer that restores the button
  copyBtn?.addEventListener("click", async () => {  // on click
    const email = copyBtn.dataset.email || EMAIL;  // data-email from the HTML, else the constant
    const ok = await copyText(email);  // try to copy
    // screen readers announce this line
    if (copyStatus) copyStatus.textContent = ok ? `copied: ${email}` : `copy failed — select ${email}`;
    // visible message
    toast(ok ? `copied: ${email}` : `copy failed — select ${email}`);
    copyBtn.textContent = ok ? "Copied" : "Try again";  // change the button label
    clearTimeout(copyTimer);  // restart the timer after quick repeated clicks
    copyTimer = setTimeout(() => {  // after a moment...
      copyBtn.textContent = "Copy";  // ...restore the label
      if (copyStatus) copyStatus.textContent = "";  // ...and clear the message
    }, 2600);  // 2.6 seconds
  });  // end of: copyBtn?.addEventListener("click", async ()

  /* ---------- clock (IST) ---------- */
  const localTime = document.getElementById("local-time");  // the time in the footer
  function updateClock() {  // show the time in India
    if (!localTime) return;  // page without a clock
    const now = new Date();  // the current moment
    // Intl formats dates for a language and time zone
    localTime.textContent = new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",  // always India, wherever the visitor is
      hour: "2-digit",  // two digits
      minute: "2-digit",  // two digits
      hour12: true  // am/pm
    }).format(now);  // turn the date into text
    localTime.dateTime = now.toISOString();  // machine-readable time in the datetime attribute
  }  // end of: function updateClock()
  updateClock();  // show it at once
  setInterval(updateClock, 30000);  // then every 30 seconds

  /* ---------- hero typewriter ---------- */
  const typedEl = document.querySelector("[data-typed]");  // [data-typed] selects by attribute
  if (typedEl) {  // home page only
    const phrases = [  // the phrases to cycle through
      typedEl.textContent.trim(),  // the first one comes from the HTML
      "learning Linux, SQL and DevOps",  // second
      "practising DSA in C++ and Java",  // third
      "self-studying for JLPT N5"  // last
    ];
    if (reduceMotion.matches) {  // no typing for reduced motion
      typedEl.textContent = phrases[0];  // just show the first phrase
    } else {  // otherwise animate
      let phrase = 0;  // which phrase
      let char = phrases[0].length;  // how many letters are visible; starts complete
      let deleting = false;  // typing or erasing?
      let timer;  // pending timer
      const schedule = (delay) => {  // plan the next step
        clearTimeout(timer);  // never have two timers
        // not in a background tab
        if (!document.hidden) timer = setTimeout(tick, delay);
      };
      const tick = () => {  // one step: draw, then decide what is next
        if (document.hidden) return;  // paused
        const text = phrases[phrase];  // current phrase
        typedEl.textContent = text.slice(0, char);  // show only the first "char" letters
        if (!deleting && char < text.length) {  // still typing
          char += 1;  // one more letter
          schedule(28);  // 28ms per letter
        } else if (!deleting) {  // finished typing
          deleting = true;  // start erasing next time
          schedule(2600);  // after a pause to read it
        } else if (char > 0) {  // still erasing
          char -= 1;  // one letter less
          schedule(14);  // erase twice as fast
        } else {  // completely erased
          deleting = false;  // type again
          phrase = (phrase + 1) % phrases.length;  // next phrase; % wraps round to the first
          schedule(180);  // short pause
        }
      };  // end of: const tick = ()
      // the visitor switched tabs
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) clearTimeout(timer);  // stop
        else tick();  // continue
      });
      tick();  // go
    }  // end of: } else
  }  // end of: if (typedEl)

  /* ---------- hero comet card (silky smooth, responsive 3D tilt & glare) ---------- */
  const comet = document.querySelector("[data-comet]");  // the portrait figure
  if (comet) {  // home page only
    const tilt = comet.querySelector("[data-comet-tilt]");  // the part that rotates
    // the white shine
    const glare = comet.querySelector("[data-comet-glare]");
    // a mouse or trackpad, not a finger
    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
    // checked again at each use, since settings can change
    const canTilt = () => finePointer.matches && !reduceMotion.matches;

    if (tilt && glare && canTilt()) {  // need all parts and a suitable device
      const ROTATE = 14;  // maximum rotation in degrees
      const TRANSLATE = 12;  // maximum shift in px
      let targetX = 0;  // where the pointer wants the card
      let targetY = 0;  // same, vertically
      let currentX = 0;  // where the card is now
      let currentY = 0;  // same, vertically
      let targetScale = 1;  // wanted size
      let currentScale = 1;  // current size
      let active = false;  // pointer over the card?
      let frame = 0;  // pending animation frame

      // keep a number between -0.5 and 0.5
      const clamp = (value) => Math.max(-0.5, Math.min(0.5, value));
      const paint = () => {  // one animation step
        frame = 0;  // nothing pending
        // Smooth dampening factor (0.1) for high-fidelity fluid motion
        const dx = targetX - currentX;  // distance still to go
        const dy = targetY - currentY;  // vertical
        const ds = targetScale - currentScale;  // size

        currentX += dx * 0.12;  // move 12% of the way each frame: fast at first, then gentle
        currentY += dy * 0.12;  // vertical
        currentScale += ds * 0.12;  // size

        // close enough
        if (Math.abs(dx) < 0.0001 && Math.abs(dy) < 0.0001 && Math.abs(ds) < 0.0001) {
          currentX = targetX;  // snap to the exact values, or it would never quite arrive
          currentY = targetY;  // vertical
          currentScale = targetScale;  // size
        }

        const rotX = (currentY * -ROTATE).toFixed(3);  // pointer up and down tilts around the horizontal axis
        const rotY = (currentX * ROTATE).toFixed(3);  // pointer left and right tilts around the vertical axis
        const transX = (currentX * TRANSLATE).toFixed(2);  // small sideways shift
        const transY = (currentY * TRANSLATE).toFixed(2);  // small vertical shift

        tilt.style.transform =  // build one CSS transform; order matters
          `translate3d(${transX}px, ${transY}px, 0) ` +  // move
          `rotateX(${rotX}deg) rotateY(${rotY}deg) ` +  // rotate
          // enlarge
          `scale3d(${currentScale.toFixed(3)}, ${currentScale.toFixed(3)}, 1)`;

        const gx = ((currentX + 0.5) * 100).toFixed(2);  // -0.5..0.5 becomes 0..100 percent
        const gy = ((currentY + 0.5) * 100).toFixed(2);  // vertical
        glare.style.setProperty("--glare-x", `${gx}%`);  // style.css reads these for the shine
        glare.style.setProperty("--glare-y", `${gy}%`);  // vertical

        // still moving, or still hovered
        if (Math.abs(dx) > 0.0001 || Math.abs(dy) > 0.0001 || Math.abs(ds) > 0.0001 || active) {
          frame = requestAnimationFrame(paint);  // continue
        } else if (!active) {  // settled
          tilt.style.transform = "";  // remove the inline style, back to CSS
          glare.style.removeProperty("--glare-x");  // clean up
          glare.style.removeProperty("--glare-y");  // clean up
        }
      };  // end of: const paint = ()

      const start = () => {  // start the loop
        if (!frame) frame = requestAnimationFrame(paint);  // unless it is already running
      };

      const rest = () => {  // pointer left: go back to flat
        active = false;  // no longer hovered
        targetX = 0;  // centre
        targetY = 0;  // centre
        targetScale = 1;  // normal size
        comet.classList.remove("is-active");  // hide the shine and red border
        start();  // animate back
      };

      tilt.addEventListener("pointerenter", () => {  // pointer arrives
        if (!canTilt()) return;  // touch or reduced motion
        active = true;  // hovered
        targetScale = 1.04;  // 4% larger
        comet.classList.add("is-active");  // CSS shows the shine and red border
        start();  // animate
      });

      tilt.addEventListener("pointermove", (event) => {  // pointer moves
        if (!canTilt()) return;  // touch or reduced motion
        const rect = tilt.getBoundingClientRect();  // card position
        // position inside the card, with 0 in the centre
        targetX = clamp((event.clientX - rect.left) / rect.width - 0.5);
        // vertical
        targetY = clamp((event.clientY - rect.top) / rect.height - 0.5);
        start();  // animate towards it
      });

      tilt.addEventListener("pointerleave", rest);  // pointer leaves
      tilt.addEventListener("pointercancel", rest);  // gesture interrupted by the system
    }  // end of: if (tilt && glare && canTilt())
  }  // end of: if (comet)

  /* ---------- html escaping ---------- */
  const esc = (value) => String(value)  // make text safe to insert as HTML, so typed input can never become a tag (XSS)
    .replace(/&/g, "&amp;")  // & must go first, or it would escape the results of the next lines
    .replace(/</g, "&lt;")  // no opening tags
    .replace(/>/g, "&gt;")  // no closing brackets
    .replace(/"/g, "&quot;");  // cannot break out of an attribute

  /* ---------- toast (sonner-style, native) ---------- */
  let toastTimer;  // hides the message later
  function toast(message) {  // show a short message
    let host = document.getElementById("toast");  // reuse the box if it exists
    if (!host) {  // first time: create it
      host = document.createElement("div");  // the element
      host.id = "toast";  // so it can be found again
      host.className = "toast";  // for the CSS
      host.setAttribute("role", "status");  // screen readers: this is a status message
      host.setAttribute("aria-live", "polite");  // polite = read it when they are idle
      document.body.appendChild(host);  // add to the page
    }
    host.textContent = message;  // textContent never interprets HTML, so it is safe
    host.classList.add("is-on");  // fade in
    clearTimeout(toastTimer);  // a new message restarts the timer
    // fade out after 2.2 seconds
    toastTimer = setTimeout(() => host.classList.remove("is-on"), 2200);
  }  // end of: function toast(message)

  /* ---------- back to top ---------- */
  const toTop = document.createElement("button");  // created here, because it is useless without JavaScript
  toTop.type = "button";  // not a form submit button
  toTop.className = "to-top";  // for the CSS
  toTop.setAttribute("aria-label", "Back to top");  // the arrow alone means nothing to a screen reader
  toTop.textContent = "↑";  // the visible arrow
  toTop.hidden = true;  // hidden at the top of the page
  // glide, or jump for reduced motion
  toTop.addEventListener("click", () => window.scrollTo({ top: 0, behavior: reduceMotion.matches ? "auto" : "smooth" }));
  document.body.appendChild(toTop);  // add to the page
  // show it after 700px of scrolling
  window.addEventListener("scroll", () => { toTop.hidden = window.scrollY < 700; }, { passive: true });

  /* ---------- project filter chips ---------- */
  // the row of filter buttons
  const chipBar = document.getElementById("project-filter");
  if (chipBar) {  // home page only
    chipBar.hidden = false;  // hidden in the HTML, since it needs JavaScript
    // the buttons
    const chips = Array.from(chipBar.querySelectorAll("[data-filter]"));
    // the project cards
    const projects = Array.from(document.querySelectorAll(".work-list .project"));
    const selectChip = (chip, moveFocus = false) => {  // choose one; moveFocus is used by the keyboard
      if (!chip) return;  // nothing to select
      chips.forEach((item) => {  // update all buttons
        const selected = item === chip;  // is it the chosen one?
        // for screen readers and CSS
        item.setAttribute("aria-checked", String(selected));
        item.tabIndex = selected ? 0 : -1;  // only the chosen button is in the Tab order (roving tabindex)
      });
      const wanted = chip.dataset.filter;  // for example "go"
      projects.forEach((project) => {  // check each card
        // hide it unless "all", or its data-lang contains the language
        project.hidden = !(wanted === "all" || (project.dataset.lang || "").split(" ").includes(wanted));
      });
      if (moveFocus) chip.focus();  // the keyboard focus follows
    };  // end of: const selectChip = (chip, moveFocus = false)

    chipBar.addEventListener("click", (event) => {  // one listener for all buttons (event delegation)
      const chip = event.target.closest("[data-filter]");  // which button was hit?
      if (chip) selectChip(chip);  // clicks between the buttons are ignored
    });

    chipBar.addEventListener("keydown", (event) => {  // arrow keys, as in a normal radio group
      // the focused button
      const current = event.target.closest("[data-filter]");
      if (!current) return;  // none
      const index = chips.indexOf(current);  // its position
      let next = null;  // where to go
      // forward; % wraps to the start
      if (event.key === "ArrowRight" || event.key === "ArrowDown") next = chips[(index + 1) % chips.length];
      // back; adding the length avoids negative numbers
      else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = chips[(index - 1 + chips.length) % chips.length];
      else if (event.key === "Home") next = chips[0];  // first
      // last
      else if (event.key === "End") next = chips[chips.length - 1];
      if (!next) return;  // another key: leave it to the browser
      event.preventDefault();  // stop the page from scrolling
      selectChip(next, true);  // select it and move focus
    });  // end of: chipBar.addEventListener("keydown", (event)
  }  // end of: if (chipBar)

  /* ---------- project spotlight (red only, fine pointers) ---------- */
  // mouse users only
  if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
    // every card
    document.querySelectorAll(".work-list .project").forEach((project) => {
      project.addEventListener("pointermove", (event) => {  // pointer moves over it
        const rect = project.getBoundingClientRect();  // card position
        // x inside the card, for the CSS gradient
        project.style.setProperty("--spot-x", `${event.clientX - rect.left}px`);
        // y inside the card
        project.style.setProperty("--spot-y", `${event.clientY - rect.top}px`);
      });
      project.addEventListener("pointerleave", () => {  // pointer leaves
        project.style.removeProperty("--spot-x");  // back to the CSS default
        project.style.removeProperty("--spot-y");  // back to the CSS default
      });
    });  // end of: document.querySelectorAll(".work-list .project").forEach((pr
  }  // end of: if (window.matchMedia("(hover: hover) and (pointer: fine)").

  /* ---------- text scramble on heading hover (once per hover) ---------- */
  // needs hover and normal motion
  if (!reduceMotion.matches && window.matchMedia("(hover: hover)").matches) {
    const GLYPHS = "!<>-_\\/[]{}=+*^?#";  // characters used for the effect (\\ is one backslash)
    // all large headings
    document.querySelectorAll(".section-head h2, .page-head h1").forEach((heading) => {
      const nodes = [];  // pairs of [text node, original text]
      // visits only the text inside, so tags such as <br> survive
      const walker = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
      // collect every non-empty piece
      while (walker.nextNode()) { if (walker.currentNode.nodeValue.trim()) nodes.push([walker.currentNode, walker.currentNode.nodeValue]); }
      if (!nodes.length) return;  // empty heading
      // screen readers get the real title, not the noise
      heading.setAttribute("aria-label", heading.textContent.replace(/\s+/g, " ").trim());
      let running = false;  // prevents overlapping runs
      heading.addEventListener("pointerenter", () => {  // pointer enters
        if (running) return;  // already busy
        running = true;  // busy now
        const frames = 14;  // length of the effect in steps
        let frame = 0;  // current step
        const tick = () => {  // one step
          frame += 1;  // count
          nodes.forEach(([node, original]) => {  // [a, b] in the parameters unpacks the pair
            // letters left of the progress point are already correct
            node.nodeValue = original.split("").map((ch, i) => (ch === " " || ch === "\n" || i < (frame / frames) * original.length)
              // the others get a random character
              ? ch : GLYPHS[Math.floor(Math.random() * GLYPHS.length)]).join("");
          });
          if (frame < frames) setTimeout(tick, 32);  // next step in 32ms
          // finished: restore the exact text
          else { nodes.forEach(([node, original]) => { node.nodeValue = original; }); running = false; }
        };  // end of: const tick = ()
        tick();  // begin
      });  // end of: heading.addEventListener("pointerenter", ()
    });  // end of: document.querySelectorAll(".section-head h2, .page-head h1")
  }  // end of: if (!reduceMotion.matches && window.matchMedia("(hover: hove

  /* ---------- command palette (Ctrl/Cmd+K or /) ---------- */
  const home = (hash) => `${siteRoot}${hash}`;  // address of a section on the home page
  /* index.html is the single source for projects, experience and skills: the
     palette and terminal read it (this page, or one cached fetch of "/"). */
  let homeDocPromise;  // remembers the download, so it happens only once
  function homeDoc() {  // gives you the home page as a document
    // already on the home page: use it directly
    if (document.getElementById("community")) return Promise.resolve(document);
    homeDocPromise ||= fetch(siteRoot)  // ||= assigns only if empty; fetch downloads the page
      // text on success, error on something like 404
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(r.status))))
      // turn the HTML text into a searchable document, without showing it
      .then((html) => new DOMParser().parseFromString(html, "text/html"))
      // on failure forget it, so the next try starts fresh
      .catch(() => { homeDocPromise = null; return null; });
    return homeDocPromise;  // the same promise for everyone
  }
  // an element's text with all whitespace collapsed
  const clean = (el) => (el?.textContent || "").replace(/\s+/g, " ").trim();
  const PROJECTS = [];  // pairs of [name, address], filled by loadProjects
  const paletteItems = [  // everything the palette offers
    // "..." spreads this list into the outer one; pairs of name and anchor
    ...[["work", "#work"], ["experience", "#experience"], ["community", "#community"], ["skills", "#skills"], ["contact", "#contact"]]
      // each pair becomes an item: group, label and what to do
      .map(([name, hash]) => ({ group: "go to", label: name, run: () => { window.location.assign(home(hash)); } })),
    // other pages
    { group: "go to", label: "talks", run: () => window.location.assign(`${siteRoot}talks.html`) },
    // cv
    { group: "go to", label: "cv", run: () => window.location.assign(`${siteRoot}cv.html`) },
    // text version
    { group: "go to", label: "llms.txt (for ai)", run: () => window.location.assign(`${siteRoot}llms.txt`) },
    // flip the theme
    { group: "actions", label: "toggle theme", run: () => applyTheme(currentTheme() === "dark" ? "light" : "dark") },
    // copy the address and report the result
    { group: "actions", label: "copy email", run: async () => { const ok = await copyText(EMAIL); toast(ok ? `copied: ${EMAIL}` : `email: ${EMAIL}`); } },
    // noopener: the new tab cannot control this one
    { group: "actions", label: "book 30 minutes", run: () => window.open(CAL_URL, "_blank", "noopener") }
  ];  // end of: const paletteItems =

  /* fill PROJECTS (palette + terminal `open`) and the palette's social links from the home page */
  const loadProjects = () => homeDoc().then((doc) => {  // fills the lists from the home page
    if (!doc || PROJECTS.length) return;  // download failed, or already done
    // helper: add an item that opens a new tab
    const add = (group, label, url) => paletteItems.push({ group, label, run: () => window.open(url, "_blank", "noopener") });
    // every project title
    doc.querySelectorAll(".work-list .project h3 a").forEach((a) => {
      PROJECTS.push([clean(a), a.href]);  // for the terminal's "open"
      add("projects", clean(a), a.href);  // for the palette
    });
    // social links too
    doc.querySelectorAll("#contact .social").forEach((a) => add("elsewhere", clean(a.querySelector("b")).toLowerCase(), a.href));
  });  // end of: const loadProjects = () => homeDoc().then((doc)

  const fuzzy = (query, text) => {  // how well does text match the query? 0 = not at all
    if (!query) return 1;  // nothing typed: everything matches
    const q = query.toLowerCase();  // ignore upper and lower case
    const t = text.toLowerCase();  // same for the text
    if (t.includes(q)) return 100 - t.indexOf(q);  // contained as a whole: earlier is better
    let i = 0;  // number of letters found so far
    // letters in the right order, gaps allowed: "tgt" finds "toggle theme"
    for (const ch of t) { if (ch === q[i]) i += 1; if (i === q.length) return 1; }
    return 0;  // no match
  };  // end of: const fuzzy = (query, text)

  if (typeof HTMLDialogElement === "function") {  // only if the browser knows <dialog>
    const dialog = document.createElement("dialog");  // a native dialog handles focus and Esc for us
    dialog.className = "palette";  // for the CSS
    dialog.setAttribute("aria-label", "Command palette");  // its name for screen readers
    // static HTML without user input, so innerHTML is safe; the input follows the ARIA combobox pattern
    dialog.innerHTML = `
      <div class="palette-box">
        <label class="sr-only" for="palette-input">Search commands</label>
        <div class="palette-field"><span aria-hidden="true">$</span>
          <input id="palette-input" type="text" role="combobox" aria-expanded="true" aria-controls="palette-list" aria-autocomplete="list" autocomplete="off" spellcheck="false" placeholder="jump to… (esc to close)">
        </div>
        <ul id="palette-list" role="listbox" aria-label="Results"></ul>
        <p class="palette-hint">↑ ↓ to move · enter to run · esc to close</p>
      </div>`;
    document.body.appendChild(dialog);  // add it, still closed
    const input = dialog.querySelector("#palette-input");  // the search field
    const list = dialog.querySelector("#palette-list");  // the result list
    let results = [];  // items currently shown
    let active = 0;  // position of the highlighted one

    const paint = () => {  // rebuild the list
      results = paletteItems  // a chain: every step passes its result on
        // score each item
        .map((item) => ({ item, score: fuzzy(input.value.trim(), `${item.label} ${item.group}`) }))
        .filter((r) => r.score > 0)  // drop those that do not match
        .sort((a, b) => b.score - a.score)  // best first
        .map((r) => r.item);  // only the items again
      // keep the highlight inside the list
      active = Math.min(active, Math.max(0, results.length - 1));
      // swap all rows at once
      list.replaceChildren(...results.map((item, index) => {
        const li = document.createElement("li");  // one row
        li.id = `palette-opt-${index}`;  // id that the input points to below
        li.setAttribute("role", "option");  // role inside a listbox
        // highlighted or not
        li.setAttribute("aria-selected", String(index === active));
        const group = document.createElement("span");  // group name on the right
        group.textContent = item.group;  // as plain text
        li.append(item.label, group);  // append accepts text and elements
        li.addEventListener("click", () => run(item));  // mouse
        return li;  // map collects the rows
      }));  // end of: list.replaceChildren(...results.map((item, index)
      if (!results.length) {  // nothing found
        const li = document.createElement("li");  // one row to say so
        li.className = "palette-empty";  // grey style
        li.textContent = "no match";  // its text
        list.appendChild(li);  // add it
      }
      // tells screen readers which row is highlighted, while focus stays in the input
      input.setAttribute("aria-activedescendant", results.length ? `palette-opt-${active}` : "");
      // scroll it into view if needed
      list.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
    };  // end of: const paint = ()

    const run = (item) => { dialog.close(); item.run(); };  // close first, then act
    // reset, show, focus, then add projects once they have loaded
    const openPalette = () => { if (dialog.open) return; input.value = ""; active = 0; paint(); dialog.showModal(); input.focus(); loadProjects().then(() => { if (dialog.open) paint(); }); };

    // typing starts at the top again
    input.addEventListener("input", () => { active = 0; paint(); });
    input.addEventListener("keydown", (event) => {  // keys while typing
      // down, stopping at the last
      if (event.key === "ArrowDown") { event.preventDefault(); active = Math.min(results.length - 1, active + 1); paint(); }
      // up, stopping at the first
      else if (event.key === "ArrowUp") { event.preventDefault(); active = Math.max(0, active - 1); paint(); }
      // run the highlighted item
      else if (event.key === "Enter") { event.preventDefault(); if (results[active]) run(results[active]); }
    });
    // the dialog itself is only hit when clicking outside its box
    dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });

    // Mac users press cmd instead of ctrl
    const isApple = /macintosh|mac intel|mac ppc|mac68k/.test((navigator.userAgentData?.platform || navigator.platform || "").toLowerCase());
    const trigger = document.createElement("button");  // the header button
    trigger.type = "button";  // a plain button
    trigger.className = "palette-trigger";  // for the CSS
    // its name for screen readers
    trigger.setAttribute("aria-label", "Open command palette");
    // the matching key hint
    trigger.innerHTML = `<span aria-hidden="true">${isApple ? "cmd k" : "ctrl k"}</span>`;
    trigger.addEventListener("click", openPalette);  // same action as the shortcut
    themeToggle?.before(trigger);  // place it before the theme button

    document.addEventListener("keydown", (event) => {  // shortcuts work anywhere on the page
      // is the visitor typing in a field?
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || "") || document.activeElement?.isContentEditable;
      // Ctrl/Cmd+K always; "/" only when not typing
      if ((event.key.toLowerCase() === "k" && (event.ctrlKey || event.metaKey)) || (event.key === "/" && !typing && !event.ctrlKey && !event.metaKey)) {
        event.preventDefault();  // stops the browser's own shortcut
        if (dialog.open) dialog.close();  // the same key closes it
        else openPalette();  // or opens it
      }
    });
  }  // end of: if (typeof HTMLDialogElement === "function")

  /* ---------- footer terminal ---------- */
  const term = document.getElementById("term");  // the terminal window
  const termOut = document.getElementById("term-out");  // where output appears
  const termForm = document.getElementById("term-form");  // the form around the input
  const termInput = document.getElementById("term-input");  // the input

  if (term && termOut && termForm && termInput) {  // all parts are needed
    const history = [];  // commands typed so far
    let historyIndex = 0;  // position while browsing with the arrow keys

    // data-prompt from the HTML, or the default
    const termPrompt = term.dataset.prompt || "~/mithun $";
    // the prompt as safe HTML
    const promptHTML = `<span class='term-prompt'>${esc(termPrompt)}</span>`;

    function print(html, className = "term-line") {  // add one line; html must already be safe
      const line = document.createElement("div");  // new line
      line.className = className;  // its style
      line.innerHTML = html;  // interpreted as HTML
      termOut.appendChild(line);  // append it
      termOut.scrollTop = termOut.scrollHeight;  // scroll to the bottom
    }

    // finds web addresses, with or without https://
    const LINKS = /(https?:\/\/[^\s<]+|\b(?:github\.com|linkedin\.com|x\.com|instagram\.com|mastodon\.social|fossunited\.org|itsmithun06\.notion\.site|cal\.com)\/[^\s<]*)/g;
    function linkify(html) {  // make them clickable
      return html.replace(LINKS, (url) => {  // replace each match with the function's result
        // add https:// if missing
        const href = /^https?:/.test(url) ? url : `https://${url}`;
        // a link in a new tab
        return `<a href="${href}" target="_blank" rel="noopener">${url}</a>`;
      });
    }

    // the safe way to print
    function text(value, className = "term-line term-out-text") {
      print(linkify(esc(value)), className);  // escape first, then add links
    }

    function echo(command) {  // repeat what was typed
      // prompt plus the escaped command
      print(`${promptHTML} <span class="term-cmd">${esc(command)}</span>`);
    }

    function blank() {  // an empty line
      print("&nbsp;", "term-line");  // a non-breaking space gives the line its height
    }

    function help() {  // built from CMD_TABLE, so it is always complete
      print("<span class='term-ok'>shell help</span>");  // title
      // divider
      print("<span class='term-dim'>──────────────────────────────────────────────</span>");
      CMD_TABLE.forEach((cmd) => {  // one row per command
        // "help / ?"
        const key = cmd.alias ? `${cmd.name} / ${cmd.alias}` : cmd.name;
        print(  // print the row
          // padEnd fills up with spaces, lining up the columns
          `<span class="term-help-key">${key.padEnd(19, " ")}</span><span class="term-help-val">${cmd.help}</span>`
        );
      });
      // tips
      print("<span class='term-dim'>tip: ↑ / ↓ history · tab completes · ctrl+c clears input</span>");
    }  // end of: function help()

    const files = {  // a pretend file system: name to lines
      "welcome.txt": [  // used by "cat"
        "welcome to my portfolio.",  // line
        // line
        "AI-assisted, human-reviewed HTML, CSS and JavaScript. no framework.",
        // line
        "dark-first, dot-grid, red / white / black, terminal in the footer."
      ],
      "about.txt": [  // also used by "about" and "whoami"
        // line
        "Sophomore CSE Undergraduate · MSEC | BS Data Science & Applications (Foundational Level) · IITM | FOSS/Linux Enthusiast | Student Developer",
        // line
        "currently: Technical Consultant at Upfinity; FOSS United Chennai.",
        "aiming at building open-source tools in public."  // line
      ],
      "contact.txt": [  // also used by "contact"
        `email     ${EMAIL}`,  // address from the constant
        "location  Chennai, India · IST (UTC+05:30)",  // line
        `book      ${CAL_URL.replace(/^https?:\/\//, "")}`  // without the https:// part
      ],
      ".zshrc": [  // a joke config file
        "export EDITOR=nvim",  // line
        "export PAGER=less",  // line
        "alias ll='ls -la'",  // line
        "alias gs='git status'",  // line
        "alias ..='cd ..'",  // line
        "setopt autocd",  // line
        "# red, white, black. nothing else."  // line
      ]  // end of: ".zshrc":
    };  // end of: const files =

    const CMD_TABLE = [  // every command: name, help text, and the function to run. To add one, add a row.
      // alias = second name
      { name: "help", alias: "?", help: "this page", run: () => help() },
      // first line of the bio
      { name: "whoami", help: "one-line identity", run: () => text(files["about.txt"][0], "term-line term-ok") },
      // all lines of the bio
      { name: "about", help: "the short bio", run: () => files["about.txt"].forEach((line) => text(line)) },
      // reads the project cards from the home page
      { name: "projects", help: "things I have shipped", run: async () => { const doc = await homeDoc(); if (!doc) { text("projects: could not read the home page", "term-line term-dim"); return; } doc.querySelectorAll(".work-list .project").forEach((p) => text(`${clean(p.querySelector("h3")).padEnd(36, " ")} ${clean(p.querySelector(".project-meta"))}`)); text("run: open PROJECT / talks / cv", "term-line term-dim"); } },
      // "ls -la" shows a longer, pretend listing
      { name: "ls", help: "files in this directory", run: (arg) => { if (arg === "-la") { text("drwxr-xr-x  mithun  portfolio"); text("-rw-r--r--  mithun  welcome.txt"); text("-rw-r--r--  mithun  about.txt"); text("-rw-r--r--  mithun  contact.txt"); text("-rw-r--r--  mithun  .zshrc"); text("-rw-r--r--  mithun  talks.html"); } else { listFiles(); } } },
      // hasOwn makes sure only real entries count, not built-in object properties
      { name: "cat", help: "read a file (try .zshrc)", run: (arg) => { if (!arg) { text("usage: cat <file>", "term-line term-dim"); return; } const key = arg.toLowerCase(), file = Object.hasOwn(files, key) && files[key]; if (file) file.forEach((line) => text(line)); else text(`cat: ${arg}: No such file or directory`, "term-line term-dim"); } },
      // a fixed path
      { name: "pwd", help: "print working directory", run: () => text("/home/mithun/portfolio") },
      // regular expressions accept "talks" and "talks.html"
      { name: "cd", help: "move to a page", run: (arg) => { if (!arg || arg === "~" || arg === ".") { text("/home/mithun/portfolio"); } else if (/^talks(\.html)?$/.test(arg)) { text("opening talks.html …", "term-line term-dim"); window.location.assign(`${siteRoot}talks.html`); } else if (/^cv(\.html)?$/.test(arg)) { text("opening cv.html …", "term-line term-dim"); window.location.assign(`${siteRoot}cv.html`); } else { text(`cd: no such file or directory: ${arg}`, "term-line term-dim"); } } },
      // goes to the page
      { name: "talks", help: "open the talks page", run: () => { text("opening talks.html …", "term-line term-dim"); window.location.assign(`${siteRoot}talks.html`); } },
      // goes to the page
      { name: "cv", help: "open the cv", run: () => { text("opening cv.html …", "term-line term-dim"); window.location.assign(`${siteRoot}cv.html`); } },
      // goes to the file
      { name: "llms", help: "plain-text summary for ai", run: () => { text("opening llms.txt …", "term-line term-dim"); window.location.assign(`${siteRoot}llms.txt`); } },
      // without a word it toggles; otherwise it must be dark or light
      { name: "theme", help: "toggle or set the theme", run: (arg) => { const wanted = arg.toLowerCase(); if (wanted && !isTheme(wanted)) { text("usage: theme [dark|light]", "term-line term-dim"); return; } const next = wanted || (currentTheme() === "dark" ? "light" : "dark"); applyTheme(next); text(`theme → ${next}`); } },
      // finds a project by the start or any part of its name
      { name: "open", help: "open a project (try: open ditch)", run: async (arg) => { if (!arg) { text("usage: open PROJECT   (try: open ditch)", "term-line term-dim"); return; } await loadProjects(); const hit = PROJECTS.find(([name]) => name.startsWith(arg.toLowerCase()) || name.includes(arg.toLowerCase())); if (!hit) { text(`open: no project matches ${arg}`, "term-line term-dim"); return; } text(`opening ${hit[1]} …`, "term-line term-dim"); window.open(hit[1], "_blank", "noopener"); } },
      // one line per skill; certificates are left out as too long
      { name: "skills", help: "languages and tools", run: async () => { const doc = await homeDoc(); if (!doc) { text("skills: could not read the home page", "term-line term-dim"); return; } doc.querySelectorAll("#skills .skill").forEach((row) => { if (row.querySelector("dt").textContent !== "certs") text(`${clean(row.querySelector("dt")).padEnd(12, " ")}${[...row.querySelectorAll("dd .line")].map(clean).join(", ") || clean(row.querySelector("dd"))}`); }); } },
      // several steps, so written over more lines
      { name: "experience", help: "the short log", run: async () => {
          const doc = await homeDoc();  // wait for the home page data
          // could not load
          if (!doc) { text("experience: could not read the home page", "term-line term-dim"); return; }
          text("where I work and study:");  // heading
          // date column, then the title
          doc.querySelectorAll("#experience .edu-item").forEach((item) => text(`${clean(item.querySelector("time")).padEnd(18, " ")}${clean(item.querySelector("b"))}`));
          blank();  // empty line
          text("community (newest first):");  // heading
          // date column, then the title
          doc.querySelectorAll("#community .timeline li").forEach((li) => text(`${clean(li.querySelector(".when")).padEnd(18, " ")}${clean(li.querySelector("h3"))}`));
        } },
      // then() runs once copying has finished
      { name: "email", help: "copy my email address", run: () => { copyText(EMAIL).then((ok) => { text(ok ? `copied: ${EMAIL}` : `email: ${EMAIL}`, ok ? "term-line term-ok" : "term-line term-out-text"); }); } },
      // prints the pretend file
      { name: "contact", help: "email, location, booking", run: () => files["contact.txt"].forEach((line) => text(line)) },
      // names and shortened addresses
      { name: "socials", help: "where else to find me", run: async () => { const doc = await homeDoc(); if (!doc) { text("socials: could not read the home page", "term-line term-dim"); return; } doc.querySelectorAll("#contact .social").forEach((a) => text(`${clean(a.querySelector("b")).toLowerCase().padEnd(11, " ")} ${a.href.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}`)); } },
      // ASCII art; \\ in a string is one backslash
      { name: "neofetch", help: "system + person info", run: () => { [ "   __  __ ____", "  |  \\/  / ___|", "  | |\\/| \\___ \\", "  | |  | |___) |", "  |_|  |_|____/", "", "  mithun", "  ----------------", "  OS        Chennai, India (IST +05:30)", "  Shell     zsh + JetBrains Mono", "  WM        whatever tiling setup works", "  Editor    nvim", "  Focus     FOSS · Linux · DevOps", "  Status    learning in public" ].forEach((line) => text(line, "term-line term-out-text")); } },
      // the current time in India
      { name: "date", help: "current time in IST", run: () => text(new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "medium" }).format(new Date()) + " IST") },
      // numbered list
      { name: "history", help: "commands from this session", run: () => { if (!history.length) text("no commands yet", "term-line term-dim"); else history.forEach((item, index) => text(`${String(index + 1).padStart(3, " ")}  ${item}`)); } },
      // removes all lines
      { name: "clear", help: "clear the screen", run: () => termOut.replaceChildren() },
      // harmless
      { name: "exit", help: "exit 0", run: () => { text("exit 0"); text("logout", "term-line term-dim"); } },
      // joke
      { name: "sudo", help: "permission denied, politely", run: () => text("mithun is not in the sudoers file. This incident will be reported.", "term-line term-dim") },
      // joke
      { name: "rm", help: "nice try", run: () => text("nice try.", "term-line term-dim") },
      // prints what follows
      { name: "echo", help: "print text", run: (arg) => text(arg) },
      // joke system name
      { name: "uname", help: "kernel-ish output", run: () => text("Linux portfolio 6.x-zen #1 SMP PREEMPT_DYNAMIC x86_64 GNU/Linux") },
    ];  // end of: const CMD_TABLE =
    // all names and aliases for Tab; Set removes duplicates
    const COMMANDS = [...new Set(CMD_TABLE.flatMap((c) => [c.name, c.alias].filter(Boolean)))];

    function listFiles() {  // plain "ls"
      // the pretend files
      text("welcome.txt   about.txt   contact.txt   .zshrc");
    }

    function run(raw) {  // understand and run one line
      const input = raw.trim();  // remove outer spaces
      if (!input) return;  // nothing typed

      const [command, ...args] = input.split(/\s+/);  // first word is the command, the rest are arguments
      const cmd = command.toLowerCase();  // upper or lower case does not matter
      const arg = args.join(" ");  // the arguments as one text again

      // look it up by name or alias
      const match = CMD_TABLE.find((c) => c.name === cmd || c.alias === cmd);
      if (match) {  // found
        match.run(arg);  // run it
      } else {  // unknown
        // say so
        text(`command not found: ${input}`, "term-line term-dim");
        // and help
        text("type 'help' for the list of commands.", "term-line term-dim");
      }
    }  // end of: function run(raw)

    termForm.addEventListener("submit", (event) => {  // Enter submits the form
      event.preventDefault();  // do not reload the page
      const value = termInput.value.trim();  // the text
      if (!value) return;  // nothing typed
      echo(value);  // show it
      history.push(value);  // remember it
      historyIndex = history.length;  // one past the newest
      termInput.value = "";  // empty the input
      run(value);  // run it
    });  // end of: termForm.addEventListener("submit", (event)

    termInput.addEventListener("keydown", (event) => {  // special keys
      if (event.key === "ArrowUp") {  // previous command
        event.preventDefault();  // the cursor would jump otherwise
        if (historyIndex > 0) {  // is there an older one?
          historyIndex -= 1;  // go back
          termInput.value = history[historyIndex];  // show it
        }
      } else if (event.key === "ArrowDown") {  // next command
        event.preventDefault();  // same reason
        if (historyIndex < history.length - 1) {  // is there a newer one?
          historyIndex += 1;  // go forward
          termInput.value = history[historyIndex];  // show it
        } else {  // past the newest
          historyIndex = history.length;  // reset
          termInput.value = "";  // empty line
        }
      } else if (event.key === "l" && event.ctrlKey) {  // Ctrl+L
        event.preventDefault();  // the browser would focus the address bar
        termOut.replaceChildren();  // clear the screen
      // Ctrl+C, unless text is selected (then it means copy)
      } else if (event.key === "c" && event.ctrlKey && !window.getSelection()?.toString()) {
        event.preventDefault();  // handled here
        echo(`${termInput.value}^C`);  // like a real shell
        termInput.value = "";  // empty the input
      } else if (event.key === "Tab" && !event.shiftKey) {  // Tab completes; Shift+Tab still moves focus
        const value = termInput.value;  // current text
        if (!value.trim()) return;  // empty: let Tab move on
        const parts = value.split(/\s+/);  // words
        // the unfinished word
        const last = parts[parts.length - 1].toLowerCase();
        const pool = parts.length === 1  // what could it be? Nested ternaries, read top to bottom:
          ? COMMANDS  // first word: a command
          // after "cat": a file
          : parts[0].toLowerCase() === "cat" ? Object.keys(files)
          // after "open": a project
          : parts[0].toLowerCase() === "open" ? PROJECTS.map(([name]) => name)
          // after "theme": dark or light; otherwise nothing
          : parts[0].toLowerCase() === "theme" ? ["dark", "light"] : [];
        // those that begin with it
        const matches = pool.filter((name) => name.toLowerCase().startsWith(last));
        /* nothing to complete: let Tab move focus, so keyboard users are never trapped */
        // no match, or already complete: stop here
        if (!matches.length || (matches.length === 1 && parts.length > 1 && matches[0].toLowerCase() === last)) return;
        event.preventDefault();  // now Tab belongs to us
        if (matches.length === 1) {  // exactly one
          parts[parts.length - 1] = matches[0];  // complete it
          // plus a space after a command
          termInput.value = parts.join(" ") + (parts.length === 1 ? " " : "");
        } else if (matches.length > 1) {  // several
          text(matches.join("   "), "term-line term-dim");  // list them
          let prefix = matches[0];  // find the longest beginning they share
          // shorten until every match starts with it
          matches.forEach((m) => { while (!m.toLowerCase().startsWith(prefix.toLowerCase())) prefix = prefix.slice(0, -1); });
          parts[parts.length - 1] = prefix;  // fill in that much
          termInput.value = parts.join(" ");  // show it
        }
      }  // end of: } else if (event.key === "Tab" && !event.shiftKey)
    });  // end of: termInput.addEventListener("keydown", (event)

    // load names early, once, so Tab knows them
    termInput.addEventListener("focus", () => { loadProjects(); }, { once: true });

    term.addEventListener("click", (event) => {  // a click anywhere focuses the input
      if (event.target.closest("a")) return;  // but not on links
      if (window.getSelection()?.toString()) return;  // or while selecting text
      termInput.focus();  // focus
    });

    /* Replace the “last login” timestamp without touching the rest of the log. */
    // the "Last login" line
    const loginLine = termOut.querySelector("[data-last-login]");
    if (loginLine) {  // if present
      const stamp = new Intl.DateTimeFormat("en-IN", {  // current date and time
        timeZone: "Asia/Kolkata",  // in India
        dateStyle: "medium",  // like 27 Dec 2026
        timeStyle: "short"  // like 8:15 pm
      }).format(new Date());  // of right now
      // write it
      loginLine.textContent = `Last login: ${stamp} IST on ttys001`;
    }
  }  // end of: if (term && termOut && termForm && termInput)
})();
