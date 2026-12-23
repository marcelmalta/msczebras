let syndromes = [];
let activeSyndromeSlug = "sqm";
let activeFeedCategory = "all";
let currentModalPostId = null;
let currentModalMode = "post"; // "post" | "feed"

const SUPPORTED_LANGS = ["pt", "en", "es", "fr", "de", "it"];
const LOCALE_MAP = {
  pt: "pt-BR",
  en: "en-US",
  es: "es-ES",
  fr: "fr-FR",
  de: "de-DE",
  it: "it-IT",
};

function detectInitialLang() {
  const saved = localStorage.getItem("mcs_zebras_lang");
  if (saved && SUPPORTED_LANGS.includes(saved)) {
    return saved;
  }
  const browserLang = ((navigator.language || "pt").split("-")[0] || "pt").toLowerCase();
  return SUPPORTED_LANGS.includes(browserLang) ? browserLang : "pt";
}

let currentLang = detectInitialLang();

function lookupI18n(key) {
  const dict = (window.MCS_I18N && window.MCS_I18N.ui) || {};
  if (dict[currentLang] && dict[currentLang][key] !== undefined) {
    return dict[currentLang][key];
  }
  if (dict.pt && dict.pt[key] !== undefined) {
    return dict.pt[key];
  }
  return null;
}

function t(key) {
  const val = lookupI18n(key);
  return val !== null ? val : key;
}

function translateCategory(catKey) {
  const cats = (window.MCS_I18N && window.MCS_I18N.categories) || {};
  if (cats[catKey] && cats[catKey][currentLang]) {
    return cats[catKey][currentLang];
  }
  return catKey;
}

function localizeSyndrome(rawSyndrome) {
  if (!rawSyndrome || currentLang === "pt") return rawSyndrome;
  const overrides =
    window.MCS_I18N &&
    window.MCS_I18N.syndromes &&
    window.MCS_I18N.syndromes[rawSyndrome.slug] &&
    window.MCS_I18N.syndromes[rawSyndrome.slug][currentLang];
  if (!overrides) return rawSyndrome;
  return { ...rawSyndrome, ...overrides };
}

function localizeAuthor(name) {
  if (!name) return t("anonymous_name");
  if (name === "Anônimo(a)" || name === "Anonimo(a)") {
    return t("anonymous_name");
  }
  return name;
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str ?? "";
  return div.innerHTML;
}

function formatDate(iso) {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleDateString(LOCALE_MAP[currentLang] || "pt-BR", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return iso;
  }
}

function getInitials(name) {
  const clean = String(name || "")
    .replace(/\([^)]*\)/g, " ")
    .replace(/[^\p{L}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean || clean.toLowerCase().startsWith("anônimo") || clean.toLowerCase().startsWith("anonimo")) {
    return "✦";
  }
  const parts = clean.split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

function isPostHugged(postId) {
  try {
    const list = JSON.parse(localStorage.getItem("mcs_zebras_hugs") || "[]");
    return Array.isArray(list) && list.includes(postId);
  } catch {
    return false;
  }
}

function markPostHugged(postId) {
  try {
    const list = JSON.parse(localStorage.getItem("mcs_zebras_hugs") || "[]");
    if (Array.isArray(list) && !list.includes(postId)) {
      list.push(postId);
      localStorage.setItem("mcs_zebras_hugs", JSON.stringify(list));
    }
  } catch {}
}

function applyStaticTranslations() {
  document.documentElement.lang = LOCALE_MAP[currentLang] || "pt-BR";
  document.title = t("page_title");

  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const val = lookupI18n(el.getAttribute("data-i18n"));
    if (val !== null) el.textContent = val;
  });

  document.querySelectorAll("[data-i18n-html]").forEach((el) => {
    const val = lookupI18n(el.getAttribute("data-i18n-html"));
    if (val !== null) el.innerHTML = val;
  });

  document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    const val = lookupI18n(el.getAttribute("data-i18n-placeholder"));
    if (val !== null) el.setAttribute("placeholder", val);
  });

  document.querySelectorAll("[data-feed-cat-label]").forEach((el) => {
    el.textContent = translateCategory(el.getAttribute("data-feed-cat-label"));
  });

  // Atualiza rótulos das categorias nos selects mantendo os valores originais do banco
  ["filter-category", "post-category"].forEach((selId) => {
    const sel = document.getElementById(selId);
    if (!sel) return;
    Array.from(sel.options).forEach((opt) => {
      if (opt.value === "all") {
        opt.textContent = t("filter_all_categories");
      } else {
        opt.textContent = translateCategory(opt.value);
      }
    });
  });
}

