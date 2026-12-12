let adminToken = sessionStorage.getItem("sqm_admin_token") || "";

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str ?? "";
  return div.innerHTML;
}

function formatDate(iso) {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function statusBadge(status) {
  if (status === "approved") return `<span class="badge badge-approved">Aprovado</span>`;
  if (status === "rejected") return `<span class="badge badge-rejected">Recusado</span>`;
  return `<span class="badge badge-pending">Pendente</span>`;
}

async function adminFetch(url, options = {}) {
  const headers = {
    ...(options.headers || {}),
    Authorization: `Bearer ${adminToken}`,
    "X-Admin-Token": adminToken,
  };
  if (options.body && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }
  const res = await fetch(url, { ...options, headers });
  if (res.status === 401) {
    adminToken = "";
    sessionStorage.removeItem("sqm_admin_token");
    toggleAuthUI(false);
    throw new Error("Sessão expirada");
  }
  return res;
}

function toggleAuthUI(loggedIn) {
  document.getElementById("login-view").style.display = loggedIn ? "none" : "block";
  document.getElementById("dashboard-view").style.display = loggedIn ? "block" : "none";
  document.getElementById("logout-btn").style.display = loggedIn ? "inline-flex" : "none";
}

async function loadOverview() {
  const res = await adminFetch("/api/admin/overview");
  const data = await res.json();
  document.getElementById("stat-pending-posts").textContent = data.pending_posts;
  document.getElementById("stat-pending-comments").textContent = data.pending_comments;
  document.getElementById("stat-approved-posts").textContent = data.approved_posts;
  document.getElementById("stat-approved-comments").textContent = data.approved_comments;
  document.getElementById("comment-mode-select").value = data.comment_moderation;

  const keyStatusEl = document.getElementById("gemini-key-status");
  if (keyStatusEl) {
    keyStatusEl.innerHTML = data.has_gemini_key
      ? `<span class="badge badge-approved">Ativa (${escapeHtml(data.gemini_key_masked)})</span>`
      : `<span class="badge badge-pending">Não configurada</span>`;
  }
  const cacheEl = document.getElementById("gemini-cache-count");
  if (cacheEl) {
    cacheEl.textContent = data.cached_translations ?? 0;
  }
  const modelSel = document.getElementById("gemini-model-select");
  if (modelSel && data.gemini_model) {
    modelSel.value = data.gemini_model;
  }
}

async function loadAdminPosts() {
  const status = document.getElementById("admin-posts-filter").value;
  const res = await adminFetch(`/api/admin/posts?status=${encodeURIComponent(status)}`);
  const posts = await res.json();
  const listEl = document.getElementById("admin-posts-list");

  if (!posts.length) {
    listEl.innerHTML = `<div class="empty-state">Nenhuma postagem nesta categoria no momento.</div>`;
    return;
  }

  listEl.innerHTML = posts
    .map(
      (p) => `
      <article class="post-card">
        <div class="post-meta">
          ${statusBadge(p.status)}
          <span class="badge badge-syndrome">${escapeHtml(p.syndrome_acronym)}</span>
          <span class="badge badge-category">${escapeHtml(p.category)}</span>
          <span>Autor: <strong>${escapeHtml(p.author_name)}</strong></span>
          <span>• ${formatDate(p.created_at)}</span>
        </div>
        <h3>${escapeHtml(p.title)}</h3>
        <p class="post-excerpt">${escapeHtml(p.content)}</p>
        <div class="post-footer" style="justify-content: flex-start;">
          ${
            p.status !== "approved"
              ? `<button class="btn btn-primary btn-sm" data-post-action="approved" data-id="${p.id}">✓ Aceitar e Publicar</button>`
              : ""
          }
          ${
            p.status !== "rejected"
              ? `<button class="btn btn-secondary btn-sm" data-post-action="rejected" data-id="${p.id}">Ocultar / Recusar</button>`
              : ""
          }
          <button class="btn btn-danger btn-sm" data-post-action="delete" data-id="${p.id}">Excluir</button>
        </div>
      </article>
    `
    )
    .join("");

  listEl.querySelectorAll("[data-post-action]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.dataset.id;
      const action = btn.dataset.postAction;
      if (action === "delete" && !confirm("Deseja excluir permanentemente esta postagem?")) return;
      await adminFetch(`/api/admin/posts/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ action }),
      });
      await refreshAll();
    });
  });
}

async function loadAdminComments() {
  const status = document.getElementById("admin-comments-filter").value;
  const res = await adminFetch(`/api/admin/comments?status=${encodeURIComponent(status)}`);
  const comments = await res.json();
  const listEl = document.getElementById("admin-comments-list");

  if (!comments.length) {
    listEl.innerHTML = `<div class="empty-state">Nenhum comentário nesta categoria no momento.</div>`;
    return;
  }

  listEl.innerHTML = comments
    .map(
      (c) => `
      <article class="post-card">
        <div class="post-meta">
          ${statusBadge(c.status)}
          <span>Autor: <strong>${escapeHtml(c.author_name)}</strong></span>
          <span>• Na postagem: <em>${escapeHtml(c.post_title)}</em></span>
          <span>• ${formatDate(c.created_at)}</span>
        </div>
        <p class="post-excerpt" style="margin-top: 8px;">${escapeHtml(c.content)}</p>
        <div class="post-footer" style="justify-content: flex-start;">
          ${
            c.status !== "approved"
              ? `<button class="btn btn-primary btn-sm" data-comment-action="approved" data-id="${c.id}">✓ Aceitar Comentário</button>`
              : ""
          }
          ${
            c.status !== "rejected"
              ? `<button class="btn btn-secondary btn-sm" data-comment-action="rejected" data-id="${c.id}">Ocultar / Recusar</button>`
              : ""
          }
          <button class="btn btn-danger btn-sm" data-comment-action="delete" data-id="${c.id}">Excluir</button>
        </div>
      </article>
    `
    )
    .join("");

  listEl.querySelectorAll("[data-comment-action]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.dataset.id;
      const action = btn.dataset.commentAction;
      if (action === "delete" && !confirm("Deseja excluir permanentemente este comentário?")) return;
      await adminFetch(`/api/admin/comments/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ action }),
      });
      await refreshAll();
    });
  });
}

