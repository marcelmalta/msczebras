import hashlib
import hmac
import json
import os
import re
import secrets
from pathlib import Path
from aiohttp import web

from database import UPLOADS_DIR, get_connection, init_db, now_iso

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

ALLOWED_FEED_CATEGORIES = {
    "Notícia",
    "Conscientização",
    "Dica Prática",
    "Evento",
    "Pesquisa",
}


def parse_external_media_url(url: str) -> tuple[str, str]:
    u = (url or "").strip()
    if not u:
        return "none", ""
    if u.startswith("/data/uploads/") or u.startswith("/static/"):
        if re.search(r"\.(mp4|webm)$", u, re.I):
            return "video", u
        return "image", u
    if not re.match(r"^https?://", u, re.I):
        return "none", ""
    yt = re.search(
        r"(?:youtube\.com/(?:watch\?v=|shorts/|embed/)|youtu\.be/)([A-Za-z0-9_-]{6,20})",
        u,
        re.I,
    )
    if yt:
        return "embed", f"https://www.youtube.com/embed/{yt.group(1)}"
    vm = re.search(r"vimeo\.com/(?:video/)?(\d+)", u, re.I)
    if vm:
        return "embed", f"https://player.vimeo.com/video/{vm.group(1)}"
    ig = re.search(r"instagram\.com/(p|reel|tv)/([A-Za-z0-9_-]+)", u, re.I)
    if ig:
        return "embed", f"https://www.instagram.com/{ig.group(1).lower()}/{ig.group(2)}/embed"
    if re.search(r"\.(mp4|webm)(\?.*)?$", u, re.I):
        return "video", u
    return "image", u


def clean_text(value: str, max_len: int) -> str:
    if not isinstance(value, str):
        return ""
    text = value.strip()
    return text[:max_len]