// --- Modo Conforto Visual (Claro / Escuro Suave) ---
(function initThemeToggle() {
  const btn = document.getElementById("theme-toggle");
  const moon = document.getElementById("theme-icon-moon");
  const sun = document.getElementById("theme-icon-sun");
  if (!btn) return;

  function syncIcons() {
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    if (moon && sun) {
      moon.style.display = isDark ? "none" : "block";
      sun.style.display = isDark ? "block" : "none";
    }
  }

  syncIcons();
  btn.addEventListener("click", () => {
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    if (isDark) {
      document.documentElement.removeAttribute("data-theme");
      localStorage.setItem("mcs_zebras_theme", "light");
    } else {
      document.documentElement.setAttribute("data-theme", "dark");
      localStorage.setItem("mcs_zebras_theme", "dark");
    }
    syncIcons();
  });
})();

function isFeedLiked(feedId) {
  try {
    const list = JSON.parse(localStorage.getItem("mcs_zebras_feed_likes") || "[]");
    return Array.isArray(list) && list.includes(feedId);
  } catch {
    return false;
  }
}

function markFeedLiked(feedId) {
  try {
    const list = JSON.parse(localStorage.getItem("mcs_zebras_feed_likes") || "[]");
    if (Array.isArray(list) && !list.includes(feedId)) {
      list.push(feedId);
      localStorage.setItem("mcs_zebras_feed_likes", JSON.stringify(list));
    }
  } catch {}
}

