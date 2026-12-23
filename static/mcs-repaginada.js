/* ==========================================================================
   MCS Zebras — Camada Interativa da Repaginação Mobile + Desktop
   Integra KPIs reais, chips rápidos "Explorar por tema", busca do topo
   e destaque automático da barra lateral (Desktop) e barra inferior (Mobile).
   ========================================================================== */

(function () {
  "use strict";

  const kpiPostsEl = document.getElementById("kpi-posts");
  const kpiHugsEl = document.getElementById("kpi-hugs");
  const kpiGuidesEl = document.getElementById("kpi-guides");
  const kpiNewsEl = document.getElementById("kpi-news");
  const quickChipsEl = document.getElementById("quick-syndrome-chips");
  const topbarSearchEl = document.getElementById("topbar-search");
  const filterSearchEl = document.getElementById("filter-search");
  const topbarLabelEl = document.getElementById("topbar-active-label");

  const SECTION_LABELS = {
    inicio: "Início",
    noticias: "Notícias Oficiais",
    conheca: "Guia SQM e Condições",
    comunidade: "Roda de Conversa",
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

  /* 2. Atualiza estado ativo da Sidebar Desktop + Barra Inferior Mobile */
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
    const sections = ["inicio", "noticias", "conheca", "comunidade"]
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
      { rootMargin: "-22% 0px -55% 0px", threshold: [0.1, 0.35, 0.6] }
    );

    sections.forEach((sec) => observer.observe(sec));
  }

  /* 3. Chips rápidos "Explorar por tema" sincronizados com #syndrome-tabs */
  function renderQuickChips() {
    if (!quickChipsEl) return;
    const tabButtons = Array.from(document.querySelectorAll("#syndrome-tabs .tab-btn"));
    if (!tabButtons.length) return;

    quickChipsEl.innerHTML = "";
    tabButtons.forEach((origBtn) => {
      const slug = origBtn.getAttribute("data-slug") || "";
      const fullText = (origBtn.textContent || "").trim();
      const shortLabel = fullText.split("—")[0].trim() || fullText;
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "quick-chip" + (origBtn.classList.contains("active") ? " is-active" : "");
      chip.textContent = shortLabel;
      chip.addEventListener("click", () => {
        origBtn.click();
        renderQuickChips();
        const sec = document.getElementById("conheca");
        if (sec) sec.scrollIntoView({ behavior: "smooth" });
      });
      quickChipsEl.appendChild(chip);
    });
  }

  const syndromeTabsEl = document.getElementById("syndrome-tabs");
  if (syndromeTabsEl && "MutationObserver" in window) {
    const mo = new MutationObserver(renderQuickChips);
    mo.observe(syndromeTabsEl, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
  }

  /* 4. KPIs Reais alimentados pelas mesmas APIs públicas do MCS Zebras */
  async function refreshRealKpis() {
    try {
      const [postsRes, feedRes, synRes] = await Promise.all([
        fetch("/api/posts").catch(() => null),
        fetch("/api/feed").catch(() => null),
        fetch("/api/syndromes").catch(() => null),
      ]);

      let totalHugs = 0;

      if (postsRes && postsRes.ok) {
        const posts = await postsRes.json();
        if (Array.isArray(posts)) {
          if (kpiPostsEl) kpiPostsEl.textContent = String(posts.length);
          totalHugs += posts.reduce((acc, p) => acc + (Number(p.hugs_count) || 0), 0);
        }
      }

      if (feedRes && feedRes.ok) {
        const feed = await feedRes.json();
        if (Array.isArray(feed)) {
          if (kpiNewsEl) kpiNewsEl.textContent = String(feed.length);
          totalHugs += feed.reduce((acc, f) => acc + (Number(f.likes_count) || 0), 0);
        }
      }

      if (synRes && synRes.ok) {
        const syns = await synRes.json();
        if (Array.isArray(syns) && kpiGuidesEl) {
          kpiGuidesEl.textContent = String(syns.length);
        }
      }

      if (kpiHugsEl) kpiHugsEl.textContent = String(totalHugs);
    } catch {
      // Mantém traços neutros caso a API não esteja acessível localmente
    }
  }

  renderQuickChips();
  refreshRealKpis();
})();
