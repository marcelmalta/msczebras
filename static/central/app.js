(function () {
  "use strict";

  const ECO = window.SQM_ECOSSISTEMA;
  const CONT = window.SQM_CONTEUDOS;

  if (!ECO || !CONT) {
    console.error("Dados locais SQM não encontrados (dados/ecossistema.js e dados/conteudos.js).");
    return;
  }

  const STORAGE_KEYS = {
    theme: "sqm_cmd_theme",
    ig: "sqm_cmd_ig_state_v1",
    checklist: "sqm_cmd_checklist_v1",
    kanban: "sqm_cmd_kanban_v1",
    ultra: "sqm_cmd_ultra_daily_v1",
    extraPautas: "sqm_cmd_extra_pautas_v1"
  };

  const KANBAN_COLS = [
    "Novidade Detectada",
    "Gerando no Ultra",
    "No Site + Arte Pronta",
    "Publicado"
  ];

  const HIGHLIGHT_ICONS = {
    leaf: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg>',
    info: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>',
    home: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>',
    shield: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
    heart: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>'
  };

  function safeRead(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function safeWrite(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {}
  }

  function getTodayKey() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function getYesterdayKey() {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.hidden = true;
    }, 2600);
  }

  function copyText(text, successMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        () => showToast(successMsg || "Copiado!"),
        () => fallbackCopy(text, successMsg)
      );
    } else {
      fallbackCopy(text, successMsg);
    }
  }

  function fallbackCopy(text, successMsg) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      showToast(successMsg || "Copiado!");
    } catch (e) {
      showToast("Não foi possível copiar automaticamente.");
    }
    document.body.removeChild(ta);
  }

  /* ============ ESTADO ============ */
  const extraPautas = safeRead(STORAGE_KEYS.extraPautas, []);
  const allCampaigns = CONT.campanhas.concat(extraPautas);

  const savedIg = safeRead(STORAGE_KEYS.ig, null);
  let igState = savedIg && Array.isArray(savedIg.grade)
    ? savedIg
    : {
        nome: ECO.instagram.nome,
        bio: ECO.instagram.bioPadrao,
        grade: ECO.instagram.grade3x3.map((item) => ({ ...item }))
      };

  let currentSiteRoute = "inicio";
  let sheetHugCount = ECO.siteApp.bottomSheetDemo.apoios;
  let checklistState = safeRead(STORAGE_KEYS.checklist, {});
  let kanbanStatusMap = safeRead(STORAGE_KEYS.kanban, {});
  let remodelFilter = "all";
  let radarChannelFilter = "all";

  function initUltraState() {
    const today = getTodayKey();
    const yesterday = getYesterdayKey();
    const saved = safeRead(STORAGE_KEYS.ultra, null);
    if (!saved) {
      const fresh = {
        date: today,
        streak: 1,
        lastActiveDate: today,
        omniDone: {},
        nanoCount: 0,
        nanoGoal: 25,
        lyriaDone: {},
        geminiDone: {}
      };
      safeWrite(STORAGE_KEYS.ultra, fresh);
      return fresh;
    }
    if (saved.date !== today) {
      const hadActivityYesterday =
        saved.lastActiveDate === yesterday &&
        (saved.nanoCount > 0 || Object.values(saved.omniDone || {}).some(Boolean) || Object.values(saved.lyriaDone || {}).some(Boolean));
      const updated = {
        date: today,
        streak: hadActivityYesterday ? (saved.streak || 1) + 1 : 1,
        lastActiveDate: today,
        omniDone: {},
        nanoCount: 0,
        nanoGoal: saved.nanoGoal || 25,
        lyriaDone: {},
        geminiDone: {}
      };
      safeWrite(STORAGE_KEYS.ultra, updated);
      return updated;
    }
    return saved;
  }

  let ultraState = initUltraState();

  function saveUltra() {
    ultraState.lastActiveDate = getTodayKey();
    safeWrite(STORAGE_KEYS.ultra, ultraState);
  }

  /* ============ TEMA LIGHT / DARK ============ */
  function syncThemeUI() {
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    const moon = document.getElementById("icon-moon");
    const sun = document.getElementById("icon-sun");
    const label = document.getElementById("theme-toggle-label");
    if (moon) moon.style.display = isDark ? "none" : "block";
    if (sun) sun.style.display = isDark ? "block" : "none";
    if (label) label.textContent = isDark ? "Modo Claro (Ar Puro)" : "Modo Conforto Visual";
  }

  function toggleTheme() {
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    if (isDark) {
      document.documentElement.removeAttribute("data-theme");
      localStorage.setItem(STORAGE_KEYS.theme, "light");
    } else {
      document.documentElement.setAttribute("data-theme", "dark");
      localStorage.setItem(STORAGE_KEYS.theme, "dark");
    }
    syncThemeUI();
    showToast(isDark ? "Light Mode (Ar Puro) ativado em ambos!" : "Dark Mode (Conforto Visual) ativado em ambos!");
  }

  /* ============ NAVEGAÇÃO ENTRE ABAS ============ */
  function switchTab(tabId) {
    document.querySelectorAll(".tab-trigger").forEach((btn) => {
      const active = btn.dataset.tab === tabId;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
    document.querySelectorAll(".tab-panel").forEach((panel) => {
      panel.classList.toggle("active", panel.id === `tab-${tabId}`);
    });
    if (tabId === "construtor") {
      renderCanvas();
    }
  }

  /* ============ ABA 1: VISÃO 360º ============ */
  function renderChannels() {
    const strip = document.getElementById("channel-strip");
    if (!strip) return;
    strip.innerHTML = ECO.meta.canais
      .map(
        (c) => `
      <div class="channel-chip">
        <div>
          <strong>${escapeHtml(c.nome)}</strong>
          <span>${escapeHtml(c.handle)}</span>
        </div>
        <span class="channel-tag">${escapeHtml(c.status)}</span>
      </div>`
      )
      .join("");
  }

  let dragIndex = null;

  function renderInstagramSim() {
    const handleTop = document.getElementById("ig-handle-top");
    const nameInput = document.getElementById("ig-name-input");
    const bioInput = document.getElementById("ig-bio-input");
    const linkLabel = document.getElementById("ig-bio-link-label");
    const hlWrap = document.getElementById("ig-highlights");
    const grid = document.getElementById("ig-grid");

    if (handleTop) handleTop.textContent = ECO.instagram.handle;
    document.getElementById("ig-stat-posts").textContent = ECO.instagram.postsCount;
    document.getElementById("ig-stat-followers").textContent = ECO.instagram.seguidores;
    document.getElementById("ig-stat-following").textContent = ECO.instagram.seguindo;
    if (nameInput) nameInput.value = igState.nome;
    if (bioInput) bioInput.value = igState.bio;
    if (linkLabel) linkLabel.textContent = ECO.instagram.linkBioTexto;

    if (hlWrap) {
      hlWrap.innerHTML = ECO.instagram.destaques
        .map(
          (d) => `
        <button class="hl-item" type="button" data-hl-route="${escapeHtml(d.rota)}" title="${escapeHtml(d.descricao)}">
          <span class="hl-ring">${HIGHLIGHT_ICONS[d.icone] || HIGHLIGHT_ICONS.leaf}</span>
          <span>${escapeHtml(d.titulo)}</span>
        </button>`
        )
        .join("");
      hlWrap.querySelectorAll(".hl-item").forEach((btn) => {
        btn.addEventListener("click", () => {
          navigateSiteSim(btn.dataset.hlRoute, `Destaque clicado → abrindo rota #${btn.dataset.hlRoute} no Site/App SQM`);
        });
      });
    }

    if (grid) {
      grid.innerHTML = igState.grade
        .map(
          (tile, idx) => `
        <div class="ig-tile tom-${escapeHtml(tile.tom)}" draggable="true" data-idx="${idx}" title="Arraste para reordenar ou use os botões">
          <div class="tile-top">
            <span class="tile-badge">${escapeHtml(tile.badge)}</span>
            <span class="tile-badge">${tile.tipo.includes("Reels") ? "▶" : "▣"}</span>
          </div>
          <div>
            <div class="tile-title">${escapeHtml(tile.titulo)}</div>
            <div class="tile-sub">${escapeHtml(tile.subtitulo)}</div>
          </div>
          <div class="tile-actions">
            <button class="tile-mini-btn" type="button" data-move="left" data-idx="${idx}" aria-label="Mover para esquerda">◀</button>
            <button class="tile-mini-btn" type="button" data-open-camp="${escapeHtml(tile.campanhaId || "camp-01")}" title="Abrir no Construtor PNG">✎</button>
            <button class="tile-mini-btn" type="button" data-move="right" data-idx="${idx}" aria-label="Mover para direita">▶</button>
          </div>
        </div>`
        )
        .join("");

      grid.querySelectorAll(".ig-tile").forEach((el) => {
        el.addEventListener("dragstart", () => {
          dragIndex = Number(el.dataset.idx);
          el.classList.add("dragging");
        });
        el.addEventListener("dragend", () => {
          el.classList.remove("dragging");
          grid.querySelectorAll(".ig-tile").forEach((t) => t.classList.remove("drag-over"));
        });
        el.addEventListener("dragover", (e) => {
          e.preventDefault();
          el.classList.add("drag-over");
        });
        el.addEventListener("dragleave", () => el.classList.remove("drag-over"));
        el.addEventListener("drop", (e) => {
          e.preventDefault();
          const targetIdx = Number(el.dataset.idx);
          if (dragIndex !== null && dragIndex !== targetIdx) {
            swapGrid(dragIndex, targetIdx);
          }
          dragIndex = null;
        });
      });

      grid.querySelectorAll("[data-move]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          const idx = Number(btn.dataset.idx);
          const dir = btn.dataset.move === "left" ? -1 : 1;
          const next = idx + dir;
          if (next >= 0 && next < igState.grade.length) {
            swapGrid(idx, next);
          }
        });
      });

      grid.querySelectorAll("[data-open-camp]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          openCampaignInBuilder(btn.dataset.openCamp, "1080x1350", 0);
        });
      });
    }
  }

  function swapGrid(a, b) {
    const arr = igState.grade.slice();
    const moved = arr.splice(a, 1)[0];
    arr.splice(b, 0, moved);
    igState.grade = arr;
    safeWrite(STORAGE_KEYS.ig, igState);
    renderInstagramSim();
    showToast("Grade 3×3 reorganizada!");
  }

  function navigateSiteSim(routeKey, toastMsg) {
    if (!ECO.siteApp.rotas[routeKey]) routeKey = "inicio";
    currentSiteRoute = routeKey;
    renderSiteSim();
    const banner = document.getElementById("site-route-toast");
    if (banner && toastMsg) {
      banner.textContent = toastMsg;
      banner.hidden = false;
      setTimeout(() => {
        banner.hidden = true;
      }, 3600);
    }
  }

  function renderSiteSim() {
    const r = ECO.siteApp.rotas[currentSiteRoute] || ECO.siteApp.rotas.inicio;
    const body = document.getElementById("site-phone-body");
    document.querySelectorAll("#site-route-tabs .route-pill").forEach((b) => {
      b.classList.toggle("active", b.dataset.route === currentSiteRoute);
    });
    if (!body) return;
    body.innerHTML = `
      <div class="sp-hero">
        <span class="sp-hero-pill">${escapeHtml(r.pill)}</span>
        <h3>${escapeHtml(r.titulo)}</h3>
        <p>${escapeHtml(r.subtitulo)}</p>
        <div class="sp-cta-row">
          <button class="btn btn-primary btn-sm" type="button" id="sp-cta-1">${escapeHtml(r.ctaPrimario)}</button>
          <button class="btn btn-soft btn-sm" type="button" id="sp-cta-2">${escapeHtml(r.ctaSecundario)}</button>
        </div>
      </div>
      <div class="sp-cards">
        ${r.cards
          .map(
            (c) => `
          <div class="sp-card">
            <small>${escapeHtml(c.tag)}</small>
            <strong>${escapeHtml(c.titulo)}</strong>
            <p>${escapeHtml(c.texto)}</p>
          </div>`
          )
          .join("")}
      </div>`;

    const c1 = document.getElementById("sp-cta-1");
    const c2 = document.getElementById("sp-cta-2");
    if (c1) {
      c1.addEventListener("click", () => {
        if (currentSiteRoute === "comunidade") {
          openBottomSheetDemo();
        } else {
          navigateSiteSim("comunidade", "Navegando para a Roda de Conversa (#comunidade)");
        }
      });
    }
    if (c2) {
      c2.addEventListener("click", () => {
        navigateSiteSim(currentSiteRoute === "conheca" ? "inicio" : "conheca");
      });
    }
  }

  function openBottomSheetDemo() {
    const s = ECO.siteApp.bottomSheetDemo;
    document.getElementById("sheet-cat").textContent = s.categoria;
    document.getElementById("sheet-title").textContent = s.titulo;
    document.getElementById("sheet-meta").textContent = `${s.autor} • ${s.tempo}`;
    document.getElementById("sheet-body").textContent = s.corpo;
    document.getElementById("sheet-hug-count").textContent = String(sheetHugCount);
    document.getElementById("site-bottom-sheet").hidden = false;
  }

  function renderOgPreview() {
    const og = ECO.siteApp.ogPreview;
    document.getElementById("wa-og-img").src = og.imagem;
    document.getElementById("wa-og-domain").textContent = og.dominio;
    document.getElementById("wa-og-title").textContent = og.titulo;
    document.getElementById("wa-og-desc").textContent = og.descricao;
  }

  function renderHealthPanel() {
    const barsWrap = document.getElementById("health-bars");
    const avgEl = document.getElementById("health-avg");
    const chkWrap = document.getElementById("health-checklist");
    const progEl = document.getElementById("checklist-progress");
    const statusNote = document.getElementById("health-status-note");

    if (statusNote) {
      statusNote.innerHTML = `${escapeHtml(ECO.meta.statusAuditoria)} • Pasta detectada: <span class="mono">${escapeHtml(ECO.meta.pastaSiteDetectada)}</span>`;
    }

    const notas = ECO.siteApp.notasSaude;
    const avg = notas.reduce((acc, n) => acc + n.nota, 0) / notas.length;
    if (avgEl) avgEl.textContent = avg.toFixed(1).replace(".", ",");

    if (barsWrap) {
      barsWrap.innerHTML = notas
        .map(
          (n) => `
        <div>
          <div class="bar-item-head">
            <span>${escapeHtml(n.nome)}</span>
            <span class="mono">${n.nota.toFixed(1).replace(".", ",")}/10</span>
          </div>
          <div class="bar-track">
            <div class="bar-fill ${n.nota < 5 ? "low" : ""}" style="width:${Math.round(n.nota * 10)}%"></div>
          </div>
          <p class="bar-obs">${escapeHtml(n.obs)}</p>
        </div>`
        )
        .join("");
    }

    const items = ECO.siteApp.checklistMelhorias;
    let doneCount = 0;
    if (chkWrap) {
      chkWrap.innerHTML = items
        .map((it) => {
          const checked = checklistState[it.id] !== undefined ? checklistState[it.id] : it.feito;
          if (checked) doneCount += 1;
          return `
          <label class="chk-row ${checked ? "done" : ""}">
            <input type="checkbox" data-chk-id="${escapeHtml(it.id)}" ${checked ? "checked" : ""} />
            <div>
              <span class="chk-cat">${escapeHtml(it.categoria)}</span>
              <span>${escapeHtml(it.texto)}</span>
            </div>
          </label>`;
        })
        .join("");

      chkWrap.querySelectorAll("input[type='checkbox']").forEach((inp) => {
        inp.addEventListener("change", () => {
          checklistState[inp.dataset.chkId] = inp.checked;
          safeWrite(STORAGE_KEYS.checklist, checklistState);
          renderHealthPanel();
        });
      });
    }
    if (progEl) progEl.textContent = `${doneCount}/${items.length} concluídos`;
  }

  /* ============ ABA 2: CONSTRUTOR PNG (CANVAS 2D) ============ */
  const builderState = {
    campaignId: allCampaigns[0].id,
    format: "1080x1350",
    slideIndex: 0,
    layout: "capa",
    tone: "light",
    tag: "",
    title: "",
    body: "",
    cta: "",
    handle: "@sqmbrasil",
    route: "",
    showSafeZones: true,
    uploadedImage: null,
    imageOpacity: 0.55
  };

  function getFormatDims(fmt) {
    if (fmt === "1080x1920") return { w: 1080, h: 1920, label: "1080 × 1920 px (9:16)" };
    if (fmt === "1200x630") return { w: 1200, h: 630, label: "1200 × 630 px (Hero / OG)" };
    return { w: 1080, h: 1350, label: "1080 × 1350 px (4:5)" };
  }

  function populateBuilderSelect() {
    const sel = document.getElementById("builder-campaign-select");
    if (!sel) return;
    sel.innerHTML = allCampaigns
      .map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.titulo)}</option>`)
      .join("");
    sel.value = builderState.campaignId;
  }

  function loadCampaignIntoBuilder(campId, format, slideIdx) {
    const camp = allCampaigns.find((c) => c.id === campId) || allCampaigns[0];
    builderState.campaignId = camp.id;
    if (format) builderState.format = format;
    builderState.slideIndex = slideIdx || 0;
    builderState.route = `sqmbrasil.org${camp.destinoSite}`;

    if (builderState.format === "1200x630" && camp.ogBanner) {
      builderState.tag = camp.ogBanner.tag;
      builderState.title = camp.ogBanner.titulo;
      builderState.body = camp.ogBanner.corpo;
      builderState.cta = camp.ogBanner.cta;
      builderState.layout = "split";
      builderState.tone = "light";
    } else if (camp.slides && camp.slides.length) {
      const idx = Math.min(builderState.slideIndex, camp.slides.length - 1);
      builderState.slideIndex = idx;
      const s = camp.slides[idx];
      builderState.tag = s.tag;
      builderState.title = s.titulo;
      builderState.body = s.corpo;
      builderState.cta = s.cta;
      builderState.layout = s.layout || "capa";
      builderState.tone = s.tom || "light";
    }
    syncBuilderInputs();
    renderSlidePills();
    renderCanvas();
  }

  function openCampaignInBuilder(campId, format, slideIdx) {
    loadCampaignIntoBuilder(campId, format || "1080x1350", slideIdx || 0);
    switchTab("construtor");
    showToast("Campanha carregada no Construtor PNG!");
  }

  function syncBuilderInputs() {
    document.getElementById("builder-campaign-select").value = builderState.campaignId;
    document.getElementById("builder-tag").value = builderState.tag;
    document.getElementById("builder-title").value = builderState.title;
    document.getElementById("builder-body").value = builderState.body;
    document.getElementById("builder-cta").value = builderState.cta;
    document.getElementById("builder-handle").value = builderState.handle;
    document.getElementById("builder-route").value = builderState.route;
    document.getElementById("builder-safezones").checked = builderState.showSafeZones;

    document.querySelectorAll("#format-selector .seg-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.format === builderState.format);
    });
    document.querySelectorAll("#layout-selector .seg-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.layout === builderState.layout);
    });
    document.querySelectorAll("#tone-selector .seg-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.tone === builderState.tone);
    });
    const slideGrp = document.getElementById("slide-selector-group");
    if (slideGrp) slideGrp.style.display = builderState.format === "1200x630" ? "none" : "flex";
    const dim = getFormatDims(builderState.format);
    document.getElementById("canvas-dim-badge").textContent = dim.label;
  }

  function renderSlidePills() {
    const wrap = document.getElementById("slide-pills");
    const camp = allCampaigns.find((c) => c.id === builderState.campaignId) || allCampaigns[0];
    if (!wrap || !camp.slides) return;
    wrap.innerHTML = camp.slides
      .map(
        (_, i) =>
          `<button class="slide-pill ${i === builderState.slideIndex ? "active" : ""}" data-slide-idx="${i}" type="button">Slide ${i + 1}</button>`
      )
      .join("");
    wrap.querySelectorAll(".slide-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.slideIdx);
        loadCampaignIntoBuilder(camp.id, builderState.format, idx);
      });
    });
  }

  function getPaletteForTone(tone) {
    if (tone === "dark") {
      return {
        bg1: "#111a13",
        bg2: "#1d3021",
        accent: "#5bb560",
        accentSoft: "rgba(91, 181, 96, 0.2)",
        card: "rgba(24, 36, 27, 0.88)",
        cardBorder: "#36523c",
        text: "#ebf3ec",
        muted: "#b4cbb7",
        ctaBg: "#5bb560",
        ctaText: "#101a12",
        wave1: "rgba(91, 181, 96, 0.14)",
        wave2: "rgba(47, 82, 53, 0.45)"
      };
    }
    if (tone === "green") {
      return {
        bg1: "#46964b",
        bg2: "#265c2b",
        accent: "#eaf6e1",
        accentSoft: "rgba(255, 255, 255, 0.18)",
        card: "rgba(255, 255, 255, 0.14)",
        cardBorder: "rgba(255, 255, 255, 0.28)",
        text: "#ffffff",
        muted: "#e6f4e1",
        ctaBg: "#ffffff",
        ctaText: "#1e4b22",
        wave1: "rgba(255, 255, 255, 0.11)",
        wave2: "rgba(198, 227, 181, 0.18)"
      };
    }
    return {
      bg1: "#f6f9f3",
      bg2: "#dff0d4",
      accent: "#46964b",
      accentSoft: "#e5f4dc",
      card: "rgba(255, 255, 255, 0.88)",
      cardBorder: "#bdd6b1",
      text: "#18281b",
      muted: "#425947",
      ctaBg: "#46964b",
      ctaText: "#ffffff",
      wave1: "rgba(70, 150, 75, 0.11)",
      wave2: "rgba(198, 227, 181, 0.46)"
    };
  }

  function roundRect(ctx, x, y, w, h, r) {
    const rad = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  function wrapLines(ctx, text, maxWidth, maxLines) {
    const paragraphs = String(text || "").split("\n");
    const lines = [];
    for (const p of paragraphs) {
      const words = p.trim().split(/\s+/).filter(Boolean);
      if (!words.length) {
        lines.push("");
        continue;
      }
      let current = words[0];
      for (let i = 1; i < words.length; i++) {
        const test = current + " " + words[i];
        if (ctx.measureText(test).width <= maxWidth) {
          current = test;
        } else {
          lines.push(current);
          current = words[i];
        }
      }
      lines.push(current);
    }
    return maxLines ? lines.slice(0, maxLines) : lines;
  }

  function drawCoverImage(ctx, img, w, h) {
    const ir = img.width / img.height;
    const cr = w / h;
    let dw = w;
    let dh = h;
    let dx = 0;
    let dy = 0;
    if (ir > cr) {
      dw = h * ir;
      dx = (w - dw) / 2;
    } else {
      dh = w / ir;
      dy = (h - dh) / 2;
    }
    ctx.drawImage(img, dx, dy, dw, dh);
  }

  function renderCanvas(forceHideGuides) {
    const canvas = document.getElementById("art-canvas");
    if (!canvas) return;
    const { w, h } = getFormatDims(builderState.format);
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    const pal = getPaletteForTone(builderState.tone);
    const isOG = builderState.format === "1200x630";
    const isReels = builderState.format === "1080x1920";

    // Fundo base
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, pal.bg1);
    grad.addColorStop(1, pal.bg2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Ondas orgânicas suaves
    ctx.fillStyle = pal.wave2;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.72);
    ctx.bezierCurveTo(w * 0.3, h * 0.62, w * 0.65, h * 0.85, w, h * 0.66);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = pal.wave1;
    ctx.beginPath();
    ctx.arc(w * 0.88, h * 0.16, Math.min(w, h) * 0.34, 0, Math.PI * 2);
    ctx.fill();

    // Listras minimalistas SQM/Zebras
    ctx.save();
    ctx.strokeStyle = pal.accent;
    ctx.globalAlpha = 0.14;
    ctx.lineWidth = isOG ? 10 : 12;
    ctx.lineCap = "round";
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(w - 200 + i * 44, -20);
      ctx.lineTo(w - 30 + i * 44, 170);
      ctx.stroke();
    }
    ctx.restore();

    // Imagem local enviada (Nano Banana 3)
    if (builderState.uploadedImage) {
      ctx.save();
      ctx.globalAlpha = builderState.imageOpacity;
      drawCoverImage(ctx, builderState.uploadedImage, w, h);
      ctx.restore();

      const scrim = ctx.createLinearGradient(0, 0, 0, h);
      scrim.addColorStop(0, builderState.tone === "light" ? "rgba(246,249,243,0.72)" : "rgba(17,26,19,0.58)");
      scrim.addColorStop(1, builderState.tone === "light" ? "rgba(234,246,225,0.88)" : "rgba(17,26,19,0.82)");
      ctx.fillStyle = scrim;
      ctx.fillRect(0, 0, w, h);
    }

    // Margens seguras
    const padX = isOG ? 76 : 92;
    const padTop = isOG ? 64 : isReels ? 240 : 112;
    const padBot = isOG ? 64 : isReels ? 360 : 110;
    const contentW = w - padX * 2;
    const contentH = h - padTop - padBot;

    // Cartão interno quando layout pede container
    let textX = padX;
    let textW = contentW;
    let cursorY = padTop;

    if (builderState.layout === "checklist" || builderState.layout === "citacao") {
      ctx.save();
      roundRect(ctx, padX - 8, padTop - 8, contentW + 16, contentH + 16, 36);
      ctx.fillStyle = pal.card;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = pal.cardBorder;
      ctx.stroke();
      ctx.restore();
      textX = padX + 44;
      textW = contentW - 88;
      cursorY = padTop + 48;
    } else if (builderState.layout === "split" && isOG) {
      textW = contentW * 0.66;
      // Elemento decorativo à direita
      ctx.save();
      roundRect(ctx, padX + textW + 40, padTop + 20, contentW - textW - 40, contentH - 40, 32);
      ctx.fillStyle = pal.accentSoft;
      ctx.fill();
      ctx.strokeStyle = pal.cardBorder;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 10;
      ctx.lineCap = "round";
      const cx = padX + textW + 40 + (contentW - textW - 40) / 2;
      const cy = h / 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 88, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 42, cy - 30);
      ctx.lineTo(cx + 38, cy + 46);
      ctx.moveTo(cx - 10, cy - 50);
      ctx.lineTo(cx + 50, cy + 12);
      ctx.moveTo(cx - 46, cy + 14);
      ctx.lineTo(cx - 2, cy + 56);
      ctx.stroke();
      ctx.restore();
    } else if (builderState.layout === "split" && !isOG) {
      const boxH = isReels ? 360 : 250;
      ctx.save();
      roundRect(ctx, padX, cursorY, contentW, boxH, 32);
      ctx.fillStyle = pal.accentSoft;
      ctx.fill();
      ctx.strokeStyle = pal.cardBorder;
      ctx.lineWidth = 2;
      ctx.stroke();
      // Ilustração vetorial folha / ar puro
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(padX + contentW / 2, cursorY + boxH / 2, 74, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(padX + contentW / 2 - 36, cursorY + boxH / 2 + 24);
      ctx.quadraticCurveTo(padX + contentW / 2 - 10, cursorY + boxH / 2 - 38, padX + contentW / 2 + 38, cursorY + boxH / 2 - 26);
      ctx.quadraticCurveTo(padX + contentW / 2 + 22, cursorY + boxH / 2 + 38, padX + contentW / 2 - 36, cursorY + boxH / 2 + 24);
      ctx.stroke();
      ctx.restore();
      cursorY += boxH + 54;
    }

    // Tag pill
    const tagTxt = (builderState.tag || "SQM BRASIL").toUpperCase();
    ctx.font = `800 ${isOG ? 21 : 25}px "Plus Jakarta Sans", "Segoe UI", sans-serif`;
    const tagW = Math.min(ctx.measureText(tagTxt).width + 48, textW);
    roundRect(ctx, textX, cursorY, tagW, isOG ? 48 : 54, 999);
    ctx.fillStyle = pal.accentSoft;
    ctx.fill();
    ctx.strokeStyle = pal.cardBorder;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = pal.accent;
    ctx.textBaseline = "middle";
    ctx.fillText(tagTxt, textX + 24, cursorY + (isOG ? 24 : 27));
    cursorY += isOG ? 84 : 104;

    // Título principal
    const titleSize = isOG ? 54 : isReels ? 76 : 68;
    ctx.font = `800 ${titleSize}px "Plus Jakarta Sans", "Segoe UI", sans-serif`;
    ctx.fillStyle = pal.text;
    ctx.textBaseline = "top";
    const titleLines = wrapLines(ctx, builderState.title, textW, isOG ? 3 : 5);
    const titleLH = titleSize * 1.12;
    if (builderState.layout === "citacao") {
      ctx.save();
      ctx.fillStyle = pal.accent;
      ctx.globalAlpha = 0.28;
      ctx.font = `800 ${isOG ? 96 : 130}px Georgia, serif`;
      ctx.fillText("“", textX - 10, cursorY - 36);
      ctx.restore();
      ctx.font = `800 ${titleSize - 6}px "Plus Jakarta Sans", "Segoe UI", sans-serif`;
      ctx.fillStyle = pal.text;
    }
    titleLines.forEach((line) => {
      ctx.fillText(line, textX, cursorY);
      cursorY += titleLH;
    });
    cursorY += isOG ? 22 : 34;

    // Corpo / checklist
    const bodySize = isOG ? 26 : isReels ? 36 : 33;
    ctx.font = `500 ${bodySize}px "Plus Jakarta Sans", "Segoe UI", sans-serif`;
    ctx.fillStyle = pal.muted;
    const bodyLines = wrapLines(ctx, builderState.body, textW, isOG ? 3 : 9);
    const bodyLH = bodySize * 1.44;
    bodyLines.forEach((line) => {
      if (line.startsWith("•")) {
        ctx.fillStyle = pal.accent;
        ctx.beginPath();
        ctx.arc(textX + 12, cursorY + bodySize * 0.62, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = pal.text;
        ctx.fillText(line.replace(/^•\s*/, ""), textX + 34, cursorY);
      } else {
        ctx.fillStyle = pal.muted;
        ctx.fillText(line, textX, cursorY);
      }
      cursorY += bodyLH;
    });

    // Barra inferior: CTA + assinatura + rota
    const footerY = h - padBot - (isOG ? 64 : builderState.layout === "checklist" || builderState.layout === "citacao" ? 110 : 76);
    if (builderState.cta) {
      ctx.font = `800 ${isOG ? 24 : 28}px "Plus Jakarta Sans", "Segoe UI", sans-serif`;
      const ctaW = Math.min(ctx.measureText(builderState.cta).width + 64, textW);
      const ctaH = isOG ? 60 : 72;
      roundRect(ctx, textX, footerY - ctaH - (isOG ? 10 : 28), ctaW, ctaH, 999);
      ctx.fillStyle = pal.ctaBg;
      ctx.fill();
      ctx.fillStyle = pal.ctaText;
      ctx.textBaseline = "middle";
      ctx.fillText(builderState.cta, textX + 32, footerY - ctaH / 2 - (isOG ? 10 : 28));
    }

    ctx.textBaseline = "middle";
    ctx.font = `700 ${isOG ? 22 : 26}px "Plus Jakarta Sans", "Segoe UI", sans-serif`;
    ctx.fillStyle = pal.text;
    ctx.fillText(builderState.handle || "@sqmbrasil", textX, footerY + 24);

    if (builderState.route && !isOG) {
      ctx.font = `600 22px ui-monospace, Menlo, monospace`;
      ctx.fillStyle = pal.muted;
      const rw = ctx.measureText(builderState.route).width;
      const rx = Math.max(textX + 220, textX + textW - rw);
      if (rw < textW - 220) {
        ctx.fillText(builderState.route, rx, footerY + 24);
      }
    }

    // Guias de Safe Zone (somente na prévia!)
    if (builderState.showSafeZones && !forceHideGuides) {
      ctx.save();
      ctx.strokeStyle = "#e05a47";
      ctx.lineWidth = 3;
      ctx.setLineDash([14, 10]);
      ctx.strokeRect(padX, padTop, contentW, contentH);
      ctx.setLineDash([]);
      ctx.fillStyle = "rgba(224, 90, 71, 0.9)";
      ctx.font = `700 20px "Plus Jakarta Sans", sans-serif`;
      ctx.textBaseline = "bottom";
      ctx.fillText("Área Segura (oculta ao baixar PNG)", padX, padTop - 8);
      if (builderState.format === "1080x1350") {
        ctx.strokeStyle = "rgba(70,150,75,0.75)";
        ctx.setLineDash([8, 8]);
        ctx.strokeRect(0, 135, w, 1080);
      }
      ctx.restore();
    }
  }

  function downloadCanvasPng() {
    renderCanvas(true);
    const canvas = document.getElementById("art-canvas");
    try {
      const url = canvas.toDataURL("image/png");
      const a = document.createElement("a");
      a.href = url;
      a.download = `sqm-${builderState.campaignId}-${builderState.format}-s${builderState.slideIndex + 1}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      showToast("PNG em alta resolução baixado!");
    } catch (e) {
      showToast("Erro ao exportar PNG. Tente remover e recarregar a imagem.");
    } finally {
      renderCanvas(false);
    }
  }

  /* ============ ABA 3: REMODELADOR ANTES VS DEPOIS ============ */
  function renderRemodelList() {
    const wrap = document.getElementById("remodel-list");
    if (!wrap) return;
    const filtered = CONT.remodelacoes.filter((r) => remodelFilter === "all" || r.tipo === remodelFilter);
    wrap.innerHTML = filtered
      .map(
        (item) => `
      <article class="remodel-card">
        <div class="card-head" style="margin-bottom:0">
          <div>
            <span class="badge-soft">${item.tipo === "site" ? "Tela do Site/App SQM" : "Post das Redes @sqmbrasil"}</span>
            <h2 style="margin-top:6px">${escapeHtml(item.titulo)}</h2>
            <p class="muted">${escapeHtml(item.origem)}</p>
          </div>
          <span class="mono muted">${escapeHtml(item.urlDestino)}</span>
        </div>

        <div class="remodel-compare">
          <div class="compare-box antes">
            <h4>${escapeHtml(item.antes.rotulo)}</h4>
            <p class="muted">${escapeHtml(item.antes.resumo)}</p>
            <ul>${item.antes.falhas.map((f) => `<li>${escapeHtml(f)}</li>`).join("")}</ul>
          </div>
          <div class="compare-box depois">
            <h4>${escapeHtml(item.depois.rotulo)}</h4>
            <p class="muted">${escapeHtml(item.depois.resumo)}</p>
            <ul>${item.depois.ganhos.map((g) => `<li>${escapeHtml(g)}</li>`).join("")}</ul>
          </div>
        </div>

        <pre class="code-preview">${escapeHtml(item.codigoOuLegenda)}</pre>

        <div class="btn-row">
          <button class="btn btn-primary btn-sm" type="button" data-copy-rem="${escapeHtml(item.id)}">
            ${item.tipo === "site" ? "Copiar Código HTML/CSS" : "Copiar Legenda + Link Destino"}
          </button>
          <button class="btn btn-soft btn-sm" type="button" data-copy-prompts="${escapeHtml(item.id)}">
            Copiar Prompts Ultra
          </button>
          ${
            item.tipo === "redes"
              ? `<button class="btn btn-ghost btn-sm" type="button" data-send-builder="${escapeHtml(item.campanhaId || "camp-01")}">Enviar p/ Construtor PNG</button>`
              : `<button class="btn btn-ghost btn-sm" type="button" data-copy-diag="${escapeHtml(item.id)}">Copiar Diagnóstico &amp; Copy</button>`
          }
        </div>
      </article>`
      )
      .join("");

    wrap.querySelectorAll("[data-copy-rem]").forEach((b) => {
      b.addEventListener("click", () => {
        const it = CONT.remodelacoes.find((x) => x.id === b.dataset.copyRem);
        if (it) copyText(it.codigoOuLegenda, it.tipo === "site" ? "Código copiado!" : "Legenda + link copiados!");
      });
    });
    wrap.querySelectorAll("[data-copy-prompts]").forEach((b) => {
      b.addEventListener("click", () => {
        const it = CONT.remodelacoes.find((x) => x.id === b.dataset.copyPrompts);
        if (it) copyText(it.promptsUltra, "Prompts Ultra copiados!");
      });
    });
    wrap.querySelectorAll("[data-copy-diag]").forEach((b) => {
      b.addEventListener("click", () => {
        const it = CONT.remodelacoes.find((x) => x.id === b.dataset.copyDiag);
        if (it) {
          copyText(`${it.titulo}\n\nAntes: ${it.antes.resumo}\nFalhas: ${it.antes.falhas.join("; ")}\n\nDepois: ${it.depois.resumo}\nLink: ${it.urlDestino}`, "Diagnóstico copiado!");
        }
      });
    });
    wrap.querySelectorAll("[data-send-builder]").forEach((b) => {
      b.addEventListener("click", () => openCampaignInBuilder(b.dataset.sendBuilder, "1080x1350", 0));
    });
  }

  /* ============ ABA 4: RADAR & FUNIL KANBAN ============ */
  function getCampStatus(c) {
    return kanbanStatusMap[c.id] || c.status || KANBAN_COLS[0];
  }

  function renderKanban() {
    const board = document.getElementById("kanban-board");
    if (!board) return;
    const filtered = allCampaigns.filter(
      (c) => radarChannelFilter === "all" || (c.canais || []).includes(radarChannelFilter)
    );

    board.innerHTML = KANBAN_COLS.map((colName) => {
      const cards = filtered.filter((c) => getCampStatus(c) === colName);
      const colIdx = KANBAN_COLS.indexOf(colName);
      return `
      <div class="kanban-col">
        <div class="kanban-col-head">
          <h3>${escapeHtml(colName)}</h3>
          <span class="badge-soft">${cards.length}</span>
        </div>
        ${
          cards.length
            ? cards
                .map(
                  (c) => `
          <div class="kanban-card">
            <span class="mini-tag">${escapeHtml(c.categoria)}</span>
            <h4>${escapeHtml(c.titulo)}</h4>
            <div class="kanban-dest">Destino: ${escapeHtml(c.destinoSite)}</div>
            <div class="tag-row">
              ${(c.canais || []).map((ch) => `<span class="mini-tag">${escapeHtml(ch)}</span>`).join("")}
            </div>
            <div class="btn-row" style="gap:6px">
              <button class="btn btn-soft btn-sm" type="button" data-open-roteiro="${escapeHtml(c.id)}">Roteiro</button>
              <button class="btn btn-primary btn-sm" type="button" data-open-art="${escapeHtml(c.id)}">Arte PNG</button>
            </div>
            <div class="kanban-actions">
              <button class="btn btn-ghost btn-sm" type="button" data-move-col="${escapeHtml(c.id)}" data-dir="-1" ${colIdx === 0 ? "disabled" : ""}>←</button>
              <span class="muted" style="font-size:0.7rem">Etapa ${colIdx + 1}/4</span>
              <button class="btn btn-ghost btn-sm" type="button" data-move-col="${escapeHtml(c.id)}" data-dir="1" ${colIdx === KANBAN_COLS.length - 1 ? "disabled" : ""}>→</button>
            </div>
          </div>`
                )
                .join("")
            : `<p class="muted" style="padding:12px 4px;font-size:0.8rem">Nenhuma pauta nesta etapa.</p>`
        }
      </div>`;
    }).join("");

    board.querySelectorAll("[data-move-col]").forEach((b) => {
      b.addEventListener("click", () => {
        const c = allCampaigns.find((x) => x.id === b.dataset.moveCol);
        if (!c) return;
        const curr = KANBAN_COLS.indexOf(getCampStatus(c));
        const next = curr + Number(b.dataset.dir);
        if (next >= 0 && next < KANBAN_COLS.length) {
          kanbanStatusMap[c.id] = KANBAN_COLS[next];
          safeWrite(STORAGE_KEYS.kanban, kanbanStatusMap);
          renderKanban();
          showToast(`Movida para "${KANBAN_COLS[next]}"`);
        }
      });
    });

    board.querySelectorAll("[data-open-roteiro]").forEach((b) => {
      b.addEventListener("click", () => openPautaModal(b.dataset.openRoteiro));
    });
    board.querySelectorAll("[data-open-art]").forEach((b) => {
      b.addEventListener("click", () => openCampaignInBuilder(b.dataset.openArt, "1080x1350", 0));
    });
  }

  function openPautaModal(campId) {
    const c = allCampaigns.find((x) => x.id === campId);
    if (!c) return;
    document.getElementById("pauta-modal-cat").textContent = c.categoria;
    document.getElementById("pauta-modal-title").textContent = c.titulo;
    const body = document.getElementById("pauta-modal-content");
    body.innerHTML = `
      <div class="detail-box">
        <h4>Ação no Site/App SQM</h4>
        <p><strong>Rota de destino:</strong> <span class="mono">${escapeHtml(c.destinoSite)}</span></p>
        <p style="margin-top:4px">${escapeHtml(c.acaoNoSite)}</p>
      </div>
      <div class="detail-box">
        <h4>Carrossel 4:5 (5 Slides)</h4>
        <ol>
          ${(c.slides || []).map((s) => `<li><strong>${escapeHtml(s.tag)}:</strong> ${escapeHtml(s.titulo)} — ${escapeHtml(s.corpo)}</li>`).join("")}
        </ol>
      </div>
      ${
        c.roteiroReels
          ? `<div class="detail-box">
              <h4>Roteiro Reels / TikTok / Shorts (${escapeHtml(c.roteiroReels.duracao)})</h4>
              <p><strong>Gancho (3s):</strong> ${escapeHtml(c.roteiroReels.gancho3s)}</p>
              <ul style="margin-top:6px">${c.roteiroReels.cenas.map((cn) => `<li>${escapeHtml(cn)}</li>`).join("")}</ul>
              <div class="btn-row" style="margin-top:10px">
                <button class="btn btn-primary btn-sm" id="modal-copy-legenda" type="button">Copiar Legenda + Link</button>
                <button class="btn btn-soft btn-sm" id="modal-open-builder" type="button">Abrir no Construtor PNG</button>
              </div>
            </div>`
          : ""
      }
      ${
        c.prompts
          ? `<div class="detail-box">
              <h4>Prompts Google AI Ultra</h4>
              <p><strong>Nano Banana 3:</strong> ${escapeHtml(c.prompts.nanoBanana)}</p>
              <p style="margin-top:6px"><strong>Omni:</strong> ${escapeHtml(c.prompts.omni)}</p>
              <p style="margin-top:6px"><strong>Lyria 4 (30s):</strong> ${escapeHtml(c.prompts.lyria)}</p>
              <div class="btn-row" style="margin-top:10px">
                <button class="btn btn-soft btn-sm" id="modal-copy-prompts" type="button">Copiar Todos os Prompts</button>
              </div>
            </div>`
          : ""
      }`;

    const btnLeg = document.getElementById("modal-copy-legenda");
    if (btnLeg) btnLeg.addEventListener("click", () => copyText(c.roteiroReels.legenda, "Legenda copiada!"));
    const btnOpen = document.getElementById("modal-open-builder");
    if (btnOpen) {
      btnOpen.addEventListener("click", () => {
        document.getElementById("pauta-modal").hidden = true;
        openCampaignInBuilder(c.id, "1080x1350", 0);
      });
    }
    const btnPr = document.getElementById("modal-copy-prompts");
    if (btnPr) {
      btnPr.addEventListener("click", () => {
        copyText(`NANO BANANA 3:\n${c.prompts.nanoBanana}\n\nOMNI:\n${c.prompts.omni}\n\nLYRIA 4:\n${c.prompts.lyria}`, "Prompts copiados!");
      });
    }

    document.getElementById("pauta-modal").hidden = false;
  }

  /* ============ ABA 5: MOTOR ULTRA & FIGMA ============ */
  function renderUltraPanel() {
    const pkg = CONT.pacoteUltraHoje;
    document.getElementById("ultra-today-label").textContent = `Data: ${getTodayKey()}`;
    document.getElementById("header-streak").textContent = String(ultraState.streak || 1);
    document.getElementById("ultra-streak-val").textContent = String(ultraState.streak || 1);
    document.getElementById("ultra-focus-text").textContent = pkg.focoDoDia;

    // Omni
    const omniList = document.getElementById("omni-slots-list");
    let omniDoneCount = 0;
    omniList.innerHTML = pkg.omniSlots
      .map((s) => {
        const done = Boolean(ultraState.omniDone[s.id]);
        if (done) omniDoneCount += 1;
        return `
        <div class="slot-card ${done ? "done" : ""}">
          <div class="slot-top">
            <label class="slot-check">
              <input type="checkbox" data-omni-id="${escapeHtml(s.id)}" ${done ? "checked" : ""} />
              <div>
                <span class="chk-cat">${escapeHtml(s.grupo)} • ${escapeHtml(s.proporcao)}</span>
                <strong>${escapeHtml(s.titulo)}</strong>
                <div class="mono muted" style="font-size:0.72rem">${escapeHtml(s.arquivo)}</div>
              </div>
            </label>
            <button class="btn btn-soft btn-sm" type="button" data-copy-prompt="${escapeHtml(s.id)}">Copiar</button>
          </div>
          <div class="slot-prompt">${escapeHtml(s.prompt)}</div>
        </div>`;
      })
      .join("");

    document.getElementById("omni-done-count").textContent = String(omniDoneCount);
    document.getElementById("omni-progress-bar").style.width = `${(omniDoneCount / 5) * 100}%`;

    omniList.querySelectorAll("[data-omni-id]").forEach((inp) => {
      inp.addEventListener("change", () => {
        ultraState.omniDone[inp.dataset.omniId] = inp.checked;
        saveUltra();
        renderUltraPanel();
      });
    });
    omniList.querySelectorAll("[data-copy-prompt]").forEach((b) => {
      b.addEventListener("click", () => {
        const s = pkg.omniSlots.find((x) => x.id === b.dataset.copyPrompt);
        if (s) copyText(s.prompt, `Prompt do ${s.titulo} copiado!`);
      });
    });

    // Nano Banana 3
    const goal = Math.max(5, Math.min(1000, Number(ultraState.nanoGoal) || 25));
    const count = Number(ultraState.nanoCount) || 0;
    const pct = Math.min(100, Math.round((count / goal) * 100));
    document.getElementById("nano-done-count").textContent = String(count);
    document.getElementById("nano-goal-label").textContent = String(goal);
    document.getElementById("nano-goal-input").value = String(goal);
    document.getElementById("nano-progress-bar").style.width = `${pct}%`;
    document.getElementById("nano-percent-label").textContent = `${pct}% da meta diária (${Math.min(1000, count)}/1000 teto)`;

    const lotesGrid = document.getElementById("nano-lotes-grid");
    lotesGrid.innerHTML = pkg.nanoLotes
      .map(
        (l) => `
      <div class="lote-card">
        <strong style="font-size:0.84rem">${escapeHtml(l.rotulo)}</strong>
        <span class="mono muted" style="font-size:0.7rem">${escapeHtml(l.destino)}</span>
        <div class="btn-row" style="gap:6px">
          <button class="btn btn-primary btn-sm" type="button" data-add-nano="${l.quantidade}">Somar ${escapeHtml(l.rotulo)}</button>
          <button class="btn btn-ghost btn-sm" type="button" data-copy-nano="${escapeHtml(l.id)}">Prompt</button>
        </div>
      </div>`
      )
      .join("");

    lotesGrid.querySelectorAll("[data-add-nano]").forEach((b) => {
      b.addEventListener("click", () => {
        ultraState.nanoCount = Math.min(1000, (ultraState.nanoCount || 0) + Number(b.dataset.addNano));
        saveUltra();
        renderUltraPanel();
        showToast(`+${b.dataset.addNano} contabilizados no Nano Banana 3!`);
      });
    });
    lotesGrid.querySelectorAll("[data-copy-nano]").forEach((b) => {
      b.addEventListener("click", () => {
        const l = pkg.nanoLotes.find((x) => x.id === b.dataset.copyNano);
        if (l) copyText(l.prompt, "Prompt de lote copiado!");
      });
    });

    // Lyria 4
    const lyriaWrap = document.getElementById("lyria-list");
    let lyriaDoneCount = 0;
    lyriaWrap.innerHTML = pkg.lyriaTrilhas
      .map((t) => {
        const done = Boolean(ultraState.lyriaDone[t.id]);
        if (done) lyriaDoneCount += 1;
        return `
        <div class="slot-card ${done ? "done" : ""}">
          <div class="slot-top">
            <label class="slot-check">
              <input type="checkbox" data-lyria-id="${escapeHtml(t.id)}" ${done ? "checked" : ""} />
              <div>
                <span class="chk-cat">${escapeHtml(t.duracao)} • ${escapeHtml(t.bpm)}</span>
                <strong>${escapeHtml(t.titulo)}</strong>
              </div>
            </label>
            <button class="btn btn-soft btn-sm" type="button" data-copy-lyria="${escapeHtml(t.id)}">Copiar</button>
          </div>
          <div class="slot-prompt">${escapeHtml(t.prompt)}</div>
        </div>`;
      })
      .join("");

    document.getElementById("lyria-done-count").textContent = String(lyriaDoneCount);
    document.getElementById("lyria-progress-bar").style.width = `${(lyriaDoneCount / pkg.lyriaTrilhas.length) * 100}%`;

    lyriaWrap.querySelectorAll("[data-lyria-id]").forEach((inp) => {
      inp.addEventListener("change", () => {
        ultraState.lyriaDone[inp.dataset.lyriaId] = inp.checked;
        saveUltra();
        renderUltraPanel();
      });
    });
    lyriaWrap.querySelectorAll("[data-copy-lyria]").forEach((b) => {
      b.addEventListener("click", () => {
        const t = pkg.lyriaTrilhas.find((x) => x.id === b.dataset.copyLyria);
        if (t) copyText(t.prompt, "Prompt da trilha Lyria 4 copiado!");
      });
    });

    // Gemini Checklist
    const gemWrap = document.getElementById("gemini-checklist");
    gemWrap.innerHTML = pkg.geminiChecklist
      .map((g) => {
        const checked = Boolean(ultraState.geminiDone[g.id]);
        return `
        <label class="chk-row ${checked ? "done" : ""}">
          <input type="checkbox" data-gem-id="${escapeHtml(g.id)}" ${checked ? "checked" : ""} />
          <span>${escapeHtml(g.texto)}</span>
        </label>`;
      })
      .join("");
    gemWrap.querySelectorAll("[data-gem-id]").forEach((inp) => {
      inp.addEventListener("change", () => {
        ultraState.geminiDone[inp.dataset.gemId] = inp.checked;
        saveUltra();
        renderUltraPanel();
      });
    });
  }

  function renderTokensSwatches() {
    const grid = document.getElementById("tokens-swatch-grid");
    if (!grid) return;
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    const source = isDark ? ECO.tokens.dark : ECO.tokens.light;
    const keys = ["--bg-page", "--bg-surface", "--bg-soft", "--primary", "--primary-hover", "--pastel-mid", "--text-main", "--text-muted", "--border", "--danger"];
    grid.innerHTML = keys
      .filter((k) => source[k])
      .map(
        (k) => `
      <div class="swatch">
        <div class="swatch-color" style="background:${escapeHtml(source[k])}"></div>
        <div class="swatch-info">
          <strong class="mono">${escapeHtml(k)}</strong>
          <span class="muted mono">${escapeHtml(source[k])}</span>
        </div>
      </div>`
      )
      .join("");
  }

  function buildCssTokensText() {
    const l = Object.entries(ECO.tokens.light).map(([k, v]) => `  ${k}: ${v};`).join("\n");
    const d = Object.entries(ECO.tokens.dark).map(([k, v]) => `  ${k}: ${v};`).join("\n");
    return `:root {\n${l}\n  --radius-sm: ${ECO.tokens.radius.sm};\n  --radius-md: ${ECO.tokens.radius.md};\n  --radius-lg: ${ECO.tokens.radius.lg};\n  --radius-xl: ${ECO.tokens.radius.xl};\n}\n\n[data-theme="dark"] {\n${d}\n}`;
  }

  function buildFigmaJsonObject() {
    const toW3C = (obj) => {
      const out = {};
      Object.entries(obj).forEach(([k, v]) => {
        out[k.replace(/^--/, "")] = { $value: v, $type: "color" };
      });
      return out;
    };
    return {
      meta: { brand: ECO.meta.nomeProjeto, figmaCollection: "SQM Brand System", modes: ["Light Ar Puro", "Dark Conforto Visual"] },
      color: { light: toW3C(ECO.tokens.light), dark: toW3C(ECO.tokens.dark) },
      typography: { fontFamily: { $value: ECO.tokens.fontFamily, $type: "fontFamily" } },
      radius: Object.fromEntries(Object.entries(ECO.tokens.radius).map(([k, v]) => [k, { $value: v, $type: "dimension" }])),
      safeZones: ECO.tokens.safeZones
    };
  }

  function renderCommandBuilder() {
    const site = (document.getElementById("cmd-site-input").value || "@c:\\Sqm").trim();
    const social = (document.getElementById("cmd-social-input").value || "https://www.instagram.com/sqmbrasil/").trim();
    const figma = (document.getElementById("cmd-figma-input").value || "").trim();
    const focus = (document.getElementById("cmd-focus-input").value || "").trim();

    const figmaPart = figma ? ` usando o frame Figma ${figma}` : "";
    const focusPart = focus ? ` com foco em "${focus}"` : "";

    const cmds = [
      {
        nome: "/auditar-ecossistema-sqm",
        desc: "Raio-X completo Site/App ↔ @sqmbrasil + novos tokens.",
        text: `/auditar-ecossistema-sqm Analise o site/app ${site} e o perfil ${social}${focusPart}. Atualize dados/ecossistema.js e brand-tokens-figma.json.`
      },
      {
        nome: "/melhorar-site-app",
        desc: "Aplica melhorias reais mobile-first, PWA e og:image no Site/App.",
        text: `/melhorar-site-app Refatore ${site}${figmaPart}${focusPart}, mantendo compatibilidade e incrementando ?v=N.`
      },
      {
        nome: "/pesquisar-novidades-sqm",
        desc: "Pesquisa novidades e cria 5 Campanhas Omnichannel no Radar.",
        text: `/pesquisar-novidades-sqm Pesquise novidades atuais de SQM/MCS${focusPart} e cadastre 5 campanhas em pautas/ e dados/conteudos.js.`
      },
      {
        nome: "/remodelar-antigos",
        desc: "Reconstrói post antigo ou tela legada em Antes vs. Depois Ultra.",
        text: `/remodelar-antigos Remodele em padrão Ultra${focusPart} usando os arquivos de acervo/ e salve em dados/conteudos.js.`
      },
      {
        nome: "/ultra-diario-sqm",
        desc: "Gera a missão diária (Omni 5/5 + Nano Banana 3 + Lyria 4).",
        text: `/ultra-diario-sqm Gere o pacote diário Google AI Ultra de hoje${focusPart} dividindo entre ${site} e ${social}.`
      },
      {
        nome: "/plugar-midia-ultra",
        desc: "Conecta arquivos baixados em assets/gerados-ultra/ ao site e slides.",
        text: `/plugar-midia-ultra Escaneie assets/gerados-ultra/site/ e assets/gerados-ultra/social/ e conecte automaticamente os arquivos novos ao painel e ao site.`
      }
    ];

    const grid = document.getElementById("commands-grid");
    grid.innerHTML = cmds
      .map(
        (c, i) => `
      <div class="cmd-card">
        <div class="row-between">
          <strong class="mono">${escapeHtml(c.nome)}</strong>
          <button class="btn btn-primary btn-sm" type="button" data-copy-cmd="${i}">Copiar</button>
        </div>
        <span class="muted" style="font-size:0.78rem">${escapeHtml(c.desc)}</span>
        <pre>${escapeHtml(c.text)}</pre>
      </div>`
      )
      .join("");
    grid.querySelectorAll("[data-copy-cmd]").forEach((b) => {
      b.addEventListener("click", () => {
        const c = cmds[Number(b.dataset.copyCmd)];
        copyText(c.text, `Comando ${c.nome} copiado!`);
      });
    });
  }

  /* ============ LISTENERS GLOBAIS ============ */
  function bindEvents() {
    document.getElementById("theme-toggle-btn").addEventListener("click", () => {
      toggleTheme();
      renderTokensSwatches();
    });
    document.getElementById("sync-theme-btn").addEventListener("click", () => {
      toggleTheme();
      renderTokensSwatches();
    });

    document.querySelectorAll(".tab-trigger").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });

    document.querySelectorAll("[data-goto-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (btn.dataset.gotoTab === "construtor" && btn.dataset.format) {
          openCampaignInBuilder(builderState.campaignId, btn.dataset.format, 0);
        } else {
          switchTab(btn.dataset.gotoTab);
        }
      });
    });

    // Aba 1
    document.getElementById("ig-name-input").addEventListener("input", (e) => {
      igState.nome = e.target.value;
      safeWrite(STORAGE_KEYS.ig, igState);
    });
    document.getElementById("ig-bio-input").addEventListener("input", (e) => {
      igState.bio = e.target.value;
      safeWrite(STORAGE_KEYS.ig, igState);
    });
    document.getElementById("reset-ig-btn").addEventListener("click", () => {
      igState = {
        nome: ECO.instagram.nome,
        bio: ECO.instagram.bioPadrao,
        grade: ECO.instagram.grade3x3.map((item) => ({ ...item }))
      };
      safeWrite(STORAGE_KEYS.ig, igState);
      renderInstagramSim();
      showToast("Perfil @sqmbrasil restaurado!");
    });
    document.getElementById("ig-bio-link-btn").addEventListener("click", () => {
      navigateSiteSim(ECO.instagram.linkBioDestinoRota, "Clique simulado no link da bio → destino direto: #conheca");
    });

    document.querySelectorAll("#site-route-tabs .route-pill").forEach((btn) => {
      btn.addEventListener("click", () => navigateSiteSim(btn.dataset.route));
    });
    document.getElementById("open-sheet-demo-btn").addEventListener("click", openBottomSheetDemo);
    document.getElementById("mini-sheet-trigger").addEventListener("click", openBottomSheetDemo);
    document.getElementById("close-sheet-demo-btn").addEventListener("click", () => {
      document.getElementById("site-bottom-sheet").hidden = true;
    });
    document.getElementById("sheet-hug-btn").addEventListener("click", () => {
      sheetHugCount += 1;
      document.getElementById("sheet-hug-count").textContent = String(sheetHugCount);
      showToast("Apoio enviado no preview!");
    });
    document.getElementById("sheet-share-btn").addEventListener("click", () => {
      copyText(`${ECO.meta.dominioBase}/?post=relato-exemplo#comunidade`, "Link para WhatsApp copiado!");
    });

    // Aba 2
    document.getElementById("builder-campaign-select").addEventListener("change", (e) => {
      loadCampaignIntoBuilder(e.target.value, builderState.format, 0);
    });
    document.querySelectorAll("#format-selector .seg-btn").forEach((b) => {
      b.addEventListener("click", () => loadCampaignIntoBuilder(builderState.campaignId, b.dataset.format, builderState.slideIndex));
    });
    document.querySelectorAll("#layout-selector .seg-btn").forEach((b) => {
      b.addEventListener("click", () => {
        builderState.layout = b.dataset.layout;
        syncBuilderInputs();
        renderCanvas();
      });
    });
    document.querySelectorAll("#tone-selector .seg-btn").forEach((b) => {
      b.addEventListener("click", () => {
        builderState.tone = b.dataset.tone;
        syncBuilderInputs();
        renderCanvas();
      });
    });
    document.getElementById("add-slide-btn").addEventListener("click", () => {
      const camp = allCampaigns.find((c) => c.id === builderState.campaignId);
      if (!camp) return;
      if (!camp.slides) camp.slides = [];
      camp.slides.push({
        tag: "NOVO SLIDE",
        titulo: "Escreva seu próximo gancho curto",
        corpo: "Adicione 1 ideia clara e fácil de ler no celular.",
        cta: "Arraste →",
        layout: "capa",
        tom: builderState.tone
      });
      loadCampaignIntoBuilder(camp.id, builderState.format, camp.slides.length - 1);
      showToast(`Slide ${camp.slides.length} criado!`);
    });
    document.getElementById("builder-image-input").addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = new Image();
        img.onload = () => {
          builderState.uploadedImage = img;
          renderCanvas();
          showToast("Imagem carregada sem bloqueio de CORS!");
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });
    document.getElementById("clear-image-btn").addEventListener("click", () => {
      builderState.uploadedImage = null;
      document.getElementById("builder-image-input").value = "";
      renderCanvas();
    });
    document.getElementById("builder-image-opacity").addEventListener("input", (e) => {
      const val = Number(e.target.value);
      builderState.imageOpacity = val / 100;
      document.getElementById("overlay-val").textContent = `${val}%`;
      renderCanvas();
    });

    const mapField = [
      ["builder-tag", "tag"],
      ["builder-title", "title"],
      ["builder-body", "body"],
      ["builder-cta", "cta"],
      ["builder-handle", "handle"],
      ["builder-route", "route"]
    ];
    mapField.forEach(([id, key]) => {
      document.getElementById(id).addEventListener("input", (e) => {
        builderState[key] = e.target.value;
        renderCanvas();
      });
    });
    document.getElementById("builder-safezones").addEventListener("change", (e) => {
      builderState.showSafeZones = e.target.checked;
      renderCanvas();
    });
    document.getElementById("download-png-btn").addEventListener("click", downloadCanvasPng);

    // Aba 3
    document.querySelectorAll("#remodel-filters .pill-btn").forEach((b) => {
      b.addEventListener("click", () => {
        remodelFilter = b.dataset.filter;
        document.querySelectorAll("#remodel-filters .pill-btn").forEach((x) => x.classList.toggle("active", x === b));
        renderRemodelList();
      });
    });

    // Aba 4
    document.getElementById("radar-channel-filter").addEventListener("change", (e) => {
      radarChannelFilter = e.target.value;
      renderKanban();
    });
    document.getElementById("close-pauta-modal-btn").addEventListener("click", () => {
      document.getElementById("pauta-modal").hidden = true;
    });
    document.getElementById("open-new-pauta-btn").addEventListener("click", () => {
      document.getElementById("new-pauta-modal").hidden = false;
    });
    document.getElementById("close-new-pauta-btn").addEventListener("click", () => {
      document.getElementById("new-pauta-modal").hidden = true;
    });
    document.getElementById("cancel-new-pauta-btn").addEventListener("click", () => {
      document.getElementById("new-pauta-modal").hidden = true;
    });
    document.getElementById("new-pauta-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const titulo = document.getElementById("np-titulo").value.trim();
      const categoria = document.getElementById("np-categoria").value.trim() || "Geral";
      const destinoSite = document.getElementById("np-destino").value.trim() || "/#conheca";
      const acaoNoSite = document.getElementById("np-acao").value.trim() || "Publicar destaque e botão de compartilhamento.";
      if (!titulo) return;
      const nova = {
        id: `camp-custom-${Date.now()}`,
        titulo,
        status: "Novidade Detectada",
        categoria,
        destinoSite,
        destinoLabel: destinoSite,
        acaoNoSite,
        canais: ["Instagram", "TikTok", "YouTube Shorts", "WhatsApp"],
        slides: [
          { tag: categoria.toUpperCase(), titulo, corpo: acaoNoSite, cta: "Arraste →", layout: "capa", tom: "light" }
        ],
        ogBanner: { tag: categoria.toUpperCase(), titulo, corpo: acaoNoSite, cta: "Abrir no Site" }
      };
      extraPautas.push(nova);
      allCampaigns.push(nova);
      safeWrite(STORAGE_KEYS.extraPautas, extraPautas);
      populateBuilderSelect();
      renderKanban();
      document.getElementById("new-pauta-form").reset();
      document.getElementById("new-pauta-modal").hidden = true;
      showToast("Nova pauta adicionada ao Radar!");
    });

    // Aba 5
    document.getElementById("nano-goal-input").addEventListener("change", (e) => {
      ultraState.nanoGoal = Math.max(5, Math.min(1000, Number(e.target.value) || 25));
      saveUltra();
      renderUltraPanel();
    });
    document.getElementById("nano-minus-btn").addEventListener("click", () => {
      ultraState.nanoCount = Math.max(0, (ultraState.nanoCount || 0) - 1);
      saveUltra();
      renderUltraPanel();
    });
    document.getElementById("reset-ultra-today-btn").addEventListener("click", () => {
      ultraState.omniDone = {};
      ultraState.nanoCount = 0;
      ultraState.lyriaDone = {};
      ultraState.geminiDone = {};
      saveUltra();
      renderUltraPanel();
      showToast("Contadores de hoje zerados.");
    });

    document.getElementById("copy-css-tokens-btn").addEventListener("click", () => {
      copyText(buildCssTokensText(), "CSS :root (Light + Dark) copiado!");
    });
    document.getElementById("copy-json-tokens-btn").addEventListener("click", () => {
      copyText(JSON.stringify(buildFigmaJsonObject(), null, 2), "JSON de Design Tokens copiado!");
    });
    document.getElementById("download-json-tokens-btn").addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(buildFigmaJsonObject(), null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "brand-tokens-figma.json";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast("brand-tokens-figma.json baixado!");
    });

    ["cmd-site-input", "cmd-social-input", "cmd-figma-input", "cmd-focus-input"].forEach((id) => {
      document.getElementById(id).addEventListener("input", renderCommandBuilder);
    });
  }

  /* ============ BOOT ============ */
  function init() {
    syncThemeUI();
    renderChannels();
    renderInstagramSim();
    renderSiteSim();
    renderOgPreview();
    renderHealthPanel();
    populateBuilderSelect();
    loadCampaignIntoBuilder(allCampaigns[0].id, "1080x1350", 0);
    renderRemodelList();
    renderKanban();
    renderUltraPanel();
    renderTokensSwatches();
    renderCommandBuilder();
    bindEvents();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
