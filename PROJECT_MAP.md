# Project Map: AgyRemote

Dashboard kendali jarak jauh Antigravity, Android WebView APK, dan manajemen klaster worker dinamis.

## Struktur Repositori & Navigasi Slug
- **Frontend**: `/opt/data/home/agyremote` (React 19 + Vite + Tailwind CSS + TypeScript)
  - `src/App.tsx`: Router URL slug HTML5 History API (`/overview`, `/workers`, `/worker/:id`, `/chat/:id/:folder/:cid`, `/logs`, `/settings`, `/skills`, `/skills/:name`, `/rules`, `/rules/:scope`).
  - `src/components/Tabs/WorkersTab.tsx`: Daftar worker dinamis dengan search, filter, tambah/clone (`WorkerCreateCloneModal`), dan hapus aman.
  - `src/components/Cards/WorkerCard.tsx`: Kartu worker kompak (`Workspace`, `Config`, `Clone`, `Power`, `Usage`, `Akun`, `Hapus`).
  - `src/components/Sheets/WorkerCreateCloneModal.tsx`: BottomSheet pembuat worker baru (`agy16+`) dan kloning profil worker.
- `src/components/Sheets/WorkerRenameModal.tsx`: BottomSheet ubah nama worker (`PATCH /api/workers/{id}/config`).
- `src/components/Common/ThemeToggle.tsx` & `AGYAgentVisual.tsx`: Tema gelap/terang (`agyremote_theme`) dan emblem SVG animasi adaptif.
  - `src/components/Pages/WorkerWorkspacePage.tsx`: Halaman worker dengan sub-tab `Chat`, `Config`, `MCP`, `Plugin`, `Rules`.
  - `src/components/Pages/WorkerControlPanel.tsx`: Panel kontrol penuh AGY per worker (`config.json`, `mcp`, `plugin`, `GEMINI.md`, kill task).
  - `src/components/Pages/PromptPage.tsx`: Chat & eksekusi prompt dengan model dinamis (`gemini-4-hydrogen-*`), `Mode`, `Effort`, `Agent`, `Sandbox`, dan `Remote` flags.
  - `src/components/Pages/ModelUsagePopover.tsx` & `ModelSelectorSheet.tsx`: Daftar model live `agy models` + kuota usage.
  - `src/components/Pages/RulesPage.tsx` & `RulesEditorPage.tsx`: Editor `GEMINI.md` sinkron ke server (`/api/rules`).
  - `src/components/Pages/SkillPage.tsx` & `SkillEditorPage.tsx`: Manajemen & editor skill multi-worker dinamis.
  - `android/`: Aplikasi Android WebView responsif (`MainActivity.java`, `AndroidManifest.xml`) mengarah ke `https://remote.agentai.my.id`.
- **Backend**: `/opt/data/home/agyremote-backend` (Golang `net/http.ServeMux`)
  - `cmd/server/main.go`: Entrypoint server & HTTP routing.
  - `internal/antigravity/antigravity.go`: CLI version, update, changelog, live `GET /api/models` dan `GET /api/agents`.
  - `internal/workers/workers.go`: Penemuan worker dinamis (`DiscoverWorkerIDs`), status, daemon (`--name`/`--session`), OAuth, transcript, AI chat/enhance, file reader.
  - `internal/workers/avatars.go`: Sinkronisasi PP Google `userinfo` realtime (tanpa cache statis) + SSE stream (`GET /api/workers/stream`) & file watcher.
  - `internal/workers/controls.go`: CRUD worker (`POST /api/workers`, `POST /api/workers/{id}/clone`, `DELETE /api/workers/{id}`), config, kill task, MCP (`agy mcp`), plugin (`agy plugin`), rules (`GET/PUT /api/rules`).
  - `internal/workers/prompt.go`: SSE streaming dengan `--mode`, `--effort`, `--agent`, `--sandbox`, `--disable-slash-commands`, `--print-timeout`, `--remote-agent`, `--remote-control`.
  - `internal/workers/skills.go`: Manajemen skill multi-worker dinamis (`/api/skills`).
  - `internal/auth/bearer.go`: Bearer token auth & protected prefixes.
  - `internal/static/dist`: Embedded static assets + `agyremote.apk`.

## Port & Jaringan
- Port Server: `8788` (`.env` di `/opt/data/home/agyremote-backend/.env`).
- Public Ingress: `https://remote.agentai.my.id` (Cloudflare Tunnel).
- Health Check: `GET /api/health`.

## Build & Deployment Workflow
1. Frontend build: `NODE_OPTIONS="--max-old-space-size=1536" nice -n 15 npm run build:frontend`
2. APK build: `cd /opt/data/home/agyremote/android && JAVA_HOME=/opt/data/home/.local/jdk-17 nice -n 15 /opt/data/tools/gradle-8.5/bin/gradle --no-daemon assembleRelease`
3. Backend build: `cd /opt/data/home/agyremote-backend && nice -n 15 bash build.sh`
4. Tests: `cd /opt/data/home/agyremote-backend && go test -p 2 ./...` dan `cd /opt/data/home/agyremote && npm test`
