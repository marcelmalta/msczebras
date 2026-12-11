import hmac
import json
import os
import re
import secrets
from pathlib import Path
from aiohttp import web

from database import get_connection, init_db, now_iso

BASE_DIR = Path(__file__).parent
STATIC_DIR = BASE_DIR / "static"

ADMIN_PASSWORD = os.environ.get("SQM_ADMIN_PASSWORD", "sqm-admin")
ACTIVE_TOKENS: set[str] = set()

ALLOWED_CATEGORIES = {
    "Meu dia a dia",
    "Descoberta e sintomas",
    "Dicas e adaptações",
    "Desabafo e acolhimento",
}


def clean_text(value: str, max_len: int) -> str:
    if not isinstance(value, str):
        return ""
    text = value.strip()
    return text[:max_len]


def slugify(text: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    return slug or f"sindrome-{secrets.token_hex(3)}"


def require_admin(request: web.Request) -> None:
    auth = request.headers.get("Authorization", "")
    if not auth.startswith("Bearer "):
        raise web.HTTPUnauthorized(
            text=json.dumps({"error": "Acesso restrito ao administrador."}),
            content_type="application/json",
        )
    token = auth.removeprefix("Bearer ").strip()
    if token not in ACTIVE_TOKENS:
        raise web.HTTPUnauthorized(
            text=json.dumps({"error": "Sessão expirada. Faça login novamente."}),
            content_type="application/json",
        )


def serialize_syndrome(row) -> dict:
    return {
        "id": row["id"],
        "slug": row["slug"],
        "acronym": row["acronym"],
        "name": row["name"],
        "short_desc": row["short_desc"],
        "what_is": row["what_is"],
        "symptoms": json.loads(row["symptoms"]),
        "triggers": json.loads(row["triggers"]),
        "daily_tips": json.loads(row["daily_tips"]),
        "featured": bool(row["featured"]),
    }


async def handle_index(request: web.Request) -> web.FileResponse:
    return web.FileResponse(STATIC_DIR / "index.html")


async def handle_admin_page(request: web.Request) -> web.FileResponse:
    return web.FileResponse(STATIC_DIR / "admin.html")


async def api_list_syndromes(request: web.Request) -> web.Response:
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT * FROM syndromes ORDER BY featured DESC, id ASC"
        ).fetchall()
    return web.json_response([serialize_syndrome(r) for r in rows])


async def api_list_posts(request: web.Request) -> web.Response:
    syndrome = request.query.get("syndrome", "").strip()
    category = request.query.get("category", "").strip()
    search_q = request.query.get("q", "").strip()

    sql = """
        SELECT
            p.id, p.syndrome_slug, p.category, p.author_name, p.title,
            p.content, p.hugs_count, p.created_at,
            s.acronym AS syndrome_acronym, s.name AS syndrome_name,
            (
                SELECT COUNT(*) FROM comments c
                WHERE c.post_id = p.id AND c.status = 'approved'
            ) AS comments_count
        FROM posts p
        JOIN syndromes s ON s.slug = p.syndrome_slug
        WHERE p.status = 'approved'
    """
    params: list = []

    if syndrome and syndrome != "all":
        sql += " AND p.syndrome_slug = ?"
        params.append(syndrome)
    if category and category != "all":
        sql += " AND p.category = ?"
        params.append(category)
    if search_q:
        sql += " AND (p.title LIKE ? OR p.content LIKE ? OR p.author_name LIKE ?)"
        like = f"%{search_q}%"
        params.extend([like, like, like])

    sql += " ORDER BY p.id DESC"

    with get_connection() as conn:
        rows = conn.execute(sql, params).fetchall()

    return web.json_response([dict(r) for r in rows])


async def api_get_post(request: web.Request) -> web.Response:
    post_id = int(request.match_info["id"])
    with get_connection() as conn:
        post = conn.execute(
            """
            SELECT
                p.id, p.syndrome_slug, p.category, p.author_name, p.title,
                p.content, p.hugs_count, p.created_at,
                s.acronym AS syndrome_acronym, s.name AS syndrome_name
            FROM posts p
            JOIN syndromes s ON s.slug = p.syndrome_slug
            WHERE p.id = ? AND p.status = 'approved'
            """,
            (post_id,),
        ).fetchone()
        if not post:
            raise web.HTTPNotFound(
                text=json.dumps({"error": "Relato não encontrado."}),
                content_type="application/json",
            )
        comments = conn.execute(
            """
            SELECT id, post_id, author_name, content, created_at
            FROM comments
            WHERE post_id = ? AND status = 'approved'
            ORDER BY id ASC
            """,
            (post_id,),
        ).fetchall()

    result = dict(post)
    result["comments"] = [dict(c) for c in comments]
    return web.json_response(result)


