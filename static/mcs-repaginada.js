/* ==========================================================================
   SQM Brasil Design System — Camada Interativa Stitch (Mobile + Desktop)
   Chips temáticos "Explorar por tema", botão "Ver todos", gaveta "Todas ->",
   Modal de Conforto Visual (Padrão / Escuro Suave / Maior Contraste) e Nav.
   ========================================================================== */

(function () {
  "use strict";

  const quickChipsEl = document.getElementById("quick-syndrome-chips");
  const filterSyndromeEl = document.getElementById("filter-syndrome");
  const filterCategoryEl = document.getElementById("filter-category");
  const filterSearchEl = document.getElementById("filter-search");
  const topbarSearchEl = document.getElementById("topbar-search");
  const topbarLabelEl = document.getElementById("topbar-active-label");
  const btnSeeAllStories = document.getElementById("btn-see-all-stories");
  const btnToggleFullFeed = document.getElementById("btn-toggle-full-feed");
  const fullFeedDrawer = document.getElementById("full-feed-drawer");

  const SECTION_LABELS = {
    inicio: "Início",
    noticias: "Notícias & Guias",
    comunidade: "Relatos da Comunidade",
    conheca: "Guia SQM",
    compartilhar: "Enviar Relato",
  };

  /* 1. Sincroniza busca da Topbar Desktop com #filter-search real */
  if (topbarSearchEl && filterSearchEl) {
    topbarSearchEl.addEventListener("input", () => {
      filterSearchEl.value = topbarSearchEl.value;
      filterSearchEl.dispatchEvent(new Event("input", { bubbles: true }));
    });
    topbarSearchEl.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        const sec = document.getElementById("comunidade");
        if (sec) sec.scrollIntoView({ behavior: "smooth" });
      }
    });
  }

  /* 2. Estado ativo da Sidebar Desktop + Barra Inferior Mobile */
  function setActiveNav(targetId) {
    document.querySelectorAll("[data-nav-target]").forEach((el) => {
      el.classList.toggle("is-active", el.getAttribute("data-nav-target") === targetId);
    });
    if (topbarLabelEl && SECTION_LABELS[targetId]) {
      topbarLabelEl.textContent = SECTION_LABELS[targetId];
    }
  }

  document.querySelectorAll("[data-nav-target]").forEach((el) => {
    el.addEventListener("click", () => {
      setActiveNav(el.getAttribute("data-nav-target"));
    });
  });

  if ("IntersectionObserver" in window) {
    const sections = ["inicio", "noticias", "comunidade", "conheca", "compartilhar"]
      .map((id) => document.getElementById(id))
      .filter(Boolean);

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible.length > 0) {
          setActiveNav(visible[0].target.id);
        }
      },
      { rootMargin: "-18% 0px -55% 0px", threshold: [0.1, 0.35, 0.6] }
    );

    sections.forEach((sec) => observer.observe(sec));
  }

  /* 3. Botão "Todas ->" na faixa editorial Notícias & Guias */
  if (btnToggleFullFeed && fullFeedDrawer) {
    btnToggleFullFeed.addEventListener("click", () => {
      const willOpen = fullFeedDrawer.hidden;
      fullFeedDrawer.hidden = !willOpen;
      if (willOpen) {
        fullFeedDrawer.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    });
  }

  /* 4. Chips Temáticos Stitch ("Explorar por tema") filtrando #posts-list ao vivo */
  function formatStitchChipLabel(slug, acronym) {
    const s = (slug || "").toLowerCase();
    if (s === "sqm") return "SQM / MCS";
    if (s.includes("sam") || s.includes("mcas")) return "SAM / MCAS";
    if (s.includes("ssc")) return "SSC";
    if (s.includes("fibro")) return acronym || "Fibromialgia";
    return acronym || slug;
  }

  function renderStitchThemeChips() {
    if (!quickChipsEl || !filterSyndromeEl) return;
    const activeVal = filterSyndromeEl.value || "all";
    const options = Array.from(filterSyndromeEl.options).filter((o) => o.value !== "all");
    if (!options.length) return;

    quickChipsEl.innerHTML = "";
    options.forEach((opt) => {
      const slug = opt.value;
      const acronym = (opt.textContent || "").split("—")[0].trim();
      const label = formatStitchChipLabel(slug, acronym);
      const isActive = activeVal === slug;

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "stitch-theme-chip" + (isActive ? " is-active" : "");
      btn.setAttribute("aria-pressed", isActive ? "true" : "false");
      btn.textContent = label;
      btn.addEventListener("click", () => {
        filterSyndromeEl.value = filterSyndromeEl.value === slug ? "all" : slug;
        filterSyndromeEl.dispatchEvent(new Event("change", { bubbles: true }));
        renderStitchThemeChips();
      });
      quickChipsEl.appendChild(btn);
    });
  }

  if (filterSyndromeEl && "MutationObserver" in window) {
    const mo = new MutationObserver(renderStitchThemeChips);
    mo.observe(filterSyndromeEl, { childList: true });
    filterSyndromeEl.addEventListener("change", renderStitchThemeChips);
  }

  if (btnSeeAllStories && filterSyndromeEl) {
    btnSeeAllStories.addEventListener("click", () => {
      filterSyndromeEl.value = "all";
      if (filterCategoryEl) filterCategoryEl.value = "all";
      if (filterSearchEl) filterSearchEl.value = "";
      if (topbarSearchEl) topbarSearchEl.value = "";
      filterSyndromeEl.dispatchEvent(new Event("change", { bubbles: true }));
      renderStitchThemeChips();
    });
  }

  /* 5. Modal Stitch de Conforto Visual (Padrão / Escuro Suave / Maior Contraste) */
  const btnOpenComfort = document.getElementById("theme-toggle");
  const modalComfort = document.getElementById("modal-comfort");
  const btnCloseComfort = document.getElementById("btn-close-comfort");
  const optDefault = document.getElementById("btn-comfort-default");
  const optDark = document.getElementById("btn-comfort-dark");
  const optHigh = document.getElementById("btn-comfort-high");

  function syncComfortOptions() {
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    const isHigh = document.documentElement.getAttribute("data-contrast") === "high";
    if (optDefault) optDefault.classList.toggle("is-selected", !isDark && !isHigh);
    if (optDark) optDark.classList.toggle("is-selected", isDark);
    if (optHigh) optHigh.classList.toggle("is-selected", isHigh && !isDark);
  }

  if (btnOpenComfort && modalComfort) {
    syncComfortOptions();
    btnOpenComfort.addEventListener("click", (e) => {
      e.stopImmediatePropagation();
      syncComfortOptions();
      modalComfort.hidden = false;
    });

    if (btnCloseComfort) {
      btnCloseComfort.addEventListener("click", () => {
        modalComfort.hidden = true;
      });
    }

    modalComfort.addEventListener("click", (e) => {
      if (e.target === modalComfort) modalComfort.hidden = true;
    });

    if (optDefault) {
      optDefault.addEventListener("click", () => {
        document.documentElement.removeAttribute("data-theme");
        document.documentElement.removeAttribute("data-contrast");
        localStorage.setItem("mcs_zebras_theme", "light");
        localStorage.setItem("mcs_zebras_contrast", "normal");
        syncComfortOptions();
      });
    }

    if (optDark) {
      optDark.addEventListener("click", () => {
        document.documentElement.setAttribute("data-theme", "dark");
        document.documentElement.removeAttribute("data-contrast");
        localStorage.setItem("mcs_zebras_theme", "dark");
        localStorage.setItem("mcs_zebras_contrast", "normal");
        syncComfortOptions();
      });
    }

    if (optHigh) {
      optHigh.addEventListener("click", () => {
        document.documentElement.removeAttribute("data-theme");
        document.documentElement.setAttribute("data-contrast", "high");
        localStorage.setItem("mcs_zebras_theme", "light");
        localStorage.setItem("mcs_zebras_contrast", "high");
        syncComfortOptions();
      });
    }
  }

  /* 6. Foco suave ao clicar em "+ Enviar Relato" */
  const btnOpenReport = document.getElementById("btn-open-report");
  if (btnOpenReport) {
    btnOpenReport.addEventListener("click", () => {
      setTimeout(() => {
        const titleInput = document.getElementById("post-title");
        if (titleInput) titleInput.focus({ preventScroll: true });
      }, 420);
    });
  }

  /* 7. PWA: Registro do Service Worker + Instalação em 1 Toque (Android/PC/iOS) */
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
    });
  }

  let deferredInstallPrompt = null;
  const installButtons = document.querySelectorAll("[data-pwa-install]");
  const installSeps = document.querySelectorAll("[data-pwa-install-sep]");
  const modalPwa = document.getElementById("modal-pwa-install");
  const btnClosePwaModal = document.getElementById("btn-close-pwa-modal");
  const stepIos = document.getElementById("pwa-step-ios");
  const stepBrowser = document.getElementById("pwa-step-browser");

  function isRunningStandalone() {
    return (
      (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
      window.navigator.standalone === true
    );
  }

  function hideInstallControls() {
    installButtons.forEach((btn) => {
      btn.hidden = true;
      btn.style.display = "none";
    });
    installSeps.forEach((sep) => {
      sep.hidden = true;
      sep.style.display = "none";
    });
  }

  if (isRunningStandalone()) {
    hideInstallControls();
  }

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    installButtons.forEach((btn) => btn.classList.add("is-native-ready"));
  });

  window.addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;
    hideInstallControls();
    if (modalPwa) modalPwa.hidden = true;
  });

  installButtons.forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (deferredInstallPrompt) {
        deferredInstallPrompt.prompt();
        try {
          const choice = await deferredInstallPrompt.userChoice;
          if (choice && choice.outcome === "accepted") {
            hideInstallControls();
          }
        } catch (err) {}
        deferredInstallPrompt = null;
        return;
      }

      if (modalPwa) {
        const ua = navigator.userAgent || "";
        const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
        if (stepIos && stepBrowser) {
          stepIos.style.order = isIOS ? "1" : "2";
          stepBrowser.style.order = isIOS ? "2" : "1";
        }
        modalPwa.hidden = false;
      }
    });
  });

  if (modalPwa) {
    if (btnClosePwaModal) {
      btnClosePwaModal.addEventListener("click", () => {
        modalPwa.hidden = true;
      });
    }
    modalPwa.addEventListener("click", (e) => {
      if (e.target === modalPwa) modalPwa.hidden = true;
    });
  }

  renderStitchThemeChips();
})();