function formatHashtags(escapedText) {
  return escapedText.replace(/(^|\s)(#[\p{L}\p{N}_]+)/gu, '$1<span class="hashtag">$2</span>');
}

function renderMediaBlock(mediaType, mediaUrl, clickableFeedId = null, inModal = false) {
  if (!mediaUrl || mediaType === "none") return "";
  const safeUrl = escapeHtml(mediaUrl);
  if (mediaType === "video") {
    return `<div class="${inModal ? "modal-media-box" : "feed-media"}">
      <video src="${safeUrl}" controls playsinline preload="metadata"></video>
    </div>`;
  }
  if (mediaType === "embed") {
    const isVert = mediaUrl.includes("instagram.com/") || mediaUrl.includes("/shorts/");
    return `<div class="${inModal ? "modal-media-box" : "feed-media"}">
      <div class="feed-embed-wrap ${isVert ? "embed-vertical" : ""}">
        <iframe src="${safeUrl}" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>
      </div>
    </div>`;
  }
  const clickAttr = clickableFeedId ? `data-open-feed="${clickableFeedId}"` : "";
  return `<div class="${inModal ? "modal-media-box" : "feed-media"}">
    <img src="${safeUrl}" alt="" loading="lazy" ${clickAttr} />
  </div>`;
}

function formatShortDayMonth(iso) {
  if (!iso) return "";
  try {
    return new Date(iso)
      .toLocaleDateString(LOCALE_MAP[currentLang] || "pt-BR", {
        day: "2-digit",
        month: "short",
      })
      .replace(".", "");
  } catch {
    return "";
  }
}

function estimateReadMinutes(text) {
  const words = String(text || "").trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.min(12, Math.ceil(words / 95) || 2));
}

function getSyndromeVisualMeta(slug, fallbackAcronym) {
  const s = String(slug || "").toLowerCase();
  if (s === "sqm") return { icon: "air", label: "SQM / MCS" };
  if (s.includes("sam") || s.includes("mcas")) return { icon: "restaurant", label: "SAM / MCAS" };
  if (s.includes("ssc")) return { icon: "vital_signs", label: "SSC" };
  if (s.includes("fibro")) return { icon: "medical_services", label: fallbackAcronym || "Fibromialgia" };
  return { icon: "medical_services", label: fallbackAcronym || "Zebras" };
}

function renderEditorialBento(items) {
  const bentoEl = document.getElementById("editorial-bento");
  if (!bentoEl) return;

  const editionEl = document.getElementById("editorial-edition-label");
  if (editionEl) {
    try {
      const monthName = new Date().toLocaleDateString(LOCALE_MAP[currentLang] || "pt-BR", { month: "long" });
      const capMonth = monthName.charAt(0).toUpperCase() + monthName.slice(1);
      const prefix = currentLang === "pt" ? "Edição" : (t("editorial_eyebrow").split("·")[0] || "Edition").trim();
      editionEl.textContent = `${prefix} · ${capMonth}`;
    } catch {}
  }

  const cards = [];
  (items || []).slice(0, 3).forEach((item) => {
    const cleanSummary = String(item.caption || "")
      .replace(/#[\p{L}\p{N}_]+/gu, "")
      .replace(/\s+/g, " ")
      .trim();
    cards.push({
      kind: "feed",
      id: item.id,
      eyebrow: translateCategory(item.category || "Notícia"),
      dateShort: formatShortDayMonth(item.created_at),
      readMin: estimateReadMinutes(item.caption),
      title: item.title || cleanSummary.slice(0, 72) || "Atualização MCS Zebras",
      summary: cleanSummary.length > 155 ? cleanSummary.slice(0, 152) + "…" : cleanSummary,
    });
  });

  // Completa os 2 cards secundários com guias clínicos se houver menos de 3 notícias
  const fallbackGuides = [
    {
      kind: "guide",
      slug: "sqm",
      eyebrow: currentLang === "pt" ? "Guia Clínico" : t("nav_guide"),
      dateShort: currentLang === "pt" ? "Guia" : "Guide",
      readMin: 3,
      title: currentLang === "pt" ? "Ventilação, casa sem fragrância e controle ambiental na SQM" : "Fragrance-free home & ventilation guide for MCS",
      summary: currentLang === "pt" ? "Adaptações práticas do dia a dia para reduzir gatilhos químicos dentro de casa." : "Practical adaptations to reduce chemical triggers indoors.",
    },
    {
      kind: "guide",
      slug: "sam",
      eyebrow: currentLang === "pt" ? "Pesquisa & Guia" : "Guide",
      dateShort: currentLang === "pt" ? "Guia" : "Guide",
      readMin: 4,
      title: currentLang === "pt" ? "Sinais e gatilhos mais comuns em SAM / MCAS e condições associadas" : "Common triggers in MCAS & associated rare conditions",
      summary: currentLang === "pt" ? "Entenda a relação entre sensibilidade química e ativação mastocitária." : "Understand the overlap between chemical sensitivity and MCAS.",
    },
  ];
  for (const fg of fallbackGuides) {
    if (cards.length >= 3) break;
    cards.push(fg);
  }

  const lead = cards[0];
  const secs = cards.slice(1, 3);

  const leadAttr =
    lead.kind === "feed" ? `data-open-feed="${lead.id}"` : `data-jump-guide="${escapeHtml(lead.slug)}"`;

  bentoEl.innerHTML = `
    <article class="stitch-editorial-lead" ${leadAttr}>
      <div class="stitch-lead-top">
        <span class="stitch-lead-eyebrow">${escapeHtml(lead.eyebrow)}</span>
        <span class="stitch-lead-date">${escapeHtml(lead.dateShort)}</span>
      </div>
      <h3>${escapeHtml(lead.title)}</h3>
      <p>${escapeHtml(lead.summary)}</p>
    </article>
    ${secs
      .map((c) => {
        const attr =
          c.kind === "feed" ? `data-open-feed="${c.id}"` : `data-jump-guide="${escapeHtml(c.slug)}"`;
        const metaLine = c.dateShort ? `${c.dateShort} · ${c.readMin} min` : `${c.readMin} min`;
        return `
        <article class="stitch-editorial-sec" ${attr}>
          <div>
            <span class="stitch-sec-eyebrow">${escapeHtml(c.eyebrow)}</span>
            <h3>${escapeHtml(c.title)}</h3>
          </div>
          <span class="stitch-sec-meta">${escapeHtml(metaLine)}</span>
        </article>
      `;
      })
      .join("")}
  `;

  bentoEl.querySelectorAll("[data-open-feed]").forEach((el) => {
    el.addEventListener("click", () => openFeedModal(Number(el.dataset.openFeed)));
  });

  bentoEl.querySelectorAll("[data-jump-guide]").forEach((el) => {
    el.addEventListener("click", () => {
      const slug = el.dataset.jumpGuide;
      const tabBtn = document.querySelector(`#syndrome-tabs [data-slug="${slug}"]`);
      if (tabBtn) tabBtn.click();
      const sec = document.getElementById("conheca");
      if (sec) sec.scrollIntoView({ behavior: "smooth" });
    });
  });
}

async function loadFeed() {
  const gridEl = document.getElementById("feed-grid");
  if (!gridEl) return;

  const params = new URLSearchParams();
  params.set("lang", currentLang);
  if (activeFeedCategory !== "all") {
    params.set("category", activeFeedCategory);
  }

  let items = [];
  try {
    const res = await fetch(`/api/feed?${params.toString()}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    items = await res.json();
  } catch {
    renderEditorialBento([]);
    gridEl.innerHTML = `<div class="stitch-empty-card" style="grid-column: 1 / -1;"><p>${escapeHtml(t("feed_empty"))}</p></div>`;
    return;
  }

  if (activeFeedCategory === "all") {
    renderEditorialBento(items);
  }

  if (!items.length) {
    gridEl.innerHTML = `<div class="stitch-empty-card" style="grid-column: 1 / -1;"><p>${escapeHtml(t("feed_empty"))}</p></div>`;
    return;
  }

  const zebraMiniSvg = `<svg width="18" height="18" viewBox="0 0 32 32" fill="none"><path d="M7 9.5L22.5 25" stroke="white" stroke-width="3.2" stroke-linecap="round"/><path d="M13 6.5L25.5 19" stroke="white" stroke-width="3.2" stroke-linecap="round"/><path d="M6.5 17L15 25.5" stroke="white" stroke-width="3.2" stroke-linecap="round"/></svg>`;

  gridEl.innerHTML = items
    .map((item) => {
      const likedClass = isFeedLiked(item.id) ? "hugged" : "";
      const pinBadge = item.pinned
        ? `<span class="badge badge-syndrome">📌 ${escapeHtml(t("feed_pinned"))}</span>`
        : "";
      const aiBadge = item.is_translated
        ? `<span class="badge badge-category">✨ ${escapeHtml(t("translated_badge"))}</span>`
        : "";
      const shortCaption =
        item.caption.length > 260 ? item.caption.slice(0, 260) + "…" : item.caption;

      return `
      <article class="feed-card" id="feed-card-${item.id}">
        <div class="feed-card-header">
          <div class="author-row">
            <div class="feed-brand-mini" aria-hidden="true">${zebraMiniSvg}</div>
            <div class="author-info">
              <strong>${escapeHtml(item.author_name)}</strong>
              <span>${formatDate(item.created_at)}</span>
            </div>
          </div>
          <div class="post-meta">
            ${pinBadge}
            <span class="badge badge-category">${escapeHtml(translateCategory(item.category))}</span>
          </div>
        </div>

        ${renderMediaBlock(item.media_type, item.media_url, item.id, false)}

        <div class="feed-body">
          ${item.title ? `<h3 data-open-feed="${item.id}">${escapeHtml(item.title)}</h3>` : ""}
          <p class="feed-caption">${formatHashtags(escapeHtml(shortCaption))}</p>
          ${aiBadge ? `<div style="margin-bottom: 10px;">${aiBadge}</div>` : ""}

          <div class="feed-actions">
            <div class="feed-actions-left">
              <button class="btn btn-accent btn-sm ${likedClass}" data-like-feed="${item.id}">
                💚 <span>${item.likes_count}</span>
              </button>
              <button class="btn btn-secondary btn-sm" data-open-feed="${item.id}">
                💬 ${escapeHtml(t("comments_btn"))} (${item.comments_count})
              </button>
            </div>
            <button class="btn btn-secondary btn-sm" data-share-feed="${item.id}" data-share-title="${escapeHtml(item.title || "MCS Zebras")}">
              🔗 ${escapeHtml(t("feed_share"))}
            </button>
          </div>
        </div>
      </article>
    `;
    })
    .join("");

  gridEl.querySelectorAll("[data-open-feed]").forEach((el) => {
    el.addEventListener("click", () => openFeedModal(Number(el.dataset.openFeed)));
  });

  gridEl.querySelectorAll("[data-like-feed]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = Number(btn.dataset.likeFeed);
      const r = await fetch(`/api/feed/${id}/like`, { method: "POST" });
      if (r.ok) {
        const data = await r.json();
        btn.querySelector("span").textContent = data.likes_count;
        btn.classList.add("hugged");
        markFeedLiked(id);
      }
    });
  });

  gridEl.querySelectorAll("[data-share-feed]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.dataset.shareFeed;
      const shareUrl = `${location.origin}${location.pathname}#feed-${id}`;
      const title = btn.dataset.shareTitle || "MCS Zebras";
      if (navigator.share) {
        try {
          await navigator.share({ title, url: shareUrl });
          return;
        } catch {}
      }
      try {
        await navigator.clipboard.writeText(shareUrl);
        const orig = btn.innerHTML;
        btn.textContent = `✓ ${t("feed_copied")}`;
        setTimeout(() => {
          btn.innerHTML = orig;
        }, 1800);
      } catch {}
    });
  });
}

