(() => {
  "use strict";

  /* ---- 1. Mount the scroll engine -------------------------------------- */
  // Both scripts are deferred, so the DOM and the engine are both ready here.
  var reduceMQ = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  var folds = [...document.querySelectorAll("details.label-more")];

  var sc = window.ScrollCraft ? window.ScrollCraft.mount(document.body) : null;

  /* ---- 2. Header state and scroll-top visibility ------------------------ */
  const header = document.querySelector(".site-header");
  const nav = document.querySelector(".site-nav");
  const toggle = document.querySelector(".nav-toggle");
  const scrollTop = document.querySelector(".scroll-top");

  /* ---- 5. Parts list tracking (set up here, driven from the scroll loop) - */
  const wideMQ = window.matchMedia("(min-width: 1200px)");
  const rails = [...document.querySelectorAll(".project-rail")].map((section) => ({
    section,
    track: section.querySelector(".project-rail__track"),
    prev: section.querySelector("[data-rail-prev]"),
    next: section.querySelector("[data-rail-next]"),
    counter: section.querySelector(".project-rail__counter")
  })).filter((rail) => rail.track);
  const partRows = new Map();
  document.querySelectorAll(".parts-list li[data-part]").forEach((li) => {
    partRows.set(li.dataset.part, li);
  });

  const railBehavior = () => reduceMQ && reduceMQ.matches ? "instant" : "smooth";

  const getRailCards = (rail) => [...rail.track.children].filter((child) => child.matches("article"));

  const getRailIndex = (rail) => {
    const cards = getRailCards(rail);
    if (!cards.length) return 0;
    const trackLeft = rail.track.getBoundingClientRect().left;
    let closestIndex = 0;
    let closestDistance = Infinity;
    cards.forEach((card, index) => {
      const distance = Math.abs(card.getBoundingClientRect().left - trackLeft);
      if (distance < closestDistance) {
        closestDistance = distance;
        closestIndex = index;
      }
    });
    return closestIndex;
  };

  const updateRail = (rail) => {
    const cards = getRailCards(rail);
    const index = cards.length ? getRailIndex(rail) : 0;
    const value = cards.length ? `${index + 1} / ${cards.length}` : "0 / 0";
    const overflow = rail.track.scrollWidth > rail.track.clientWidth + 1;
    if (rail.counter && rail.counter.textContent !== value) rail.counter.textContent = value;
    if (rail.prev) {
      rail.prev.hidden = !overflow;
      rail.prev.disabled = !overflow || index === 0;
    }
    if (rail.next) {
      rail.next.hidden = !overflow;
      rail.next.disabled = !overflow || index === cards.length - 1;
    }
    const controls = rail.prev ? rail.prev.parentElement : null;
    if (controls) controls.hidden = false;
  };

  const scrollRailTo = (rail, index, instant = false) => {
    const cards = getRailCards(rail);
    if (!cards.length) return;
    const nextIndex = Math.max(0, Math.min(index, cards.length - 1));
    const trackRect = rail.track.getBoundingClientRect();
    const cardRect = cards[nextIndex].getBoundingClientRect();
    rail.track.scrollTo({
      left: rail.track.scrollLeft + cardRect.left - trackRect.left,
      behavior: instant ? "instant" : railBehavior()
    });
  };

  const navigateToCard = (id, updateHash = false, instant = false) => {
    const card = document.getElementById(id);
    if (!card || !card.matches(".project-card")) return false;
    const section = card.closest(".project-rail");
    const rail = rails.find((item) => item.section === section);
    if (!rail) return false;
    section.scrollIntoView({ block: "start", behavior: instant ? "instant" : railBehavior() });
    const index = getRailCards(rail).indexOf(card);
    scrollRailTo(rail, index, instant);
    card.focus({ preventScroll: true });
    if (updateHash) {
      const hash = "#" + encodeURIComponent(id);
      if (window.location.hash !== hash) history.pushState(null, "", hash);
    }
    return true;
  };

  const syncProjectVideo = () => {
    const video = document.querySelector(".project-card__video");
    if (!video) return;
    if (reduceMQ && reduceMQ.matches) {
      video.pause();
      return;
    }
    const play = video.play();
    if (play && typeof play.catch === "function") play.catch(() => {});
  };

  const readParts = () => {
    if (!wideMQ.matches || !partRows.size) {
      partRows.forEach((row) => row.classList.remove("is-current"));
      return;
    }
    const vh = window.innerHeight;
    const mark = vh * 0.45;
    const headerBottom = header ? Math.max(0, header.getBoundingClientRect().bottom) : 0;
    let selectedRail = null;
    let selectedHeight = 0;
    rails.forEach((rail) => {
      const rect = rail.section.getBoundingClientRect();
      const visibleHeight = Math.max(0, Math.min(rect.bottom, vh) - Math.max(rect.top, headerBottom));
      if (!visibleHeight) return;
      if (rect.top <= mark && rect.bottom >= mark && mark >= headerBottom) {
        if (!selectedRail || selectedRail.crossesMark === false) selectedRail = { rail, crossesMark: true };
        return;
      }
      if (selectedRail && selectedRail.crossesMark) return;
      if (!selectedRail || visibleHeight > selectedHeight) {
        selectedRail = { rail, crossesMark: false };
        selectedHeight = visibleHeight;
      }
    });
    let current = null;
    if (selectedRail) {
      const cards = getRailCards(selectedRail.rail);
      const card = cards[getRailIndex(selectedRail.rail)];
      if (card) current = card.id;
    }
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

  let railLayoutPending = false;
  const scheduleRailLayout = () => {
    if (railLayoutPending) return;
    railLayoutPending = true;
    requestAnimationFrame(() => {
      rails.forEach(updateRail);
      readParts();
      updatePartsZone();
      if (sc) sc.layout();
      railLayoutPending = false;
    });
  };

  const railScrollFrames = new WeakMap();
  rails.forEach((rail) => {
    rail.track.addEventListener("scroll", () => {
      if (railScrollFrames.has(rail.track)) return;
      const frame = requestAnimationFrame(() => {
        railScrollFrames.delete(rail.track);
        updateRail(rail);
        readParts();
      });
      railScrollFrames.set(rail.track, frame);
    }, { passive: true });

    if (rail.prev) {
      rail.prev.addEventListener("click", () => {
        scrollRailTo(rail, getRailIndex(rail) - 1);
      });
    }
    if (rail.next) {
      rail.next.addEventListener("click", () => {
        scrollRailTo(rail, getRailIndex(rail) + 1);
      });
    }

    rail.track.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.target.closest("a, button, input, select, textarea, video, [contenteditable]")) return;
      event.preventDefault();
      const direction = event.key === "ArrowLeft" ? -1 : 1;
      scrollRailTo(rail, getRailIndex(rail) + direction);
    });
  });

  folds.forEach((fold) => fold.addEventListener("toggle", scheduleRailLayout));

  document.querySelectorAll(".project-rail img").forEach((image) => {
    if (!image.complete) image.addEventListener("load", scheduleRailLayout, { once: true });
  });

  if ("ResizeObserver" in window) {
    const railResizeObserver = new ResizeObserver(scheduleRailLayout);
    rails.forEach((rail) => railResizeObserver.observe(rail.track));
  }
  window.addEventListener("resize", scheduleRailLayout);

  const projectVideo = document.querySelector(".project-card__video");
  if (projectVideo) {
    projectVideo.addEventListener("play", () => {
      if (reduceMQ && reduceMQ.matches) projectVideo.pause();
    });
  }
  if (reduceMQ) {
    const onReduceChange = () => {
      syncProjectVideo();
      scheduleRailLayout();
    };
    if (reduceMQ.addEventListener) reduceMQ.addEventListener("change", onReduceChange);
    else reduceMQ.addListener(onReduceChange);
  }
  syncProjectVideo();

  const decodeProjectHash = (hash) => {
    if (!hash || hash.charAt(0) !== "#") return null;
    try {
      return decodeURIComponent(hash.slice(1));
    } catch (error) {
      return null;
    }
  };

  const handleProjectHash = (instant = false) => {
    const id = decodeProjectHash(window.location.hash);
    if (id) navigateToCard(id, false, instant);
  };

  document.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const link = event.target.closest("a[href]");
    if (!link) return;
    let url;
    try {
      url = new URL(link.href, window.location.href);
    } catch (error) {
      return;
    }
    if (url.origin !== window.location.origin || url.pathname !== window.location.pathname || url.search !== window.location.search) return;
    const id = decodeProjectHash(url.hash);
    const card = id ? document.getElementById(id) : null;
    if (!card || !card.matches(".project-card")) return;
    event.preventDefault();
    navigateToCard(id, true);
  });

  window.addEventListener("hashchange", () => handleProjectHash());

  const loadReady = document.readyState === "complete"
    ? Promise.resolve()
    : new Promise((resolve) => window.addEventListener("load", resolve, { once: true }));
  const fontsReady = document.fonts && document.fonts.ready
    ? Promise.resolve(document.fonts.ready).catch(() => {})
    : Promise.resolve();
  if (document.fonts && document.fonts.ready) fontsReady.then(scheduleRailLayout);
  Promise.all([loadReady, fontsReady]).then(() => {
    scheduleRailLayout();
    requestAnimationFrame(() => handleProjectHash(true));
  });

  rails.forEach(updateRail);
  scheduleRailLayout();

  let ticking = false;
  const onScroll = () => {
    const y = window.scrollY;
    if (header) header.classList.toggle("scrolled", y > 40);
    if (scrollTop) scrollTop.classList.toggle("show", y > 400);
    readParts();
    updatePartsZone();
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
    document.getElementById("projects"),
    ...rails.map((rail) => rail.section),
    document.getElementById("experience"),
    document.getElementById("about"),
    document.getElementById("contact")
  ].filter(Boolean);

  if (navLinks.length && spyTargets.length && "IntersectionObserver" in window) {
    const spy = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const el = entry.target;
        // Every project rail belongs to the Projects link.
        const hash = el.classList.contains("project-rail") ? "#projects" : "#" + el.id;
        navLinks.forEach((a) => a.classList.toggle("active", a.hash === hash));
      });
    }, { rootMargin: "-40% 0px -55% 0px" });
    spyTargets.forEach((s) => spy.observe(s));
  }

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
        button.textContent = originalText;
        button.disabled = false;
      }
    });
  }
})();
