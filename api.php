<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Pragma: no-cache');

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
            author_name TEXT NOT NULL DEFAULT 'Equipe MCS Zebras',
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
    ");

    $stmt = $pdo->prepare("INSERT OR IGNORE INTO settings (key, value) VALUES ('comment_moderation', 'require_approval')");
    $stmt->execute();
    $stmtModel = $pdo->prepare("INSERT OR IGNORE INTO settings (key, value) VALUES ('gemini_model', 'gemini-3.5-flash-lite')");
    $stmtModel->execute();

    $count = (int)$pdo->query("SELECT COUNT(*) FROM syndromes")->fetchColumn();
    if ($count === 0) {
        seed_data($pdo);
    }

    $feedSeeded = $pdo->query("SELECT value FROM settings WHERE key = 'feed_seeded'")->fetchColumn();
    if (!$feedSeeded) {
        $feedCount = (int)$pdo->query("SELECT COUNT(*) FROM feed_posts")->fetchColumn();
        if ($feedCount === 0) {
            seed_feed_data($pdo);
        }
        $pdo->prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('feed_seeded', '1')")->execute();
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

function seed_feed_data(PDO $pdo): void {
    $ts = now_iso();
    $feedPosts = [
        [
            'Conscientização',
            'Bem-vindos ao Feed Oficial do MCS Zebras',
            "Criamos este espaço para compartilhar notícias, materiais educativos, vídeos e campanhas sobre a SQM / MCS (Sensibilidade Química Múltipla) e síndromes raras associadas.\n\nAqui você pode acompanhar as novidades oficiais da coordenação, deixar seu apoio e comentar em cada publicação! 💚🦓\n\n#MCSZebras #SQM #SensibilidadeQuimicaMultipla #DoencasRaras",
            'image',
            '/static/feed-welcome.svg',
            'Coordenação MCS Zebras',
            18,
            1,
            $ts,
        ],
        [
            'Dica Prática',
            'Ambientes sem fragrância salvam rotinas',
            "Para quem convive com SQM / MCS ou Síndrome de Ativação Mastocitária (SAM), perfumes sintéticos, sprays aromatizadores e amaciantes comuns podem desencadear enxaqueca severa, falta de ar e névoa mental em minutos.\n\nPequenas atitudes em clínicas, escritórios e reuniões familiares transformam a acessibilidade de quem vive com uma condição invisível.\n\n#Acessibilidade #AmbienteSemPerfume #SQMBrasil #Zebras",
            'image',
            '/static/feed-sqm-tips.svg',
            'Coordenação MCS Zebras',
            24,
            0,
            $ts,
        ],
    ];
    $ins = $pdo->prepare("
        INSERT INTO feed_posts (category, title, caption, media_type, media_url, author_name, likes_count, pinned, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ");
    foreach ($feedPosts as $fp) {
        $ins->execute($fp);
    }
}

function parse_external_media_url(string $url): array {
    $u = trim($url);
    if ($u === '') {
        return ['none', ''];
    }
    if (str_starts_with($u, '/data/uploads/') || str_starts_with($u, '/static/')) {
        if (preg_match('/\.(mp4|webm)$/i', $u)) {
            return ['video', $u];
        }
        return ['image', $u];
    }
    if (!preg_match('#^https?://#i', $u)) {
        return ['none', ''];
    }
    // YouTube watch / youtu.be / shorts / embed
    if (preg_match('#(?:youtube\.com/(?:watch\?v=|shorts/|embed/)|youtu\.be/)([A-Za-z0-9_-]{6,20})#i', $u, $m)) {
        return ['embed', 'https://www.youtube.com/embed/' . $m[1]];
    }
    // Vimeo
    if (preg_match('#vimeo\.com/(?:video/)?(\d+)#i', $u, $m)) {
        return ['embed', 'https://player.vimeo.com/video/' . $m[1]];
    }
    // Instagram Post / Reel
    if (preg_match('#instagram\.com/(p|reel|tv)/([A-Za-z0-9_-]+)#i', $u, $m)) {
        return ['embed', 'https://www.instagram.com/' . strtolower($m[1]) . '/' . $m[2] . '/embed'];
    }
    // Direct video URL
    if (preg_match('#\.(mp4|webm)(\?.*)?$#i', $u)) {
        return ['video', $u];
    }
    return ['image', $u];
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

// --- Tradução Médica via Gemini API + Cache SQLite ---

function get_setting(PDO $pdo, string $key, string $default = ''): string {
    $stmt = $pdo->prepare("SELECT value FROM settings WHERE key = ?");
    $stmt->execute([$key]);
    $val = $stmt->fetchColumn();
    return ($val !== false && $val !== null) ? (string)$val : $default;
}

function set_setting(PDO $pdo, string $key, string $value): void {
    $stmt = $pdo->prepare("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)");
    $stmt->execute([$key, $value]);
}

function get_gemini_api_key(PDO $pdo): string {
    $dbKey = trim(get_setting($pdo, 'gemini_api_key', ''));
    if ($dbKey !== '') {
        return $dbKey;
    }
    return defined('SQM_ENV_GEMINI_KEY') ? trim((string)SQM_ENV_GEMINI_KEY) : '';
}

function mask_api_key(string $key): string {
    $len = strlen($key);
    if ($len === 0) return '';
    if ($len <= 10) return str_repeat('•', $len);
    return substr($key, 0, 6) . '••••' . substr($key, -4);
}

function normalize_lang(string $lang): string {
    $l = strtolower(trim($lang));
    return in_array($l, ['pt', 'en', 'es', 'fr', 'de', 'it'], true) ? $l : 'pt';
}

function call_gemini_generate_json(PDO $pdo, string $apiKey, string $preferredModel, string $systemPrompt, string $userJson, ?string &$errorOut = null): ?array {
    if (!function_exists('curl_init')) {
        $errorOut = 'Extensão cURL não disponível no PHP.';
        return null;
    }

    $candidates = array_values(array_unique([$preferredModel, 'gemini-3.5-flash-lite', 'gemini-4-hydrogen']));
    $discoveredFallback = get_setting($pdo, 'gemini_discovered_model', '');
    if ($discoveredFallback !== '' && !in_array($discoveredFallback, $candidates, true)) {
        $candidates[] = $discoveredFallback;
    }

    $payload = json_encode([
        'systemInstruction' => [
            'parts' => [['text' => $systemPrompt]],
        ],
        'contents' => [
            ['role' => 'user', 'parts' => [['text' => $userJson]]],
        ],
        'generationConfig' => [
            'temperature' => 0.15,
            'responseMimeType' => 'application/json',
        ],
    ], JSON_UNESCAPED_UNICODE);

    $tryModel = function (string $modelName) use ($apiKey, $payload, &$httpCode, &$rawResp): ?array {
        $url = 'https://generativelanguage.googleapis.com/v1beta/models/' . rawurlencode($modelName) . ':generateContent';
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER => [
                'Content-Type: application/json',
                'x-goog-api-key: ' . $apiKey,
            ],
            CURLOPT_POSTFIELDS => $payload,
            CURLOPT_TIMEOUT => 20,
            CURLOPT_CONNECTTIMEOUT => 6,
        ]);
        $rawResp = curl_exec($ch);
        $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);

        if (!is_string($rawResp) || $httpCode !== 200) {
            return null;
        }
        $data = json_decode($rawResp, true);
        $text = $data['candidates'][0]['content']['parts'][0]['text'] ?? '';
        if (!is_string($text) || trim($text) === '') {
            return null;
        }
        $clean = preg_replace('/^```(?:json)?\s*|\s*```$/m', '', trim($text));
        $parsed = json_decode((string)$clean, true);
        return is_array($parsed) ? $parsed : null;
    };

    $httpCode = 0;
    $rawResp = '';
    foreach ($candidates as $m) {
        if ($m === '') continue;
        $res = $tryModel($m);
        if ($res !== null) {
            return $res;
        }
        if ($httpCode === 400 || $httpCode === 401 || $httpCode === 403 || $httpCode === 429) {
            break;
        }
    }

    // Se o modelo retornou 404 na conta AI Studio, descobre dinamicamente um modelo flash compatível
    if ($httpCode === 404) {
        $ch = curl_init('https://generativelanguage.googleapis.com/v1beta/models');
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER => ['x-goog-api-key: ' . $apiKey],
            CURLOPT_TIMEOUT => 8,
        ]);
        $listRaw = curl_exec($ch);
        $listCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        if (is_string($listRaw) && $listCode === 200) {
            $listData = json_decode($listRaw, true);
            $picked = '';
            foreach (($listData['models'] ?? []) as $mod) {
                $name = preg_replace('#^models/#', '', (string)($mod['name'] ?? ''));
                $methods = $mod['supportedGenerationMethods'] ?? [];
                if (in_array('generateContent', $methods, true) && stripos($name, 'gemini') !== false && stripos($name, 'tts') === false && stripos($name, 'image') === false && stripos($name, 'embedding') === false) {
                    $picked = $name;
                    if (stripos($name, 'flash') !== false || stripos($name, 'hydrogen') !== false) {
                        break;
                    }
                }
            }
            if ($picked !== '') {
                $res = $tryModel($picked);
                if ($res !== null) {
                    set_setting($pdo, 'gemini_discovered_model', $picked);
                    return $res;
                }
            }
        }
    }

    $errData = is_string($rawResp) ? json_decode($rawResp, true) : null;
    $errorOut = $errData['error']['message'] ?? ('Falha na chamada Gemini (HTTP ' . $httpCode . ')');
    return null;
}