async def api_create_post(request: web.Request) -> web.Response:
    try:
        body = await request.json()
    except Exception:
        raise web.HTTPBadRequest(
            text=json.dumps({"error": "Formato inválido."}),
            content_type="application/json",
        )

    author_name = clean_text(body.get("author_name", ""), 60) or "Anônimo(a)"
    syndrome_slug = clean_text(body.get("syndrome_slug", ""), 60) or "sqm"
    category = clean_text(body.get("category", ""), 60)
    title = clean_text(body.get("title", ""), 140)
    content = clean_text(body.get("content", ""), 4000)

    if category not in ALLOWED_CATEGORIES:
        category = "Meu dia a dia"

    if len(title) < 4 or len(content) < 10:
        raise web.HTTPBadRequest(
            text=json.dumps(
                {"error": "Escreva um título e um relato um pouco mais detalhados."}
            ),
            content_type="application/json",
        )

    with get_connection() as conn:
        exists = conn.execute(
            "SELECT 1 FROM syndromes WHERE slug = ?", (syndrome_slug,)
        ).fetchone()
        if not exists:
            syndrome_slug = "sqm"

        cur = conn.execute(
            """
            INSERT INTO posts
            (syndrome_slug, category, author_name, title, content, status, hugs_count, created_at)
            VALUES (?, ?, ?, ?, ?, 'pending', 0, ?)
            """,
            (syndrome_slug, category, author_name, title, content, now_iso()),
        )
        new_id = cur.lastrowid

    return web.json_response(
        {
            "id": new_id,
            "status": "pending",
            "message": (
                "Seu relato foi recebido com carinho! Ele passará pela aprovação do "
                "administrador para manter nossa comunidade segura e logo estará no mural."
            ),
        },
        status=201,
    )


async def api_hug_post(request: web.Request) -> web.Response:
    post_id = int(request.match_info["id"])
    with get_connection() as conn:
        cur = conn.execute(
            "UPDATE posts SET hugs_count = hugs_count + 1 WHERE id = ? AND status = 'approved'",
            (post_id,),
        )
        if cur.rowcount == 0:
            raise web.HTTPNotFound(
                text=json.dumps({"error": "Relato não encontrado."}),
                content_type="application/json",
            )
        hugs = conn.execute(
            "SELECT hugs_count FROM posts WHERE id = ?", (post_id,)
        ).fetchone()["hugs_count"]

    return web.json_response({"id": post_id, "hugs_count": hugs})