async function openFeedModal(feedId) {
  currentModalMode = "feed";
  currentModalPostId = feedId;
  document.getElementById("comment-feedback").innerHTML = "";
  const res = await fetch(`/api/feed/${feedId}?lang=${encodeURIComponent(currentLang)}`);
  if (!res.ok) return;
  const item = await res.json();

  const aiBadge = item.is_translated
    ? `<span class="badge badge-category">✨ ${escapeHtml(t("translated_badge"))}</span>`
    : "";

  document.getElementById("modal-meta").innerHTML = `
    <span class="badge badge-syndrome">${escapeHtml(translateCategory(item.category))}</span>
    ${aiBadge}
    <span>${escapeHtml(t("modal_by"))} <strong>${escapeHtml(item.author_name)}</strong> • ${formatDate(item.created_at)}</span>
  `;
  document.getElementById("modal-media").innerHTML = renderMediaBlock(
    item.media_type,
    item.media_url,
    null,
    true
  );
  const titleEl = document.getElementById("modal-title");
  titleEl.textContent = item.title || "";
  titleEl.style.display = item.title ? "block" : "none";

  document.getElementById("modal-content").innerHTML = formatHashtags(escapeHtml(item.caption));
  document.getElementById("modal-hugs").textContent = item.likes_count;

  const modalHugBtn = document.getElementById("modal-hug-btn");
  modalHugBtn.classList.toggle("hugged", isFeedLiked(item.id));

  const commentsEl = document.getElementById("modal-comments");
  if (!item.comments.length) {
    commentsEl.innerHTML = `<p style="color: var(--text-muted); font-size: 0.92rem;">${escapeHtml(t("modal_no_comments"))}</p>`;
  } else {
    commentsEl.innerHTML = item.comments
      .map(
        (c) => `
        <div class="comment-item">
          <div class="comment-head">
            <strong>${escapeHtml(localizeAuthor(c.author_name))}</strong>
            <span>${c.is_translated ? "✨ " : ""}${formatDate(c.created_at)}</span>
          </div>
          <p style="white-space: pre-line; font-size: 0.94rem;">${escapeHtml(c.content)}</p>
        </div>
      `
      )
      .join("");
  }

  document.getElementById("post-modal").classList.add("open");
}

