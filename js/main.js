/* Joma Echavez — portfolio interactions */
(() => {
  "use strict";

  const TIMEZONE = "Asia/Manila";
  const CLOCK_INTERVAL_MS = 15000;
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const hasGsap = typeof window.gsap !== "undefined" && typeof window.ScrollTrigger !== "undefined";

  if (prefersReducedMotion) document.documentElement.classList.add("reduced");

  /* ---------- Live local clock ---------- */
  function startClock() {
    const el = document.getElementById("clock");
    if (!el) return;
    const fmt = new Intl.DateTimeFormat("en-GB", { timeZone: TIMEZONE, hour: "2-digit", minute: "2-digit" });
    const tick = () => { el.textContent = fmt.format(new Date()); };
    tick();
    setInterval(tick, CLOCK_INTERVAL_MS);
  }

  /* ---------- Split statement into words (no innerHTML) ---------- */
  function splitWords(el) {
    const words = el.textContent.trim().split(/\s+/);
    el.textContent = "";
    return words.map((word, idx) => {
      const span = document.createElement("span");
      span.className = "w";
      span.textContent = word;
      el.appendChild(span);
      if (idx < words.length - 1) el.appendChild(document.createTextNode(" "));
      return span;
    });
  }

  /* ---------- Build list hover preview ---------- */
  function initBuildPreview() {
    const preview = document.querySelector(".build-preview");
    const inner = preview && preview.querySelector(".build-preview__inner");
    if (!preview || !inner || !window.matchMedia("(hover: hover)").matches) return;

    let x = 0, y = 0, cx = 0, cy = 0, raf = 0;
    // Scrolling can move rows out from under a still cursor without firing
    // mouseleave, so while the preview is up we check every frame.
    const follow = () => {
      const under = document.elementFromPoint(x, y);
      if (!under || !under.closest(".build")) { hide(); return; }
      cx += (x - cx) * 0.18;
      cy += (y - cy) * 0.18;
      preview.style.left = `${cx}px`;
      preview.style.top = `${cy}px`;
      raf = requestAnimationFrame(follow);
    };

    document.querySelectorAll(".build").forEach((row) => {
      row.addEventListener("mouseenter", (e) => {
        const img = row.dataset.img;
        inner.classList.toggle("tile", !img);
        inner.style.backgroundImage = img ? `url("${img}")` : "";
        inner.textContent = img ? "" : (row.dataset.tile || "");
        x = cx = e.clientX; y = cy = e.clientY;
        preview.classList.add("is-on");
        if (!raf) raf = requestAnimationFrame(follow);
      });
      row.addEventListener("mousemove", (e) => { x = e.clientX; y = e.clientY; });
      row.addEventListener("mouseleave", hide);
    });

    function hide() {
      preview.classList.remove("is-on");
      cancelAnimationFrame(raf);
      raf = 0;
    }
  }

  /* ---------- Avatar scene: attacked from behind by the agents ----------
     Beats: someone runs past behind him, he looks; another runs the other way, he looks again;
     then the whole agent team rushes in from the back, slams him into the glass, the screen
     cracks, and his shocked face slides slowly down while the agents keep pushing.
     Driven by scroll, not time. */
  const AGENTS = ["polaris", "sol", "coach", "julia-s", "hermes", "vega", "orion", "rigel", "codex",
    "vidfactory", "n8n-crew", "ollama", "atlas", "mercedes", "mosh", "lyra", "julia", "oreo",
    "jessiejay", "abby", "pixel"];
  const SVG_NS = "http://www.w3.org/2000/svg";
  const SCENE_END_HOLD_S = 0.8;
  // Desktop gives the flip its own stretch of scroll: the CSS adds 100vh (--flip-room) under the
  // last card, so the body's bottom sits 200% down the viewport when the stack is done.
  const DESKTOP_MQ = "(min-width: 761px)";
  const FLIP_START = "bottom 200%";
  const FLIP_END = "bottom 90%";
  const FLIP_HALF = "bottom 145%";          // halfway through the flip: the card is edge-on
  const sceneEnd = () => (window.matchMedia(DESKTOP_MQ).matches ? FLIP_START : "bottom 95%");              // a beat of stillness after the slide, before the card turns over
  const IMPACT = { x: 150, y: 118 };          // forehead on the glass, in the crack's 300×400 space
  const SWARM_ORIGIN = { x: 50, y: 36 };      // vanishing point behind his head, % of the card

  // Small seeded random so the swarm and crack look the same on every visit
  function seededRandom(seed) {
    let t = seed;
    return () => { t = (t * 16807) % 2147483647; return (t - 1) / 2147483646; };
  }

  function makeEl(tag, className, parent) {
    const el = document.createElement(tag);
    el.className = className;
    parent.appendChild(el);
    return el;
  }

  function makeAgent(name, parent, extraClass) {
    const el = makeEl("span", `agent ${extraClass || ""}`.trim(), parent);
    const img = makeEl("img", "", el);
    img.src = `assets/img/agents/${name}.webp`;
    img.alt = "";
    img.decoding = "async";
    return el;
  }

  /* Swarm: each agent gets a resting spot around and behind his head; bigger = nearer */
  function buildSwarm(back) {
    const rand = seededRandom(7);
    return AGENTS.map((name, i) => {
      const el = makeAgent(name, back);
      const angle = (i / AGENTS.length) * Math.PI * 2 + rand() * 0.5;
      const reach = 0.42 + rand() * 0.3;                   // far enough out to be seen around his head
      const size = 26 + rand() * 18;                       // width, % of the card
      const cx = 50 + Math.cos(angle) * reach * 95;
      const cy = 38 + Math.sin(angle) * reach * 75;
      el.style.width = `${size}%`;
      el.style.left = `${cx - size / 2}%`;
      el.style.top = `${cy - (size * 0.75) / 2}%`;         // card is 3:4, so height % = width % × ¾
      el.style.zIndex = String(Math.round(size));
      // Offsets that put the agent back at the vanishing point, as a % of its own size
      el.dataset.fromX = String(((SWARM_ORIGIN.x - cx) / size) * 100);
      el.dataset.fromY = String(((SWARM_ORIGIN.y - cy) / (size * 0.75)) * 100);
      el.dataset.spin = String((rand() > 0.5 ? 1 : -1) * (40 + rand() * 40));
      return el;
    });
  }

  /* Crack: jagged rays from the impact point plus broken rings, drawn with stroke-dashoffset */
  function buildCrack(glass) {
    const rand = seededRandom(23);
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("class", "scene__crack");
    svg.setAttribute("viewBox", "0 0 300 400");
    svg.setAttribute("preserveAspectRatio", "none");
    const addPath = (d, stroke, width) => {
      const path = document.createElementNS(SVG_NS, "path");
      path.setAttribute("d", d);
      path.setAttribute("pathLength", "1");
      path.setAttribute("stroke", stroke);
      path.setAttribute("stroke-width", String(width));
      svg.appendChild(path);
      return path;
    };
    const lines = [];
    const RAYS = 14;
    for (let i = 0; i < RAYS; i += 1) {
      const angle = (i / RAYS) * Math.PI * 2 + rand() * 0.4;
      let x = IMPACT.x, y = IMPACT.y, d = `M${x} ${y}`;
      const steps = 4 + Math.floor(rand() * 3);
      for (let k = 0; k < steps; k += 1) {
        const len = 18 + rand() * 34;
        const a = angle + (rand() - 0.5) * 0.7;
        x += Math.cos(a) * len; y += Math.sin(a) * len;
        d += ` L${x.toFixed(1)} ${y.toFixed(1)}`;
      }
      lines.push(d);
    }
    [22, 46, 78].forEach((r) => {
      const a0 = rand() * Math.PI * 2;
      const arc = Math.PI * (0.5 + rand() * 0.6);
      let d = "";
      for (let k = 0; k <= 6; k += 1) {
        const a = a0 + (arc * k) / 6;
        const rr = r + (rand() - 0.5) * 8;
        d += `${k ? " L" : "M"}${(IMPACT.x + Math.cos(a) * rr).toFixed(1)} ${(IMPACT.y + Math.sin(a) * rr * 1.1).toFixed(1)}`;
      }
      lines.push(d);
    });
    const shadows = lines.map((d) => addPath(d, "rgba(0,0,0,.5)", 3.6));
    const cracks = lines.map((d) => addPath(d, "rgba(255,255,255,.9)", 1.7));
    glass.appendChild(svg);
    return [...shadows, ...cracks];
  }

  function buildScene(photo) {
    const back = makeEl("span", "scene__back", photo);
    photo.insertBefore(back, photo.firstChild);
    const glass = makeEl("span", "scene__glass", photo);
    return {
      runners: [makeAgent("hermes", back, "agent--runner"), makeAgent("pixel", back, "agent--runner")],
      swarm: buildSwarm(back),
      smudge: makeEl("span", "scene__smudge", glass),
      crack: buildCrack(glass),
      flash: makeEl("span", "scene__flash", photo),
    };
  }

  /* Look-around beats: a runner crosses behind him and he turns to follow it */
  function addRunnerBeat(tl, gsap, runner, at, toRight, poses, lookPose) {
    const fromX = toRight ? 0 : 520;
    tl.set(runner, { left: "-30%", top: "20%", width: "26%", xPercent: fromX, opacity: 1, scaleX: toRight ? -1 : 1 }, at)
      .to(runner, { xPercent: 520 - fromX, duration: 1.6, ease: "none" }, at)
      .to(runner, { y: -6, duration: 0.2, ease: "sine.inOut", yoyo: true, repeat: 7 }, at)
      .set(runner, { opacity: 0 }, at + 1.6);
    swapPose(tl, gsap, poses, lookPose, at + 0.45);
    swapPose(tl, gsap, poses, poses.front, at + 1.65);
  }

  // Every pose shares the same body, so an instant swap reads as only the head turning
  // (a crossfade would briefly show two heads at once)
  function swapPose(tl, gsap, poses, show, at) {
    const others = [poses.front, poses.side, poses.sideR, poses.shock].filter((p) => p !== show);
    tl.set(show, { opacity: 1 }, at).set(others, { opacity: 0 }, at);
  }

  /* The rush, the impact and the slow slide down the cracked glass */
  function addAttackBeats(tl, gsap, scene, poses, at) {
    const actor = ".hero__actor";
    const card = "[data-hero-card]";
    const rushStagger = { each: 0.045, from: "edges" };
    tl.to(scene.swarm, { opacity: 1, duration: 0.35, stagger: rushStagger }, at)
      .to(scene.swarm, {
      xPercent: 0, yPercent: 0, scale: 1, rotationY: (i, el) => Number(el.dataset.spin) * 0.25, rotationX: 8,
      duration: 1.1, ease: "power2.in", stagger: rushStagger,
    }, at);
    const hit = at + 1.25;
    tl.to(actor, { scale: 1.3, y: "-4%", duration: 0.2, ease: "power3.in" }, hit - 0.2);
    swapPose(tl, gsap, poses, poses.shock, hit - 0.12);
    tl.to(scene.flash, { opacity: 1, duration: 0.05 }, hit)
      .to(scene.flash, { opacity: 0, duration: 0.5, ease: "power2.out" }, hit + 0.05)
      .to(card, { keyframes: { xPercent: [0, -4, 3.5, -2.6, 1.7, -0.9, 0] }, duration: 0.45, ease: "none" }, hit)
      .to(scene.crack, { strokeDashoffset: 0, duration: 0.35, ease: "power3.out", stagger: 0.012 }, hit)
      .to(actor, { scaleX: 1.36, scaleY: 1.26, duration: 0.25, ease: "power2.out" }, hit)   // face squashed on the glass
      .to(scene.swarm, { scale: 1.12, duration: 0.25, ease: "power2.out" }, hit);
    const slide = hit + 0.6;
    const SLIDE_S = 3.6;
    tl.set(scene.smudge, { opacity: 1 }, slide)
      .fromTo(scene.smudge, { scaleY: 0, transformOrigin: "50% 0%" }, { scaleY: 1, duration: SLIDE_S, ease: "sine.inOut" }, slide)
      .to(actor, { y: "58%", rotation: 5, duration: SLIDE_S, ease: "sine.inOut" }, slide)
      .to(scene.swarm, { scale: 1.28, yPercent: 18, duration: SLIDE_S, ease: "power1.in" }, slide)
      .to(scene.swarm, { rotationZ: "+=6", duration: 0.35, ease: "sine.inOut", stagger: { each: 0.03, yoyo: true, repeat: 9 } }, slide);
    return slide + SLIDE_S;
  }

  function resetScene(tl, scene, poses) {
    tl.set(".hero__actor", { scale: 1, scaleX: 1, scaleY: 1, y: 0, rotation: 0, transformOrigin: "50% 28%" }, 0)
      .set([poses.side, poses.sideR, poses.shock], { opacity: 0 }, 0)
      .set(poses.front, { opacity: 1 }, 0)
      .set(scene.swarm, {
        opacity: 0, scale: 0.12, rotationX: 0, rotationZ: 0,
        xPercent: (i, el) => Number(el.dataset.fromX), yPercent: (i, el) => Number(el.dataset.fromY),
        rotationY: (i, el) => Number(el.dataset.spin),
      }, 0)
      .set(scene.runners, { opacity: 0, y: 0 }, 0)
      .set(scene.crack, { strokeDasharray: 1, strokeDashoffset: 1 }, 0)
      .set(scene.smudge, { opacity: 0, scaleY: 0 }, 0);
  }

  function initAttackScene(gsap) {
    const photo = document.querySelector(".hero__photo");
    if (!photo) return null;
    const poses = {
      front: photo.querySelector(".pose--front"), side: photo.querySelector(".pose--side"),
      sideR: photo.querySelector(".pose--side-r"), shock: photo.querySelector(".pose--shock"),
    };
    if (!poses.front || !poses.side || !poses.sideR || !poses.shock) return null;
    const scene = buildScene(photo);
    const tl = gsap.timeline({ paused: true });
    resetScene(tl, scene, poses);
    addRunnerBeat(tl, gsap, scene.runners[0], 0.7, false, poses, poses.side);    // runs right→left, he looks left
    addRunnerBeat(tl, gsap, scene.runners[1], 2.9, true, poses, poses.sideR);    // runs left→right, he looks right
    const end = addAttackBeats(tl, gsap, scene, poses, 5.0);
    tl.to({}, { duration: SCENE_END_HOLD_S }, end);
    // Scroll plays the scene: it runs forward as you scroll from the hero through "What I do"
    // and rewinds when you scroll back up. It finishes just before the card turns over.
    window.ScrollTrigger.create({
      animation: tl, trigger: ".hero", start: "top top",
      endTrigger: document.querySelector(".services__body") || ".services", end: sceneEnd(), scrub: 0.8,
    });
    return tl;
  }

  /* ---------- Avatar: card tilts toward the cursor, avatar shifts for depth ---------- */
  const TILT_DEG = 10;          // max card tilt
  const PARALLAX_PX = 8;        // max avatar shift inside the card
  const PARALLAX_EASE = 0.08;   // how quickly the avatar catches up

  function initAvatarMotion(gsap) {
    const hero = document.querySelector(".hero");
    const card = document.querySelector("[data-hero-card]");
    const avatar = document.querySelector(".hero__avatar");
    if (!hero || !card || !window.matchMedia("(hover: hover)").matches) return;

    gsap.set(card, { transformPerspective: 900 });
    const tiltX = gsap.quickTo(card, "rotationX", { duration: 0.8, ease: "power3.out" });
    const tiltY = gsap.quickTo(card, "rotationY", { duration: 0.8, ease: "power3.out" });

    let tx = 0, ty = 0, px = 0, py = 0;
    hero.addEventListener("mousemove", (e) => {
      const r = hero.getBoundingClientRect();
      const nx = (e.clientX - r.left) / r.width - 0.5;   // -0.5 … 0.5
      const ny = (e.clientY - r.top) / r.height - 0.5;
      tiltY(nx * TILT_DEG * 2);
      tiltX(-ny * TILT_DEG * 2);
      tx = -nx * PARALLAX_PX * 2;
      ty = -Math.abs(ny) * PARALLAX_PX;                  // only upward, so the top edge never shows
    });
    hero.addEventListener("mouseleave", () => { tiltX(0); tiltY(0); tx = 0; ty = 0; });

    if (!avatar) return;
    gsap.ticker.add(() => {
      px += (tx - px) * PARALLAX_EASE;
      py += (ty - py) * PARALLAX_EASE;
      avatar.style.translate = `${px.toFixed(2)}px ${py.toFixed(2)}px`;
    });
  }

  /* ---------- Hero card travels down and pins beside the "What I do" cards ----------
     The landing spot is sticky (it stays put while the service cards stack), so it moves on
     screen in ways a plain tween can't know about. Each frame we read where the spot is and
     steer the card toward it, by how far you have scrolled. Once landed, the card stays pinned
     with the spot and leaves with the section. */
  const DOCK_TILT_DEG = 0;         // sits straight once pinned
  const CARD_REST_TILT_DEG = -3;   // matches the CSS rotate on .hero__card
  const TRAVEL_EASE = 0.14;        // smoothing toward the scroll position (scrub feel)
  const NODE_FADE_SPAN = 0.25;
  const FLIP_PERSPECTIVE_PX = 1100;
  const PINNED_GROW = 0.14;        // the pinned card grows up to 14% while the service cards scroll past
  const CREW_PLAY_FROM = 0.3;      // start the crew bouncing just before the back comes into view
  const CREW_ROWS = [4, 5, 4, 5, 3];

  /* Back of the card: all 21 agents packed in rows, each bobbing and wobbling on its own beat */
  function buildBackCrew(gsap, holder) {
    if (!holder || holder.childElementCount) return null;
    const rand = seededRandom(41);
    const tl = gsap.timeline({ paused: true });
    let i = 0;
    CREW_ROWS.forEach((count, row) => {
      const size = 30;                                       // width, % of the card
      const top = 2 + row * 13.5;                            // rows overlap a little, front rows lower
      for (let c = 0; c < count && i < AGENTS.length; c += 1, i += 1) {
        const el = makeEl("span", "back-agent", holder);
        const img = makeEl("img", "", el);
        img.src = `assets/img/agents/${AGENTS[i]}.webp`;
        img.alt = ""; img.decoding = "async";
        const left = (100 - size) * (count === 1 ? 0.5 : c / (count - 1));
        el.style.width = `${size}%`;
        el.style.left = `${left + (rand() - 0.5) * 6}%`;
        el.style.top = `${top + (rand() - 0.5) * 3}%`;
        el.style.zIndex = String(row + 1);
        const beat = 0.45 + rand() * 0.35;
        tl.to(el, { y: -6 - rand() * 6, duration: beat, ease: "sine.inOut", yoyo: true, repeat: -1 }, rand() * 0.6)
          .to(el, { rotation: (rand() - 0.5) * 16, rotationY: (rand() - 0.5) * 50, duration: beat * 2.2,
            ease: "sine.inOut", yoyo: true, repeat: -1 }, rand() * 0.6);
      }
    });
    return tl;
  }     // the Design / n8n / AI Video tags fade over the first quarter

  // Page position from the layout (ignores transforms, so it stays right mid-animation)
  function layoutBox(el) {
    let x = 0, y = 0;
    for (let n = el; n; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; }
    return { cx: x + el.offsetWidth / 2, cy: y + el.offsetHeight / 2, w: el.offsetWidth };
  }

  function startCardTravel(gsap, ScrollTrigger, card, dock) {
    const nodes = document.querySelectorAll(".node");
    const travel = ScrollTrigger.create({ trigger: ".hero", start: "top top", endTrigger: dock, end: "center 50%" });
    const grow = ScrollTrigger.create({ trigger: ".services__body", start: "top 40%", end: FLIP_START });
    let grown = 0;
    let base = layoutBox(card);
    let shown = 0;
    let last = -1;
    const onRefresh = () => { base = layoutBox(card); last = -1; };
    ScrollTrigger.addEventListener("refresh", onRefresh);

    const tick = () => {
      shown += (travel.progress - shown) * TRAVEL_EASE;
      if (Math.abs(travel.progress - shown) < 0.0005) shown = travel.progress;
      grown += (grow.progress - grown) * TRAVEL_EASE;
      if (shown === 0 && last <= 0) { last = 0; return; }   // at rest: leave the hero intro alone
      const d = dock.getBoundingClientRect();
      const fromX = base.cx - window.scrollX, fromY = base.cy - window.scrollY;
      gsap.set(card, {
        x: (d.left + d.width / 2 - fromX) * shown,
        y: (d.top + d.height / 2 - fromY) * shown,
        scale: (1 + (d.width / base.w - 1) * shown) * (1 + PINNED_GROW * grown * shown),
        rotation: CARD_REST_TILT_DEG + (DOCK_TILT_DEG - CARD_REST_TILT_DEG) * shown,
      });
      if (shown !== last) gsap.set(nodes, { opacity: 1 - Math.min(1, shown / NODE_FADE_SPAN) });
      last = shown;
    };
    gsap.ticker.add(tick);

    // As the cards finish stacking, the pinned card turns over to show the agent crew (like nikolaradeski.com)
    const flip = card.querySelector(".hero__flip");
    const crew = buildBackCrew(gsap, card.querySelector(".back__crew"));
    const flipTween = flip && gsap.fromTo(flip, { rotationY: 0, transformPerspective: FLIP_PERSPECTIVE_PX }, {
      rotationY: 180, ease: "none",
      scrollTrigger: { trigger: ".services__body", start: FLIP_START, end: FLIP_END, scrub: 0.6 },
      onUpdate() { if (crew) (this.progress() > CREW_PLAY_FROM ? crew.play() : crew.pause()); },
    });
    return () => {
      // gsap.matchMedia may already have reverted these tweens, so guard every handle
      if (crew) { crew.kill(); card.querySelector(".back__crew").replaceChildren(); }
      if (flipTween) { flipTween.scrollTrigger?.kill(); flipTween.kill(); gsap.set(flip, { rotationY: 0 }); }
      gsap.ticker.remove(tick);
      ScrollTrigger.removeEventListener("refresh", onRefresh);
      travel.kill();
      grow.kill();
      gsap.set(card, { x: 0, y: 0, scale: 1, rotation: CARD_REST_TILT_DEG });
      gsap.set(nodes, { opacity: 1 });
    };
  }

  function initCardTravel(gsap, ScrollTrigger) {
    const card = document.querySelector("[data-hero-card]");
    const dock = document.querySelector("[data-card-dock]");
    if (!card) return;
    const mm = gsap.matchMedia();

    mm.add("(min-width: 761px)", () => (dock ? startCardTravel(gsap, ScrollTrigger, card, dock) : undefined));

    // Small screens: the old gentle drift as the hero scrolls away
    mm.add("(max-width: 760px)", () => {
      gsap.to(card, {
        rotate: 6, yPercent: 30, ease: "none",
        scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom top", scrub: true },
      });
    });
  }

  /* ---------- Service cards: 3D stack ----------
     Each card swings up into place in 3D as it arrives. When the next card covers it, it tips back,
     shrinks, and washes out under a white veil (the ::after layer, driven by --wash). */
  const CARD_PERSPECTIVE_PX = 1200;
  const CARD_ARRIVE_TILT_DEG = 18;   // tilted toward you as it rises in
  const CARD_COVERED_TILT_DEG = -7;  // tips back as it is covered
  const CARD_WASH = 0.7;             // white veil strength on a covered card

  /* Kuncepto logo pops in at the bottom of the pinned avatar card when the "AI Automation" card rises into place
     and stays there to the end of the section. Desktop only: the dock is hidden on phones. */
  const LOGO_POP_IN_S = 0.6;
  const LOGO_POP_OUT_S = 0.3;
  const LOGO_TURN_FADE = 0.2;              // share of its turn spent fading out, ending edge-on

  function initLogoPop(gsap) {
    const logo = document.querySelector("[data-card-logo]");
    const turn = document.querySelector("[data-logo-turn]");
    const card = document.querySelector("[data-logo-pop]");
    if (!logo || !turn || !card) return;
    gsap.set(turn, { xPercent: -50, transformPerspective: FLIP_PERSPECTIVE_PX });
    gsap.set(logo, { y: 28, scale: 0.6, rotation: -6 });
    const show = () => gsap.to(logo, { autoAlpha: 1, y: 0, scale: 1, rotation: 0, duration: LOGO_POP_IN_S, ease: "back.out(2.2)", overwrite: true });
    const hide = () => gsap.to(logo, { autoAlpha: 0, y: 20, scale: 0.7, rotation: 4, duration: LOGO_POP_OUT_S, ease: "power2.in", overwrite: true });
    // Once shown it stays with the pinned card to the end (through the flip); it only hides on scrolling back above
    window.ScrollTrigger.create({ trigger: card, start: "top 55%", onEnter: show, onLeaveBack: hide });

    // When the card turns over, the logo turns with it and vanishes as the card goes edge-on (first half of the flip)
    gsap.timeline({ scrollTrigger: { trigger: ".services__body", start: FLIP_START, end: FLIP_HALF, scrub: 0.6 } })
      .fromTo(turn, { rotationY: 0, autoAlpha: 1 }, { rotationY: 90, ease: "none", duration: 1 })
      .to(turn, { autoAlpha: 0, ease: "none", duration: LOGO_TURN_FADE }, 1 - LOGO_TURN_FADE);
  }

  function initCardStack(gsap) {
    const cards = gsap.utils.toArray(".card");
    gsap.set(cards, { transformPerspective: CARD_PERSPECTIVE_PX });
    cards.forEach((card, i) => {
      if (i > 0) {
        gsap.fromTo(card, { rotationX: CARD_ARRIVE_TILT_DEG }, {
          rotationX: 0, ease: "none",
          scrollTrigger: { trigger: card, start: "top bottom", end: "top 55%", scrub: true },
        });
      }
      const next = cards[i + 1];
      if (!next) return;
      gsap.fromTo(card, { rotationX: 0, scale: 1, "--wash": 0 }, {
        rotationX: CARD_COVERED_TILT_DEG, scale: 0.9 + i * 0.01, "--wash": CARD_WASH,
        ease: "none", immediateRender: false,
        scrollTrigger: { trigger: next, start: "top 55%", end: "top 12%", scrub: true },
      });
    });
  }

  /* ---------- Scroll motion (GSAP + Lenis) ---------- */
  function initMotion() {
    const { gsap, ScrollTrigger } = window;
    gsap.registerPlugin(ScrollTrigger);

    if (typeof window.Lenis !== "undefined") {
      const lenis = new window.Lenis({ lerp: 0.1 });
      lenis.on("scroll", ScrollTrigger.update);
      gsap.ticker.add((t) => lenis.raf(t * 1000));
      gsap.ticker.lagSmoothing(0);
      document.querySelectorAll('a[href^="#"]').forEach((a) => {
        a.addEventListener("click", (e) => {
          const target = document.querySelector(a.getAttribute("href"));
          if (!target) return;
          e.preventDefault();
          lenis.scrollTo(target, { offset: 0 });
        });
      });
    }

    // Hero intro
    const heroIntroTl = gsap.timeline({ defaults: { ease: "expo.out", duration: 1.4 } });
    heroIntroTl
      .from("[data-hero-card]", { scale: 0.6, rotate: -18, opacity: 0, duration: 1.6 })
      .from(".hero__line", { yPercent: 60, opacity: 0, stagger: 0.12 }, "<0.15")
      .from(".node", { scale: 0, opacity: 0, stagger: 0.1, duration: 0.8, ease: "back.out(2)" }, "<0.5")
      .from(".hero__tag, .hero__sub, .hero__meta", { y: 20, opacity: 0, stagger: 0.08, duration: 1 }, "<0.1");

    initCardTravel(gsap, ScrollTrigger);

    initAvatarMotion(gsap);
    initAttackScene(gsap);

    initCardStack(gsap);
    initLogoPop(gsap);

    // Statement words fill in with scroll
    const statement = document.getElementById("statement");
    if (statement) {
      const words = splitWords(statement);
      ScrollTrigger.create({
        trigger: statement, start: "top 75%", end: "bottom 45%", scrub: true,
        onUpdate: (self) => {
          const lit = Math.round(self.progress * words.length);
          words.forEach((w, idx) => w.classList.toggle("on", idx < lit));
        },
      });
    }

    // Section reveals
    gsap.utils.toArray(".section-head, .build, .live-grid li, .xp li, .faq details").forEach((el) => {
      gsap.from(el, {
        y: 40, opacity: 0, duration: 1, ease: "expo.out",
        scrollTrigger: { trigger: el, start: "top 88%" },
      });
    });
  }

  function init() {
    startClock();
    initBuildPreview();
    if (hasGsap && !prefersReducedMotion) {
      initMotion();
    } else {
      document.documentElement.classList.add("no-js");
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
