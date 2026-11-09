# CONTEXT: Modern Antigravity Activity Feed & Activity Timeline for AgyRemote

## 1. Visi & Tujuan
Mengubah tampilan percakapan AgyRemote dari aplikasi chat biasa menjadi pengalaman AI Agent Antigravity yang modern, interaktif, bersih, dan profesional sesuai referensi Activity Feed Antigravity IDE.

## 2. Kontrak Event Real dari Backend (SSE & Transcript)
Event yang benar-benar diterima frontend:
- **SSE Stream (`/api/workers/:id/prompt`)**:
  - `start`: `{ type: "start", worker: string }`
  - `text_delta`: `{ type: "text_delta", text: string }`
  - `tool_status`:
    - `name`: nama tool (`run_command`, `read_file`, `edit_file`, `write_file`, dll.)
    - `state`: status langkah (`RUNNING`, `DONE`, `ERROR`)
    - `path`: target path file (jika ada)
    - `action`: `modified` | `created` | `read` | `command` | `tool`
    - `detail`: detail perintah atau path
    - `output`: terminal output stdout/stderr atau error message
  - `file_change`: `{ type: "file_change", file: { path: string, action: string, name: string } }`
  - `result`: `{ type: "result", status: string, summary: string, conversation_id: string }`
  - `error`: `{ type: "error", message: string }`
- **Transcript Parser (`src/services/transcript.ts`)**:
  - `EnrichedTurn`: `userPrompt`, `agentResponse`, `duration`, `thinking`, `steps` (`ExecutionStep`: `name`, `command`, `summary`, `path`, `action`, `state`, `output`, `cwd`), `fileChanges`.

## 3. Komponen Baru Modular di `src/components/Pages/`:
Buat sub-komponen modern:
1. `src/components/Pages/ActivityTimeline.tsx`:
   - Menampung timeline aktivitas turn (collapsible summary: e.g. "Worked for 1m" / "Thinking & executing 6 steps").
   - Status badge: Working (running pulse), Thinking, Reading file, Running command, Editing file, Completed, Failed.
2. `src/components/Pages/ActivityItem.tsx`:
   - Menampilkan satu langkah eksekusi ringkas (indentasi rapi, ikon Lucide modern: Terminal, FileText, Edit3, Search, CheckCircle2, Loader2).
   - Label ringkas: e.g. "Run `npm test`", "Read `src/App.tsx`", "Edit `PromptPage.tsx`".
   - Dapat diklik untuk membuka modal / panel detail drawer jika memiliki output command atau detail path.
3. `src/components/Pages/ToolExecutionDetailsModal.tsx`:
   - Dialog / Panel detail untuk melihat full command, execution state, scrollable terminal output font monospace dengan styling terminal gelap, copy output button.

## 4. Integrasi di `src/components/Pages/PromptPage.tsx`:
- Render pesan pengguna dalam bubble sederhana dan elegan.
- Di bawah pesan pengguna, jika ada `turn.steps` atau aktivitas streaming yang sedang berjalan (`currentSteps`), tampilkan `ActivityTimeline`.
- Saat streaming berlangsung:
  - Tampilkan status agent secara halus (e.g. "Running command: ...", "Reading ...").
  - Langkah baru muncul secara bertahap tanpa page flicker.
- Jawaban final (`agentResponse`) ditampilkan bersih terpisah di bawah activity feed menggunakan `MarkdownMessageView`.
- Saat berpindah conversation / load transcript, riwayat aktivitas sebelumnya (`turn.steps`) tetap dapat dibuka dan di-expand/collapse.
- Layout responsive mobile: drawer aman, timeline bebas horizontal scrollbar liar, monospace terminal output scrollable di dalam containernya.
- Pertahankan seluruh fungsi yang sudah berjalan (model selector, enhance prompt, workspace metadata, stop streaming, clear chat, code viewer right panel).

## 5. Standar Kode
- **NOKOMEN**: Dilarang menggunakan komentar dalam kode TS/TSX.
- **Minimalist Senior UI**: Dark theme, accent blue `#3b82f6` / `#2563eb`, border `#272938`, bg `#12131a`, typography rapi.
- Verifikasi build: `npm run build:frontend`.
- Commit rapi di branch `work/agy04-activity-feed`.