document.querySelectorAll("[data-feed-cat]").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll("[data-feed-cat]").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    activeFeedCategory = btn.dataset.feedCat;
    loadFeed();
  });
});

async function loadSyndromes() {
  const res = await fetch(`/api/syndromes?lang=${encodeURIComponent(currentLang)}`);
  const rawList = await res.json();
  syndromes = rawList.map(localizeSyndrome);

  const tabsEl = document.getElementById("syndrome-tabs");
  const filterSelect = document.getElementById("filter-syndrome");
  const postSelect = document.getElementById("post-syndrome");
  const prevFilter = filterSelect.value || "all";
  const prevPostSyn = postSelect.value || "sqm";

  tabsEl.innerHTML = syndromes
    .map(
      (s) => `
      <button class="tab-btn ${s.slug === activeSyndromeSlug ? "active" : ""}" data-slug="${escapeHtml(s.slug)}">
        ${escapeHtml(s.acronym)} — ${escapeHtml(s.name)}
      </button>
    `
    )
    .join("");

  tabsEl.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeSyndromeSlug = btn.dataset.slug;
      loadSyndromesUI();
    });
  });

  filterSelect.innerHTML =
    `<option value="all">${escapeHtml(t("filter_all_syndromes"))}</option>` +
    syndromes
      .map(
        (s) =>
          `<option value="${escapeHtml(s.slug)}">${escapeHtml(s.acronym)} — ${escapeHtml(s.name)}</option>`
      )
      .join("");
  filterSelect.value = prevFilter;

  postSelect.innerHTML = syndromes
    .map(
      (s) =>
        `<option value="${escapeHtml(s.slug)}">${escapeHtml(s.acronym)} — ${escapeHtml(s.name)}</option>`
    )
    .join("");
  if (syndromes.some((s) => s.slug === prevPostSyn)) {
    postSelect.value = prevPostSyn;
  }

  renderSyndromeDetail();
}

function loadSyndromesUI() {
  document.querySelectorAll("#syndrome-tabs .tab-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.slug === activeSyndromeSlug);
  });
  renderSyndromeDetail();
}

function renderSyndromeDetail() {
  const detailEl = document.getElementById("syndrome-detail");
  const s = syndromes.find((item) => item.slug === activeSyndromeSlug) || syndromes[0];
  if (!s) return;

  detailEl.innerHTML = `
    <div class="syndrome-lead">
      <span class="syndrome-tag">${escapeHtml(s.acronym)}</span>
      <h3>${escapeHtml(s.name)}</h3>
      <p>${escapeHtml(s.what_is)}</p>
    </div>
    <div class="syndrome-columns">
      <div class="info-box">
        <div class="info-box-head">
          <div class="info-box-icon" aria-hidden="true">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>
          </div>
          <h4>${escapeHtml(t("box_symptoms"))}</h4>
        </div>
        <ul>${s.symptoms.map((i) => `<li>${escapeHtml(i)}</li>`).join("")}</ul>
      </div>
      <div class="info-box">
        <div class="info-box-head">
          <div class="info-box-icon" aria-hidden="true">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
          </div>
          <h4>${escapeHtml(t("box_triggers"))}</h4>
        </div>
        <ul>${s.triggers.map((i) => `<li>${escapeHtml(i)}</li>`).join("")}</ul>
      </div>
      <div class="info-box">
        <div class="info-box-head">
          <div class="info-box-icon" aria-hidden="true">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
          </div>
          <h4>${escapeHtml(t("box_tips"))}</h4>
        </div>
        <ul>${s.daily_tips.map((i) => `<li>${escapeHtml(i)}</li>`).join("")}</ul>
      </div>
    </div>
  `;
}

