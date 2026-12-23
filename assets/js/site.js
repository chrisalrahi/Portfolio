(() => {
  "use strict";

  /* ---- 1. Mount the scroll engine -------------------------------------- */
  // Both scripts are deferred, so the DOM and the engine are both ready here.
  var phoneMQ = window.matchMedia ? window.matchMedia("(max-width: 768px)") : null;
  // Swipe rows follow width alone, so a phone-size window on a PC matches a phone.
  var stripMQ = phoneMQ;
  var reduceMQ = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  var stripsAtLoad = !!(stripMQ && stripMQ.matches);
  var peak = document.getElementById("inverted-pendulum");
  var folds = [...document.querySelectorAll("details.label-more")];
  var strips = [];
  var placeBlocks = [];
  var lastSeenId = null;
  var printing = false;
  var sending = false;
  var crossingPending = false;

  var stripGroups = [
    {
      key: "work",
      title: "Work projects",
      ids: ["cw-chassis", "rtd-sensor"]
    },
    {
      key: "personal",
      title: "Personal projects",
      ids: ["robot-arm"]
    },
    {
      key: "school",
      title: "School projects",
      ids: ["inverted-pendulum", "blade-polisher", "gear-reducer"]
    }
  ];

  // Track the reader's place before a breakpoint crossing can reflow the page.
  var readPlace = function () {
    if (stripMQ && stripMQ.matches !== stripsAtLoad) return;
    if (!placeBlocks.length) return;
    var current = placeBlocks[0];
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) {
      current = placeBlocks[placeBlocks.length - 1];
    } else {
      placeBlocks.forEach(function (block) {
        if (block.getBoundingClientRect().top <= window.innerHeight * 0.35) current = block;
      });
    }
    if (current.classList.contains("project-strip")) {
      var currentStrip = strips.find(function (strip) { return strip.wrapper === current; });
      if (currentStrip && currentStrip.sections[currentStrip.index]) {
        lastSeenId = currentStrip.sections[currentStrip.index].id;
      }
      return;
    }
    lastSeenId = current.id;
  };

  // The pendulum clip loops on its own at every width, playing only while it is
  // on screen. Under reduced motion the clip is never fetched and the poster
  // stays.
  var startPeakLoop = function () {
    if (!peak || (reduceMQ && reduceMQ.matches)) return;
    var video = peak.querySelector("video.peak-clip");
    var plate = video ? video.closest(".plate--film") : null;
    if (!video || !plate) return;

    // same small-screen rule the engine used to pick the lighter encode
    var small = window.matchMedia &&
      window.matchMedia("(max-width: 860px), (hover: none) and (pointer: coarse)").matches;
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.src = video.getAttribute(small ? "data-loop-src-mobile" : "data-loop-src");
    video.addEventListener("playing", function () {
      plate.classList.add("sc-has-clip");
    }, { once: true });

    var play = function () {
      var p = video.play();
      if (p && p.catch) p.catch(function () {});
    };
    if (!("IntersectionObserver" in window)) {
      play();
      return;
    }
    new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting && entry.intersectionRatio >= 0.5) play();
        else video.pause();
      });
    }, { threshold: [0, 0.5, 1] }).observe(plate);
  };

  // A swipe row as a carousel. The browser does the scrolling and snapping;
  // this turns each card away from the reader as it leaves the middle, moves
  // the dots, and lets a mouse drag the row. onMove fires on a new card.
  // The turn goes on the card's face, never on the slot the browser snaps to.
  var addCarousel = function (track, slots, faces, onMove) {
    if (slots.length < 2) return;
    var dots = document.createElement("div");
    dots.className = "strip-dots";
    dots.setAttribute("aria-hidden", "true");
    slots.forEach(function (slot, index) {
      var dot = document.createElement("span");
      if (index === 0) dot.className = "is-on";
      dots.appendChild(dot);
    });
    track.after(dots);

    var current = 0;
    var frame = 0;
    var stepWidth = function () { return slots[1].offsetLeft - slots[0].offsetLeft; };
    var update = function () {
      frame = 0;
      var step = stepWidth();
      if (!step) return;
      var position = track.scrollLeft / step;
      var flat = !!(reduceMQ && reduceMQ.matches);
      faces.forEach(function (face, index) {
        var away = Math.max(-1, Math.min(1, index - position));
        if (flat || Math.abs(away) < 0.002) {
          face.style.transform = "";
          face.style.opacity = "";
          return;
        }
        // hinged on the edge nearest the middle card, so the gap stays even
        var hinge = (away > 0 ? "0%" : "100%") + " 50%";
        slots[index].style.perspectiveOrigin = hinge;
        face.style.transformOrigin = hinge;
        face.style.transform = "rotateY(" + (away * 42).toFixed(2) + "deg)";
        face.style.opacity = (1 - Math.abs(away) * 0.45).toFixed(3);
      });
      var nearest = Math.max(0, Math.min(slots.length - 1, Math.round(position)));
      if (nearest === current) return;
      dots.children[current].className = "";
      dots.children[nearest].className = "is-on";
      current = nearest;
      if (onMove) onMove(nearest);
    };
    var queue = function () {
      if (!frame) frame = requestAnimationFrame(update);
    };
    track.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    if (reduceMQ && reduceMQ.addEventListener) reduceMQ.addEventListener("change", queue);
    update();

    var drag = null;
    var settleTimer = 0;
    var glideTo = function (index) {
      track.scrollTo({ left: index * stepWidth(), behavior: reduceMQ && reduceMQ.matches ? "auto" : "smooth" });
    };

    // If a swipe ever comes to rest between two cards, finish the move.
    var touching = false;
    var restTimer = 0;
    var watchRest = function () {
      clearTimeout(restTimer);
      restTimer = setTimeout(function () {
        if (touching || drag) return;
        var nearest = Math.round(track.scrollLeft / stepWidth());
        if (Math.abs(track.scrollLeft - nearest * stepWidth()) > 2) glideTo(nearest);
      }, 160);
    };
    track.addEventListener("scroll", watchRest, { passive: true });
    track.addEventListener("touchstart", function () { touching = true; }, { passive: true });
    ["touchend", "touchcancel"].forEach(function (type) {
      track.addEventListener(type, function (e) {
        touching = e.touches.length > 0;
        watchRest();
      }, { passive: true });
    });

    // Mouse only: touch and trackpads already scroll the row natively.
    var endDrag = function () {
      if (!drag) return;
      var moved = track.scrollLeft - drag.left;
      var target = drag.index + (Math.abs(moved) > 40 ? Math.sign(moved) : 0);
      target = Math.max(0, Math.min(slots.length - 1, target));
      var wasDragging = drag.on;
      drag = null;
      if (!wasDragging) return;
      track.classList.remove("is-dragging");
      glideTo(target);
      // snapping back on too early would cut the glide short
      settleTimer = setTimeout(function () { track.style.scrollSnapType = ""; }, 700);
    };
    track.addEventListener("pointerdown", function (e) {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      clearTimeout(settleTimer);
      drag = { x: e.clientX, left: track.scrollLeft, index: current, on: false };
    });
    window.addEventListener("pointermove", function (e) {
      if (!drag) return;
      var dx = e.clientX - drag.x;
      if (!drag.on) {
        if (Math.abs(dx) < 6) return;
        drag.on = true;
        track.style.scrollSnapType = "none";
        track.classList.add("is-dragging");
      }
      track.scrollLeft = drag.left - dx;
    });
    window.addEventListener("pointerup", function () {
      if (drag && drag.on) {
        // a drag that ends on a link must not open it
        var swallow = function (e) { e.preventDefault(); e.stopPropagation(); };
        track.addEventListener("click", swallow, { capture: true, once: true });
        setTimeout(function () { track.removeEventListener("click", swallow, true); }, 0);
      }
      endDrag();
    });
    window.addEventListener("pointercancel", endDrag);
    track.addEventListener("dragstart", function (e) { e.preventDefault(); });
  };

  var buildStrips = function () {
    if (!stripsAtLoad || strips.length) return;
    var main = document.querySelector("main");
    if (!main) return;

    stripGroups.forEach(function (group) {
      var sections = group.ids.map(function (id) { return document.getElementById(id); });
      if (sections.some(function (section) { return !section || section.parentNode !== main; })) return;

      var wrapper = document.createElement("div");
      wrapper.className = "project-strip";
      wrapper.id = group.key + "-strip";
      wrapper.dataset.strip = group.key;

      var title = document.createElement("h3");
      title.className = "project-strip__title";
      title.textContent = group.title;

      var track = document.createElement("div");
      track.className = "project-strip__track";
      if (sections.length > 1) track.tabIndex = 0;
      track.setAttribute("role", "group");
      track.setAttribute("aria-label", group.title);

      wrapper.append(title, track);
      main.insertBefore(wrapper, sections[0]);
      sections.forEach(function (section) {
        track.appendChild(section);
        // phones show the final figure; the count could rest on a wrong number
        section.querySelectorAll("[data-sc-count]").forEach(function (node) {
          node.textContent = node.getAttribute("data-sc-count").split(" ")[1];
          node.removeAttribute("data-sc-count");
        });
      });

      var strip = { wrapper: wrapper, track: track, sections: sections, index: 0 };
      var faces = sections.map(function (section) { return section.querySelector(".sheet-inner"); });
      addCarousel(track, sections, faces, function (index) {
        strip.index = index;
        readPlace();
      });

      // The cards share one height, so their folds open and close together
      // instead of leaving a tall gap in the cards beside the open one.
      var details = sections.map(function (section) { return section.querySelector("details.label-more"); }).filter(Boolean);
      details.forEach(function (d) {
        d.addEventListener("toggle", function () {
          details.forEach(function (other) { other.open = d.open; });
        });
      });
      strips.push(strip);
    });

    var grid = document.querySelector(".card-grid");
    if (grid) {
      var cards = [...grid.children];
      var slots = cards.map(function (card) {
        var slot = document.createElement("div");
        slot.className = "card-slot";
        card.before(slot);
        slot.appendChild(card);
        return slot;
      });
      addCarousel(grid, slots, cards);
    }
  };

  var rememberCrossingForm = function () {
    var values = {};
    var hasValue = false;
    var focus = null;
    var fields = document.querySelectorAll(".contact-form form input[name], .contact-form form textarea[name], .contact-form form select[name]");
    fields.forEach(function (field) {
      values[field.name] = field.value;
      if (field.value !== "") hasValue = true;
      if (field === document.activeElement) {
        focus = { name: field.name, start: null, end: null };
        try {
          var start = field.selectionStart;
          var end = field.selectionEnd;
          focus.start = typeof start === "number" ? start : null;
          focus.end = typeof end === "number" ? end : null;
        } catch (error) {}
      }
    });
    if (!hasValue && !focus) return;
    try {
      window.sessionStorage.setItem("chrisalrahi:crossing-form", JSON.stringify({
        values: values,
        focus: focus,
        t: Date.now()
      }));
    } catch (error) {}
  };

  var restoreCrossingState = function () {
    var scrollJSON = null;
    var formJSON = null;
    var scrollId = null;
    var formState = null;
    var now = Date.now();
    try {
      scrollJSON = window.sessionStorage.getItem("chrisalrahi:crossing-scroll");
      window.sessionStorage.removeItem("chrisalrahi:crossing-scroll");
    } catch (error) {}
    try {
      formJSON = window.sessionStorage.getItem("chrisalrahi:crossing-form");
      window.sessionStorage.removeItem("chrisalrahi:crossing-form");
    } catch (error) {}

    if (scrollJSON !== null) {
      try {
        var scrollState = JSON.parse(scrollJSON);
        if (scrollState && typeof scrollState.id === "string" && typeof scrollState.t === "number" && now - scrollState.t <= 30000) {
          scrollId = scrollState.id;
        }
      } catch (error) {}
    }
    if (formJSON !== null) {
      try {
        var savedForm = JSON.parse(formJSON);
        if (savedForm && savedForm.values && typeof savedForm.t === "number" && now - savedForm.t <= 30000) {
          formState = savedForm;
        }
      } catch (error) {}
    }

    var focusField = null;
    if (formState) {
      document.querySelectorAll(".contact-form form input[name], .contact-form form textarea[name], .contact-form form select[name]").forEach(function (field) {
        if (Object.prototype.hasOwnProperty.call(formState.values, field.name)) field.value = formState.values[field.name];
        if (formState.focus && field.name === formState.focus.name) focusField = field;
      });
    }

    var jumpToSavedState = function () {
      if (focusField) {
        focusField.scrollIntoView({ block: "center", behavior: "instant" });
        return;
      }
      if (scrollId !== null) {
        var target = document.getElementById(scrollId);
        if (target) {
          var track = target.closest(".project-strip__track");
          if (track) {
            var scrollPadding = parseFloat(window.getComputedStyle(track).scrollPaddingLeft) || 0;
            track.scrollLeft = target.offsetLeft - scrollPadding;
            target.closest(".project-strip").scrollIntoView({ block: "start", behavior: "instant" });
          } else {
            target.scrollIntoView({ block: "start", behavior: "instant" });
          }
        }
      }
    };

    if (focusField || scrollId !== null) {
      history.scrollRestoration = "manual";
      // Hold manual restoration through load so the browser cannot overwrite the saved place.
      requestAnimationFrame(function () {
        if (focusField) {
          try {
            focusField.focus({ preventScroll: true });
          } catch (error) {
            focusField.focus();
          }
          try {
            if (typeof formState.focus.start === "number" && typeof formState.focus.end === "number") {
              focusField.setSelectionRange(formState.focus.start, formState.focus.end);
            }
          } catch (error) {}
        }
        jumpToSavedState();
        var finishRestoration = function () {
          jumpToSavedState();
          window.addEventListener("pagehide", function () { history.scrollRestoration = "auto"; }, { once: true });
          readPlace();
        };
        if (document.readyState === "complete") finishRestoration();
        else window.addEventListener("load", finishRestoration, { once: true });
      });
    } else {
      requestAnimationFrame(readPlace);
    }
  };

  var saveCrossingStateAndReload = function () {
    if (lastSeenId !== null) {
      try {
        window.sessionStorage.setItem("chrisalrahi:crossing-scroll", JSON.stringify({
          id: lastSeenId,
          t: Date.now()
        }));
      } catch (error) {}
    }
    rememberCrossingForm();
    window.location.reload();
  };

  // On phones the role/outcome copy starts folded so each card reads photo,
  // title, hook, then the optional detail.
  var setFolds = function () {
    var phone = !!(phoneMQ && phoneMQ.matches);
    folds.forEach(function (d) { d.open = !phone; });
  };
  setFolds();

  if (stripsAtLoad) {
    try {
      buildStrips();
    } catch (error) {
      document.querySelectorAll(".project-strip").forEach(function (wrapper) {
        try {
          wrapper.querySelectorAll(".project-strip__track").forEach(function (track) {
            Array.prototype.forEach.call(track.children, function (section) {
              if (section.tagName === "SECTION" && wrapper.parentNode) {
                wrapper.parentNode.insertBefore(section, wrapper);
              }
            });
          });
        } catch (unwrapError) {}
        try { wrapper.remove(); } catch (removeError) {}
      });
      strips.length = 0;
    }
  }
  placeBlocks = [...document.querySelectorAll("main > section[id], main > .project-strip")];
  startPeakLoop();

  var sc = window.ScrollCraft ? window.ScrollCraft.mount(document.body) : null;
  restoreCrossingState();

  // Opening a fold changes the page height under every act below it. The engine
  // only remeasures on a width change, so ask it directly.
  folds.forEach(function (d) {
    d.addEventListener("toggle", function () { if (sc) sc.layout(); });
  });
  if (phoneMQ) {
    var onPhoneChange = function () { setFolds(); if (sc) sc.layout(); };
    if (phoneMQ.addEventListener) phoneMQ.addEventListener("change", onPhoneChange);
    else phoneMQ.addListener(onPhoneChange);
  }
  var onStripChange = function () {
    if (printing || window.matchMedia("print").matches) return;
    if (stripMQ.matches === stripsAtLoad) {
      crossingPending = false;
      return;
    }
    if (sending) {
      crossingPending = true;
      return;
    }
    crossingPending = false;
    saveCrossingStateAndReload();
  };
  window.addEventListener("beforeprint", function () { printing = true; });
  window.addEventListener("afterprint", function () {
    printing = false;
    if (crossingPending) onStripChange();
  });
  if (stripMQ) {
    if (stripMQ.addEventListener) stripMQ.addEventListener("change", onStripChange);
    else stripMQ.addListener(onStripChange);
  }

  /* ---- 2. Header state and scroll-top visibility ------------------------ */
  const header = document.querySelector(".site-header");
  const nav = document.querySelector(".site-nav");
  const toggle = document.querySelector(".nav-toggle");
  const scrollTop = document.querySelector(".scroll-top");

  /* ---- 5. Parts list tracking (set up here, driven from the scroll loop) - */
  const wideMQ = window.matchMedia("(min-width: 1200px)");
  const partSections = [...document.querySelectorAll(".sheet--part")];
  const partRows = new Map();
  document.querySelectorAll(".parts-list li[data-part]").forEach((li) => {
    partRows.set(li.dataset.part, li);
  });

  const readParts = () => {
    if (!wideMQ.matches || !partRows.size) return;
    const vh = window.innerHeight;
    const mark = vh * 0.45;
    const doneLine = vh * 0.4;
    let current = null;
    partSections.forEach((sec) => {
      const r = sec.getBoundingClientRect();
      if (current === null && r.top <= mark && r.bottom >= mark) current = sec.id;
      // a trace, not a counter: once passed, a row stays marked
      if (r.bottom < doneLine) {
        const done = partRows.get(sec.id);
        if (done) done.classList.add("is-done");
      }
    });
    partRows.forEach((row, id) => row.classList.toggle("is-current", id === current));
  };

  /* ---- 5b. Parts list depth zones -------------------------------------- */
  // Three mutually exclusive body classes trace how far the reader has moved
  // past the hero and into (then past) Experience, so the rail can fade back
  // and settle rather than just being visible/hidden.
  const heroSection = document.getElementById("hero");
  const experienceSection = document.getElementById("experience");

  const updatePartsZone = () => {
    if (!heroSection || !experienceSection) return;
    const vh = window.innerHeight;
    const heroBottom = heroSection.getBoundingClientRect().bottom;
    const expTop = experienceSection.getBoundingClientRect().top;
    let zone;
    if (heroBottom > vh * 0.6) {
      zone = "pl-hidden";
    } else if (expTop > vh * 0.5) {
      zone = "pl-near";
    } else {
      zone = "pl-far";
    }
    document.body.classList.toggle("pl-hidden", zone === "pl-hidden");
    document.body.classList.toggle("pl-near", zone === "pl-near");
    document.body.classList.toggle("pl-far", zone === "pl-far");
  };

  let ticking = false;
  const onScroll = () => {
    const y = window.scrollY;
    if (header) header.classList.toggle("scrolled", y > 40);
    if (scrollTop) scrollTop.classList.toggle("show", y > 400);
    readParts();
    updatePartsZone();
    readPlace();
  };
  window.addEventListener("scroll", () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      onScroll();
      ticking = false;
    });
  }, { passive: true });
  onScroll();

  /* ---- 3. Nav toggle --------------------------------------------------- */
  if (toggle && nav) {
    toggle.addEventListener("click", () => {
      const open = nav.classList.toggle("open");
      toggle.setAttribute("aria-expanded", String(open));
    });
    nav.addEventListener("click", (e) => {
      if (e.target.closest("a")) {
        nav.classList.remove("open");
        toggle.setAttribute("aria-expanded", "false");
      }
    });
  }

  /* ---- 4. Scrollspy ---------------------------------------------------- */
  const navLinks = [...document.querySelectorAll('.site-nav ul a[href^="#"]')];
  const spyTargets = [
    document.getElementById("hero"),
    document.getElementById("projects"),
    ...partSections,
    document.getElementById("experience"),
    document.getElementById("about"),
    document.getElementById("contact")
  ].filter(Boolean);

  if (navLinks.length && spyTargets.length && "IntersectionObserver" in window) {
    const spy = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const el = entry.target;
        // every project sheet belongs to the Projects link
        const hash = el.classList.contains("sheet--part") ? "#projects" : "#" + el.id;
        navLinks.forEach((a) => a.classList.toggle("active", a.hash === hash));
      });
    }, { rootMargin: "-40% 0px -55% 0px" });
    spyTargets.forEach((s) => spy.observe(s));
  }

  /* ---- 6. Work / school filter ----------------------------------------- */
  // Nothing is hidden: the engine measures act positions once at mount, so
  // removing a sheet would move every act below it. The filter dims the parts
  // list and jumps to the first sheet of the track instead.
  const filterBtns = [...document.querySelectorAll(".track-btn")];
  let activeTrack = null;

  filterBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const track = btn.dataset.filter;
      activeTrack = track === activeTrack ? null : track;
      filterBtns.forEach((b) => {
        b.setAttribute("aria-pressed", String(b.dataset.filter === activeTrack));
      });
      document.body.classList.toggle("filter-work", activeTrack === "work");
      document.body.classList.toggle("filter-school", activeTrack === "school");
      document.body.classList.toggle("filter-personal", activeTrack === "personal");
      if (activeTrack) {
        const first = document.querySelector('.sheet--part[data-track="' + activeTrack + '"]');
        if (first) {
          const wrapper = first.closest(".project-strip");
          const stripTrack = wrapper ? wrapper.querySelector(".project-strip__track") : null;
          if (stripTrack) stripTrack.scrollLeft = 0;
          (wrapper || first).scrollIntoView({ block: "start" });
        }
      }
    });
  });

  /* ---- 7. Experience folds (phone only, the button is hidden on desktop) - */
  document.querySelectorAll(".xp-toggle").forEach((btn) => {
    btn.addEventListener("click", () => {
      const open = btn.closest(".xp").classList.toggle("is-open");
      btn.setAttribute("aria-expanded", String(open));
    });
  });

  /* ---- 8. Contact form ------------------------------------------------- */
  const form = document.querySelector(".contact-form form");

  if (form) {
    form.addEventListener("submit", async (e) => {
      e.preventDefault(); // stop page reload
      const formData = new FormData(form);

      // show quick "sending" feedback
      const button = form.querySelector('button[type="submit"]');
      const originalText = button.textContent;
      button.textContent = "Sending...";
      button.disabled = true;

      sending = true;
      try {
        const response = await fetch(form.action, {
          method: "POST",
          body: formData,
          headers: { "Accept": "application/json" }
        });

        if (response.ok) {
          // create or show thank-you message
          let msg = document.createElement("p");
          msg.textContent = "Thanks, your message has been sent!";
          msg.style.color = "var(--accent-text)";
          msg.style.marginTop = "10px";
          msg.style.textAlign = "center";
          form.appendChild(msg);

          form.reset();

          // remove message after 5 seconds
          setTimeout(() => msg.remove(), 5000);
        } else {
          alert("There was a problem sending your message.");
        }
      } catch (error) {
        alert("Network error, please try again later.");
      } finally {
        sending = false;
        button.textContent = originalText;
        button.disabled = false;
        if (crossingPending) onStripChange();
      }
    });
  }
})();