async function refreshAll() {
  await Promise.all([loadOverview(), loadAdminPosts(), loadAdminComments()]);
}

document.getElementById("login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const feedback = document.getElementById("login-feedback");
  const password = document.getElementById("admin-password").value;

  const res = await fetch("/api/admin/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password }),
  });
  const data = await res.json();

  if (res.ok) {
    adminToken = data.token;
    sessionStorage.setItem("sqm_admin_token", adminToken);
    document.getElementById("admin-password").value = "";
    feedback.innerHTML = "";
    toggleAuthUI(true);
    await refreshAll();
  } else {
    feedback.innerHTML = `<div class="alert alert-error">${escapeHtml(data.error || "Senha inválida.")}</div>`;
  }
});

document.getElementById("logout-btn").addEventListener("click", async () => {
  await fetch("/api/admin/logout", {
    method: "POST",
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  adminToken = "";
  sessionStorage.removeItem("sqm_admin_token");
  toggleAuthUI(false);
});

document.getElementById("comment-mode-select").addEventListener("change", async (e) => {
  await adminFetch("/api/admin/settings", {
    method: "POST",
    body: JSON.stringify({ comment_moderation: e.target.value }),
  });
});

document.getElementById("admin-posts-filter").addEventListener("change", loadAdminPosts);
document.getElementById("admin-comments-filter").addEventListener("change", loadAdminComments);

document.querySelectorAll("[data-admin-tab]").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll("[data-admin-tab]").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    const tab = btn.dataset.adminTab;
    document.getElementById("tab-posts").style.display = tab === "posts" ? "block" : "none";
    document.getElementById("tab-comments").style.display = tab === "comments" ? "block" : "none";
    document.getElementById("tab-syndromes").style.display = tab === "syndromes" ? "block" : "none";
    const geminiTab = document.getElementById("tab-gemini");
    if (geminiTab) {
      geminiTab.style.display = tab === "gemini" ? "block" : "none";
    }
  });
});

document.getElementById("syndrome-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const fb = document.getElementById("syndrome-feedback");
  const payload = {
    acronym: document.getElementById("syn-acronym").value,
    name: document.getElementById("syn-name").value,
    short_desc: document.getElementById("syn-short").value,
    what_is: document.getElementById("syn-what").value,
    symptoms: document.getElementById("syn-symptoms").value,
    triggers: document.getElementById("syn-triggers").value,
    daily_tips: document.getElementById("syn-tips").value,
  };
  const res = await adminFetch("/api/admin/syndromes", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (res.ok) {
    fb.innerHTML = `<div class="alert alert-success">Síndrome "${escapeHtml(data.name)}" adicionada com sucesso ao portal!</div>`;
    e.target.reset();
    loadOverview();
  } else {
    fb.innerHTML = `<div class="alert alert-error">${escapeHtml(data.error || "Erro ao cadastrar.")}</div>`;
  }
});

if (adminToken) {
  toggleAuthUI(true);
  refreshAll().catch(() => {});
}

const geminiForm = document.getElementById("gemini-form");
if (geminiForm) {
  geminiForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fb = document.getElementById("gemini-feedback");
    fb.innerHTML = `<div class="alert alert-success">Testando tradução médica na API do Gemini...</div>`;
    const payload = {
      api_key: document.getElementById("gemini-api-key").value.trim(),
      gemini_model: document.getElementById("gemini-model-select").value,
      test: true,
    };
    const res = await adminFetch("/api/admin/gemini", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (res.ok) {
      document.getElementById("gemini-api-key").value = "";
      fb.innerHTML = `<div class="alert alert-success"><strong>Chave configurada e testada com sucesso!</strong><br/>Exemplo traduzido: <em>"${escapeHtml(data.test_translation || "")}"</em></div>`;
      await loadOverview();
    } else {
      fb.innerHTML = `<div class="alert alert-error">${escapeHtml(data.error || "Erro ao validar chave Gemini.")}</div>`;
    }
  });
}

const clearGeminiBtn = document.getElementById("clear-gemini-btn");
if (clearGeminiBtn) {
  clearGeminiBtn.addEventListener("click", async () => {
    if (!confirm("Remover a chave da API do Gemini salva no banco?")) return;
    await adminFetch("/api/admin/gemini", {
      method: "POST",
      body: JSON.stringify({ clear: true }),
    });
    document.getElementById("gemini-feedback").innerHTML = `<div class="alert alert-success">Chave removida.</div>`;
    await loadOverview();
  });
}
