# CONTEXT: AGYREMOTE ULTRA-MINIMALIST, ICON-CENTRIC SAAS REDESIGN

## 1. Visi Desain & Aturan Mutlak
1. **ULTRA-MINIMALIST & ICON-CENTRIC**:
   - Kurangi teks secara drastis. Gunakan label MAKSIMAL 1 KATA jika memungkinkan:
     * Navigasi/Tab: Chat, Skill, Rules, Usage, Model, Logs, Settings, Overview
     * Status: Online, Offline, Bekerja, Siap, Selesai, Gagal
     * Aksi: Mulai, Mati, Simpan, Edit, Hapus, Buka, Batal, Refresh
   - Hapus SEMUA kalimat penjelasan, paragraf pengantar, deskripsi fitur redundan, dan subtitle berulang.
   - Jangan ada 2 kalimat yang mengulang makna sama di tempat yang sama.
   - Gunakan tooltip untuk detail ikon jika diperlukan, bukan teks panjang di dalam card.

2. **PERBAIKAN SKILL URL ENCODING & EDIT/CREATE**:
   - Bug fix rute `/skills/:name`: gunakan `decodeURIComponent(name)` saat fetch ke API dan encode saat push URL, sehingga nama seperti `Flaky%20Test%20Analyzer` atau `QA Automation Engineer` dapat dibuka, diedit, dan disimpan dengan benar tanpa 404.
   - Editor Markdown: desktop split view, mobile tab. Fitur "Perbaiki AI" via `/api/prompt/enhance` dengan preview diff.

3. **DROPDOWN MULTI-SELECT WORKER DINAMIS (ANTI-HARDCODE AGY15)**:
   - Di tab Logs, Overview, dan Settings: jangan pernah hardcode AGY01-AGY15.
   - Ambil daftar worker dinamis dari backend (`/api/workers`). Dukung jumlah worker dinamis (AGY01 s/d AGY30+).
   - Searchable dropdown multi-select dengan opsi "Pilih Semua", ringkasan ringkas "X dipilih", dan checkbox.

4. **KONTROL DAYA WORKER (MULAI / MATI)**:
   - Sederhanakan kontrol klaster: tombol "Mulai" dan "Mati" dengan ikon Play/Square yang tegas.
   - Kontrol per-worker: tombol power ikonik dengan status riil.

5. **SETTINGS API KEYS FORM**:
   - Redesign form penambahan API key: minimalis, label 1 kata (Provider, Key, Label), toggle show/hide secret, samarkan key (`sk-...abc`), simpan tanpa kebocoran secret ke log.

6. **CHAT MODEL & REAL USAGE AUDIT**:
   - Di `ModelUsagePopover.tsx` & `ModelSelectorSheet.tsx`:
     - Tampilkan model resmi hasil query / backend, default `gemini-3.8-flash-high`.
     - Tampilkan usage kuota riil dari `/api/workers/{id}/usage`, skeleton/loading saat fetch, dan tanda `—` jika data belum ada (NO dummy fallback 20%/91%).
     - Tambahkan tombol refresh manual berbentuk ikon kecil di popover usage.

7. **RESPONSIVE MOBILE 100%**:
   - Zero horizontal overflow pada layar 320px–430px.
   - Touch target minimal 44px. Monospace terminal di container scrollable.

8. **STANDAR NOKOMEN**:
   - Zero comments (NOKOMEN) pada seluruh file TS/TSX dan CSS.
