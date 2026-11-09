# CONTEXT: Perbaikan Model Selector & Real Quota Display di AgyRemote

## 1. Root Cause Masalah
1. **Model Non-Eksis (Laguna S 2.1, Stepfun, dll.)**:
   - Di frontend (`src/components/Pages/ModelUsagePopover.tsx` & `src/components/Sheets/ModelSelectorSheet.tsx`), daftar `AVAILABLE_MODELS` di-hardcode dengan model fiktif/tidak resmi (`stepfun-3.7-flash`, `laguna-s-2.1`, `gpt-4o-mini`, `claude-haiku-5.5`).
   - Di Antigravity CLI resmi (`agy models`), model yang valid dan didukung adalah:
     - `gemini-3.8-flash-high` -> "Gemini 3.8 Flash (High)" [Default]
     - `gemini-3.8-flash-medium` -> "Gemini 3.8 Flash (Medium)"
     - `gemini-3.8-flash-low` -> "Gemini 3.8 Flash (Low)"
     - `claude-sonnet-4-6` -> "Claude Sonnet 4.6 (Thinking)"
     - `claude-opus-4-6-thinking` -> "Claude Opus 4.6 (Thinking)"
     - `gpt-oss-120b-medium` -> "GPT-OSS 120B (Medium)"
     *(Note: fallback legacy ID `gemini-3.8-flash` tetap dapat dimetakan ke `gemini-3.8-flash-high`).*

2. **Usage Hardcoded / Fallback**:
   - Di `src/components/Pages/ModelUsagePopover.tsx`, ketika fetch belum selesai atau null, terdapat fallback:
     ```ts
     const geminiWeeklyLeft = usage?.gemini?.weeklyPercentLeft ?? 20;
     const geminiWeeklyReset = usage?.gemini?.weeklyReset || '3d 7h';
     const gemini5hLeft = usage?.gemini?.fiveHourPercentLeft ?? 91;
     const gemini5hReset = usage?.gemini?.fiveHourReset || '4h 32m';
     ```
   - Padahal API backend `/api/workers/:id/usage` mengembalikan kuota nyata dari worker (`weeklyPercentLeft`, `fiveHourPercentLeft`, `weeklyReset`, `fiveHourReset`).
   - Tampilan harus menampilkan loading skeleton / indikator jika sedang fetch, dan menampilkan data asli hasil API tanpa angka palsu 20% / 91%.

3. **Backend Quota**:
   - Backend `internal/workers/workers.go` fungsi `GetUsage` menghitung estimasi kuota dari database percakapan worker di `.gemini/antigravity-cli/conversations/`.
   - Pastikan backend dan frontend sinkron dengan kontrak data `WorkerUsage`.

## 2. File Ownership
- **AGY04 (Frontend)** di `/opt/data/home/agyremote-worktree-agy04`:
  - `src/components/Pages/ModelUsagePopover.tsx`:
    - Ganti `AVAILABLE_MODELS` dengan 6 model resmi Antigravity.
    - Hapus fallback dummy 20% / 91%, gunakan real percentage dari `usage` atau indikator `-` / loading jika data belum ada.
  - `src/components/Sheets/ModelSelectorSheet.tsx`:
    - Samakan `AVAILABLE_MODELS` dengan 6 model resmi Antigravity.
  - `src/components/Pages/PromptPage.tsx`:
    - Pastikan default initial model adalah `gemini-3.8-flash-high` (atau id model resmi pertama).
  - Standar: **NOKOMEN** (Zero comments di kode).
  - Jalankan build: `npm run build:frontend`.