async function loadPosts() {
  const syndrome = document.getElementById("filter-syndrome").value;
  const category = document.getElementById("filter-category").value;
  const q = document.getElementById("filter-search").value.trim();

  const params = new URLSearchParams();
  params.set("lang", currentLang);
  if (syndrome && syndrome !== "all") params.set("syndrome", syndrome);
  if (category && category !== "all") params.set("category", category);
  if (q) params.set("q", q);

  const res = await fetch(`/api/posts?${params.toString()}`);
  const posts = await res.json();
  const listEl = document.getElementById("posts-list");

  if (!posts.length) {
    listEl.innerHTML = `
      <div class="stitch-empty-card">
        <strong>${escapeHtml(t("empty_theme_title"))}</strong>
        <p>${escapeHtml(t("empty_theme_sub"))}</p>
      </div>
    `;
    return;
  }

  listEl.innerHTML = posts
    .map((p) => {
      const isHugged = isPostHugged(p.id);
      const huggedClass = isHugged ? "hugged" : "";
      const synMatch = syndromes.find((s) => s.slug === p.syndrome_slug);
      const rawAcronym = synMatch ? synMatch.acronym : p.syndrome_acronym;
      const synMeta = getSyndromeVisualMeta(p.syndrome_slug, rawAcronym);
      const supportText = `${isHugged ? t("supported_verb") : t("support_verb")} · ${p.hugs_count}`;
      const readMin = estimateReadMinutes(p.content);
      const readLabel = t("read_time_fmt").replace("{min}", String(readMin));
      const aiTag = p.is_translated ? ` · ✨ ${escapeHtml(t("translated_badge"))}` : "";

      return `
      <article class="stitch-relato-card">
        <header class="stitch-relato-head">
          <div class="stitch-relato-author">
            <span class="stitch-avatar">${escapeHtml(getInitials(p.author_name))}</span>
            <div class="stitch-author-meta">
              <span class="stitch-author-name">${escapeHtml(localizeAuthor(p.author_name))}</span>
              <span class="stitch-author-time">${formatDate(p.created_at)}${aiTag}</span>
            </div>
          </div>
          <span class="stitch-syndrome-pill" title="${escapeHtml(translateCategory(p.category))}">
            <span class="material-symbols-outlined" style="font-size: 14px;" aria-hidden="true">${synMeta.icon}</span>
            <span>${escapeHtml(synMeta.label)}</span>
          </span>
        </header>

        <div class="stitch-relato-body" data-open-post="${p.id}">
          <h3 class="stitch-relato-title">${escapeHtml(p.title)}</h3>
          <p class="stitch-relato-excerpt">${escapeHtml(p.content)}</p>
        </div>

        <footer class="stitch-relato-footer">
          <div class="stitch-relato-actions">
            <button type="button" class="stitch-support-btn ${huggedClass}" data-hug-post="${p.id}" aria-pressed="${isHugged ? "true" : "false"}">
              <span class="material-symbols-outlined support-heart" aria-hidden="true">favorite</span>
              <span class="support-label tabular-nums">${escapeHtml(supportText)}</span>
            </button>
            <button type="button" class="stitch-chip-outline" data-open-post="${p.id}">
              <span class="material-symbols-outlined" style="font-size: 15px;" aria-hidden="true">chat_bubble</span>
              <span class="tabular-nums">${p.comments_count}</span>
            </button>
          </div>
          <span class="stitch-read-time">${escapeHtml(readLabel)}</span>
        </footer>
      </article>
    `;
    })
    .join("");

  listEl.querySelectorAll("[data-open-post]").forEach((el) => {
    el.addEventListener("click", () => openPostModal(Number(el.dataset.openPost)));
  });

  listEl.querySelectorAll("[data-hug-post]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = Number(btn.dataset.hugPost);
      const r = await fetch(`/api/posts/${id}/hug`, { method: "POST" });
      if (r.ok) {
        const data = await r.json();
        const labelEl = btn.querySelector(".support-label");
        if (labelEl) {
          labelEl.textContent = `${t("supported_verb")} · ${data.hugs_count}`;
        }
        btn.classList.add("hugged");
        btn.setAttribute("aria-pressed", "true");
        markPostHugged(id);
      }
    });
  });
}

async function openPostModal(postId) {
  currentModalMode = "post";
  currentModalPostId = postId;
  document.getElementById("comment-feedback").innerHTML = "";
  document.getElementById("modal-media").innerHTML = "";
  document.getElementById("modal-title").style.display = "block";
  const res = await fetch(`/api/posts/${postId}?lang=${encodeURIComponent(currentLang)}`);
  if (!res.ok) return;
  const post = await res.json();

  const synMatch = syndromes.find((s) => s.slug === post.syndrome_slug);
  const synBadge = synMatch ? synMatch.acronym : post.syndrome_acronym;
  const aiBadge = post.is_translated
    ? `<span class="badge badge-category">✨ ${escapeHtml(t("translated_badge"))}</span>`
    : "";

  document.getElementById("modal-meta").innerHTML = `
    <span class="badge badge-syndrome">${escapeHtml(synBadge)}</span>
    <span class="badge badge-category">${escapeHtml(translateCategory(post.category))}</span>
    ${aiBadge}
    <span>${escapeHtml(t("modal_by"))} <strong>${escapeHtml(localizeAuthor(post.author_name))}</strong> • ${formatDate(post.created_at)}</span>
  `;
  document.getElementById("modal-title").textContent = post.title;
  document.getElementById("modal-content").textContent = post.content;
  document.getElementById("modal-hugs").textContent = post.hugs_count;

  const modalHugBtn = document.getElementById("modal-hug-btn");
  modalHugBtn.classList.toggle("hugged", isPostHugged(post.id));

  const commentsEl = document.getElementById("modal-comments");
  if (!post.comments.length) {
    commentsEl.innerHTML = `<p style="color: var(--text-muted); font-size: 0.92rem;">${escapeHtml(t("modal_no_comments"))}</p>`;
  } else {
    commentsEl.innerHTML = post.comments
      .map(
        (c) => `
        <div class="comment-item">
          <div class="comment-head">
            <strong>${escapeHtml(localizeAuthor(c.author_name))}</strong>
            <span>${c.is_translated ? "✨ " : ""}${formatDate(c.created_at)}</span>
          </div>
          <p style="white-space: pre-line; font-size: 0.94rem;">${escapeHtml(c.content)}</p>
        </div>
      `
      )
      .join("");
  }

  document.getElementById("post-modal").classList.add("open");
}

