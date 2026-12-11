<?php
// Configuração do Portal na Hostinger (public_html)
// Altere a senha abaixo antes ou depois de subir os arquivos:
define('SQM_ADMIN_PASSWORD', getenv('SQM_ADMIN_PASSWORD') ?: 'sqm-admin');
define('SQM_DB_FILE', __DIR__ . '/data/sqm.db');
