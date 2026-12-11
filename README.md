# MCS Zebras — Comunidade de Acolhimento para SQM (MCS) e Doenças Raras

Portal comunitário global (base em português com **tradução automática do Google** integrada) voltado inicialmente à **SQM / MCS (Síndrome Química Múltipla / Multiple Chemical Sensitivity)** e aberto a toda a comunidade de **síndromes raras (Zebras)**.

## Como publicar na Hostinger (Hospedagem Comum — `public_html`)
O arquivo **[mcs-zebras-hostinger.zip](file:///c:/Sqm/mcs-zebras-hostinger.zip)** já está pronto com backend em **PHP + SQLite** nativo:

1. No **hPanel da Hostinger**, abra **Sites > Gerenciar > Gerenciador de Arquivos**.
2. Entre na pasta **`public_html`** (apague o `default.php` padrão da Hostinger, se houver).
3. Envie o arquivo **`mcs-zebras-hostinger.zip`**, clique com o botão direito nele e escolha **Extrair** (extraindo na própria raiz de `public_html`, ou movendo os arquivos extraídos para dentro de `public_html`).
4. Para trocar a senha do administrador (padrão: `sqm-admin`), clique com o botão direito em **`config.php`** dentro do Gerenciador de Arquivos e edite `SQM_ADMIN_PASSWORD`.
5. Acesse seu domínio normalmente (`https://seudominio.com`) e o painel de moderação oculto em `https://seudominio.com/admin`.

## Como rodar localmente no Windows (Python)
```powershell
python app.py
```
- **Portal:** `http://localhost:8000`
- **Moderação:** `http://localhost:8000/admin` (senha padrão: `sqm-admin`)
