<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

require_once __DIR__ . '/config.php';

function json_out($data, int $status = 200): void {
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function clean_text($val, int $maxLen): string {
    if (!is_string($val)) {
        return '';
    }
    $trimmed = trim($val);
    return mb_substr($trimmed, 0, $maxLen, 'UTF-8');
}

function now_iso(): string {
    return gmdate('Y-m-d\TH:i:s\Z');
}

function slugify(string $text): string {
    $lower = mb_strtolower($text, 'UTF-8');
    $ascii = iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $lower) ?: $lower;
    $slug = preg_replace('/[^a-z0-9]+/', '-', $ascii);
    $slug = trim((string)$slug, '-');
    return $slug !== '' ? $slug : ('sindrome-' . bin2hex(random_bytes(3)));
}

function get_db(): PDO {
    $dir = dirname(SQM_DB_FILE);
    if (!is_dir($dir)) {
        mkdir($dir, 0755, true);
    }
    $pdo = new PDO('sqlite:' . SQM_DB_FILE);
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
    $pdo->exec('PRAGMA foreign_keys = ON;');
    init_db($pdo);
    return $pdo;
}

function init_db(PDO $pdo): void {
    $pdo->exec("
        CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS admin_sessions (
            token TEXT PRIMARY KEY,
            created_at TEXT NOT NULL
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
    ");

    $stmt = $pdo->prepare("INSERT OR IGNORE INTO settings (key, value) VALUES ('comment_moderation', 'require_approval')");
    $stmt->execute();

    $count = (int)$pdo->query("SELECT COUNT(*) FROM syndromes")->fetchColumn();
    if ($count === 0) {
        seed_data($pdo);
    }
}

function seed_data(PDO $pdo): void {
    $ts = now_iso();
    $syndromes = [
        [
            'slug' => 'sqm',
            'acronym' => 'SQM / MCS',
            'name' => 'Síndrome Química Múltipla (Multiple Chemical Sensitivity)',
            'short_desc' => 'Condição crônica em que baixas exposições a produtos químicos do cotidiano provocam sintomas em múltiplos sistemas do corpo.',
            'what_is' => 'A Síndrome Química Múltipla — internacionalmente chamada de MCS (Multiple Chemical Sensitivity) — é uma condição em que o organismo reage intensamente a substâncias químicas presentes no dia a dia, como perfumes, produtos de limpeza, tintas, fumaça, pesticidas e cosméticos, mesmo em concentrações que outras pessoas costumam tolerar. Muitas pessoas convivem anos com esses sintomas sem saber que eles têm nome e que existem outras "zebras" passando pelo mesmo.',
            'symptoms' => [
                'Dor de cabeça intensa, enxaqueca ou sensação de pressão ao sentir cheiros fortes',
                'Fadiga extrema, névoa mental e dificuldade de concentração após exposição',
                'Irritação nos olhos, garganta, pele ou vias respiratórias',
                'Náusea, tontura, palpitações ou mal-estar geral em ambientes fechados',
                'Sensibilidade aumentada a odores artificiais, fumaça e solventes',
            ],
            'triggers' => [
                'Perfumes, desodorantes com fragrância, amaciantes e sabão em pó perfumado',
                'Água sanitária, desinfetantes, sprays aromatizadores e incensos',
                'Tintas frescas, vernizes, móveis novos (MDF/colas) e reformas',
                'Fumaça de cigarro, escapamento de veículos e queima de lixo',
                'Cosméticos convencionais, esmaltes e produtos capilares com cheiro forte',
            ],
            'daily_tips' => [
                'Priorize ambientes bem ventilados e produtos neutros (bicarbonato, vinagre branco sem aroma ou sabão de coco puro).',
                'Converse com familiares e colegas com calma: explicar que não é "frescura", e sim uma reação física real, ajuda a criar aliados.',
                'Mantenha um pequeno diário de sintomas para identificar quais substâncias mais desencadeiam crises no seu caso.',
                'Reserve um "quarto seguro" em casa, livre de fragrâncias e produtos químicos voláteis, para recuperação.',
            ],
            'featured' => 1,
        ],
        [
            'slug' => 'sam-mastocitos',
            'acronym' => 'SAM / MCAS',
            'name' => 'Síndrome de Ativação Mastocitária',
            'short_desc' => 'Condição associada frequentemente à SQM em que os mastócitos liberam mediadores inflamatórios de forma excessiva diante de gatilhos ambientais.',
            'what_is' => 'A Síndrome de Ativação Mastocitária (SAM / MCAS) ocorre quando células de defesa chamadas mastócitos reagem de maneira exagerada a cheiros, alimentos, medicamentos, estresse térmico ou produtos químicos. É uma das condições mais associadas à SQM/MCS.',
            'symptoms' => [
                'Vermelhidão na pele, coceira, urticária ou sensação de calor súbito',
                'Congestão nasal, falta de ar leve ou irritação na garganta após odores',
                'Desconforto gastrointestinal, náuseas e fadiga intensa',
                'Queda ou oscilação de pressão e taquicardia após exposição a gatilhos',
            ],
            'triggers' => [
                'Fragrâncias sintéticas, produtos de limpeza e fumaça',
                'Mudanças bruscas de temperatura e calor intenso',
                'Determinados alimentos ricos em histamina ou conservantes',
            ],
            'daily_tips' => [
                'Mantenha um registro detalhado de exposições ambientais e alimentares.',
                'Priorize ambientes livres de fragrâncias e produtos hipoalergênicos reais (sem perfume).',
            ],
            'featured' => 0,
        ],
        [
            'slug' => 'fibromialgia-sensibilidade',
            'acronym' => 'SSC',
            'name' => 'Síndromes de Sensibilização Central',
            'short_desc' => 'Grupo de condições em que o sistema nervoso fica em estado de alerta ampliado a dor, fadiga, ruídos, luzes e estímulos químicos.',
            'what_is' => 'As Síndromes de Sensibilização Central englobam condições que frequentemente caminham junto com a SQM/MCS, envolvendo hipersensibilidade do sistema nervoso central a diferentes estímulos ambientais e físicos.',
            'symptoms' => [
                'Dor muscular ou articular persistente e sensibilidade ao toque',
                'Sono não reparador e cansaço logo ao acordar',
                'Sensibilidade simultânea a cheiros, luz forte e barulho',
                'Oscilações de memória e dificuldade de foco ("brain fog")',
            ],
            'triggers' => [
                'Sobrecarga sensorial e ambientes muito barulhentos ou perfumados',
                'Noites mal dormidas e estresse físico prolongado',
                'Mudanças bruscas de temperatura',
            ],
            'daily_tips' => [
                'Respeite o ritmo do seu corpo (técnica de "pacing"): alterne pequenas atividades com pausas reais.',
                'Reduza estímulos sensoriais à noite para ajudar o sistema nervoso a desacelerar.',
            ],
            'featured' => 0,
        ],
        [
            'slug' => 'outras-raras',
            'acronym' => 'ZEBRAS',
            'name' => 'Outras Síndromes Raras (Comunidade Zebra)',
            'short_desc' => 'Espaço aberto para pessoas do mundo todo que convivem com outras síndromes raras, Ehlers-Danlos, disautonomias ou ainda buscam diagnóstico.',
            'what_is' => 'Na medicina, a zebra simboliza quem vive com condições raras ou invisíveis. Este espaço acolhe todas as pessoas com doenças raras ou em investigação diagnóstica que buscam escuta, empatia e troca de experiências.',
            'symptoms' => [
                'Sintomas crônicos pouco compreendidos no convívio social',
                'Cansaço emocional pela longa jornada em busca de diagnóstico',
                'Necessidade de adaptações específicas na rotina de trabalho e estudo',
            ],
            'triggers' => [
                'Falta de informação acessível e isolamento social',
                'Ambientes sem acessibilidade ou compreensão sobre doenças invisíveis',
            ],
            'daily_tips' => [
                'Anote seu histórico de sintomas e exames em uma pasta organizada para consultas.',
                'Trocar vivências com outras zebras reduz muito o peso do isolamento.',
            ],
            'featured' => 0,
        ],
    ];

    $insSyn = $pdo->prepare("
        INSERT INTO syndromes (slug, acronym, name, short_desc, what_is, symptoms, triggers, daily_tips, featured, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ");
    foreach ($syndromes as $s) {
        $insSyn->execute([
            $s['slug'],
            $s['acronym'],
            $s['name'],
            $s['short_desc'],
            $s['what_is'],
            json_encode($s['symptoms'], JSON_UNESCAPED_UNICODE),
            json_encode($s['triggers'], JSON_UNESCAPED_UNICODE),
            json_encode($s['daily_tips'], JSON_UNESCAPED_UNICODE),
            $s['featured'],
            $ts,
        ]);
    }

    $posts = [
        ['sqm', 'Descoberta e sintomas', 'Helena M.', 'Descobrir que o que eu sentia tinha nome mudou tudo', 'Passei quase quatro anos achando que eu estava ficando maluca porque não conseguia entrar no corredor de produtos de limpeza do mercado sem ter enxaqueca, tontura e falta de ar. Quando ouvi falar da SQM (MCS) pela primeira vez, chorei de alívio. Saber que não estou sozinha já tirou metade do peso das costas. Como foi a descoberta para vocês?', 'approved', 14, $ts],
        ['sqm', 'Dicas e adaptações', 'Carlos', 'Trocas simples em casa que diminuíram muito minhas crises', 'Aqui em casa combinamos de suspender amaciante com perfume e desinfetante perfumado. Começamos a lavar roupa com sabão neutro sem fragrância e vinagre de álcool no enxágue, e deixamos as janelas sempre abertas pela manhã. Em duas semanas minhas dores de cabeça caíram pela metade. Quais produtos sem cheiro têm funcionado por aí?', 'approved', 19, $ts],
        ['outras-raras', 'Meu dia a dia', 'Anônimo(a)', 'Como explicar uma síndrome invisível para a família?', 'Por fora pareço bem na maior parte do tempo, então muita gente não entende quando preciso sair mais cedo de uma reunião de família por causa de perfume forte ou cansaço extremo. Alguém tem dicas de como conversar sem gerar atrito?', 'approved', 11, $ts],
    ];
    $insPost = $pdo->prepare("
        INSERT INTO posts (syndrome_slug, category, author_name, title, content, status, hugs_count, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ");
    foreach ($posts as $p) {
        $insPost->execute($p);
    }

    $comments = [
        [1, 'Patrícia S.', 'Helena, senti exatamente o mesmo! Achava que era só enxaqueca comum até perceber a relação direta com perfumes sintéticos. Bem-vinda à comunidade MCS Zebras!', 'approved', $ts],
        [1, 'Anônimo(a)', 'Obrigado por escrever isso. Eu nem sabia que existia SQM / MCS até cair neste portal hoje e me identifiquei com cada linha.', 'approved', $ts],
        [2, 'Luciana', 'A dica do vinagre de álcool no lugar do amaciante salvou as roupas de cama aqui em casa também!', 'approved', $ts],
    ];
    $insComment = $pdo->prepare("
        INSERT INTO comments (post_id, author_name, content, status, created_at)
        VALUES (?, ?, ?, ?, ?)
    ");
    foreach ($comments as $c) {
        $insComment->execute($c);
    }
}

function read_json_body(): array {
    $raw = file_get_contents('php://input');
    if (!$raw) {
        return [];
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

if (!function_exists('str_starts_with')) {
    function str_starts_with(string $haystack, string $needle): bool {
        return $needle === '' || strpos($haystack, $needle) === 0;
    }
}

function get_admin_token(): string {
    if (!empty($_SERVER['HTTP_X_ADMIN_TOKEN'])) {
        return trim((string)$_SERVER['HTTP_X_ADMIN_TOKEN']);
    }
    $auth = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    if (function_exists('getallheaders')) {
        foreach (getallheaders() as $k => $v) {
            if (strcasecmp((string)$k, 'Authorization') === 0 && $auth === '') {
                $auth = (string)$v;
            }
            if (strcasecmp((string)$k, 'X-Admin-Token') === 0 && trim((string)$v) !== '') {
                return trim((string)$v);
            }
        }
    }
    if (str_starts_with($auth, 'Bearer ')) {
        return trim(substr($auth, 7));
    }
    return '';
}

function require_admin(PDO $pdo): string {
    $token = get_admin_token();
    if ($token === '') {
        json_out(['error' => 'Acesso restrito ao administrador.'], 401);
    }
    $stmt = $pdo->prepare("SELECT token FROM admin_sessions WHERE token = ?");
    $stmt->execute([$token]);
    if (!$stmt->fetch()) {
        json_out(['error' => 'Sessão expirada. Faça login novamente.'], 401);
    }
    return $token;
}

$pdo = get_db();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$route = trim((string)($_GET['route'] ?? ''), '/');
if ($route === '') {
    $uriPath = parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH) ?: '';
    if (str_starts_with($uriPath, '/api/')) {
        $route = trim(substr($uriPath, 5), '/');
    }
}

// --- Public Endpoints ---

if ($route === 'syndromes' && $method === 'GET') {
    $rows = $pdo->query("SELECT * FROM syndromes ORDER BY featured DESC, id ASC")->fetchAll();
    $out = [];
    foreach ($rows as $r) {
        $out[] = [
            'id' => (int)$r['id'],
            'slug' => $r['slug'],
            'acronym' => $r['acronym'],
            'name' => $r['name'],
            'short_desc' => $r['short_desc'],
            'what_is' => $r['what_is'],
            'symptoms' => json_decode($r['symptoms'], true) ?: [],
            'triggers' => json_decode($r['triggers'], true) ?: [],
            'daily_tips' => json_decode($r['daily_tips'], true) ?: [],
            'featured' => (bool)$r['featured'],
        ];
    }
    json_out($out);
}

if ($route === 'posts' && $method === 'GET') {
    $syndrome = trim((string)($_GET['syndrome'] ?? ''));
    $category = trim((string)($_GET['category'] ?? ''));
    $q = trim((string)($_GET['q'] ?? ''));

    $sql = "
        SELECT
            p.id, p.syndrome_slug, p.category, p.author_name, p.title,
            p.content, p.hugs_count, p.created_at,
            s.acronym AS syndrome_acronym, s.name AS syndrome_name,
            (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id AND c.status = 'approved') AS comments_count
        FROM posts p
        JOIN syndromes s ON s.slug = p.syndrome_slug
        WHERE p.status = 'approved'
    ";
    $params = [];
    if ($syndrome !== '' && $syndrome !== 'all') {
        $sql .= " AND p.syndrome_slug = ?";
        $params[] = $syndrome;
    }
    if ($category !== '' && $category !== 'all') {
        $sql .= " AND p.category = ?";
        $params[] = $category;
    }
    if ($q !== '') {
        $sql .= " AND (p.title LIKE ? OR p.content LIKE ? OR p.author_name LIKE ?)";
        $like = '%' . $q . '%';
        $params[] = $like;
        $params[] = $like;
        $params[] = $like;
    }
    $sql .= " ORDER BY p.id DESC";

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();
    foreach ($rows as &$r) {
        $r['id'] = (int)$r['id'];
        $r['hugs_count'] = (int)$r['hugs_count'];
        $r['comments_count'] = (int)$r['comments_count'];
    }
    json_out($rows);
}

if ($route === 'posts' && $method === 'POST') {
    $body = read_json_body();
    $allowedCategories = ['Meu dia a dia', 'Descoberta e sintomas', 'Dicas e adaptações', 'Desabafo e acolhimento'];

    $author = clean_text($body['author_name'] ?? '', 60) ?: 'Anônimo(a)';
    $syndromeSlug = clean_text($body['syndrome_slug'] ?? '', 60) ?: 'sqm';
    $category = clean_text($body['category'] ?? '', 60);
    if (!in_array($category, $allowedCategories, true)) {
        $category = 'Meu dia a dia';
    }
    $title = clean_text($body['title'] ?? '', 140);
    $content = clean_text($body['content'] ?? '', 4000);

    if (mb_strlen($title, 'UTF-8') < 4 || mb_strlen($content, 'UTF-8') < 10) {
        json_out(['error' => 'Escreva um título e um relato um pouco mais detalhados.'], 400);
    }

    $chk = $pdo->prepare("SELECT 1 FROM syndromes WHERE slug = ?");
    $chk->execute([$syndromeSlug]);
    if (!$chk->fetch()) {
        $syndromeSlug = 'sqm';
    }

    $ins = $pdo->prepare("
        INSERT INTO posts (syndrome_slug, category, author_name, title, content, status, hugs_count, created_at)
        VALUES (?, ?, ?, ?, ?, 'pending', 0, ?)
    ");
    $ins->execute([$syndromeSlug, $category, $author, $title, $content, now_iso()]);

    json_out([
        'id' => (int)$pdo->lastInsertId(),
        'status' => 'pending',
        'message' => 'Seu relato foi recebido com carinho! Ele passará pela aprovação do administrador para manter nossa comunidade segura e logo estará no mural.',
    ], 201);
}

if (preg_match('#^posts/(\d+)$#', $route, $m) && $method === 'GET') {
    $postId = (int)$m[1];
    $stmt = $pdo->prepare("
        SELECT
            p.id, p.syndrome_slug, p.category, p.author_name, p.title,
            p.content, p.hugs_count, p.created_at,
            s.acronym AS syndrome_acronym, s.name AS syndrome_name
        FROM posts p
        JOIN syndromes s ON s.slug = p.syndrome_slug
        WHERE p.id = ? AND p.status = 'approved'
    ");
    $stmt->execute([$postId]);
    $post = $stmt->fetch();
    if (!$post) {
        json_out(['error' => 'Relato não encontrado.'], 404);
    }
    $post['id'] = (int)$post['id'];
    $post['hugs_count'] = (int)$post['hugs_count'];

    $cstmt = $pdo->prepare("
        SELECT id, post_id, author_name, content, created_at
        FROM comments
        WHERE post_id = ? AND status = 'approved'
        ORDER BY id ASC
    ");
    $cstmt->execute([$postId]);
    $comments = $cstmt->fetchAll();
    foreach ($comments as &$c) {
        $c['id'] = (int)$c['id'];
        $c['post_id'] = (int)$c['post_id'];
    }
    $post['comments'] = $comments;
    json_out($post);
}

if (preg_match('#^posts/(\d+)/hug$#', $route, $m) && $method === 'POST') {
    $postId = (int)$m[1];
    $upd = $pdo->prepare("UPDATE posts SET hugs_count = hugs_count + 1 WHERE id = ? AND status = 'approved'");
    $upd->execute([$postId]);
    if ($upd->rowCount() === 0) {
        json_out(['error' => 'Relato não encontrado.'], 404);
    }
    $sel = $pdo->prepare("SELECT hugs_count FROM posts WHERE id = ?");
    $sel->execute([$postId]);
    $hugs = (int)$sel->fetchColumn();
    json_out(['id' => $postId, 'hugs_count' => $hugs]);
}

if (preg_match('#^posts/(\d+)/comments$#', $route, $m) && $method === 'POST') {
    $postId = (int)$m[1];
    $body = read_json_body();
    $author = clean_text($body['author_name'] ?? '', 60) ?: 'Anônimo(a)';
    $content = clean_text($body['content'] ?? '', 2000);

    if (mb_strlen($content, 'UTF-8') < 3) {
        json_out(['error' => 'Escreva uma mensagem antes de enviar.'], 400);
    }

    $chk = $pdo->prepare("SELECT id FROM posts WHERE id = ? AND status = 'approved'");
    $chk->execute([$postId]);
    if (!$chk->fetch()) {
        json_out(['error' => 'Relato não encontrado.'], 404);
    }

    $mode = (string)($pdo->query("SELECT value FROM settings WHERE key = 'comment_moderation'")->fetchColumn() ?: 'require_approval');
    $initialStatus = ($mode === 'require_approval') ? 'pending' : 'approved';

    $ins = $pdo->prepare("
        INSERT INTO comments (post_id, author_name, content, status, created_at)
        VALUES (?, ?, ?, ?, ?)
    ");
    $ins->execute([$postId, $author, $content, $initialStatus, now_iso()]);

    $msg = ($initialStatus === 'pending')
        ? 'Comentário enviado! Ele ficará visível assim que o administrador aprovar.'
        : 'Comentário publicado com sucesso!';

    json_out(['id' => (int)$pdo->lastInsertId(), 'status' => $initialStatus, 'message' => $msg], 201);
}

// --- Admin Endpoints ---

if ($route === 'admin/login' && $method === 'POST') {
    $body = read_json_body();
    $password = (string)($body['password'] ?? '');
    if (!hash_equals(SQM_ADMIN_PASSWORD, $password)) {
        json_out(['error' => 'Senha de administrador incorreta.'], 401);
    }
    $token = bin2hex(random_bytes(24));
    $ins = $pdo->prepare("INSERT INTO admin_sessions (token, created_at) VALUES (?, ?)");
    $ins->execute([$token, now_iso()]);
    json_out(['token' => $token]);
}

if ($route === 'admin/logout' && $method === 'POST') {
    $token = get_admin_token();
    if ($token !== '') {
        $del = $pdo->prepare("DELETE FROM admin_sessions WHERE token = ?");
        $del->execute([$token]);
    }
    json_out(['ok' => true]);
}

if ($route === 'admin/overview' && $method === 'GET') {
    require_admin($pdo);
    $mode = (string)($pdo->query("SELECT value FROM settings WHERE key = 'comment_moderation'")->fetchColumn() ?: 'require_approval');
    json_out([
        'pending_posts' => (int)$pdo->query("SELECT COUNT(*) FROM posts WHERE status = 'pending'")->fetchColumn(),
        'approved_posts' => (int)$pdo->query("SELECT COUNT(*) FROM posts WHERE status = 'approved'")->fetchColumn(),
        'pending_comments' => (int)$pdo->query("SELECT COUNT(*) FROM comments WHERE status = 'pending'")->fetchColumn(),
        'approved_comments' => (int)$pdo->query("SELECT COUNT(*) FROM comments WHERE status = 'approved'")->fetchColumn(),
        'syndromes_count' => (int)$pdo->query("SELECT COUNT(*) FROM syndromes")->fetchColumn(),
        'comment_moderation' => $mode,
    ]);
}

if ($route === 'admin/posts' && $method === 'GET') {
    require_admin($pdo);
    $status = trim((string)($_GET['status'] ?? 'pending'));
    $sql = "
        SELECT
            p.id, p.syndrome_slug, p.category, p.author_name, p.title,
            p.content, p.status, p.hugs_count, p.created_at,
            s.acronym AS syndrome_acronym, s.name AS syndrome_name
        FROM posts p
        JOIN syndromes s ON s.slug = p.syndrome_slug
    ";
    $params = [];
    if (in_array($status, ['pending', 'approved', 'rejected'], true)) {
        $sql .= " WHERE p.status = ?";
        $params[] = $status;
    }
    $sql .= " ORDER BY CASE WHEN p.status = 'pending' THEN 0 ELSE 1 END, p.id DESC";
    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();
    foreach ($rows as &$r) {
        $r['id'] = (int)$r['id'];
        $r['hugs_count'] = (int)$r['hugs_count'];
    }
    json_out($rows);
}

if (preg_match('#^admin/posts/(\d+)$#', $route, $m) && in_array($method, ['PATCH', 'POST'], true)) {
    require_admin($pdo);
    $postId = (int)$m[1];
    $body = read_json_body();
    $action = (string)($body['action'] ?? '');
    if ($action === 'delete') {
        $stmt = $pdo->prepare("DELETE FROM posts WHERE id = ?");
        $stmt->execute([$postId]);
        json_out(['id' => $postId, 'deleted' => true]);
    }
    if (in_array($action, ['approved', 'rejected', 'pending'], true)) {
        $stmt = $pdo->prepare("UPDATE posts SET status = ? WHERE id = ?");
        $stmt->execute([$action, $postId]);
        json_out(['id' => $postId, 'status' => $action]);
    }
    json_out(['error' => 'Ação inválida.'], 400);
}

if ($route === 'admin/comments' && $method === 'GET') {
    require_admin($pdo);
    $status = trim((string)($_GET['status'] ?? 'pending'));
    $sql = "
        SELECT
            c.id, c.post_id, c.author_name, c.content, c.status, c.created_at,
            p.title AS post_title
        FROM comments c
        JOIN posts p ON p.id = c.post_id
    ";
    $params = [];
    if (in_array($status, ['pending', 'approved', 'rejected'], true)) {
        $sql .= " WHERE c.status = ?";
        $params[] = $status;
    }
    $sql .= " ORDER BY CASE WHEN c.status = 'pending' THEN 0 ELSE 1 END, c.id DESC";
    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();
    foreach ($rows as &$r) {
        $r['id'] = (int)$r['id'];
        $r['post_id'] = (int)$r['post_id'];
    }
    json_out($rows);
}

if (preg_match('#^admin/comments/(\d+)$#', $route, $m) && in_array($method, ['PATCH', 'POST'], true)) {
    require_admin($pdo);
    $commentId = (int)$m[1];
    $body = read_json_body();
    $action = (string)($body['action'] ?? '');
    if ($action === 'delete') {
        $stmt = $pdo->prepare("DELETE FROM comments WHERE id = ?");
        $stmt->execute([$commentId]);
        json_out(['id' => $commentId, 'deleted' => true]);
    }
    if (in_array($action, ['approved', 'rejected', 'pending'], true)) {
        $stmt = $pdo->prepare("UPDATE comments SET status = ? WHERE id = ?");
        $stmt->execute([$action, $commentId]);
        json_out(['id' => $commentId, 'status' => $action]);
    }
    json_out(['error' => 'Ação inválida.'], 400);
}

if ($route === 'admin/settings' && $method === 'POST') {
    require_admin($pdo);
    $body = read_json_body();
    $mode = (string)($body['comment_moderation'] ?? '');
    if (!in_array($mode, ['require_approval', 'immediate'], true)) {
        json_out(['error' => 'Configuração inválida.'], 400);
    }
    $stmt = $pdo->prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('comment_moderation', ?)");
    $stmt->execute([$mode]);
    json_out(['comment_moderation' => $mode]);
}

if ($route === 'admin/syndromes' && $method === 'POST') {
    require_admin($pdo);
    $body = read_json_body();
    $acronym = strtoupper(clean_text($body['acronym'] ?? '', 16));
    $name = clean_text($body['name'] ?? '', 120);
    $shortDesc = clean_text($body['short_desc'] ?? '', 300);
    $whatIs = clean_text($body['what_is'] ?? '', 2000);

    $splitLines = function ($val): array {
        if (is_array($val)) {
            $res = [];
            foreach ($val as $x) {
                $c = clean_text((string)$x, 240);
                if ($c !== '') $res[] = $c;
            }
            return $res;
        }
        if (is_string($val)) {
            $lines = preg_split('/\R/', $val) ?: [];
            $res = [];
            foreach ($lines as $x) {
                $c = clean_text($x, 240);
                if ($c !== '') $res[] = $c;
            }
            return $res;
        }
        return [];
    };

    $symptoms = $splitLines($body['symptoms'] ?? '') ?: ['Sintomas variáveis conforme cada pessoa.'];
    $triggers = $splitLines($body['triggers'] ?? '') ?: ['Fatores individuais em observação.'];
    $tips = $splitLines($body['daily_tips'] ?? '') ?: ['Busque acompanhamento especializado e rede de apoio.'];

    if ($acronym === '' || $name === '' || $shortDesc === '' || $whatIs === '') {
        json_out(['error' => 'Preencha sigla, nome, resumo e descrição.'], 400);
    }

    $slug = slugify($acronym . '-' . $name);
    $ins = $pdo->prepare("
        INSERT INTO syndromes (slug, acronym, name, short_desc, what_is, symptoms, triggers, daily_tips, featured, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
    ");
    $ins->execute([
        $slug,
        $acronym,
        $name,
        $shortDesc,
        $whatIs,
        json_encode($symptoms, JSON_UNESCAPED_UNICODE),
        json_encode($triggers, JSON_UNESCAPED_UNICODE),
        json_encode($tips, JSON_UNESCAPED_UNICODE),
        now_iso(),
    ]);
    json_out(['slug' => $slug, 'name' => $name], 201);
}

json_out(['error' => 'Rota não encontrada.'], 404);
