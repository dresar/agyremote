# CONTEXT: AGYREMOTE COMPLETE REDESIGN & FULL-PAGE INTEGRATION

## 1. Absolute Directives
1. **MOBILE-FIRST PRIORITAS UTAMA**:
   - Layout 100% responsif tanpa horizontal scroll liar di mobile (320px - 430px).
   - Touch targets nyaman (min 44px tinggi atau padding cukup).
   - Bottom composer tidak menutupi pesan terakhir (padding bottom chat area proporsional).
   - Output terminal dan code block memiliki scroll horizontal terisolasi.
2. **LABEL & TOMBOL SIMPEL**:
   - Teks pendek & lugas: "Simpan", "Edit", "Hapus", "Buka Chat", "Stop", "Jalankan", "Perbaiki AI", "Preview", "Kembali", "Online", "Offline", "Sedang bekerja".
   - Dilarang paragraf panjang pada tombol atau mengulang informasi sama.
3. **NAVIGASI FULL PAGE ONLY (DILARANG MODAL UNTUK HALAMAN UTAMA)**:
   - Chat (`/chat/:workerId/:folder/:cid`), Skill (`/skills`), Skill Detail & Editor (`/skills/:name`), Rules (`/rules`), Rules Editor (`/rules/:scope`), Worker (`/workers`, `/worker/:id`), Settings (`/settings`), Overview (`/overview`).
   - Modal HANYA diizinkan untuk konfirmasi destruktif (misal: "Yakin hapus skill?").
   - Ganti `SkillManagerModal` menjadi full page `/skills` dan sub-halaman `/skills/:name`.
4. **AGY AGENT ACTIVITY PREVIEW (SVG ANIMATION)**:
   - Buat komponen `src/components/Common/AGYAgentVisual.tsx`:
     - Rounded square emblem dengan waveform/energy pulse di tengah, glowing core, dan halo ring.
     - 9 visual states berbasis data aktual:
       1. `idle` / `online`: biru santai, gentle breathing halo.
       2. `thinking`: rotasi halus, core glow meningkat.
       3. `working`: energy pulse aktif, waveform bergerak dinamis.
       4. `tool_executing`: pulse tajam, aksen aktif.
       5. `waiting`: aksen amber, tempo lambat.
       6. `completed`: checkmark SVG, aksen hijau, tenang.
       7. `failed`: alert icon, aksen merah, no persistent flashing.
       8. `stopped`: aksen netral, stop symbol.
       9. `offline`: redup tanpa animasi.
     - Ringan, CSS keyframes + SVG stroke, patuhi `prefers-reduced-motion`.
5. **REMOTE CONTROL SERVER KONTROL**:
   - Kontrol On/Off Daemon (`POST /api/workers/{id}/daemon/start` dan `POST /api/workers/{id}/daemon/stop`).
   - Terpisah tegas dari Pemrosesan Tugas.
   - Status aktual dari `GET /api/workers/{id}/daemon/status`.
6. **PEMROSESAN TUGAS (EXPANDABLE)**:
   - Ringkasan bersih: "Pemrosesan Tugas" • "Sedang bekerja".
   - Dapat di-expand untuk melihat aktivitas yang berjalan, waktu mulai, dan PID tunggal (PID tidak diulang-ulang).
7. **SKILL & RULES MANAGEMENT**:
   - Skill Editor Markdown dengan live preview (Desktop: side-by-side, Mobile: tab switch Editor/Preview).
   - "Perbaiki AI" via `POST /api/prompt/enhance` (ByNara/Gemini pool bawaan backend). Tampilkan perbandingan diff sebelum & sesudah dengan tombol "Terapkan" dan "Tolak".
   - Rules Editor: kelola rules (Global & Project) via Markdown.
8. **TARGET WORKER SELECTOR**:
   - Ganti baris tombol horizontal AGY01-AGY15 dengan Dropdown Multi-Select yang minimalis: checkbox, search, "Semua Worker" / "X Worker dipilih".
9. **STANDAR NOKOMEN**:
   - Dilarang membuat komentar dalam kode TS/TSX.

## 2. File Boundaries & Modifications
- Komponen Baru:
  - `src/components/Common/AGYAgentVisual.tsx`
  - `src/components/Pages/SkillPage.tsx`
  - `src/components/Pages/SkillEditorPage.tsx`
  - `src/components/Pages/RulesPage.tsx`
  - `src/components/Pages/RulesEditorPage.tsx`
  - `src/components/Common/WorkerMultiSelect.tsx`
  - `src/components/Common/RemoteServerControl.tsx`
  - `src/components/Common/TaskProcessCard.tsx`
- Halaman & Router:
  - `src/App.tsx`: Tambah rute full-page (`/skills`, `/skills/:name`, `/rules`, `/rules/:scope`).
  - `src/components/Tabs/OverviewTab.tsx` & `SettingsTab.tsx`: Integrasi full-page navigation, RemoteServerControl, dan TaskProcessCard.
  - `src/components/Pages/PromptPage.tsx`: Integrasi `AGYAgentVisual` di header chat, layout mobile-first yang kokoh.