def slugify(text: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    return slug or f"sindrome-{secrets.token_hex(3)}"


SUPPORTED_LANGS = {"pt", "en", "es", "fr", "de", "it"}
LANG_NAMES = {
    "en": "English",
    "es": "Spanish",
    "fr": "French",
    "de": "German",
    "it": "Italian",
}


def normalize_lang(lang: str) -> str:
    val = (lang or "pt").strip().lower()
    return val if val in SUPPORTED_LANGS else "pt"


def mask_api_key(key: str) -> str:
    if not key:
        return ""
    if len(key) <= 10:
        return "•" * len(key)
    return f"{key[:6]}••••{key[-4:]}"


def get_gemini_config(conn) -> tuple[str, str]:
    key_row = conn.execute(
        "SELECT value FROM settings WHERE key = 'gemini_api_key'"
    ).fetchone()
    model_row = conn.execute(
        "SELECT value FROM settings WHERE key = 'gemini_model'"
    ).fetchone()
    db_key = (key_row["value"].strip() if key_row and key_row["value"] else "")
    api_key = db_key or os.environ.get("GEMINI_API_KEY", "").strip()
    model = (
        model_row["value"].strip()
        if model_row and model_row["value"]
        else "gemini-3.5-flash-lite"
    )
    return api_key, model


def translate_texts_batch(texts: list[str], target_lang: str) -> tuple[dict[str, str], str | None]:
    lang = normalize_lang(target_lang)
    if lang == "pt" or not texts:
        return {}, None

    unique: dict[str, str] = {}
    for t in texts:
        if isinstance(t, str) and t.strip():
            unique[hashlib.sha256(t.encode("utf-8")).hexdigest()] = t
    if not unique:
        return {}, None

    hashes = list(unique.keys())
    placeholders = ",".join("?" for _ in hashes)
    map_by_text: dict[str, str] = {}
    cached_hashes: set[str] = set()

    with get_connection() as conn:
        rows = conn.execute(
            f"SELECT source_hash, translated_text FROM translations_cache WHERE target_lang = ? AND source_hash IN ({placeholders})",
            [lang, *hashes],
        ).fetchall()
        for r in rows:
            sh = r["source_hash"]
            if sh in unique:
                map_by_text[unique[sh]] = r["translated_text"]
                cached_hashes.add(sh)

        api_key, preferred_model = get_gemini_config(conn)

    missing = {
        str(i): unique[h]
        for i, h in enumerate(h for h in hashes if h not in cached_hashes)
    }
    idx_to_hash = {
        str(i): h
        for i, h in enumerate(h for h in hashes if h not in cached_hashes)
    }
    if not missing:
        return map_by_text, None

    if not api_key:
        return map_by_text, "Chave da API Gemini ainda não configurada no painel /admin."

    lang_name = LANG_NAMES.get(lang, lang)
    sys_prompt = (
        "You are a specialized medical and patient-community translator for MCS Zebras "
        "(Multiple Chemical Sensitivity / SQM and rare diseases). "
        f"Translate every string value in the input JSON object into natural, empathetic {lang_name} ({lang}). "
        "Use accurate medical terminology (Multiple Chemical Sensitivity / MCS, Mast Cell Activation Syndrome / MCAS, "
        "central sensitization, brain fog, energy pacing, Ehlers-Danlos, dysautonomia). "
        "Never alter or translate the brand name 'MCS Zebras'. Keep line breaks intact. "
        "Return ONLY a valid JSON object preserving the exact same string keys."
    )

    try:
        from google import genai
        from google.genai import types

        client = genai.Client(api_key=api_key)
        resp = client.models.generate_content(
            model=preferred_model,
            contents=json.dumps(missing, ensure_ascii=False),
            config=types.GenerateContentConfig(
                system_instruction=sys_prompt,
                temperature=0.15,
                response_mime_type="application/json",
            ),
        )
        parsed = json.loads((resp.text or "{}").strip())
        if isinstance(parsed, dict):
            ts = now_iso()
            with get_connection() as conn:
                for k, h in idx_to_hash.items():
                    tr = str(parsed.get(k, "")).strip()
                    if tr:
                        map_by_text[unique[h]] = tr
                        conn.execute(
                            "INSERT OR REPLACE INTO translations_cache (source_hash, target_lang, translated_text, created_at) VALUES (?, ?, ?, ?)",
                            (h, lang, tr, ts),
                        )
            return map_by_text, None
        return map_by_text, "Resposta inválida da API Gemini."
    except Exception as exc:
        return map_by_text, str(exc)


def require_admin(request: web.Request) -> None:
    token = request.headers.get("X-Admin-Token", "").strip()
    if not token:
        auth = request.headers.get("Authorization", "")
        if auth.startswith("Bearer "):
            token = auth.removeprefix("Bearer ").strip()
    if not token or token not in ACTIVE_TOKENS:
        raise web.HTTPUnauthorized(
            text=json.dumps({"error": "Acesso restrito ao administrador."}),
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


async def handle_central_page(request: web.Request) -> web.FileResponse:
    return web.FileResponse(STATIC_DIR / "central" / "index.html")


async def handle_sw(request: web.Request) -> web.FileResponse:
    return web.FileResponse(
        BASE_DIR / "sw.js",
        headers={
            "Cache-Control": "no-cache, must-revalidate",
            "Service-Worker-Allowed": "/",
        },
    )


async def api_list_syndromes(request: web.Request) -> web.Response:
    lang = normalize_lang(request.query.get("lang", "pt"))
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT * FROM syndromes ORDER BY featured DESC, id ASC"
        ).fetchall()
    items = [serialize_syndrome(r) for r in rows]
    builtin = {"sqm", "sam-mastocitos", "fibromialgia-sensibilidade", "outras-raras"}
    to_translate: list[str] = []
    if lang != "pt":
        for item in items:
            if item["slug"] not in builtin or lang not in {"en", "es"}:
                to_translate.extend([item["name"], item["short_desc"], item["what_is"]])
                to_translate.extend(item["symptoms"])
                to_translate.extend(item["triggers"])
                to_translate.extend(item["daily_tips"])
    if to_translate:
        tr_map, _ = translate_texts_batch(to_translate, lang)
        for item in items:
            if item["slug"] not in builtin or lang not in {"en", "es"}:
                item["name"] = tr_map.get(item["name"], item["name"])
                item["short_desc"] = tr_map.get(item["short_desc"], item["short_desc"])
                item["what_is"] = tr_map.get(item["what_is"], item["what_is"])
                item["symptoms"] = [tr_map.get(x, x) for x in item["symptoms"]]
                item["triggers"] = [tr_map.get(x, x) for x in item["triggers"]]
                item["daily_tips"] = [tr_map.get(x, x) for x in item["daily_tips"]]
    return web.json_response(items)


async def api_list_posts(request: web.Request) -> web.Response:
    lang = normalize_lang(request.query.get("lang", "pt"))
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

    items = [dict(r) for r in rows]
    for it in items:
        it["is_translated"] = False

    if lang != "pt" and items:
        to_translate = []
        for it in items:
            to_translate.extend([it["title"], it["content"]])
        tr_map, _ = translate_texts_batch(to_translate, lang)
        for it in items:
            if it["title"] in tr_map or it["content"] in tr_map:
                it["title"] = tr_map.get(it["title"], it["title"])
                it["content"] = tr_map.get(it["content"], it["content"])
                it["is_translated"] = True

    return web.json_response(items)


async def api_get_post(request: web.Request) -> web.Response:
    lang = normalize_lang(request.query.get("lang", "pt"))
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
    result["is_translated"] = False
    comment_list = []
    for c in comments:
        cd = dict(c)
        cd["is_translated"] = False
        comment_list.append(cd)

    if lang != "pt":
        to_translate = [result["title"], result["content"]] + [
            c["content"] for c in comment_list
        ]
        tr_map, _ = translate_texts_batch(to_translate, lang)
        if result["title"] in tr_map or result["content"] in tr_map:
            result["title"] = tr_map.get(result["title"], result["title"])
            result["content"] = tr_map.get(result["content"], result["content"])
            result["is_translated"] = True
        for c in comment_list:
            if c["content"] in tr_map:
                c["content"] = tr_map[c["content"]]
                c["is_translated"] = True

    result["comments"] = comment_list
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


# --- Official Feed Endpoints ---


async def api_list_feed(request: web.Request) -> web.Response:
    lang = normalize_lang(request.query.get("lang", "pt"))
    category = request.query.get("category", "").strip()
    sql = """
        SELECT
            f.id, f.category, f.title, f.caption, f.media_type, f.media_url,
            f.author_name, f.likes_count, f.pinned, f.created_at,
            (
                SELECT COUNT(*) FROM feed_comments fc
                WHERE fc.feed_post_id = f.id AND fc.status = 'approved'
            ) AS comments_count
        FROM feed_posts f
    """
    params = []
    if category and category != "all":
        sql += " WHERE f.category = ?"
        params.append(category)
    sql += " ORDER BY f.pinned DESC, f.id DESC"

    with get_connection() as conn:
        rows = conn.execute(sql, params).fetchall()

    items = []
    to_translate: list[str] = []
    for r in rows:
        d = dict(r)
        d["pinned"] = bool(d["pinned"])
        d["is_translated"] = False
        if lang != "pt":
            if d["title"]:
                to_translate.append(d["title"])
            if d["caption"]:
                to_translate.append(d["caption"])
        items.append(d)

    if lang != "pt" and to_translate:
        tr_map, _ = translate_texts_batch(to_translate, lang)
        for d in items:
            changed = False
            if d["title"] and d["title"] in tr_map:
                d["title"] = tr_map[d["title"]]
                changed = True
            if d["caption"] and d["caption"] in tr_map:
                d["caption"] = tr_map[d["caption"]]
                changed = True
            d["is_translated"] = changed

    return web.json_response(items)


async def api_get_feed_item(request: web.Request) -> web.Response:
    lang = normalize_lang(request.query.get("lang", "pt"))
    feed_id = int(request.match_info["id"])
    with get_connection() as conn:
        row = conn.execute(
            "SELECT * FROM feed_posts WHERE id = ?", (feed_id,)
        ).fetchone()
        if not row:
            raise web.HTTPNotFound(
                text=json.dumps({"error": "Publicação não encontrada."}),
                content_type="application/json",
            )
        comments = conn.execute(
            """
            SELECT id, feed_post_id, author_name, content, created_at
            FROM feed_comments
            WHERE feed_post_id = ? AND status = 'approved'
            ORDER BY id ASC
            """,
            (feed_id,),
        ).fetchall()

    item = dict(row)
    item["pinned"] = bool(item["pinned"])
    item["is_translated"] = False
    comment_list = []
    for c in comments:
        cd = dict(c)
        cd["is_translated"] = False
        comment_list.append(cd)

    if lang != "pt":
        to_translate = [x for x in [item["title"], item["caption"]] if x] + [
            c["content"] for c in comment_list
        ]
        tr_map, _ = translate_texts_batch(to_translate, lang)
        if (item["title"] and item["title"] in tr_map) or item["caption"] in tr_map:
            if item["title"]:
                item["title"] = tr_map.get(item["title"], item["title"])
            item["caption"] = tr_map.get(item["caption"], item["caption"])
            item["is_translated"] = True
        for c in comment_list:
            if c["content"] in tr_map:
                c["content"] = tr_map[c["content"]]
                c["is_translated"] = True

    item["comments"] = comment_list
    return web.json_response(item)


async def api_like_feed_item(request: web.Request) -> web.Response:
    feed_id = int(request.match_info["id"])
    with get_connection() as conn:
        cur = conn.execute(
            "UPDATE feed_posts SET likes_count = likes_count + 1 WHERE id = ?",
            (feed_id,),
        )
        if cur.rowcount == 0:
            raise web.HTTPNotFound(
                text=json.dumps({"error": "Publicação não encontrada."}),
                content_type="application/json",
            )
        likes = conn.execute(
            "SELECT likes_count FROM feed_posts WHERE id = ?", (feed_id,)
        ).fetchone()["likes_count"]
    return web.json_response({"id": feed_id, "likes_count": likes})


async def api_create_feed_comment(request: web.Request) -> web.Response:
    feed_id = int(request.match_info["id"])
    body = await request.json()
    author_name = clean_text(body.get("author_name", ""), 60) or "Anônimo(a)"
    content = clean_text(body.get("content", ""), 2000)
    if len(content) < 2:
        raise web.HTTPBadRequest(
            text=json.dumps({"error": "Escreva uma mensagem antes de enviar."}),
            content_type="application/json",
        )

    with get_connection() as conn:
        exists = conn.execute(
            "SELECT id FROM feed_posts WHERE id = ?", (feed_id,)
        ).fetchone()
        if not exists:
            raise web.HTTPNotFound(
                text=json.dumps({"error": "Publicação não encontrada."}),
                content_type="application/json",
            )
        mode_row = conn.execute(
            "SELECT value FROM settings WHERE key = 'comment_moderation'"
        ).fetchone()
        mode = mode_row["value"] if mode_row else "require_approval"
        initial_status = "pending" if mode == "require_approval" else "approved"
        cur = conn.execute(
            """
            INSERT INTO feed_comments (feed_post_id, author_name, content, status, created_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (feed_id, author_name, content, initial_status, now_iso()),
        )
        cid = cur.lastrowid

    msg = (
        "Comentário enviado! Ele ficará visível assim que o administrador aprovar."
        if initial_status == "pending"
        else "Comentário publicado com sucesso!"
    )
    return web.json_response({"id": cid, "status": initial_status, "message": msg}, status=201)


async def api_admin_upload_feed_media(request: web.Request) -> web.Response:
    require_admin(request)
    reader = await request.multipart()
    field = await reader.next()
    if field is None or field.name != "file":
        raise web.HTTPBadRequest(
            text=json.dumps({"error": "Nenhum arquivo enviado."}),
            content_type="application/json",
        )

    orig_name = (field.filename or "").lower()
    content_type = (field.headers.get(web.hdrs.CONTENT_TYPE, "") or "").lower()
    allowed = {
        "image/jpeg": ("jpg", "image"),
        "image/png": ("png", "image"),
        "image/webp": ("webp", "image"),
        "image/gif": ("gif", "image"),
        "video/mp4": ("mp4", "video"),
        "video/webm": ("webm", "video"),
    }
    if content_type not in allowed:
        for ext_key, mime_key in [(".jpg", "image/jpeg"), (".jpeg", "image/jpeg"), (".png", "image/png"), (".webp", "image/webp"), (".gif", "image/gif"), (".mp4", "video/mp4"), (".webm", "video/webm")]:
            if orig_name.endswith(ext_key):
                content_type = mime_key
                break
    if content_type not in allowed:
        raise web.HTTPBadRequest(
            text=json.dumps({"error": "Formato não permitido. Envie JPG, PNG, WebP, GIF, MP4 ou WebM."}),
            content_type="application/json",
        )

    safe_ext, media_type = allowed[content_type]
    fname = f"feed_{secrets.token_hex(6)}.{safe_ext}"
    dest = UPLOADS_DIR / fname
    with open(dest, "wb") as f:
        while True:
            chunk = await field.read_chunk()
            if not chunk:
                break
            f.write(chunk)

    return web.json_response(
        {"media_url": f"/data/uploads/{fname}", "media_type": media_type}, status=201
    )


async def api_admin_create_feed_post(request: web.Request) -> web.Response:
    require_admin(request)
    body = await request.json()
    category = clean_text(body.get("category", ""), 40)
    if category not in ALLOWED_FEED_CATEGORIES:
        category = "Notícia"
    title = clean_text(body.get("title", ""), 140)
    caption = clean_text(body.get("caption", ""), 5000)
    author = clean_text(body.get("author_name", ""), 60) or "Coordenação MCS Zebras"
    pinned = 1 if body.get("pinned") else 0
    raw_media = clean_text(body.get("media_url", ""), 600)

    if len(caption) < 3 and not title:
        raise web.HTTPBadRequest(
            text=json.dumps({"error": "Escreva uma legenda ou título para a publicação."}),
            content_type="application/json",
        )

    media_type, media_url = parse_external_media_url(raw_media)
    with get_connection() as conn:
        cur = conn.execute(
            """
            INSERT INTO feed_posts
            (category, title, caption, media_type, media_url, author_name, likes_count, pinned, created_at)
            VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)
            """,
            (category, title, caption, media_type, media_url, author, pinned, now_iso()),
        )
        fid = cur.lastrowid

    return web.json_response({"id": fid, "ok": True}, status=201)


async def api_admin_manage_feed_post(request: web.Request) -> web.Response:
    require_admin(request)
    feed_id = int(request.match_info["id"])
    body = await request.json()
    action = body.get("action")

    with get_connection() as conn:
        if action == "delete":
            row = conn.execute(
                "SELECT media_url FROM feed_posts WHERE id = ?", (feed_id,)
            ).fetchone()
            if row and str(row["media_url"]).startswith("/data/uploads/"):
                local_f = UPLOADS_DIR / Path(row["media_url"]).name
                if local_f.is_file():
                    local_f.unlink(missing_ok=True)
            conn.execute("DELETE FROM feed_posts WHERE id = ?", (feed_id,))
            return web.json_response({"id": feed_id, "deleted": True})
        if action in {"pin", "unpin"}:
            pin_val = 1 if action == "pin" else 0
            conn.execute(
                "UPDATE feed_posts SET pinned = ? WHERE id = ?", (pin_val, feed_id)
            )
            return web.json_response({"id": feed_id, "pinned": bool(pin_val)})

    raise web.HTTPBadRequest(
        text=json.dumps({"error": "Ação inválida."}), content_type="application/json"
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
        pending_comments = (
            conn.execute("SELECT COUNT(*) FROM comments WHERE status = 'pending'").fetchone()[0]
            + conn.execute("SELECT COUNT(*) FROM feed_comments WHERE status = 'pending'").fetchone()[0]
        )
        approved_comments = (
            conn.execute("SELECT COUNT(*) FROM comments WHERE status = 'approved'").fetchone()[0]
            + conn.execute("SELECT COUNT(*) FROM feed_comments WHERE status = 'approved'").fetchone()[0]
        )
        feed_posts_count = conn.execute("SELECT COUNT(*) FROM feed_posts").fetchone()[0]
        syndromes_count = conn.execute("SELECT COUNT(*) FROM syndromes").fetchone()[0]
        cached_count = conn.execute("SELECT COUNT(*) FROM translations_cache").fetchone()[0]
        mode_row = conn.execute(
            "SELECT value FROM settings WHERE key = 'comment_moderation'"
        ).fetchone()
        g_key, g_model = get_gemini_config(conn)

    return web.json_response(
        {
            "pending_posts": pending_posts,
            "approved_posts": approved_posts,
            "feed_posts_count": feed_posts_count,
            "pending_comments": pending_comments,
            "approved_comments": approved_comments,
            "syndromes_count": syndromes_count,
            "comment_moderation": mode_row["value"] if mode_row else "require_approval",
            "has_gemini_key": bool(g_key),
            "gemini_key_masked": mask_api_key(g_key),
            "gemini_model": g_model,
            "cached_translations": cached_count,
        }
    )


async def api_admin_gemini(request: web.Request) -> web.Response:
    require_admin(request)
    body = await request.json()
    if body.get("clear"):
        with get_connection() as conn:
            conn.execute(
                "INSERT OR REPLACE INTO settings (key, value) VALUES ('gemini_api_key', '')"
            )
        return web.json_response(
            {"ok": True, "has_gemini_key": False, "gemini_key_masked": ""}
        )

    model = str(body.get("gemini_model", "gemini-3.5-flash-lite")).strip()
    if model not in {"gemini-3.5-flash-lite", "gemini-4-hydrogen"}:
        model = "gemini-3.5-flash-lite"

    new_key = str(body.get("api_key", "")).strip()
    with get_connection() as conn:
        conn.execute(
            "INSERT OR REPLACE INTO settings (key, value) VALUES ('gemini_model', ?)",
            (model,),
        )
        if new_key:
            conn.execute(
                "INSERT OR REPLACE INTO settings (key, value) VALUES ('gemini_api_key', ?)",
                (new_key,),
            )
        active_key, _ = get_gemini_config(conn)

    if not active_key:
        raise web.HTTPBadRequest(
            text=json.dumps({"error": "Informe uma chave da API Gemini válida."}),
            content_type="application/json",
        )

    test_sample = None
    if body.get("test"):
        sample_text = "Sensibilidade Química Múltipla e névoa mental após exposição a perfumes."
        tr_map, err = translate_texts_batch([sample_text], "en")
        if sample_text not in tr_map:
            raise web.HTTPBadRequest(
                text=json.dumps(
                    {"error": f"Chave salva, mas o teste falhou: {err or 'sem resposta'}"}
                ),
                content_type="application/json",
            )
        test_sample = tr_map[sample_text]

    return web.json_response(
        {
            "ok": True,
            "has_gemini_key": True,
            "gemini_key_masked": mask_api_key(active_key),
            "gemini_model": model,
            "test_translation": test_sample,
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
    where_forum = ""
    where_feed = ""
    params = []
    if status_filter in {"pending", "approved", "rejected"}:
        where_forum = " WHERE c.status = ?"
        where_feed = " WHERE fc.status = ?"
        params = [status_filter, status_filter]

    sql = f"""
        SELECT * FROM (
            SELECT
                c.id, c.post_id AS target_id, 'forum' AS source,
                c.author_name, c.content, c.status, c.created_at,
                p.title AS post_title
            FROM comments c
            JOIN posts p ON p.id = c.post_id
            {where_forum}
            UNION ALL
            SELECT
                fc.id, fc.feed_post_id AS target_id, 'feed' AS source,
                fc.author_name, fc.content, fc.status, fc.created_at,
                CASE WHEN f.title != '' THEN f.title ELSE substr(f.caption, 1, 60) END AS post_title
            FROM feed_comments fc
            JOIN feed_posts f ON f.id = fc.feed_post_id
            {where_feed}
        ) combined
        ORDER BY CASE WHEN status = 'pending' THEN 0 ELSE 1 END, created_at DESC, id DESC
    """
    with get_connection() as conn:
        rows = conn.execute(sql, params).fetchall()
    return web.json_response([dict(r) for r in rows])


async def api_admin_moderate_feed_comment(request: web.Request) -> web.Response:
    require_admin(request)
    comment_id = int(request.match_info["id"])
    body = await request.json()
    action = body.get("action")

    with get_connection() as conn:
        if action == "delete":
            conn.execute("DELETE FROM feed_comments WHERE id = ?", (comment_id,))
            return web.json_response({"id": comment_id, "deleted": True})
        if action in {"approved", "rejected", "pending"}:
            conn.execute(
                "UPDATE feed_comments SET status = ? WHERE id = ?", (action, comment_id)
            )
            return web.json_response({"id": comment_id, "status": action})

    raise web.HTTPBadRequest(
        text=json.dumps({"error": "Ação inválida."}),
        content_type="application/json",
    )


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
    app.router.add_get("/sw.js", handle_sw)
    app.router.add_get("/admin", handle_admin_page)
    app.router.add_get("/central", handle_central_page)
    app.router.add_get("/central/", handle_central_page)

    app.router.add_get("/api/syndromes", api_list_syndromes)
    app.router.add_get("/api/feed", api_list_feed)
    app.router.add_get("/api/feed/{id:\\d+}", api_get_feed_item)
    app.router.add_post("/api/feed/{id:\\d+}/like", api_like_feed_item)
    app.router.add_post("/api/feed/{id:\\d+}/comments", api_create_feed_comment)
    app.router.add_get("/api/posts", api_list_posts)
    app.router.add_post("/api/posts", api_create_post)
    app.router.add_get("/api/posts/{id:\\d+}", api_get_post)
    app.router.add_post("/api/posts/{id:\\d+}/hug", api_hug_post)
    app.router.add_post("/api/posts/{id:\\d+}/comments", api_create_comment)

    app.router.add_post("/api/admin/login", api_admin_login)
    app.router.add_post("/api/admin/logout", api_admin_logout)
    app.router.add_get("/api/admin/overview", api_admin_overview)
    app.router.add_post("/api/admin/feed/upload", api_admin_upload_feed_media)
    app.router.add_post("/api/admin/feed", api_admin_create_feed_post)
    app.router.add_patch("/api/admin/feed/{id:\\d+}", api_admin_manage_feed_post)
    app.router.add_post("/api/admin/feed/{id:\\d+}", api_admin_manage_feed_post)
    app.router.add_get("/api/admin/posts", api_admin_list_posts)
    app.router.add_patch("/api/admin/posts/{id:\\d+}", api_admin_moderate_post)
    app.router.add_get("/api/admin/comments", api_admin_list_comments)
    app.router.add_patch("/api/admin/comments/{id:\\d+}", api_admin_moderate_comment)
    app.router.add_patch("/api/admin/feed-comments/{id:\\d+}", api_admin_moderate_feed_comment)
    app.router.add_post("/api/admin/settings", api_admin_update_settings)
    app.router.add_post("/api/admin/gemini", api_admin_gemini)
    app.router.add_post("/api/admin/syndromes", api_admin_create_syndrome)

    app.router.add_static("/static", STATIC_DIR)
    app.router.add_static("/data/uploads", UPLOADS_DIR)
    return app


if __name__ == "__main__":
    host = os.environ.get("HOST", "0.0.0.0")
    port = int(os.environ.get("PORT", "8000"))
    print(f"Portal de Acolhimento SQM rodando em http://localhost:{port}")
    print(f"Painel do Administrador: http://localhost:{port}/admin")
    web.run_app(create_app(), host=host, port=port, print=None)