async def api_create_comment(request: web.Request) -> web.Response:
    post_id = int(request.match_info["id"])
    try:
        body = await request.json()
    except Exception:
        raise web.HTTPBadRequest(
            text=json.dumps({"error": "Formato inválido."}),
            content_type="application/json",
        )

    author_name = clean_text(body.get("author_name", ""), 60) or "Anônimo(a)"
    content = clean_text(body.get("content", ""), 2000)

    if len(content) < 3:
        raise web.HTTPBadRequest(
            text=json.dumps({"error": "Escreva uma mensagem antes de enviar."}),
            content_type="application/json",
        )

    with get_connection() as conn:
        post = conn.execute(
            "SELECT id FROM posts WHERE id = ? AND status = 'approved'", (post_id,)
        ).fetchone()
        if not post:
            raise web.HTTPNotFound(
                text=json.dumps({"error": "Relato não encontrado."}),
                content_type="application/json",
            )

        mode_row = conn.execute(
            "SELECT value FROM settings WHERE key = 'comment_moderation'"
        ).fetchone()
        mode = mode_row["value"] if mode_row else "require_approval"
        initial_status = "pending" if mode == "require_approval" else "approved"

        cur = conn.execute(
            """
            INSERT INTO comments (post_id, author_name, content, status, created_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (post_id, author_name, content, initial_status, now_iso()),
        )
        comment_id = cur.lastrowid

    msg = (
        "Comentário enviado! Ele ficará visível assim que o administrador aprovar."
        if initial_status == "pending"
        else "Comentário publicado com sucesso!"
    )
    return web.json_response(
        {"id": comment_id, "status": initial_status, "message": msg}, status=201
    )


# --- Admin Moderation Endpoints ---


async def api_admin_login(request: web.Request) -> web.Response:
    try:
        body = await request.json()
    except Exception:
        raise web.HTTPBadRequest(
            text=json.dumps({"error": "Formato inválido."}),
            content_type="application/json",
        )

    password = str(body.get("password", ""))
    if not hmac.compare_digest(password, ADMIN_PASSWORD):
        raise web.HTTPUnauthorized(
            text=json.dumps({"error": "Senha de administrador incorreta."}),
            content_type="application/json",
        )

    token = secrets.token_urlsafe(32)
    ACTIVE_TOKENS.add(token)
    return web.json_response({"token": token})


async def api_admin_logout(request: web.Request) -> web.Response:
    auth = request.headers.get("Authorization", "")
    if auth.startswith("Bearer "):
        ACTIVE_TOKENS.discard(auth.removeprefix("Bearer ").strip())
    return web.json_response({"ok": True})


async def api_admin_overview(request: web.Request) -> web.Response:
    require_admin(request)
    with get_connection() as conn:
        pending_posts = conn.execute(
            "SELECT COUNT(*) FROM posts WHERE status = 'pending'"
        ).fetchone()[0]
        approved_posts = conn.execute(
            "SELECT COUNT(*) FROM posts WHERE status = 'approved'"
        ).fetchone()[0]
        pending_comments = conn.execute(
            "SELECT COUNT(*) FROM comments WHERE status = 'pending'"
        ).fetchone()[0]
        approved_comments = conn.execute(
            "SELECT COUNT(*) FROM comments WHERE status = 'approved'"
        ).fetchone()[0]
        syndromes_count = conn.execute("SELECT COUNT(*) FROM syndromes").fetchone()[0]
        mode_row = conn.execute(
            "SELECT value FROM settings WHERE key = 'comment_moderation'"
        ).fetchone()

    return web.json_response(
        {
            "pending_posts": pending_posts,
            "approved_posts": approved_posts,
            "pending_comments": pending_comments,
            "approved_comments": approved_comments,
            "syndromes_count": syndromes_count,
            "comment_moderation": mode_row["value"] if mode_row else "require_approval",
        }
    )


async def api_admin_list_posts(request: web.Request) -> web.Response:
    require_admin(request)
    status_filter = request.query.get("status", "pending").strip()

    sql = """
        SELECT
            p.id, p.syndrome_slug, p.category, p.author_name, p.title,
            p.content, p.status, p.hugs_count, p.created_at,
            s.acronym AS syndrome_acronym, s.name AS syndrome_name
        FROM posts p
        JOIN syndromes s ON s.slug = p.syndrome_slug
    """
    params = []
    if status_filter in {"pending", "approved", "rejected"}:
        sql += " WHERE p.status = ?"
        params.append(status_filter)
    sql += " ORDER BY CASE WHEN p.status = 'pending' THEN 0 ELSE 1 END, p.id DESC"

    with get_connection() as conn:
        rows = conn.execute(sql, params).fetchall()
    return web.json_response([dict(r) for r in rows])


async def api_admin_moderate_post(request: web.Request) -> web.Response:
    require_admin(request)
    post_id = int(request.match_info["id"])
    body = await request.json()
    action = body.get("action")

    with get_connection() as conn:
        if action == "delete":
            conn.execute("DELETE FROM posts WHERE id = ?", (post_id,))
            return web.json_response({"id": post_id, "deleted": True})
        if action in {"approved", "rejected", "pending"}:
            conn.execute(
                "UPDATE posts SET status = ? WHERE id = ?", (action, post_id)
            )
            return web.json_response({"id": post_id, "status": action})

    raise web.HTTPBadRequest(
        text=json.dumps({"error": "Ação inválida."}),
        content_type="application/json",
    )


async def api_admin_list_comments(request: web.Request) -> web.Response:
    require_admin(request)
    status_filter = request.query.get("status", "pending").strip()

    sql = """
        SELECT
            c.id, c.post_id, c.author_name, c.content, c.status, c.created_at,
            p.title AS post_title
        FROM comments c
        JOIN posts p ON p.id = c.post_id
    """
    params = []
    if status_filter in {"pending", "approved", "rejected"}:
        sql += " WHERE c.status = ?"
        params.append(status_filter)
    sql += " ORDER BY CASE WHEN c.status = 'pending' THEN 0 ELSE 1 END, c.id DESC"

    with get_connection() as conn:
        rows = conn.execute(sql, params).fetchall()
    return web.json_response([dict(r) for r in rows])


async def api_admin_moderate_comment(request: web.Request) -> web.Response:
    require_admin(request)
    comment_id = int(request.match_info["id"])
    body = await request.json()
    action = body.get("action")

    with get_connection() as conn:
        if action == "delete":
            conn.execute("DELETE FROM comments WHERE id = ?", (comment_id,))
            return web.json_response({"id": comment_id, "deleted": True})
        if action in {"approved", "rejected", "pending"}:
            conn.execute(
                "UPDATE comments SET status = ? WHERE id = ?", (action, comment_id)
            )
            return web.json_response({"id": comment_id, "status": action})

    raise web.HTTPBadRequest(
        text=json.dumps({"error": "Ação inválida."}),
        content_type="application/json",
    )


async def api_admin_update_settings(request: web.Request) -> web.Response:
    require_admin(request)
    body = await request.json()
    mode = body.get("comment_moderation")
    if mode not in {"require_approval", "immediate"}:
        raise web.HTTPBadRequest(
            text=json.dumps({"error": "Configuração inválida."}),
            content_type="application/json",
        )
    with get_connection() as conn:
        conn.execute(
            "INSERT OR REPLACE INTO settings (key, value) VALUES ('comment_moderation', ?)",
            (mode,),
        )
    return web.json_response({"comment_moderation": mode})


async def api_admin_create_syndrome(request: web.Request) -> web.Response:
    require_admin(request)
    body = await request.json()
    acronym = clean_text(body.get("acronym", ""), 16).upper()
    name = clean_text(body.get("name", ""), 120)
    short_desc = clean_text(body.get("short_desc", ""), 300)
    what_is = clean_text(body.get("what_is", ""), 2000)

    def split_lines(val) -> list[str]:
        if isinstance(val, list):
            return [clean_text(str(x), 240) for x in val if str(x).strip()]
        if isinstance(val, str):
            return [clean_text(x, 240) for x in val.splitlines() if x.strip()]
        return []

    symptoms = split_lines(body.get("symptoms", ""))
    triggers = split_lines(body.get("triggers", ""))
    daily_tips = split_lines(body.get("daily_tips", ""))

    if not acronym or not name or not short_desc or not what_is:
        raise web.HTTPBadRequest(
            text=json.dumps({"error": "Preencha sigla, nome, resumo e descrição."}),
            content_type="application/json",
        )

    slug = slugify(f"{acronym}-{name}")
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO syndromes
            (slug, acronym, name, short_desc, what_is, symptoms, triggers, daily_tips, featured, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
            """,
            (
                slug,
                acronym,
                name,
                short_desc,
                what_is,
                json.dumps(symptoms or ["Sintomas variáveis conforme cada pessoa."], ensure_ascii=False),
                json.dumps(triggers or ["Fatores individuais em observação."], ensure_ascii=False),
                json.dumps(daily_tips or ["Busque acompanhamento especializado e rede de apoio."], ensure_ascii=False),
                now_iso(),
            ),
        )

    return web.json_response({"slug": slug, "name": name}, status=201)


