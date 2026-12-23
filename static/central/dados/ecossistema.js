window.SQM_ECOSSISTEMA = {
  meta: {
    nomeProjeto: "SQM Brasil / MCS Zebras",
    subtitulo: "SQM / MCS (Sensibilidade Química Múltipla) & Síndromes Raras",
    statusAuditoria: "Melhorias aplicadas em c:\\Sqm (2026-12-22) — PWA, Open Graph, Deep-Links e Bottom Sheet ativos",
    ultimaAtualizacao: "2026-12-22",
    pastaSiteDetectada: "c:\\Sqm",
    dominioBase: "https://sqmbrasil.org",
    instagramUrl: "https://www.instagram.com/sqmbrasil/",
    canais: [
      { id: "instagram", nome: "Instagram", handle: "@sqmbrasil", status: "Principal", cor: "#46964b" },
      { id: "tiktok", nome: "TikTok", handle: "@sqmbrasil", status: "Integrado", cor: "#18281b" },
      { id: "shorts", nome: "YouTube Shorts", handle: "@sqmbrasil", status: "Integrado", cor: "#c04646" },
      { id: "facebook", nome: "Facebook", handle: "/sqmbrasil", status: "Integrado", cor: "#2f6b35" },
      { id: "whatsapp", nome: "WhatsApp", handle: "Canal & Compartilhamento OG", status: "Funil Direto", cor: "#3f8d44" }
    ]
  },

  tokens: {
    fontFamily: "\"Plus Jakarta Sans\", \"Segoe UI\", system-ui, -apple-system, sans-serif",
    radius: { sm: "10px", md: "16px", lg: "24px", xl: "30px" },
    light: {
      "--bg-page": "#f6f9f3",
      "--bg-surface": "#ffffff",
      "--bg-surface-elevated": "#ffffff",
      "--bg-soft": "#edf5e7",
      "--bg-highlight": "#e5f4da",
      "--header-bg": "rgba(246, 249, 243, 0.88)",
      "--primary": "#46964b",
      "--primary-hover": "#367a3b",
      "--primary-light": "#e5f4dc",
      "--accent": "#4c9a50",
      "--pastel-mid": "#c6e3b5",
      "--text-main": "#18281b",
      "--text-muted": "#4e6352",
      "--text-subtle": "#6e8372",
      "--border": "#d7e6cf",
      "--border-strong": "#bdd6b1",
      "--danger": "#c04646",
      "--danger-soft": "#fdeeee",
      "--warning-text": "#8c5d0b",
      "--warning-soft": "#fff7e0"
    },
    dark: {
      "--bg-page": "#111a13",
      "--bg-surface": "#18241b",
      "--bg-surface-elevated": "#1e2d21",
      "--bg-soft": "#203124",
      "--bg-highlight": "#1d3021",
      "--header-bg": "rgba(17, 26, 19, 0.88)",
      "--primary": "#5bb560",
      "--primary-hover": "#6ec673",
      "--primary-light": "#213825",
      "--accent": "#68c16d",
      "--pastel-mid": "#2f5235",
      "--text-main": "#ebf3ec",
      "--text-muted": "#a6bca9",
      "--text-subtle": "#7f9783",
      "--border": "#283c2c",
      "--border-strong": "#36523c",
      "--danger": "#e57373",
      "--danger-soft": "#381e1e",
      "--warning-text": "#f3c969",
      "--warning-soft": "#362c16"
    },
    safeZones: {
      feed45: { width: 1080, height: 1350, marginX: 84, marginY: 96, gridCropTop: 135, gridCropBottom: 135 },
      reels916: { width: 1080, height: 1920, marginTop: 220, marginBottom: 340, marginLeft: 84, marginRight: 140 },
      og1200x630: { width: 1200, height: 630, marginX: 72, marginY: 64 }
    }
  },

  instagram: {
    handle: "@sqmbrasil",
    nome: "SQM Brasil • MCS Zebras",
    categoria: "Comunidade de Saúde & Acolhimento",
    postsCount: "84",
    seguidores: "4,8 mil",
    seguindo: "112",
    bioPadrao: "Sensibilidade Química Múltipla (SQM/MCS) sem mistério.\nGuia simples para familiares, casa sem cheiro e acolhimento real.\nLeia histórias e compartilhe sem cadastro:",
    linkBioTexto: "sqmbrasil.org/?origem=ig_bio#conheca",
    linkBioDestinoRota: "conheca",
    destaques: [
      { id: "d1", titulo: "Comece Aqui", icone: "leaf", rota: "inicio", descricao: "Apresentação rápida do SQM Brasil / MCS Zebras." },
      { id: "d2", titulo: "O que é SQM", icone: "info", rota: "conheca", descricao: "Explicação acessível para familiares e médicos." },
      { id: "d3", titulo: "Casa Segura", icone: "home", rota: "comunidade", descricao: "Trocas práticas sem fragrância no dia a dia." },
      { id: "d4", titulo: "Direitos", icone: "shield", rota: "noticias", descricao: "Acessibilidade em clínicas, escolas e trabalho." },
      { id: "d5", titulo: "Comunidade", icone: "heart", rota: "comunidade", descricao: "Relatos acolhedores enviados sem cadastro." }
    ],
    grade3x3: [
      {
        id: "g1",
        tipo: "Carrossel 4:5",
        titulo: "Perfume não é só cheiro",
        subtitulo: "O que acontece na SQM",
        tom: "light",
        badge: "GUIA",
        campanhaId: "camp-01",
        destino: "/?rota=guia-sqm#conheca"
      },
      {
        id: "g2",
        tipo: "Reels 9:16",
        titulo: "5 trocas sem fragrância",
        subtitulo: "Casa mais leve hoje",
        tom: "green",
        badge: "ROTINA",
        campanhaId: "camp-02",
        destino: "/?tema=dicas-adaptacoes#comunidade"
      },
      {
        id: "g3",
        tipo: "Carrossel 4:5",
        titulo: "Espaço sem cheiro",
        subtitulo: "Como pedir em clínicas",
        tom: "dark",
        badge: "DIREITOS",
        campanhaId: "camp-03",
        destino: "/?cat=Conscientizacao#noticias"
      },
      {
        id: "g4",
        tipo: "Reels 9:16",
        titulo: "Por que somos Zebras?",
        subtitulo: "Doenças raras invisíveis",
        tom: "green",
        badge: "MANIFESTO",
        campanhaId: "camp-01",
        destino: "/#inicio"
      },
      {
        id: "g5",
        tipo: "Carrossel 4:5",
        titulo: "Modo Conforto Visual",
        subtitulo: "Luz suave para enxaqueca",
        tom: "dark",
        badge: "SITE/APP",
        campanhaId: "camp-02",
        destino: "/#inicio"
      },
      {
        id: "g6",
        tipo: "Carrossel 4:5",
        titulo: "Roda de Conversa",
        subtitulo: "Envie seu relato anônimo",
        tom: "light",
        badge: "MURAL",
        campanhaId: "camp-02",
        destino: "/#compartilhar"
      },
      {
        id: "g7",
        tipo: "Reels 9:16",
        titulo: "Guia para Familiares",
        subtitulo: "Mande no WhatsApp",
        tom: "light",
        badge: "COMPARTILHE",
        campanhaId: "camp-01",
        destino: "/?rota=guia-sqm#conheca"
      },
      {
        id: "g8",
        tipo: "Carrossel 4:5",
        titulo: "Mito vs. Fato SQM",
        subtitulo: "Respeito começa na escuta",
        tom: "dark",
        badge: "CIÊNCIA",
        campanhaId: "camp-03",
        destino: "/?cat=Pesquisa#noticias"
      },
      {
        id: "g9",
        tipo: "Carrossel 4:5",
        titulo: "Lista de Adaptações",
        subtitulo: "Lavanderia sem perfume",
        tom: "green",
        badge: "DICA",
        campanhaId: "camp-02",
        destino: "/?tema=dicas-adaptacoes#comunidade"
      }
    ]
  },

  siteApp: {
    nome: "MCS Zebras • Portal SQM",
    urlExibida: "sqmbrasil.org",
    ogPreview: {
      titulo: "SQM Brasil & MCS Zebras — Guia Acessível e Comunidade",
      descricao: "Entenda a Sensibilidade Química Múltipla em linguagem simples, leia dicas de rotina sem fragrância e participe da roda de conversa sem cadastro.",
      dominio: "sqmbrasil.org/?origem=whatsapp#conheca",
      imagem: "/static/og-sqm-1200x630.png"
    },
    rotas: {
      inicio: {
        titulo: "MCS Zebras: um ponto de encontro acolhedor para pessoas raras",
        pill: "Cada listra é única — você não está só",
        subtitulo: "Informação simples sobre SQM/MCS e mural aberto para trocar vivências sem precisar criar conta.",
        ctaPrimario: "Ver relatos da comunidade",
        ctaSecundario: "Entender o que é a SQM",
        cards: [
          { tag: "Sem cadastro", titulo: "Participe como anônimo(a)", texto: "Privacidade e energia respeitadas." },
          { tag: "Moderado", titulo: "Espaço livre de julgamentos", texto: "Revisão humana antes de publicar." },
          { tag: "Conforto Visual", titulo: "Modo escuro suave", texto: "Pensado para fotofobia e enxaqueca." }
        ]
      },
      conheca: {
        titulo: "Conheça a SQM em 2 minutos",
        pill: "Rota vinda de @sqmbrasil • Guia Rápido",
        subtitulo: "Explicação clara para familiares, colegas de trabalho e profissionais de saúde entenderem os gatilhos químicos.",
        ctaPrimario: "Compartilhar guia no WhatsApp",
        ctaSecundario: "Voltar ao início",
        cards: [
          { tag: "Gatilhos", titulo: "Perfumes, limpeza e fumaça", texto: "Pequenas exposições podem causar mal-estar intenso." },
          { tag: "Apoio", titulo: "O que ajuda de verdade", texto: "Ventilação, aviso prévio e produtos sem fragrância." },
          { tag: "Evidência", titulo: "Não é frescura, é reação real", texto: "Acolhimento reduz o isolamento social." }
        ]
      },
      noticias: {
        titulo: "Notícias e Conscientização SQM",
        pill: "Filtro ativo: Conscientização",
        subtitulo: "Cartões oficiais, pesquisas acessíveis e campanhas prontas para baixar e enviar.",
        ctaPrimario: "Abrir cartão compartilhável",
        ctaSecundario: "Ver todas as categorias",
        cards: [
          { tag: "Direitos", titulo: "Como pedir espaço sem cheiro", texto: "Modelo gentil de conversa para clínicas e RH." },
          { tag: "Pesquisa", titulo: "Qualidade do ar interno", texto: "Resumo claro sobre compostos orgânicos voláteis." }
        ]
      },
      comunidade: {
        titulo: "Roda de Conversa e Relatos",
        pill: "Tema: Dicas e adaptações",
        subtitulo: "Histórias reais do cotidiano. Clique no botão abaixo para testar o Bottom Sheet deslizante de leitura.",
        ctaPrimario: "Enviar meu relato",
        ctaSecundario: "Filtrar por SQM/MCS",
        cards: [
          { tag: "Dicas e adaptações", titulo: "Como adaptei minha lavanderia sem cheiro", texto: "Troquei amaciante perfumado por ventilação e sabão neutro em barra." },
          { tag: "Acolhimento", titulo: "Primeira conversa com a família", texto: "Enviar o link do guia no WhatsApp facilitou muito a compreensão." }
        ]
      }
    },
    bottomSheetDemo: {
      categoria: "Dicas e adaptações",
      autor: "Anônimo(a) • São Paulo",
      tempo: "Há 2 horas",
      titulo: "Como adaptei minha lavanderia para reduzir gatilhos em casa",
      corpo: "Depois de muito desconforto com cheiros fortes no corredor, combinei com minha família de usar sabão neutro sem fragrância, enxágue extra e secagem bem ventilada. A diferença na dor de cabeça e na fadiga foi enorme já na primeira semana.",
      apoios: 24
    },
    notasSaude: [
      { id: "visual", nome: "Visual & Hierarquia", nota: 8.5, obs: "Paleta verde acolhedora, Modo Conforto Visual e banner OG editorial unificados com @sqmbrasil." },
      { id: "mobile", nome: "Experiência no Celular", nota: 8.8, obs: "Bottom Sheet nativo deslizante, alvos >= 44px e suporte a safe-area-inset-bottom." },
      { id: "tecnica", nome: "Velocidade & Estrutura", nota: 8.6, obs: "Cache ?v=20261222a, aspect-ratio anti-CLS e prefers-reduced-motion ativos." },
      { id: "conversao", nome: "Conversão & CTAs", nota: 8.5, obs: "Botões de compartilhar no WhatsApp no guia e em cada relato/notícia." },
      { id: "social", nome: "Preparação Social (OG/PWA)", nota: 9.2, obs: "og:image 1200x630 PNG, manifest.json PWA, ícones 192/512, SEO/JSON-LD e deep-links ativos." }
    ],
    checklistMelhorias: [
      { id: "chk-1", categoria: "Preparação Social", texto: "Adicionar tags Open Graph completas (og:title, og:description, og:image 1200x630) no <head>", feito: true },
      { id: "chk-2", categoria: "PWA", texto: "Criar manifest.json instalável com ícones e theme_color SQM (#46964b)", feito: true },
      { id: "chk-3", categoria: "Funil", texto: "Aceitar parâmetros ?rota=, ?tema=, ?cat= e ?post= para deep-link dos posts", feito: true },
      { id: "chk-4", categoria: "Mobile", texto: "Substituir modal quadrado (#post-modal) por Bottom Sheet deslizante no celular", feito: true },
      { id: "chk-5", categoria: "Performance", texto: "Garantir aspect-ratio fixo em cards de notícias e loops Omni (zero CLS)", feito: true },
      { id: "chk-6", categoria: "Conforto Visual", texto: "Respeitar prefers-reduced-motion e manter alvos de toque >= 44x44px", feito: true },
      { id: "chk-7", categoria: "Design System", texto: "Sincronizar tokens :root com brand-tokens-figma.json no servidor MCP do Figma", feito: false },
      { id: "chk-8", categoria: "Cache", texto: "Incrementar ?v=N nos arquivos do site/app após reforma e validar em 390px e 1280px", feito: true }
    ]
  }
};
