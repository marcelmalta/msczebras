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
      "position:fixed;inset:0;z-index:9999;background:var(--bg-page,#F8FAF3);display:flex;align-items:center;justify-content:center;padding:24px;font-family:'Inter','Segoe UI',system-ui,sans-serif;";
    gate.innerHTML = `
      <div style="width:min(420px,100%);background:var(--bg-surface,#FFFFFF);border:1px solid var(--border,#C0C9BC);border-radius:24px;padding:28px;box-shadow:0 14px 32px rgba(25,29,24,0.09);">
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:16px;">
          <img src="/static/logo-sqm-flat.png?v=20261223d" width="42" height="42" alt="SQM" style="object-fit:contain;flex-shrink:0;" />
          <div>
            <strong style="display:block;font-family:'Plus Jakarta Sans',sans-serif;font-size:1.05rem;color:var(--text-main,#191D18);">Central de Comando SQM</strong>
            <span style="font-size:0.8rem;color:var(--text-muted,#41493F);">SQM Brasil Design System • mesma senha do /admin</span>
          </div>
        </div>
        <div id="central-auth-msg" style="margin-bottom:12px;font-size:0.84rem;color:#BA1A1A;"></div>
        <form id="central-auth-form" style="display:flex;flex-direction:column;gap:12px;">
          <input id="central-auth-pass" type="password" required placeholder="Digite a senha do administrador"
            style="width:100%;min-height:44px;padding:10px 14px;border-radius:14px;border:1px solid var(--border,#C0C9BC);background:var(--bg-page,#F8FAF3);color:var(--text-main,#191D18);font-size:0.95rem;" />
          <button type="submit"
            style="min-height:44px;border-radius:14px;border:none;background:#2E6B36;color:#FFFFFF;font-weight:600;font-size:0.94rem;cursor:pointer;">
            Desbloquear Central
          </button>
          <a href="/admin" style="text-align:center;font-size:0.82rem;color:#2E6B36;font-weight:600;text-decoration:none;margin-top:4px;">← Ir para o painel de Moderação (/admin)</a>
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