document.getElementById("close-modal").addEventListener("click", () => {
  document.getElementById("post-modal").classList.remove("open");
});

document.getElementById("post-modal").addEventListener("click", (e) => {
  if (e.target.id === "post-modal") {
    document.getElementById("post-modal").classList.remove("open");
  }
});

document.getElementById("modal-hug-btn").addEventListener("click", async () => {
  if (!currentModalPostId) return;
  if (currentModalMode === "feed") {
    const r = await fetch(`/api/feed/${currentModalPostId}/like`, { method: "POST" });
    if (r.ok) {
      const data = await r.json();
      document.getElementById("modal-hugs").textContent = data.likes_count;
      document.getElementById("modal-hug-btn").classList.add("hugged");
      markFeedLiked(currentModalPostId);
      loadFeed();
    }
    return;
  }
  const r = await fetch(`/api/posts/${currentModalPostId}/hug`, { method: "POST" });
  if (r.ok) {
    const data = await r.json();
    document.getElementById("modal-hugs").textContent = data.hugs_count;
    document.getElementById("modal-hug-btn").classList.add("hugged");
    markPostHugged(currentModalPostId);
    loadPosts();
  }
});

document.getElementById("post-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const feedback = document.getElementById("post-feedback");
  const payload = {
    author_name: document.getElementById("post-author").value,
    syndrome_slug: document.getElementById("post-syndrome").value,
    category: document.getElementById("post-category").value,
    title: document.getElementById("post-title").value,
    content: document.getElementById("post-content").value,
  };

  const res = await fetch("/api/posts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json();

  if (res.ok) {
    feedback.innerHTML = `<div class="alert alert-success">${escapeHtml(t("post_pending_ok"))}</div>`;
    document.getElementById("post-title").value = "";
    document.getElementById("post-content").value = "";
  } else {
    feedback.innerHTML = `<div class="alert alert-error">${escapeHtml(data.error || "Erro ao enviar relato.")}</div>`;
  }
});

document.getElementById("comment-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!currentModalPostId) return;
  const feedback = document.getElementById("comment-feedback");
  const payload = {
    author_name: document.getElementById("comment-author").value,
    content: document.getElementById("comment-content").value,
  };

  const endpoint =
    currentModalMode === "feed"
      ? `/api/feed/${currentModalPostId}/comments`
      : `/api/posts/${currentModalPostId}/comments`;

  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json();

  if (res.ok) {
    const msg = data.status === "approved" ? t("comment_approved_ok") : t("comment_pending_ok");
    feedback.innerHTML = `<div class="alert alert-success">${escapeHtml(msg)}</div>`;
    document.getElementById("comment-content").value = "";
    if (data.status === "approved") {
      if (currentModalMode === "feed") {
        await openFeedModal(currentModalPostId);
        loadFeed();
      } else {
        await openPostModal(currentModalPostId);
        loadPosts();
      }
    }
  } else {
    feedback.innerHTML = `<div class="alert alert-error">${escapeHtml(data.error || "Erro ao comentar.")}</div>`;
  }
});

document.getElementById("filter-syndrome").addEventListener("change", loadPosts);
document.getElementById("filter-category").addEventListener("change", loadPosts);
document.getElementById("filter-search").addEventListener("input", loadPosts);

// --- Seletor de Idioma Nativo + Gemini Backend ---
(function initLanguageControl() {
  const langSelect = document.getElementById("lang-select");
  if (!langSelect) return;
  langSelect.value = currentLang;

  langSelect.addEventListener("change", async (e) => {
    currentLang = SUPPORTED_LANGS.includes(e.target.value) ? e.target.value : "pt";
    localStorage.setItem("mcs_zebras_lang", currentLang);
    applyStaticTranslations();
    await Promise.all([loadFeed(), loadSyndromes()]);
    await loadPosts();
    if (currentModalPostId && document.getElementById("post-modal").classList.contains("open")) {
      if (currentModalMode === "feed") {
        await openFeedModal(currentModalPostId);
      } else {
        await openPostModal(currentModalPostId);
      }
    }
  });
})();

