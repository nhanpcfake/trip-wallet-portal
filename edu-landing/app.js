(function () {
  "use strict";

  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  const COURSES = {
    "web-dev": {
      title: "Web Development Bootcamp",
      meta: "48 lessons • 24h",
      tag: "Web & Code",
      summary:
        "Master HTML, CSS, JavaScript, and modern responsive web apps by building real portfolio projects step by step.",
      roadmap: [
        "Module 1: Semantic HTML5 structure & accessible forms",
        "Module 2: Claymorphism UI systems, Flexbox & CSS Grid",
        "Module 3: Interactive JavaScript, state, and async APIs",
        "Module 4: Capstone launch & code review with mentors"
      ]
    },
    "ui-ux": {
      title: "UI/UX Design Mastery",
      meta: "36 lessons • 18h",
      tag: "UI/UX Design",
      summary:
        "Learn user research, typography systems, playful design tokens, and interactive Figma prototyping from scratch.",
      roadmap: [
        "Module 1: User flows, wireframes & layout hierarchy",
        "Module 2: Color contrast, typography & tactile card design",
        "Module 3: Design systems, reusable components & motion",
        "Module 4: Portfolio case study & usability testing"
      ]
    },
    "python-data": {
      title: "Data Science with Python",
      meta: "52 lessons • 30h",
      tag: "Data & AI",
      summary:
        "Analyze real datasets, build clean charts, and train beginner-friendly machine learning models using Python.",
      roadmap: [
        "Module 1: Python fundamentals, lists & dictionaries",
        "Module 2: Data cleaning with Pandas & visual storytelling",
        "Module 3: Exploratory statistics & regression models",
        "Module 4: End-to-end data notebook presentation"
      ]
    },
    "mobile-apps": {
      title: "Mobile App Development",
      meta: "42 lessons • 22h",
      tag: "Mobile Apps",
      summary:
        "Build smooth iOS and Android interfaces with gesture-friendly navigation, offline caching, and real device previews.",
      roadmap: [
        "Module 1: Mobile-first layouts & safe-area navigation",
        "Module 2: Interactive sheets, animations & local state",
        "Module 3: API integration & offline-first storage",
        "Module 4: Packaging & app-store readiness checklist"
      ]
    },
    "ai-studio": {
      title: "AI & Prompt Engineering",
      meta: "32 lessons • 16h",
      tag: "Data & AI",
      summary:
        "Design structured prompts, evaluate model outputs, and automate practical creative workflows safely.",
      roadmap: [
        "Module 1: Prompt patterns, constraints & system design",
        "Module 2: Evaluation rubrics & hallucination testing",
        "Module 3: Building mini AI-assisted study tools",
        "Module 4: Final showcase & responsible AI checklist"
      ]
    },
    "motion-3d": {
      title: "3D Clay & Motion Design",
      meta: "28 lessons • 14h",
      tag: "UI/UX Design",
      summary:
        "Sculpt tactile 3D icons, soft lighting, and playful micro-interactions tailored for modern web apps.",
      roadmap: [
        "Module 1: Clay shapes, rounded bevels & rim highlights",
        "Module 2: Pastel lighting setups & asset export",
        "Module 3: CSS & SVG spring micro-interactions",
        "Module 4: Interactive landing page hero kit"
      ]
    }
  };

  /* =========================================================
     1. Mobile Navigation
     ========================================================= */
  const navToggle = document.getElementById("navToggle");
  const navMenu = document.getElementById("primaryNavMenu");

  if (navToggle && navMenu) {
    navToggle.addEventListener("click", function () {
      const next = !navMenu.classList.contains("is-open");
      navMenu.classList.toggle("is-open", next);
      navToggle.setAttribute("aria-expanded", String(next));
    });

    navMenu.querySelectorAll("a, button").forEach(function (item) {
      item.addEventListener("click", function () {
        navMenu.classList.remove("is-open");
        navToggle.setAttribute("aria-expanded", "false");
      });
    });
  }

  /* =========================================================
     2. Hero Progress Preview Card
     ========================================================= */
  const heroCourseTitle = document.getElementById("heroCourseTitle");
  const heroCourseMeta = document.getElementById("heroCourseMeta");
  const heroProgressPct = document.getElementById("heroProgressPct");
  const heroProgressFill = document.getElementById("heroProgressFill");
  const heroProgressTrack = document.getElementById("heroProgressTrack");
  const heroContinueBtn = document.getElementById("heroContinueBtn");

  let heroPct = 65;

  function setHeroProgress(pct) {
    heroPct = pct;
    if (heroProgressPct) heroProgressPct.textContent = pct + "%";
    if (heroProgressFill) heroProgressFill.style.width = pct + "%";
    if (heroProgressTrack) heroProgressTrack.setAttribute("aria-valuenow", String(pct));
    if (heroContinueBtn) {
      heroContinueBtn.textContent = pct >= 100 ? "Course Complete! Replay" : "Continue Learning";
    }
  }

  if (heroContinueBtn) {
    heroContinueBtn.addEventListener("click", function () {
      if (heroPct >= 100) {
        setHeroProgress(25);
      } else {
        setHeroProgress(Math.min(100, heroPct + 15));
      }
    });
  }

  document.querySelectorAll("[data-load-hero]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      const id = btn.getAttribute("data-load-hero");
      const course = id && COURSES[id];
      if (!course) return;
      if (heroCourseTitle) heroCourseTitle.textContent = course.title;
      if (heroCourseMeta) heroCourseMeta.textContent = course.meta;
      setHeroProgress(40);
      window.scrollTo({
        top: 0,
        behavior: prefersReducedMotion.matches ? "auto" : "smooth"
      });
    });
  });

  /* =========================================================
     3. Course Catalog Filtering & View All Toggle
     ========================================================= */
  const filterChips = document.querySelectorAll("[data-category]");
  const courseCards = document.querySelectorAll(".course-card");
  const viewAllBtn = document.getElementById("viewAllCoursesBtn");
  const viewAllLabel = document.getElementById("viewAllCoursesLabel");
  const catalogStatus = document.getElementById("catalogStatus");

  let activeCategory = "all";
  let showAllCourses = false;

  function renderCatalog() {
    let visible = 0;
    courseCards.forEach(function (card) {
      const cat = card.getAttribute("data-category");
      const isExtra = card.classList.contains("is-extra-course");
      const shouldShow =
        activeCategory === "all" ? !isExtra || showAllCourses : cat === activeCategory;
      card.hidden = !shouldShow;
      if (shouldShow) visible += 1;
    });

    if (catalogStatus) {
      catalogStatus.textContent = "Showing " + visible + " courses.";
    }
    if (viewAllBtn && viewAllLabel) {
      viewAllBtn.hidden = activeCategory !== "all";
      viewAllBtn.setAttribute("aria-expanded", String(showAllCourses));
      viewAllLabel.textContent = showAllCourses ? "Show Featured 4" : "View All Courses";
    }
  }

  filterChips.forEach(function (chip) {
    chip.addEventListener("click", function () {
      activeCategory = chip.getAttribute("data-category") || "all";
      filterChips.forEach(function (c) {
        const active = c === chip;
        c.classList.toggle("is-active", active);
        c.setAttribute("aria-pressed", String(active));
      });
      renderCatalog();
    });
  });

  if (viewAllBtn) {
    viewAllBtn.addEventListener("click", function () {
      showAllCourses = !showAllCourses;
      renderCatalog();
    });
  }

  renderCatalog();

  /* =========================================================
     4. Accessible Modal Helper (Syllabus + Enrollment)
     ========================================================= */
  function createModalController(backdropId, modalId, closeBtnId) {
    const backdrop = document.getElementById(backdropId);
    const modal = document.getElementById(modalId);
    const closeBtn = document.getElementById(closeBtnId);
    let lastTrigger = null;

    function open(triggerEl) {
      if (!backdrop) return;
      lastTrigger = triggerEl || document.activeElement;
      backdrop.hidden = false;
      document.body.style.overflow = "hidden";
      if (closeBtn) closeBtn.focus();
    }

    function close() {
      if (!backdrop || backdrop.hidden) return;
      backdrop.hidden = true;
      document.body.style.overflow = "";
      if (lastTrigger && typeof lastTrigger.focus === "function") {
        lastTrigger.focus();
      }
    }

    if (closeBtn) closeBtn.addEventListener("click", close);
    if (backdrop) {
      backdrop.addEventListener("click", function (event) {
        if (event.target === backdrop) close();
      });
    }

    document.addEventListener("keydown", function (event) {
      if (!backdrop || backdrop.hidden) return;
      if (event.key === "Escape") {
        event.preventDefault();
        close();
        return;
      }
      if (event.key === "Tab" && modal) {
        const focusable = modal.querySelectorAll(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    });

    return { open: open, close: close };
  }

  const syllabusModal = createModalController("syllabusModalBackdrop", "syllabusModal", "modalCloseBtn");
  const enrollModal = createModalController("enrollModalBackdrop", "enrollModal", "enrollCloseBtn");

  const modalCourseTag = document.getElementById("modalCourseTag");
  const modalCourseTitle = document.getElementById("modalCourseTitle");
  const modalCourseSummary = document.getElementById("modalCourseSummary");
  const modalSyllabusList = document.getElementById("modalSyllabusList");
  const modalDismissBtn = document.getElementById("modalDismissBtn");
  const modalEnrollBtn = document.getElementById("modalEnrollBtn");
  const enrollCourseSelect = document.getElementById("enrollCourseSelect");

  let activeSyllabusCourseId = "web-dev";

  document.querySelectorAll("[data-preview-course]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      const id = btn.getAttribute("data-preview-course");
      const course = id && COURSES[id];
      if (!course) return;
      activeSyllabusCourseId = id;
      if (modalCourseTag) modalCourseTag.textContent = course.tag;
      if (modalCourseTitle) modalCourseTitle.textContent = course.title;
      if (modalCourseSummary) modalCourseSummary.textContent = course.summary;
      if (modalSyllabusList) {
        modalSyllabusList.innerHTML = "";
        course.roadmap.forEach(function (step) {
          const li = document.createElement("li");
          li.textContent = step;
          modalSyllabusList.appendChild(li);
        });
      }
      syllabusModal.open(btn);
    });
  });

  if (modalDismissBtn) modalDismissBtn.addEventListener("click", syllabusModal.close);

  if (modalEnrollBtn) {
    modalEnrollBtn.addEventListener("click", function () {
      if (enrollCourseSelect) enrollCourseSelect.value = activeSyllabusCourseId;
      syllabusModal.close();
      enrollModal.open(modalEnrollBtn);
    });
  }

  document.querySelectorAll("[data-open-enroll]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      enrollModal.open(btn);
    });
  });

  /* =========================================================
     5. Interactive Progress Tracking Demo
     ========================================================= */
  const LESSONS = {
    l1: { xp: 120, html: 35, js: 10, ship: 10 },
    l2: { xp: 160, html: 40, js: 15, ship: 10 },
    l3: { xp: 180, html: 15, js: 35, ship: 15 },
    l4: { xp: 200, html: 5, js: 25, ship: 25 },
    l5: { xp: 240, html: 5, js: 15, ship: 40 }
  };

  const lessonRows = document.querySelectorAll("[data-lesson-id]");
  const presetBtns = document.querySelectorAll("[data-preset]");
  const completeNextBtn = document.getElementById("completeNextBtn");
  const completeNextLabel = document.getElementById("completeNextLabel");
  const progressSummaryText = document.getElementById("progressSummaryText");
  const demoRingFill = document.getElementById("demoRingFill");
  const demoPercentText = document.getElementById("demoPercentText");
  const demoRankPill = document.getElementById("demoRankPill");
  const demoXpText = document.getElementById("demoXpText");
  const demoStreakNote = document.getElementById("demoStreakNote");
  const todayStreakPip = document.getElementById("todayStreakPip");
  const skillHtmlVal = document.getElementById("skillHtmlVal");
  const skillJsVal = document.getElementById("skillJsVal");
  const skillShipVal = document.getElementById("skillShipVal");
  const skillHtmlBar = document.getElementById("skillHtmlBar");
  const skillJsBar = document.getElementById("skillJsBar");
  const skillShipBar = document.getElementById("skillShipBar");
  const trophyFirst = document.getElementById("trophyFirst");
  const trophyStreak = document.getElementById("trophyStreak");
  const trophyCert = document.getElementById("trophyCert");

  const RING_CIRC = 2 * Math.PI * 44; // ~276.46

  function renderProgressDemo() {
    const doneIds = [];
    lessonRows.forEach(function (row) {
      if (row.classList.contains("is-done")) {
        doneIds.push(row.getAttribute("data-lesson-id"));
      }
    });

    const count = doneIds.length;
    const total = lessonRows.length;
    const pct = Math.round((count / total) * 100);

    let xp = 0;
    let html = 0;
    let js = 0;
    let ship = 0;

    doneIds.forEach(function (id) {
      const m = LESSONS[id];
      if (!m) return;
      xp += m.xp;
      html += m.html;
      js += m.js;
      ship += m.ship;
    });

    html = Math.min(100, html);
    js = Math.min(100, js);
    ship = Math.min(100, ship);

    if (demoRingFill) demoRingFill.style.strokeDashoffset = String(RING_CIRC * (1 - pct / 100));
    if (demoPercentText) demoPercentText.textContent = pct + "%";
    if (demoXpText) demoXpText.textContent = String(xp);
    if (progressSummaryText) {
      progressSummaryText.textContent = count + " of " + total + " modules • " + xp + " XP";
    }

    if (demoRankPill) {
      if (count === 0) demoRankPill.textContent = "Level 1 • Explorer";
      else if (count <= 2) demoRankPill.textContent = "Level 2 • Apprentice";
      else if (count <= 4) demoRankPill.textContent = "Level 3 • Builder";
      else demoRankPill.textContent = "Level 4 • Graduate";
    }

    const streakLit = count >= 3;
    if (todayStreakPip) todayStreakPip.classList.toggle("is-lit", streakLit);
    if (demoStreakNote) {
      demoStreakNote.textContent = streakLit
        ? "5-day learning streak active"
        : "Complete 3 modules to extend today's streak";
    }

    if (skillHtmlVal) skillHtmlVal.textContent = html + "%";
    if (skillJsVal) skillJsVal.textContent = js + "%";
    if (skillShipVal) skillShipVal.textContent = ship + "%";
    if (skillHtmlBar) skillHtmlBar.style.width = html + "%";
    if (skillJsBar) skillJsBar.style.width = js + "%";
    if (skillShipBar) skillShipBar.style.width = ship + "%";

    if (trophyFirst) trophyFirst.classList.toggle("is-unlocked", count >= 1);
    if (trophyStreak) trophyStreak.classList.toggle("is-unlocked", count >= 3);
    if (trophyCert) trophyCert.classList.toggle("is-unlocked", count === total);

    if (completeNextLabel) {
      completeNextLabel.textContent = count === total ? "Reset Demo" : "Complete Next Lesson";
    }
  }

  function applyDemoPreset(name) {
    lessonRows.forEach(function (row, idx) {
      const done = name === "all" ? true : name === "mid" ? idx < 3 : false;
      row.classList.toggle("is-done", done);
      row.setAttribute("aria-pressed", String(done));
    });
    presetBtns.forEach(function (btn) {
      const match = btn.getAttribute("data-preset") === name;
      btn.classList.toggle("is-active", match);
      btn.setAttribute("aria-pressed", String(match));
    });
    renderProgressDemo();
  }

  lessonRows.forEach(function (row) {
    row.addEventListener("click", function () {
      const next = !row.classList.contains("is-done");
      row.classList.toggle("is-done", next);
      row.setAttribute("aria-pressed", String(next));
      presetBtns.forEach(function (btn) {
        btn.classList.remove("is-active");
        btn.setAttribute("aria-pressed", "false");
      });
      renderProgressDemo();
    });
  });

  presetBtns.forEach(function (btn) {
    btn.addEventListener("click", function () {
      const preset = btn.getAttribute("data-preset");
      if (preset) applyDemoPreset(preset);
    });
  });

  if (completeNextBtn) {
    completeNextBtn.addEventListener("click", function () {
      const nextRow = Array.from(lessonRows).find(function (row) {
        return !row.classList.contains("is-done");
      });
      if (nextRow) {
        nextRow.classList.add("is-done");
        nextRow.setAttribute("aria-pressed", "true");
        presetBtns.forEach(function (btn) {
          btn.classList.remove("is-active");
          btn.setAttribute("aria-pressed", "false");
        });
        renderProgressDemo();
      } else {
        applyDemoPreset("none");
      }
    });
  }

  renderProgressDemo();

  /* =========================================================
     6. Enrollment Modal Form Validation
     ========================================================= */
  const enrollForm = document.getElementById("enrollForm");
  const enrollNameInput = document.getElementById("enrollName");
  const enrollEmailInput = document.getElementById("enrollEmail");
  const errorSummary = document.getElementById("formErrorSummary");
  const errorSummaryList = document.getElementById("errorSummaryList");
  const enrollSuccess = document.getElementById("enrollSuccess");
  const enrollSuccessText = document.getElementById("enrollSuccessText");
  const enrollTicket = document.getElementById("enrollTicket");
  const enrollDoneBtn = document.getElementById("enrollDoneBtn");

  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  function setError(input, errId, msg) {
    const errEl = document.getElementById(errId);
    if (!input || !errEl) return;
    if (msg) {
      input.setAttribute("aria-invalid", "true");
      errEl.textContent = msg;
      errEl.hidden = false;
    } else {
      input.removeAttribute("aria-invalid");
      errEl.textContent = "";
      errEl.hidden = true;
    }
  }

  function validateInput(input) {
    if (!input) return "";
    const val = input.value.trim();
    if (input.id === "enrollName") {
      if (!val) return "Enter your full name.";
      return "";
    }
    if (input.id === "enrollEmail") {
      if (!val) return "Enter an email address.";
      if (!EMAIL_RE.test(val)) return "Enter a valid email address with @ and a domain.";
      return "";
    }
    return "";
  }

  [
    { el: enrollNameInput, errId: "enrollNameError" },
    { el: enrollEmailInput, errId: "enrollEmailError" }
  ].forEach(function (field) {
    if (!field.el) return;
    field.el.addEventListener("blur", function () {
      if (field.el.value.trim() !== "") {
        setError(field.el, field.errId, validateInput(field.el));
      }
    });
    field.el.addEventListener("input", function () {
      if (field.el.getAttribute("aria-invalid") === "true") {
        const msg = validateInput(field.el);
        if (!msg) setError(field.el, field.errId, "");
      }
    });
  });

  if (enrollForm) {
    enrollForm.addEventListener("submit", function (event) {
      event.preventDefault();
      const fields = [
        { el: enrollNameInput, errId: "enrollNameError" },
        { el: enrollEmailInput, errId: "enrollEmailError" }
      ];
      const errors = [];

      fields.forEach(function (f) {
        const msg = validateInput(f.el);
        setError(f.el, f.errId, msg);
        if (msg) errors.push({ id: f.el.id, msg: msg });
      });

      if (errors.length > 0) {
        if (errorSummary && errorSummaryList) {
          errorSummaryList.innerHTML = "";
          errors.forEach(function (err) {
            const li = document.createElement("li");
            const a = document.createElement("a");
            a.href = "#" + err.id;
            a.textContent = err.msg;
            a.addEventListener("click", function (e) {
              e.preventDefault();
              const target = document.getElementById(err.id);
              if (target) target.focus();
            });
            li.appendChild(a);
            errorSummaryList.appendChild(li);
          });
          errorSummary.hidden = false;
          errorSummary.focus();
        }
        return;
      }

      if (errorSummary) errorSummary.hidden = true;

      const name = enrollNameInput ? enrollNameInput.value.trim() : "";
      const email = enrollEmailInput ? enrollEmailInput.value.trim() : "";
      const courseId = enrollCourseSelect ? enrollCourseSelect.value : "web-dev";
      const course = COURSES[courseId] || COURSES["web-dev"];

      if (enrollSuccessText) {
        enrollSuccessText.textContent =
          "Welcome, " + name + "! Your 7-day free trial is ready for " + email + ".";
      }
      if (enrollTicket) {
        enrollTicket.textContent = "Starter Course: " + course.title + " (" + course.meta + ")";
      }
      enrollForm.hidden = true;
      if (enrollSuccess) {
        enrollSuccess.hidden = false;
        enrollSuccess.focus();
      }
    });
  }

  if (enrollDoneBtn) {
    enrollDoneBtn.addEventListener("click", function () {
      if (enrollSuccess) enrollSuccess.hidden = true;
      if (enrollForm) enrollForm.hidden = false;
      enrollModal.close();
    });
  }
})();
