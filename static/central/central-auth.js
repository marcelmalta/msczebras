(function () {
  "use strict";

  // Em abertura local via clique duplo (file://), libera sem exigir login de API
  if (location.protocol === "file:") {
    return;
  }

  function createAuthGate() {
    const gate = document.createElement("div");
    gate.id = "central-auth-gate";
    gate.style.cssText =
      "position:fixed;inset:0;z-index:9999;background:var(--bg-page,#f6f9f3);display:flex;align-items:center;justify-content:center;padding:24px;font-family:'Plus Jakarta Sans','Segoe UI',system-ui,sans-serif;";
    gate.innerHTML = `
      <div style="width:min(420px,100%);background:var(--bg-surface,#fff);border:1px solid var(--border,#d7e6cf);border-radius:24px;padding:28px;box-shadow:0 16px 38px rgba(24,40,27,0.12);">
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:16px;">
          <div style="width:44px;height:44px;border-radius:14px;background:linear-gradient(135deg,#46964b,#2e7333);display:grid;place-items:center;color:#fff;flex-shrink:0;">
            <svg width="22" height="22" viewBox="0 0 32 32" fill="none">
              <path d="M7 9.5L22.5 25" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/>
              <path d="M13 6.5L25.5 19" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/>
              <path d="M6.5 17L15 25.5" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/>
              <path d="M18.5 13.5L23.5 8.5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>
            </svg>
          </div>
          <div>
            <strong style="display:block;font-size:1.05rem;color:var(--text-main,#18281b);">Central de Comando SQM</strong>
            <span style="font-size:0.8rem;color:var(--text-muted,#4e6352);">Área privada • mesma senha do /admin</span>
          </div>
        </div>
        <div id="central-auth-msg" style="margin-bottom:12px;font-size:0.84rem;color:#c04646;"></div>
        <form id="central-auth-form" style="display:flex;flex-direction:column;gap:12px;">
          <input id="central-auth-pass" type="password" required placeholder="Digite a senha do administrador"
            style="width:100%;min-height:44px;padding:10px 14px;border-radius:12px;border:1px solid var(--border,#d7e6cf);background:var(--bg-page,#f6f9f3);color:var(--text-main,#18281b);font-size:0.95rem;" />
          <button type="submit"
            style="min-height:44px;border-radius:12px;border:none;background:#46964b;color:#fff;font-weight:700;font-size:0.92rem;cursor:pointer;">
            Desbloquear Central
          </button>
          <a href="/admin" style="text-align:center;font-size:0.82rem;color:#46964b;text-decoration:none;margin-top:4px;">← Ir para o painel de Moderação (/admin)</a>
        </form>
      </div>`;
    return gate;
  }

  async function verifyToken(token) {
    if (!token) return false;
    try {
      const res = await fetch("/api/admin/overview", {
        headers: {
          Authorization: "Bearer " + token,
          "X-Admin-Token": token
        }
      });
      return res.ok;
    } catch (e) {
      return false;
    }
  }

  function unlock() {
    const existing = document.getElementById("central-auth-gate");
    if (existing) existing.remove();
    document.body.style.overflow = "";
  }

  async function initGate() {
    const gate = createAuthGate();
    document.body.appendChild(gate);
    document.body.style.overflow = "hidden";

    const msg = document.getElementById("central-auth-msg");
    const savedToken = sessionStorage.getItem("sqm_admin_token") || "";
    if (savedToken) {
      const ok = await verifyToken(savedToken);
      if (ok) {
        unlock();
        return;
      }
      sessionStorage.removeItem("sqm_admin_token");
    }

    const form = document.getElementById("central-auth-form");
    form.addEventListener("submit", async function (e) {
      e.preventDefault();
      msg.textContent = "";
      const password = document.getElementById("central-auth-pass").value;
      try {
        const res = await fetch("/api/admin/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password })
        });
        const data = await res.json();
        if (res.ok && data.token) {
          sessionStorage.setItem("sqm_admin_token", data.token);
          unlock();
        } else {
          msg.textContent = data.error || "Senha inválida.";
        }
      } catch (err) {
        msg.textContent = "Não foi possível validar a senha agora.";
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initGate);
  } else {
    initGate();
  }
})();