function translate_texts_batch(PDO $pdo, array $texts, string $targetLang, ?string &$errOut = null): array {
    $lang = normalize_lang($targetLang);
    if ($lang === 'pt' || empty($texts)) {
        return [];
    }

    $unique = [];
    foreach ($texts as $t) {
        if (is_string($t) && trim($t) !== '') {
            $h = hash('sha256', $t);
            $unique[$h] = $t;
        }
    }
    if (empty($unique)) {
        return [];
    }

    $hashes = array_keys($unique);
    $placeholders = implode(',', array_fill(0, count($hashes), '?'));
    $stmt = $pdo->prepare("SELECT source_hash, translated_text FROM translations_cache WHERE target_lang = ? AND source_hash IN ($placeholders)");
    $stmt->execute(array_merge([$lang], $hashes));

    $mapByText = [];
    $cachedHashes = [];
    foreach ($stmt->fetchAll() as $row) {
        $sh = $row['source_hash'];
        if (isset($unique[$sh])) {
            $mapByText[$unique[$sh]] = $row['translated_text'];
            $cachedHashes[$sh] = true;
        }
    }

    $missing = [];
    $idxToHash = [];
    $idx = 0;
    foreach ($unique as $h => $origText) {
        if (!isset($cachedHashes[$h])) {
            $key = (string)$idx;
            $missing[$key] = $origText;
            $idxToHash[$key] = $h;
            $idx++;
        }
    }

    if (empty($missing)) {
        return $mapByText;
    }

    $apiKey = get_gemini_api_key($pdo);
    if ($apiKey === '') {
        $errOut = 'Chave da API Gemini ainda não configurada no painel /admin.';
        return $mapByText;
    }

    $langNames = [
        'en' => 'English',
        'es' => 'Spanish',
        'fr' => 'French',
        'de' => 'German',
        'it' => 'Italian',
    ];
    $langName = $langNames[$lang] ?? $lang;
    $preferredModel = get_setting($pdo, 'gemini_model', 'gemini-3.5-flash-lite');

    $sysPrompt = "You are a specialized medical and patient-community translator for MCS Zebras (Multiple Chemical Sensitivity / SQM and rare diseases). "
        . "Translate every string value in the input JSON object into natural, empathetic {$langName} ({$lang}). "
        . "Use accurate medical terminology (e.g., Multiple Chemical Sensitivity / MCS, Mast Cell Activation Syndrome / MCAS, central sensitization, brain fog, energy pacing, Ehlers-Danlos, dysautonomia). "
        . "Never alter or translate the brand name 'MCS Zebras'. Keep line breaks intact. "
        . "Return ONLY a valid JSON object preserving the exact same string keys.";

    $translatedObj = call_gemini_generate_json(
        $pdo,
        $apiKey,
        $preferredModel,
        $sysPrompt,
        (string)json_encode($missing, JSON_UNESCAPED_UNICODE),
        $errOut
    );

    if (is_array($translatedObj)) {
        $ins = $pdo->prepare("INSERT OR REPLACE INTO translations_cache (source_hash, target_lang, translated_text, created_at) VALUES (?, ?, ?, ?)");
        $ts = now_iso();
        foreach ($idxToHash as $k => $h) {
            if (isset($translatedObj[$k]) && is_string($translatedObj[$k]) && trim($translatedObj[$k]) !== '') {
                $tr = trim($translatedObj[$k]);
                $orig = $unique[$h];
                $mapByText[$orig] = $tr;
                $ins->execute([$h, $lang, $tr, $ts]);
            }
        }
    }

    return $mapByText;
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

if ($route === 'feed' && $method === 'GET') {
    $lang = normalize_lang((string)($_GET['lang'] ?? 'pt'));
    $category = trim((string)($_GET['category'] ?? ''));

    $sql = "
        SELECT
            f.id, f.category, f.title, f.caption, f.media_type, f.media_url,
            f.author_name, f.likes_count, f.pinned, f.created_at,
            (SELECT COUNT(*) FROM feed_comments fc WHERE fc.feed_post_id = f.id AND fc.status = 'approved') AS comments_count
        FROM feed_posts f
    ";
    $params = [];
    if ($category !== '' && $category !== 'all') {
        $sql .= " WHERE f.category = ?";
        $params[] = $category;
    }
    $sql .= " ORDER BY f.pinned DESC, f.id DESC";

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();

    $toTranslate = [];
    foreach ($rows as &$r) {
        $r['id'] = (int)$r['id'];
        $r['likes_count'] = (int)$r['likes_count'];
        $r['pinned'] = (bool)$r['pinned'];
        $r['comments_count'] = (int)$r['comments_count'];
        $r['is_translated'] = false;
        if ($lang !== 'pt') {
            if ($r['title'] !== '') $toTranslate[] = $r['title'];
            if ($r['caption'] !== '') $toTranslate[] = $r['caption'];
        }
    }

    if ($lang !== 'pt' && !empty($toTranslate)) {
        $trMap = translate_texts_batch($pdo, $toTranslate, $lang);
        foreach ($rows as &$r) {
            $changed = false;
            if ($r['title'] !== '' && isset($trMap[$r['title']])) {
                $r['title'] = $trMap[$r['title']];
                $changed = true;
            }
            if ($r['caption'] !== '' && isset($trMap[$r['caption']])) {
                $r['caption'] = $trMap[$r['caption']];
                $changed = true;
            }
            $r['is_translated'] = $changed;
        }
    }

    json_out($rows);
}

if (preg_match('#^feed/(\d+)$#', $route, $m) && $method === 'GET') {
    $lang = normalize_lang((string)($_GET['lang'] ?? 'pt'));
    $feedId = (int)$m[1];
    $stmt = $pdo->prepare("SELECT * FROM feed_posts WHERE id = ?");
    $stmt->execute([$feedId]);
    $item = $stmt->fetch();
    if (!$item) {
        json_out(['error' => 'Publicação não encontrada.'], 404);
    }
    $item['id'] = (int)$item['id'];
    $item['likes_count'] = (int)$item['likes_count'];
    $item['pinned'] = (bool)$item['pinned'];
    $item['is_translated'] = false;

    $cstmt = $pdo->prepare("
        SELECT id, feed_post_id, author_name, content, created_at
        FROM feed_comments
        WHERE feed_post_id = ? AND status = 'approved'
        ORDER BY id ASC
    ");
    $cstmt->execute([$feedId]);
    $comments = $cstmt->fetchAll();

    $toTranslate = [];
    if ($lang !== 'pt') {
        if ($item['title'] !== '') $toTranslate[] = $item['title'];
        if ($item['caption'] !== '') $toTranslate[] = $item['caption'];
    }
    foreach ($comments as &$c) {
        $c['id'] = (int)$c['id'];
        $c['feed_post_id'] = (int)$c['feed_post_id'];
        $c['is_translated'] = false;
        if ($lang !== 'pt') {
            $toTranslate[] = $c['content'];
        }
    }

    if ($lang !== 'pt' && !empty($toTranslate)) {
        $trMap = translate_texts_batch($pdo, $toTranslate, $lang);
        if (($item['title'] !== '' && isset($trMap[$item['title']])) || isset($trMap[$item['caption']])) {
            if ($item['title'] !== '') $item['title'] = $trMap[$item['title']] ?? $item['title'];
            $item['caption'] = $trMap[$item['caption']] ?? $item['caption'];
            $item['is_translated'] = true;
        }
        foreach ($comments as &$c) {
            if (isset($trMap[$c['content']])) {
                $c['content'] = $trMap[$c['content']];
                $c['is_translated'] = true;
            }
        }
    }

    $item['comments'] = $comments;
    json_out($item);
}

if (preg_match('#^feed/(\d+)/like$#', $route, $m) && $method === 'POST') {
    $feedId = (int)$m[1];
    $upd = $pdo->prepare("UPDATE feed_posts SET likes_count = likes_count + 1 WHERE id = ?");
    $upd->execute([$feedId]);
    if ($upd->rowCount() === 0) {
        json_out(['error' => 'Publicação não encontrada.'], 404);
    }
    $sel = $pdo->prepare("SELECT likes_count FROM feed_posts WHERE id = ?");
    $sel->execute([$feedId]);
    json_out(['id' => $feedId, 'likes_count' => (int)$sel->fetchColumn()]);
}

if (preg_match('#^feed/(\d+)/comments$#', $route, $m) && $method === 'POST') {
    $feedId = (int)$m[1];
    $body = read_json_body();
    $author = clean_text($body['author_name'] ?? '', 60) ?: 'Anônimo(a)';
    $content = clean_text($body['content'] ?? '', 2000);

    if (mb_strlen($content, 'UTF-8') < 2) {
        json_out(['error' => 'Escreva uma mensagem antes de enviar.'], 400);
    }

    $chk = $pdo->prepare("SELECT id FROM feed_posts WHERE id = ?");
    $chk->execute([$feedId]);
    if (!$chk->fetch()) {
        json_out(['error' => 'Publicação não encontrada.'], 404);
    }

    $mode = (string)($pdo->query("SELECT value FROM settings WHERE key = 'comment_moderation'")->fetchColumn() ?: 'require_approval');
    $initialStatus = ($mode === 'require_approval') ? 'pending' : 'approved';

    $ins = $pdo->prepare("
        INSERT INTO feed_comments (feed_post_id, author_name, content, status, created_at)
        VALUES (?, ?, ?, ?, ?)
    ");
    $ins->execute([$feedId, $author, $content, $initialStatus, now_iso()]);

    $msg = ($initialStatus === 'pending')
        ? 'Comentário enviado! Ele ficará visível assim que o administrador aprovar.'
        : 'Comentário publicado com sucesso!';

    json_out(['id' => (int)$pdo->lastInsertId(), 'status' => $initialStatus, 'message' => $msg], 201);
}

if ($route === 'syndromes' && $method === 'GET') {
    $lang = normalize_lang((string)($_GET['lang'] ?? 'pt'));
    $rows = $pdo->query("SELECT * FROM syndromes ORDER BY featured DESC, id ASC")->fetchAll();
    $out = [];
    $builtinSlugs = ['sqm', 'sam-mastocitos', 'fibromialgia-sensibilidade', 'outras-raras'];
    $toTranslate = [];

    foreach ($rows as $r) {
        $item = [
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
        if ($lang !== 'pt' && (!in_array($item['slug'], $builtinSlugs, true) || !in_array($lang, ['en', 'es'], true))) {
            $toTranslate[] = $item['name'];
            $toTranslate[] = $item['short_desc'];
            $toTranslate[] = $item['what_is'];
            foreach ($item['symptoms'] as $s) $toTranslate[] = $s;
            foreach ($item['triggers'] as $t) $toTranslate[] = $t;
            foreach ($item['daily_tips'] as $d) $toTranslate[] = $d;
        }
        $out[] = $item;
    }

    if (!empty($toTranslate)) {
        $trMap = translate_texts_batch($pdo, $toTranslate, $lang);
        foreach ($out as &$item) {
            if (!in_array($item['slug'], $builtinSlugs, true) || !in_array($lang, ['en', 'es'], true)) {
                $item['name'] = $trMap[$item['name']] ?? $item['name'];
                $item['short_desc'] = $trMap[$item['short_desc']] ?? $item['short_desc'];
                $item['what_is'] = $trMap[$item['what_is']] ?? $item['what_is'];
                $item['symptoms'] = array_map(function ($x) use ($trMap) { return $trMap[$x] ?? $x; }, $item['symptoms']);
                $item['triggers'] = array_map(function ($x) use ($trMap) { return $trMap[$x] ?? $x; }, $item['triggers']);
                $item['daily_tips'] = array_map(function ($x) use ($trMap) { return $trMap[$x] ?? $x; }, $item['daily_tips']);
            }
        }
    }

    json_out($out);
}

if ($route === 'posts' && $method === 'GET') {
    $lang = normalize_lang((string)($_GET['lang'] ?? 'pt'));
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

    $toTranslate = [];
    foreach ($rows as &$r) {
        $r['id'] = (int)$r['id'];
        $r['hugs_count'] = (int)$r['hugs_count'];
        $r['comments_count'] = (int)$r['comments_count'];
        $r['is_translated'] = false;
        if ($lang !== 'pt') {
            $toTranslate[] = $r['title'];
            $toTranslate[] = $r['content'];
        }
    }

    if ($lang !== 'pt' && !empty($toTranslate)) {
        $trMap = translate_texts_batch($pdo, $toTranslate, $lang);
        foreach ($rows as &$r) {
            if (isset($trMap[$r['title']]) || isset($trMap[$r['content']])) {
                $r['title'] = $trMap[$r['title']] ?? $r['title'];
                $r['content'] = $trMap[$r['content']] ?? $r['content'];
                $r['is_translated'] = true;
            }
        }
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
    $lang = normalize_lang((string)($_GET['lang'] ?? 'pt'));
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
    $post['is_translated'] = false;

    $cstmt = $pdo->prepare("
        SELECT id, post_id, author_name, content, created_at
        FROM comments
        WHERE post_id = ? AND status = 'approved'
        ORDER BY id ASC
    ");
    $cstmt->execute([$postId]);
    $comments = $cstmt->fetchAll();

    $toTranslate = [];
    if ($lang !== 'pt') {
        $toTranslate[] = $post['title'];
        $toTranslate[] = $post['content'];
    }
    foreach ($comments as &$c) {
        $c['id'] = (int)$c['id'];
        $c['post_id'] = (int)$c['post_id'];
        $c['is_translated'] = false;
        if ($lang !== 'pt') {
            $toTranslate[] = $c['content'];
        }
    }

    if ($lang !== 'pt' && !empty($toTranslate)) {
        $trMap = translate_texts_batch($pdo, $toTranslate, $lang);
        if (isset($trMap[$post['title']]) || isset($trMap[$post['content']])) {
            $post['title'] = $trMap[$post['title']] ?? $post['title'];
            $post['content'] = $trMap[$post['content']] ?? $post['content'];
            $post['is_translated'] = true;
        }
        foreach ($comments as &$c) {
            if (isset($trMap[$c['content']])) {
                $c['content'] = $trMap[$c['content']];
                $c['is_translated'] = true;
            }
        }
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
    $gKey = get_gemini_api_key($pdo);
    $gModel = get_setting($pdo, 'gemini_model', 'gemini-3.5-flash-lite');
    $pendingComments = (int)$pdo->query("SELECT COUNT(*) FROM comments WHERE status = 'pending'")->fetchColumn()
        + (int)$pdo->query("SELECT COUNT(*) FROM feed_comments WHERE status = 'pending'")->fetchColumn();
    $approvedComments = (int)$pdo->query("SELECT COUNT(*) FROM comments WHERE status = 'approved'")->fetchColumn()
        + (int)$pdo->query("SELECT COUNT(*) FROM feed_comments WHERE status = 'approved'")->fetchColumn();
    json_out([
        'pending_posts' => (int)$pdo->query("SELECT COUNT(*) FROM posts WHERE status = 'pending'")->fetchColumn(),
        'approved_posts' => (int)$pdo->query("SELECT COUNT(*) FROM posts WHERE status = 'approved'")->fetchColumn(),
        'feed_posts_count' => (int)$pdo->query("SELECT COUNT(*) FROM feed_posts")->fetchColumn(),
        'pending_comments' => $pendingComments,
        'approved_comments' => $approvedComments,
        'syndromes_count' => (int)$pdo->query("SELECT COUNT(*) FROM syndromes")->fetchColumn(),
        'comment_moderation' => $mode,
        'has_gemini_key' => $gKey !== '',
        'gemini_key_masked' => mask_api_key($gKey),
        'gemini_model' => $gModel,
        'cached_translations' => (int)$pdo->query("SELECT COUNT(*) FROM translations_cache")->fetchColumn(),
    ]);
}

if ($route === 'admin/feed/upload' && $method === 'POST') {
    require_admin($pdo);
    if (empty($_FILES['file']) || !is_array($_FILES['file'])) {
        json_out(['error' => 'Nenhum arquivo enviado.'], 400);
    }
    $file = $_FILES['file'];
    $errCode = (int)($file['error'] ?? UPLOAD_ERR_NO_FILE);
    if ($errCode !== UPLOAD_ERR_OK) {
        if ($errCode === UPLOAD_ERR_INI_SIZE || $errCode === UPLOAD_ERR_FORM_SIZE) {
            json_out(['error' => 'O arquivo excede o tamanho máximo permitido pela hospedagem. Para vídeos longos, use um link do YouTube ou Instagram Reels.'], 400);
        }
        json_out(['error' => 'Falha no upload do arquivo (código ' . $errCode . ').'], 400);
    }

    $tmpPath = (string)$file['tmp_name'];
    $origName = strtolower((string)($file['name'] ?? ''));
    $ext = pathinfo($origName, PATHINFO_EXTENSION);

    $mime = '';
    if (function_exists('finfo_open')) {
        $finfo = finfo_open(FILEINFO_MIME_TYPE);
        if ($finfo) {
            $mime = (string)finfo_file($finfo, $tmpPath);
            finfo_close($finfo);
        }
    }
    if ($mime === '') {
        $mime = strtolower((string)($file['type'] ?? ''));
    }

    $allowedMap = [
        'image/jpeg' => ['jpg', 'image'],
        'image/png' => ['png', 'image'],
        'image/webp' => ['webp', 'image'],
        'image/gif' => ['gif', 'image'],
        'video/mp4' => ['mp4', 'video'],
        'video/webm' => ['webm', 'video'],
    ];

    if (!isset($allowedMap[$mime])) {
        json_out(['error' => 'Formato não permitido. Envie imagem (JPG, PNG, WebP, GIF) ou vídeo curto (MP4, WebM).'], 400);
    }

    [$safeExt, $mediaType] = $allowedMap[$mime];
    $uploadsDir = dirname(SQM_DB_FILE) . '/uploads';
    if (!is_dir($uploadsDir)) {
        mkdir($uploadsDir, 0755, true);
    }
    $htFile = $uploadsDir . '/.htaccess';
    if (!file_exists($htFile)) {
        file_put_contents($htFile, "Options -Indexes\n<FilesMatch \"\\.(php|phtml|phar|cgi|pl|py)$\">\n  Require all denied\n</FilesMatch>\n");
    }

    $filename = 'feed_' . gmdate('Ymd_His') . '_' . bin2hex(random_bytes(5)) . '.' . $safeExt;
    $dest = $uploadsDir . '/' . $filename;
    if (!move_uploaded_file($tmpPath, $dest)) {
        json_out(['error' => 'Não foi possível salvar o arquivo enviado.'], 500);
    }

    json_out([
        'media_url' => '/data/uploads/' . $filename,
        'media_type' => $mediaType,
    ], 201);
}

if ($route === 'admin/feed' && $method === 'POST') {
    require_admin($pdo);
    $body = read_json_body();
    $allowedCats = ['Notícia', 'Conscientização', 'Dica Prática', 'Evento', 'Pesquisa'];
    $category = clean_text($body['category'] ?? '', 40);
    if (!in_array($category, $allowedCats, true)) {
        $category = 'Notícia';
    }
    $title = clean_text($body['title'] ?? '', 140);
    $caption = clean_text($body['caption'] ?? '', 5000);
    $author = clean_text($body['author_name'] ?? '', 60) ?: 'Coordenação MCS Zebras';
    $pinned = !empty($body['pinned']) ? 1 : 0;
    $rawMediaUrl = clean_text($body['media_url'] ?? '', 600);

    if (mb_strlen($caption, 'UTF-8') < 3 && $title === '') {
        json_out(['error' => 'Escreva uma legenda ou título para a publicação.'], 400);
    }

    [$mediaType, $mediaUrl] = parse_external_media_url($rawMediaUrl);

    $ins = $pdo->prepare("
        INSERT INTO feed_posts (category, title, caption, media_type, media_url, author_name, likes_count, pinned, created_at)
        VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)
    ");
    $ins->execute([$category, $title, $caption, $mediaType, $mediaUrl, $author, $pinned, now_iso()]);

    json_out(['id' => (int)$pdo->lastInsertId(), 'ok' => true], 201);
}

if (preg_match('#^admin/feed/(\d+)$#', $route, $m) && in_array($method, ['PATCH', 'POST'], true)) {
    require_admin($pdo);
    $feedId = (int)$m[1];
    $body = read_json_body();
    $action = (string)($body['action'] ?? '');

    if ($action === 'delete') {
        $sel = $pdo->prepare("SELECT media_url FROM feed_posts WHERE id = ?");
        $sel->execute([$feedId]);
        $mUrl = (string)$sel->fetchColumn();
        if (str_starts_with($mUrl, '/data/uploads/')) {
            $localFile = dirname(SQM_DB_FILE) . '/uploads/' . basename($mUrl);
            if (is_file($localFile)) {
                @unlink($localFile);
            }
        }
        $del = $pdo->prepare("DELETE FROM feed_posts WHERE id = ?");
        $del->execute([$feedId]);
        json_out(['id' => $feedId, 'deleted' => true]);
    }

    if ($action === 'pin' || $action === 'unpin') {
        $pinVal = ($action === 'pin') ? 1 : 0;
        $upd = $pdo->prepare("UPDATE feed_posts SET pinned = ? WHERE id = ?");
        $upd->execute([$pinVal, $feedId]);
        json_out(['id' => $feedId, 'pinned' => (bool)$pinVal]);
    }

    json_out(['error' => 'Ação inválida.'], 400);
}

if ($route === 'admin/gemini' && $method === 'POST') {
    require_admin($pdo);
    $body = read_json_body();
    if (!empty($body['clear'])) {
        set_setting($pdo, 'gemini_api_key', '');
        json_out(['ok' => true, 'has_gemini_key' => false, 'gemini_key_masked' => '']);
    }

    $allowedModels = ['gemini-3.5-flash-lite', 'gemini-4-hydrogen'];
    $model = (string)($body['gemini_model'] ?? 'gemini-3.5-flash-lite');
    if (!in_array($model, $allowedModels, true)) {
        $model = 'gemini-3.5-flash-lite';
    }
    set_setting($pdo, 'gemini_model', $model);
    set_setting($pdo, 'gemini_discovered_model', '');

    $newKey = trim((string)($body['api_key'] ?? ''));
    if ($newKey !== '') {
        set_setting($pdo, 'gemini_api_key', $newKey);
    }

    $activeKey = get_gemini_api_key($pdo);
    if ($activeKey === '') {
        json_out(['error' => 'Informe uma chave da API Gemini válida.'], 400);
    }

    $testSample = null;
    if (!empty($body['test'])) {
        $err = null;
        $sampleText = 'Sensibilidade Química Múltipla e névoa mental após exposição a perfumes.';
        $tr = translate_texts_batch($pdo, [$sampleText], 'en', $err);
        if (!isset($tr[$sampleText])) {
            json_out(['error' => 'Chave salva, mas o teste falhou: ' . ($err ?: 'sem resposta da API.')], 400);
        }
        $testSample = $tr[$sampleText];
    }

    json_out([
        'ok' => true,
        'has_gemini_key' => true,
        'gemini_key_masked' => mask_api_key($activeKey),
        'gemini_model' => $model,
        'test_translation' => $testSample,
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
    $whereForum = '';
    $whereFeed = '';
    $params = [];
    if (in_array($status, ['pending', 'approved', 'rejected'], true)) {
        $whereForum = " WHERE c.status = ?";
        $whereFeed = " WHERE fc.status = ?";
        $params = [$status, $status];
    }

    $sql = "
        SELECT * FROM (
            SELECT
                c.id, c.post_id AS target_id, 'forum' AS source,
                c.author_name, c.content, c.status, c.created_at,
                p.title AS post_title
            FROM comments c
            JOIN posts p ON p.id = c.post_id
            {$whereForum}
            UNION ALL
            SELECT
                fc.id, fc.feed_post_id AS target_id, 'feed' AS source,
                fc.author_name, fc.content, fc.status, fc.created_at,
                CASE WHEN f.title != '' THEN f.title ELSE substr(f.caption, 1, 60) END AS post_title
            FROM feed_comments fc
            JOIN feed_posts f ON f.id = fc.feed_post_id
            {$whereFeed}
        ) combined
        ORDER BY CASE WHEN status = 'pending' THEN 0 ELSE 1 END, created_at DESC, id DESC
    ";
    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();
    foreach ($rows as &$r) {
        $r['id'] = (int)$r['id'];
        $r['target_id'] = (int)$r['target_id'];
    }
    json_out($rows);
}

if (preg_match('#^admin/feed-comments/(\d+)$#', $route, $m) && in_array($method, ['PATCH', 'POST'], true)) {
    require_admin($pdo);
    $commentId = (int)$m[1];
    $body = read_json_body();
    $action = (string)($body['action'] ?? '');
    if ($action === 'delete') {
        $stmt = $pdo->prepare("DELETE FROM feed_comments WHERE id = ?");
        $stmt->execute([$commentId]);
        json_out(['id' => $commentId, 'deleted' => true]);
    }
    if (in_array($action, ['approved', 'rejected', 'pending'], true)) {
        $stmt = $pdo->prepare("UPDATE feed_comments SET status = ? WHERE id = ?");
        $stmt->execute([$action, $commentId]);
        json_out(['id' => $commentId, 'status' => $action]);
    }
    json_out(['error' => 'Ação inválida.'], 400);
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