def create_app() -> web.Application:
    init_db()
    app = web.Application()
    app.router.add_get("/", handle_index)
    app.router.add_get("/admin", handle_admin_page)

    app.router.add_get("/api/syndromes", api_list_syndromes)
    app.router.add_get("/api/posts", api_list_posts)
    app.router.add_post("/api/posts", api_create_post)
    app.router.add_get("/api/posts/{id:\\d+}", api_get_post)
    app.router.add_post("/api/posts/{id:\\d+}/hug", api_hug_post)
    app.router.add_post("/api/posts/{id:\\d+}/comments", api_create_comment)

    app.router.add_post("/api/admin/login", api_admin_login)
    app.router.add_post("/api/admin/logout", api_admin_logout)
    app.router.add_get("/api/admin/overview", api_admin_overview)
    app.router.add_get("/api/admin/posts", api_admin_list_posts)
    app.router.add_patch("/api/admin/posts/{id:\\d+}", api_admin_moderate_post)
    app.router.add_get("/api/admin/comments", api_admin_list_comments)
    app.router.add_patch("/api/admin/comments/{id:\\d+}", api_admin_moderate_comment)
    app.router.add_post("/api/admin/settings", api_admin_update_settings)
    app.router.add_post("/api/admin/syndromes", api_admin_create_syndrome)

    app.router.add_static("/static", STATIC_DIR)
    return app


if __name__ == "__main__":
    host = os.environ.get("HOST", "0.0.0.0")
    port = int(os.environ.get("PORT", "8000"))
    print(f"Portal de Acolhimento SQM rodando em http://localhost:{port}")
    print(f"Painel do Administrador: http://localhost:{port}/admin")
    web.run_app(create_app(), host=host, port=port, print=None)