// === Compartilhamento Rápido (WhatsApp / Link Direto) & Deep-Links das Redes ===
function normalizeSlugToken(str) {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function flashButtonLabel(btnEl, tempText) {
  if (!btnEl) return;
  const label = btnEl.querySelector("span") || btnEl;
  const original = label.textContent;
  label.textContent = tempText;
  setTimeout(() => {
    label.textContent = original;
  }, 2000);
}

async function shareUrlOrWhatsApp(title, shareUrl, btnEl, openWhatsAppFallback) {
  if (navigator.share) {
    try {
      await navigator.share({ title, url: shareUrl });
      return;
    } catch (err) {
      if (err && err.name === "AbortError") return;
    }
  }
  if (openWhatsAppFallback) {
    window.open(`https://wa.me/?text=${encodeURIComponent(title + "\n" + shareUrl)}`, "_blank", "noopener");
    return;
  }
  try {
    await navigator.clipboard.writeText(shareUrl);
    flashButtonLabel(btnEl, "Link copiado!");
  } catch {
    const ta = document.createElement("textarea");
    ta.value = shareUrl;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      flashButtonLabel(btnEl, "Link copiado!");
    } catch {}
    document.body.removeChild(ta);
  }
}

const guideShareBtn = document.getElementById("guide-share-btn");
if (guideShareBtn) {
  guideShareBtn.addEventListener("click", () => {
    const url = `${location.origin}/?rota=guia-sqm#conheca`;
    shareUrlOrWhatsApp("Guia rápido sobre SQM / MCS — MCS Zebras", url, guideShareBtn, true);
  });
}

const modalShareBtn = document.getElementById("modal-share-btn");
if (modalShareBtn) {
  modalShareBtn.addEventListener("click", () => {
    if (!currentModalPostId) return;
    const titleEl = document.getElementById("modal-title");
    const param = currentModalMode === "feed" ? `feed=${currentModalPostId}` : `post=${currentModalPostId}`;
    const url = `${location.origin}/?${param}`;
    shareUrlOrWhatsApp((titleEl && titleEl.textContent) || "MCS Zebras • SQM Brasil", url, modalShareBtn, false);
  });
}

async function applyIncomingDeepLinks() {
  const params = new URLSearchParams(location.search || "");
  const rota = normalizeSlugToken(params.get("rota"));
  const sindrome = normalizeSlugToken(params.get("sindrome"));
  const cat = normalizeSlugToken(params.get("cat"));
  const tema = normalizeSlugToken(params.get("tema"));
  const postId = Number(params.get("post") || 0);
  const feedId = Number(params.get("feed") || 0);

  if (feedId > 0) {
    await openFeedModal(feedId);
    return;
  }
  if (postId > 0) {
    await openPostModal(postId);
    return;
  }

  if (cat) {
    const btns = Array.from(document.querySelectorAll("#feed-chips [data-feed-cat]"));
    const matchBtn = btns.find((b) => normalizeSlugToken(b.getAttribute("data-feed-cat")) === cat);
    if (matchBtn) {
      matchBtn.click();
    }
    const sec = document.getElementById("noticias");
    if (sec) sec.scrollIntoView({ behavior: "smooth" });
    return;
  }

  if (tema) {
    const temaMap = {
      "meu-dia-a-dia": "Meu dia a dia",
      "descoberta-sintomas": "Descoberta e sintomas",
      "dicas-adaptacoes": "Dicas e adaptações",
      "desabafo-acolhimento": "Desabafo e acolhimento",
    };
    const sel = document.getElementById("filter-category");
    if (sel) {
      const targetVal = temaMap[tema];
      const option = Array.from(sel.options).find(
        (o) => o.value === targetVal || normalizeSlugToken(o.value) === tema
      );
      if (option) {
        sel.value = option.value;
        await loadPosts();
      }
    }
    const sec = document.getElementById("comunidade");
    if (sec) sec.scrollIntoView({ behavior: "smooth" });
    return;
  }

  if (sindrome || rota === "guia-sqm" || rota === "conheca") {
    const targetSlug = sindrome || "sqm";
    const synBtn = Array.from(document.querySelectorAll("#syndrome-tabs [data-slug]")).find(
      (b) => normalizeSlugToken(b.getAttribute("data-slug")) === targetSlug
    );
    if (synBtn) synBtn.click();
    const sec = document.getElementById("conheca");
    if (sec) sec.scrollIntoView({ behavior: "smooth" });
  }
}

applyStaticTranslations();
const feedReady = loadFeed().then(() => {
  const m = (location.hash || "").match(/^#feed-(\d+)$/);
  if (m) {
    openFeedModal(Number(m[1]));
  }
});
const postsReady = loadSyndromes().then(loadPosts);
Promise.all([feedReady, postsReady]).then(applyIncomingDeepLinks);
