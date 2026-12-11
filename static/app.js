let syndromes = [];
let activeSyndromeSlug = "sqm";
let currentModalPostId = null;

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str ?? "";
  return div.innerHTML;
}

function formatDate(iso) {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleDateString("pt-BR", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return iso;
  }
}

async function loadSyndromes() {
  const res = await fetch("/api/syndromes");
  syndromes = await res.json();

  const tabsEl = document.getElementById("syndrome-tabs");
  const filterSelect = document.getElementById("filter-syndrome");
  const postSelect = document.getElementById("post-syndrome");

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
    `<option value="all">Todas as síndromes</option>` +
    syndromes
      .map(
        (s) =>
          `<option value="${escapeHtml(s.slug)}">${escapeHtml(s.acronym)} — ${escapeHtml(s.name)}</option>`
      )
      .join("");

  postSelect.innerHTML = syndromes
    .map(
      (s) =>
        `<option value="${escapeHtml(s.slug)}">${escapeHtml(s.acronym)} — ${escapeHtml(s.name)}</option>`
    )
    .join("");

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
      <h3>${escapeHtml(s.acronym)} — ${escapeHtml(s.name)}</h3>
      <p>${escapeHtml(s.what_is)}</p>
    </div>
    <div class="syndrome-columns">
      <div class="info-box">
        <h4>Sinais e sintomas relatados</h4>
        <ul>${s.symptoms.map((i) => `<li>${escapeHtml(i)}</li>`).join("")}</ul>
      </div>
      <div class="info-box">
        <h4>Gatilhos comuns no cotidiano</h4>
        <ul>${s.triggers.map((i) => `<li>${escapeHtml(i)}</li>`).join("")}</ul>
      </div>
      <div class="info-box">
        <h4>Cuidados e adaptações práticas</h4>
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
  if (syndrome !== "all") params.set("syndrome", syndrome);
  if (category !== "all") params.set("category", category);
  if (q) params.set("q", q);

  const res = await fetch(`/api/posts?${params.toString()}`);
  const posts = await res.json();
  const listEl = document.getElementById("posts-list");

  if (!posts.length) {
    listEl.innerHTML = `
      <div class="empty-state">
        <p>Nenhum relato encontrado para esse filtro ainda. Que tal ser a primeira pessoa a compartilhar?</p>
      </div>
    `;
    return;
  }

  listEl.innerHTML = posts
    .map(
      (p) => `
      <article class="post-card">
        <div class="post-meta">
          <span class="badge badge-syndrome">${escapeHtml(p.syndrome_acronym)}</span>
          <span class="badge badge-category">${escapeHtml(p.category)}</span>
          <span>Por <strong>${escapeHtml(p.author_name)}</strong></span>
          <span>• ${formatDate(p.created_at)}</span>
        </div>
        <h3 data-open-post="${p.id}">${escapeHtml(p.title)}</h3>
        <p class="post-excerpt">${escapeHtml(p.content)}</p>
        <div class="post-footer">
          <button class="btn btn-accent btn-sm" data-hug-post="${p.id}">
            💚 Eu te entendo (<span>${p.hugs_count}</span>)
          </button>
          <button class="btn btn-secondary btn-sm" data-open-post="${p.id}">
            💬 Comentários (${p.comments_count})
          </button>
        </div>
      </article>
    `
    )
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
        btn.querySelector("span").textContent = data.hugs_count;
      }
    });
  });
}

