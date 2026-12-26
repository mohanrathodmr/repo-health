/* RepoHealth motion layer.
   Engine: Anime.js v4 via CDN (MIT, Julian Garnier). If the CDN is
   unreachable, every effect falls back to the Web Animations API, and
   if this module itself fails, the inline reveal in index.html still
   shows all content. Patterns (spotlight cards, border beam, bento
   stagger, animated headline) are original recreations inspired by
   Magic UI / Motion Primitives (MIT), React Bits (MIT + Commons
   Clause) and Aceternity UI (own licence) — no component code copied.
   See DESIGN.md for tokens, motion rules and licence notes. */

const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const finePointer = matchMedia("(pointer: fine)").matches;

/* Spotlight cards: pointer position feeds CSS custom properties. */
if (finePointer && !reduced) {
  document.querySelectorAll(".feature, .panel, .stat, .formula-card").forEach((card) => {
    card.classList.add("spotlight");
    card.addEventListener("pointermove", (e) => {
      const r = card.getBoundingClientRect();
      card.style.setProperty("--mx", `${e.clientX - r.left}px`);
      card.style.setProperty("--my", `${e.clientY - r.top}px`);
    });
  });
}

if (!reduced) {
  /* Animated headline: split into words, blur-rise with stagger.
     The h2 keeps a plain aria-label; word spans are aria-hidden. */
  const title = document.querySelector(".hero-title");
  if (title && !title.dataset.split) {
    title.dataset.split = "1";
    title.setAttribute("aria-label", title.innerHTML.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim());
    const walk = (node) => {
      [...node.childNodes].forEach((child) => {
        if (child.nodeType === 3) {
          const frag = document.createDocumentFragment();
          child.textContent.split(/(\s+)/).forEach((part) => {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.append(" "); return; }
            const s = document.createElement("span");
            s.className = "word"; s.setAttribute("aria-hidden", "true");
            s.textContent = part; frag.append(s);
          });
          child.replaceWith(frag);
        } else if (child.nodeType === 1 && child.tagName !== "BR") walk(child);
      });
    };
    walk(title);
  }

  const words = document.querySelectorAll(".hero-title .word");
  const chips = document.querySelectorAll(".dial-chip");

  let heroDone = false;
  setTimeout(() => { heroDone = true; [...words, ...chips].forEach((el) => {
    el.getAnimations?.().forEach((a) => { try { a.finish(); } catch {} });
    el.style.opacity = "1"; el.style.transform = "none"; el.style.filter = "none";
  }); }, 2600);

  const fallback = () => {
    words.forEach((w, i) => w.animate(
      [{ opacity: 0, transform: "translateY(46px)", filter: "blur(10px)" },
       { opacity: 1, transform: "none", filter: "blur(0)" }],
      { duration: 900, delay: 120 + i * 110, easing: "cubic-bezier(.22,1,.36,1)", fill: "backwards" }));
    chips.forEach((c, i) => c.animate(
      [{ opacity: 0, scale: .6 }, { opacity: 1, scale: 1 }],
      { duration: 700, delay: 650 + i * 120, easing: "cubic-bezier(.34,1.56,.64,1)", fill: "backwards" }));
  };

  /* Bento / list stagger: when a group enters, its cards rise in
     sequence. The base .reveal transition is disabled for these so
     Anime.js (or WAAPI) owns the motion. */
  const groups = [".feature-grid", ".method-rows", ".numbers-grid", ".formula-grid"];
  const staggerIn = (items, animate, stagger) => {
    items.forEach((el) => { el.style.transition = "none"; el.classList.add("in"); });
    if (animate) {
      animate(items, {
        opacity: [0, 1], translateY: [38, 0], scale: [.985, 1],
        duration: 850, delay: stagger(90), ease: "outExpo",
      });
    } else {
      items.forEach((el, i) => el.animate(
        [{ opacity: 0, transform: "translateY(38px) scale(.985)" },
         { opacity: 1, transform: "none" }],
        { duration: 850, delay: i * 90, easing: "cubic-bezier(.22,1,.36,1)", fill: "backwards" }));
    }
  };

  let anime = null;
  try {
    anime = await import("https://esm.sh/animejs@4");
    document.documentElement.classList.add("anime-on");
  } catch { /* CDN fallback: WAAPI below */ }

  if (anime?.animate) {
    const { animate, stagger } = anime;
    if (!heroDone) animate(words, {
      opacity: [0, 1], translateY: [46, 0], filter: ["blur(10px)", "blur(0px)"],
      duration: 950, delay: stagger(110, { start: 120 }), ease: "outExpo",
    });
    if (!heroDone) animate(chips, {
      opacity: [0, 1], scale: [.6, 1],
      duration: 800, delay: stagger(120, { start: 650 }),
      ease: "outBack(1.7)",
    });
    /* Spring press on primary buttons (Motion-style micro-interaction). */
    document.querySelectorAll(".btn-lime").forEach((btn) => {
      btn.addEventListener("pointerdown", () =>
        animate(btn, { scale: .96, duration: 160, ease: "outQuad" }));
      btn.addEventListener("pointerup", () =>
        animate(btn, { scale: 1, duration: 650, ease: "outElastic(1,.55)" }));
      btn.addEventListener("pointerleave", () =>
        animate(btn, { scale: 1, duration: 400, ease: "outQuad" }));
    });
    var runStagger = (items) => staggerIn(items, animate, stagger);
  } else if (!heroDone) {
    fallback();
    var runStagger = (items) => staggerIn(items, null, null);
  } else {
    var runStagger = (items) => staggerIn(items, null, null);
  }

  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      const items = [...e.target.querySelectorAll(":scope > .reveal")];
      if (items.length) runStagger(items);
    });
  }, { threshold: 0.15 });
  groups.forEach((sel) => document.querySelectorAll(sel).forEach((g) => io.observe(g)));
}
