<?php
// Configuração do Portal MCS Zebras na Hostinger (public_html)
// Dica: a chave da API do Gemini pode ser salva direto pelo painel /admin (fica gravada no banco SQLite sem ir para o GitHub).
define('SQM_ADMIN_PASSWORD', getenv('SQM_ADMIN_PASSWORD') ?: 'sqm-admin');
define('SQM_DB_FILE', __DIR__ . '/data/sqm.db');
define('SQM_ENV_GEMINI_KEY', getenv('GEMINI_API_KEY') ?: '');
