# Project Map: AgyRemote

Dashboard kendali jarak jauh Antigravity & editor IDE terintegrasi.

## Struktur Repositori & Navigasi Slug
- **Frontend**: `/opt/data/home/agyremote` (React 18 + Vite + Tailwind CSS + TypeScript)
  - `soul.md`: File identitas & arsitektur komprehensif AI Brain (konteks VPS, klaster AGY01-AGY15, multi-provider, direktori proyek).
  - `src/App.tsx`: Router URL slug berbasis HTML5 History API (`/overview`, `/workers`, `/worker/:id`, `/chat/:id/:folder/:cid`, `/logs`, `/settings`, `/skills`, `/skills/:name`, `/rules`, `/rules/:scope`).
  - `src/components/Common/AGYAgentVisual.tsx`: Emblem visual agen rounded-square animated SVG stroke & glowing core untuk 9 status riil (idle, thinking, working, tool_executing, waiting, completed, failed, stopped, offline).
  - `src/components/Common/RemoteServerControl.tsx`: Kontrol On/Off daemon independen terpisah dari task processing.
  - `src/components/Common/TaskProcessCard.tsx`: Ringkasan pemrosesan tugas collapsible tanpa duplikasi PID.
  - `src/components/Common/WorkerMultiSelect.tsx`: Dropdown minimalis dengan checkbox & search pengganti deretan tombol worker.
  - `src/components/Pages/SkillPage.tsx`: Halaman penuh daftar skill dengan filter worker, search, dan tombol tambah.
  - `src/components/Pages/SkillEditorPage.tsx`: Markdown editor & live preview (desktop side-by-side, mobile tab) + 'Perbaiki AI' diff viewer sebelum & sesudah.
  - `src/components/Pages/RulesPage.tsx`: Halaman penuh daftar rules (Global & Project).
  - `src/components/Pages/RulesEditorPage.tsx`: Markdown editor rules dengan peringatan global & tombol 'Perbaiki AI'.
  - `src/components/Pages/PromptPage.tsx`: Halaman utama eksekusi chat & prompt AGY Remote dengan AGYAgentVisual di header.
  - `src/components/Pages/MarkdownMessageView.tsx`: Renderer pesan Markdown AI terstruktur.
  - `src/components/Pages/TurnFileChanges.tsx`: Komponen ringkasan perubahan berkas per-turn dinamis.
  - `src/components/Pages/CodeViewerPanel.tsx`: Panel pratinjau kode & editor kanan.
  - `src/components/Pages/WorkerWorkspacePage.tsx`: Workspace worker & daftar berkas.
  - `src/components/Tabs/OverviewTab.tsx`: Tab ringkasan kluster dengan integrasi TaskProcessCard dan tombol navigasi penuh Skill & Rules.
  - `src/components/Tabs/SettingsTab.tsx`: Tab pengaturan sistem terintegrasi RemoteServerControl dan kartu Skill & Rules.
  - `src/services/promptEnhancer.ts`: Layanan rotasi API key pool v3 dan chat AI.
  - `src/services/transcript.ts`: Parser turn transcript `.jsonl`.
- **Backend**: `/opt/data/home/agyremote-backend` (Golang Standalone Go 1.22 stdlib `net/http.ServeMux`)
  - `cmd/server/main.go`: Entrypoint server & HTTP routing.
  - `internal/workers/workers.go`: Worker management, SSE prompt streaming, file reader, quick folder creator, deteksi sub-task aktif via `/proc`, `POST /api/ai/chat`, `GET /api/project/meta`, dan ByNara multi-key pool di `POST /api/prompt/enhance`.
  - `internal/workers/skills.go`: Service manajemen skill multi-worker (list skill, deploy skill, delete skill, install git/npx, endpoints `/api/skills`).
  - `internal/auth/bearer.go`: Bearer token auth (`REPLACE_WITH_LIVE_BEARER_TOKEN`).
  - `internal/static/dist`: Embedded static assets dengan fallback SPA `serveSPAIndex`.

## Port & Jaringan
- Port Server: `8787` (lokal: `http://127.0.0.1:8787`).
- Public Ingress: `https://remote.agentai.my.id` (Cloudflare Tunnel).
- Health Check: `GET /api/health`.

## Build & Deployment Workflow
1. Frontend build: `cd /opt/data/home/agyremote && npm run build:frontend`
2. Sync static dist: `rm -rf /opt/data/home/agyremote-backend/internal/static/dist && cp -r /opt/data/home/agyremote/dist /opt/data/home/agyremote-backend/internal/static/dist`
3. Run Golang server: `cd /opt/data/home/agyremote-backend && go run ./cmd/server`
4. E2E Testing: `cd /opt/data/home/agyremote && npm test` (target 123/123 pass).

## Aturan & Standar
- **simpel-text**: Desain UI senior developer, teks 1-2 kata, tanpa paragraf deskripsi, popover ikon non-intrusif.
- **NOKOMEN**: Dilarang menyertakan komentar dalam kode (Go, TS, TSX, CSS).
- **Hemat Token**: Ikuti protokol wajib hemat token, gunakan line slicing dan pencarian simbol terarah.
- **Responsif Mobile**: Layout 100% full-width pada mobile (320px-430px), drawer overlay.
