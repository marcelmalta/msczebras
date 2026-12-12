import json
import sqlite3
import os
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path

DATA_DIR = Path(os.environ.get("SQM_DATA_DIR", Path(__file__).parent))
DATA_DIR.mkdir(parents=True, exist_ok=True)
UPLOADS_DIR = DATA_DIR / "uploads"
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
DB_PATH = DATA_DIR / "sqm.db"


def now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


@contextmanager
def get_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db() -> None:
    with get_connection() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS syndromes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                slug TEXT UNIQUE NOT NULL,
                acronym TEXT NOT NULL,
                name TEXT NOT NULL,
                short_desc TEXT NOT NULL,
                what_is TEXT NOT NULL,
                symptoms TEXT NOT NULL,
                triggers TEXT NOT NULL,
                daily_tips TEXT NOT NULL,
                featured INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS posts (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                syndrome_slug TEXT NOT NULL,
                category TEXT NOT NULL,
                author_name TEXT NOT NULL,
                title TEXT NOT NULL,
                content TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'pending',
                hugs_count INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                FOREIGN KEY (syndrome_slug) REFERENCES syndromes(slug)
            );

            CREATE TABLE IF NOT EXISTS comments (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                post_id INTEGER NOT NULL,
                author_name TEXT NOT NULL,
                content TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'pending',
                created_at TEXT NOT NULL,
                FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS translations_cache (
                source_hash TEXT NOT NULL,
                target_lang TEXT NOT NULL,
                translated_text TEXT NOT NULL,
                created_at TEXT NOT NULL,
                PRIMARY KEY (source_hash, target_lang)
            );

            CREATE TABLE IF NOT EXISTS feed_posts (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                category TEXT NOT NULL,
                title TEXT NOT NULL DEFAULT '',
                caption TEXT NOT NULL,
                media_type TEXT NOT NULL DEFAULT 'none',
                media_url TEXT NOT NULL DEFAULT '',
                author_name TEXT NOT NULL DEFAULT 'Coordenação MCS Zebras',
                likes_count INTEGER NOT NULL DEFAULT 0,
                pinned INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS feed_comments (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                feed_post_id INTEGER NOT NULL,
                author_name TEXT NOT NULL,
                content TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'pending',
                created_at TEXT NOT NULL,
                FOREIGN KEY (feed_post_id) REFERENCES feed_posts(id) ON DELETE CASCADE
            );
            """
        )

        # Default settings
        conn.execute(
            "INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)",
            ("comment_moderation", "require_approval"),
        )
        conn.execute(
            "INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)",
            ("gemini_model", "gemini-3.5-flash-lite"),
        )

        count = conn.execute("SELECT COUNT(*) FROM syndromes").fetchone()[0]
        if count == 0:
            seed_data(conn)

        feed_seeded = conn.execute(
            "SELECT value FROM settings WHERE key = 'feed_seeded'"
        ).fetchone()
        if not feed_seeded:
            fcount = conn.execute("SELECT COUNT(*) FROM feed_posts").fetchone()[0]
            if fcount == 0:
                seed_feed_data(conn)
            conn.execute(
                "INSERT OR REPLACE INTO settings (key, value) VALUES ('feed_seeded', '1')"
            )


def seed_data(conn: sqlite3.Connection) -> None:
    ts = now_iso()

    syndromes = [
        {
            "slug": "sqm",
            "acronym": "SQM / MCS",
            "name": "Síndrome Química Múltipla (Multiple Chemical Sensitivity)",
            "short_desc": "Condição crônica em que baixas exposições a produtos químicos do cotidiano provocam sintomas em múltiplos sistemas do corpo.",
            "what_is": (
                "A Síndrome Química Múltipla (também conhecida como Sensibilidade Química Múltipla) "
                "é uma condição em que o organismo reage intensamente a substâncias químicas presentes "
                "no dia a dia — como perfumes, produtos de limpeza, tintas, fumaça, pesticidas e cosméticos — "
                "mesmo em concentrações que outras pessoas costumam tolerar. Muitas pessoas convivem anos com "
                "esses sintomas sem saber que eles têm nome e que existem outras pessoas passando pelo mesmo."
            ),
            "symptoms": [
                "Dor de cabeça intensa, enxaqueca ou sensação de pressão ao sentir cheiros fortes",
                "Fadiga extrema, névoa mental e dificuldade de concentração após exposição",
                "Irritação nos olhos, garganta, pele ou vias respiratórias",
                "Náusea, tontura, palpitações ou mal-estar geral em ambientes fechados",
                "Sensibilidade aumentada a odores artificiais, fumaça e solventes",
            ],
            "triggers": [
                "Perfumes, desodorantes com fragrância, amaciantes e sabão em pó perfumado",
                "Água sanitária, desinfetantes, sprays aromatizadores e incensos",
                "Tintas frescas, vernizes, móveis novos (MDF/colas) e reformas",
                "Fumaça de cigarro, escapamento de veículos e queima de lixo",
                "Cosméticos convencionais, esmaltes e produtos capilares com cheiro forte",
            ],
            "daily_tips": [
                "Priorize ambientes bem ventilados e produtos neutros (bicarbonato, vinagre branco sem aroma ou sabão de coco puro).",
                "Converse com familiares e colegas com calma: explicar que não é 'frescura', e sim uma reação física real, ajuda a criar aliados.",
                "Mantenha um pequeno diário de sintomas para identificar quais substâncias mais desencadeiam crises no seu caso.",
                "Reserve um 'quarto seguro' em casa, livre de fragrâncias e produtos químicos voláteis, para recuperação.",
            ],
            "featured": 1,
        },
        {
            "slug": "sam-mastocitos",
            "acronym": "SAM",
            "name": "Síndrome de Ativação Mastocitária",
            "short_desc": "Condição associada frequentemente à SQM em que os mastócitos liberam mediadores inflamatórios de forma excessiva diante de gatilhos ambientais.",
            "what_is": (
                "A Síndrome de Ativação Mastocitária (SAM / MCAS) ocorre quando células de defesa chamadas "
                "mastócitos reagem de maneira exagerada a cheiros, alimentos, medicamentos, estresse térmico "
                "ou produtos químicos. É uma das condições mais associadas à SQM, compartilhando diversos "
                "cuidados ambientais e estratégias de acolhimento."
            ),
            "symptoms": [
                "Vermelhidão na pele, coceira, urticária ou sensação de calor súbito",
                "Congestão nasal, falta de ar leve ou irritação na garganta após odores",
                "Desconforto gastrointestinal, náuseas e fadiga intensa",
                "Queda ou oscilação de pressão e taquicardia após exposição a gatilhos",
            ],
            "triggers": [
                "Fragrâncias sintéticas, produtos de limpeza e fumaça",
                "Mudanças bruscas de temperatura e calor intenso",
                "Determinados alimentos ricos em histamina ou conservantes",
            ],
            "daily_tips": [
                "Mantenha um registro detalhado de exposições ambientais e alimentares.",
                "Priorize ambientes livres de fragrâncias e produtos hipoalergênicos reais (sem perfume).",
            ],
            "featured": 0,
        },
        {
            "slug": "fibromialgia-sensibilidade",
            "acronym": "SSC",
            "name": "Síndromes de Sensibilização Central",
            "short_desc": "Grupo de condições em que o sistema nervoso fica em estado de alerta ampliado a dor, fadiga, ruídos, luzes e estímulos químicos.",
            "what_is": (
                "As Síndromes de Sensibilização Central englobam condições que frequentemente caminham "
                "junto com a SQM, envolvendo hipersensibilidade do sistema nervoso central a diferentes "
                "estímulos ambientais e físicos, gerando dor difusa, exaustão e sono não reparador."
            ),
            "symptoms": [
                "Dor muscular ou articular persistente e sensibilidade ao toque",
                "Sono não reparador e cansaço logo ao acordar",
                "Sensibilidade simultânea a cheiros, luz forte e barulho",
                "Oscilações de memória e dificuldade de foco ('brain fog')",
            ],
            "triggers": [
                "Sobrecarga sensorial e ambientes muito barulhentos ou perfumados",
                "Noites mal dormidas e estresse físico prolongado",
                "Mudanças bruscas de temperatura",
            ],
            "daily_tips": [
                "Respeite o ritmo do seu corpo (técnica de 'pacing'): alterne pequenas atividades com pausas reais.",
                "Reduza estímulos sensoriais à noite para ajudar o sistema nervoso a desacelerar.",
            ],
            "featured": 0,
        },
        {
            "slug": "outras-raras",
            "acronym": "ZEBRAS",
            "name": "Outras Síndromes Raras (Comunidade Zebra)",
            "short_desc": "Espaço aberto para quem convive com outras síndromes raras ou ainda está em busca de diagnóstico.",
            "what_is": (
                "Milhares de pessoas passam pela chamada 'jornada diagnóstica', visitando diversos especialistas "
                "até compreenderem sua condição. Este espaço acolhe todas as pessoas com doenças raras, invisíveis "
                "ou ainda em investigação que buscam escuta, empatia e troca de experiências."
            ),
            "symptoms": [
                "Sintomas crônicos pouco compreendidos no convívio social",
                "Cansaço emocional pela longa busca por diagnóstico adequado",
                "Necessidade de adaptações específicas na rotina de trabalho e estudo",
            ],
            "triggers": [
                "Falta de informação acessível e isolamento social",
                "Ambientes sem acessibilidade ou compreensão sobre doenças invisíveis",
            ],
            "daily_tips": [
                "Anote seu histórico de sintomas e exames em uma pasta organizada para consultas.",
                "Trocar vivências com quem também convive com condições raras reduz muito o peso do isolamento.",
            ],
            "featured": 0,
        },
    ]

    for s in syndromes:
        conn.execute(
            """
            INSERT INTO syndromes
            (slug, acronym, name, short_desc, what_is, symptoms, triggers, daily_tips, featured, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                s["slug"],
                s["acronym"],
                s["name"],
                s["short_desc"],
                s["what_is"],
                json.dumps(s["symptoms"], ensure_ascii=False),
                json.dumps(s["triggers"], ensure_ascii=False),
                json.dumps(s["daily_tips"], ensure_ascii=False),
                s["featured"],
                ts,
            ),
        )

    posts = [
        (
            "sqm",
            "Descoberta e sintomas",
            "Helena M.",
            "Descobrir que o que eu sentia tinha nome mudou tudo",
            (
                "Passei quase quatro anos achando que eu estava ficando maluca porque não conseguia entrar "
                "no corredor de produtos de limpeza do mercado sem ter enxaqueca, tontura e falta de ar. "
                "Quando ouvi falar da SQM pela primeira vez, chorei de alívio. Saber que não estou sozinha "
                "já tirou metade do peso das costas. Como foi a descoberta para vocês?"
            ),
            "approved",
            14,
            ts,
        ),
        (
            "sqm",
            "Dicas e adaptações",
            "Carlos (Interior de SP)",
            "Trocas simples em casa que diminuíram muito minhas crises",
            (
                "Aqui em casa combinamos de suspender amaciante com perfume e desinfetante perfumado. "
                "Começamos a lavar roupa com sabão neutro sem fragrância e vinagre de álcool no enxágue, "
                "e deixamos as janelas sempre abertas pela manhã. Em duas semanas minhas dores de cabeça "
                "caíram pela metade. Quais produtos sem cheiro têm funcionado por aí?"
            ),
            "approved",
            19,
            ts,
        ),
        (
            "outras-raras",
            "Meu dia a dia",
            "Anônimo(a)",
            "Como explicar uma síndrome invisível para a família?",
            (
                "Por fora pareço bem na maior parte do tempo, então muita gente não entende quando preciso "
                "sair mais cedo de uma reunião de família por causa de perfume forte ou cansaço extremo. "
                "Alguém tem dicas de como conversar sem gerar atrito?"
            ),
            "approved",
            11,
            ts,
        ),
        (
            "sqm",
            "Meu dia a dia",
            "Mariana R.",
            "Adaptação para trabalhar em escritório compartilhado",
            (
                "Conversei com o RH da minha empresa essa semana levando um resumo sobre a SQM e conseguimos "
                "mudar minha mesa para perto da janela, além de avisarem a equipe sobre fragrâncias fortes. "
                "Queria deixar esse relato para dar esperança a quem está tentando negociar adaptações!"
            ),
            "pending",
            0,
            ts,
        ),
    ]

    for p in posts:
        conn.execute(
            """
            INSERT INTO posts
            (syndrome_slug, category, author_name, title, content, status, hugs_count, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            p,
        )

    comments = [
        (
            1,
            "Patrícia S.",
            "Helena, senti exatamente o mesmo! Achava que era só enxaqueca comum até perceber a relação direta com perfumes sintéticos. Bem-vinda!",
            "approved",
            ts,
        ),
        (
            1,
            "Anônimo(a)",
            "Obrigado por escrever isso. Eu nem sabia que existia SQM até cair neste site hoje e me identifiquei com cada linha.",
            "approved",
            ts,
        ),
        (
            2,
            "Luciana",
            "A dica do vinagre de álcool no lugar do amaciante salvou as roupas de cama aqui em casa também!",
            "approved",
            ts,
        ),
        (
            3,
            "Rogério",
            "Uma coisa que me ajudou foi mandar um texto curto e carinhoso antes dos encontros explicando o que meu corpo sente.",
            "pending",
            ts,
        ),
    ]

    for c in comments:
        conn.execute(
            """
            INSERT INTO comments
            (post_id, author_name, content, status, created_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            c,
        )


def seed_feed_data(conn: sqlite3.Connection) -> None:
    ts = now_iso()
    feed_posts = [
        (
            "Conscientização",
            "Bem-vindos ao Feed Oficial do MCS Zebras",
            (
                "Criamos este espaço para compartilhar notícias, materiais educativos, vídeos e campanhas "
                "sobre a SQM / MCS (Sensibilidade Química Múltipla) e síndromes raras associadas.\n\n"
                "Aqui você pode acompanhar as novidades oficiais da coordenação, deixar seu apoio e comentar "
                "em cada publicação! 💚🦓\n\n"
                "#MCSZebras #SQM #SensibilidadeQuimicaMultipla #DoencasRaras"
            ),
            "image",
            "/static/feed-welcome.svg",
            "Coordenação MCS Zebras",
            18,
            1,
            ts,
        ),
        (
            "Dica Prática",
            "Ambientes sem fragrância salvam rotinas",
            (
                "Para quem convive com SQM / MCS ou Síndrome de Ativação Mastocitária (SAM), perfumes sintéticos, "
                "sprays aromatizadores e amaciantes comuns podem desencadear enxaqueca severa, falta de ar e névoa mental em minutos.\n\n"
                "Pequenas atitudes em clínicas, escritórios e reuniões familiares transformam a acessibilidade "
                "de quem vive com uma condição invisível.\n\n"
                "#Acessibilidade #AmbienteSemPerfume #SQMBrasil #Zebras"
            ),
            "image",
            "/static/feed-sqm-tips.svg",
            "Coordenação MCS Zebras",
            24,
            0,
            ts,
        ),
    ]
    for fp in feed_posts:
        conn.execute(
            """
            INSERT INTO feed_posts
            (category, title, caption, media_type, media_url, author_name, likes_count, pinned, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            fp,
        )