async function openPostModal(postId) {
  currentModalPostId = postId;
  document.getElementById("comment-feedback").innerHTML = "";
  const res = await fetch(`/api/posts/${postId}`);
  if (!res.ok) return;
  const post = await res.json();

  document.getElementById("modal-meta").innerHTML = `
    <span class="badge badge-syndrome">${escapeHtml(post.syndrome_acronym)}</span>
    <span class="badge badge-category">${escapeHtml(post.category)}</span>
    <span>Por <strong>${escapeHtml(post.author_name)}</strong> • ${formatDate(post.created_at)}</span>
  `;
  document.getElementById("modal-title").textContent = post.title;
  document.getElementById("modal-content").textContent = post.content;
  document.getElementById("modal-hugs").textContent = post.hugs_count;

  const commentsEl = document.getElementById("modal-comments");
  if (!post.comments.length) {
    commentsEl.innerHTML = `<p style="color: var(--text-muted); font-size: 0.92rem;">Ainda não há comentários aprovados neste relato. Deixe uma mensagem de apoio!</p>`;
  } else {
    commentsEl.innerHTML = post.comments
      .map(
        (c) => `
        <div class="comment-item">
          <div class="comment-head">
            <strong>${escapeHtml(c.author_name)}</strong>
            <span>${formatDate(c.created_at)}</span>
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
  const r = await fetch(`/api/posts/${currentModalPostId}/hug`, { method: "POST" });
  if (r.ok) {
    const data = await r.json();
    document.getElementById("modal-hugs").textContent = data.hugs_count;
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
    feedback.innerHTML = `<div class="alert alert-success">${escapeHtml(data.message)}</div>`;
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

  const res = await fetch(`/api/posts/${currentModalPostId}/comments`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json();

  if (res.ok) {
    feedback.innerHTML = `<div class="alert alert-success">${escapeHtml(data.message)}</div>`;
    document.getElementById("comment-content").value = "";
    if (data.status === "approved") {
      await openPostModal(currentModalPostId);
      loadPosts();
    }
  } else {
    feedback.innerHTML = `<div class="alert alert-error">${escapeHtml(data.error || "Erro ao comentar.")}</div>`;
  }
});

document.getElementById("filter-syndrome").addEventListener("change", loadPosts);
document.getElementById("filter-category").addEventListener("change", loadPosts);
document.getElementById("filter-search").addEventListener("input", loadPosts);

// --- Tradução Automática e Seletor de Idioma (Google Translate) ---
const SUPPORTED_AUTO_LANGS = ["en", "es", "fr", "de", "it"];

function getSavedOrAutoLang() {
  const saved = localStorage.getItem("mcs_zebras_lang");
  if (saved) return saved;
  const browserLang = ((navigator.language || "pt").split("-")[0] || "pt").toLowerCase();
  if (browserLang !== "pt" && SUPPORTED_AUTO_LANGS.includes(browserLang)) {
    return browserLang;
  }
  return "pt";
}

function setGoogTransCookie(targetLang) {
  if (!targetLang || targetLang === "pt") {
    document.cookie = "googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;";
    document.cookie = `googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; domain=.${location.hostname};`;
  } else {
    const val = `/pt/${targetLang}`;
    document.cookie = `googtrans=${val}; path=/; SameSite=Lax`;
  }
}

function applyTranslationLanguage(lang, triggerReloadIfCleared = false) {
  localStorage.setItem("mcs_zebras_lang", lang);
  setGoogTransCookie(lang);

  const combo = document.querySelector(".goog-te-combo");
  if (combo) {
    if (lang === "pt") {
      if (triggerReloadIfCleared) {
        location.reload();
      }
      return;
    }
    combo.value = lang;
    combo.dispatchEvent(new Event("change"));
  } else if (triggerReloadIfCleared) {
    location.reload();
  }
}

window.googleTranslateElementInit = function () {
  if (!window.google || !window.google.translate) return;
  new window.google.translate.TranslateElement(
    {
      pageLanguage: "pt",
      includedLanguages: "pt,en,es,fr,de,it",
      autoDisplay: false,
    },
    "google_translate_element"
  );

  const targetLang = getSavedOrAutoLang();
  if (targetLang !== "pt") {
    setTimeout(() => applyTranslationLanguage(targetLang, false), 500);
  }
};

(function initLanguageControl() {
  const langSelect = document.getElementById("lang-select");
  if (!langSelect) return;
  const initialLang = getSavedOrAutoLang();
  langSelect.value = initialLang;
  if (initialLang !== "pt") {
    setGoogTransCookie(initialLang);
  }
  langSelect.addEventListener("change", (e) => {
    applyTranslationLanguage(e.target.value, true);
  });
})();

loadSyndromes();
loadPosts();
