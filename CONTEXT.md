# CONTEXT: Exact AGY Agent Activity SVG Animation Spec

## 1. Problem Statement
Animasi SVG sebelumnya tidak persis dengan spesifikasi referensi pengguna:
- Gambar 1 menunjukkan emblem rounded square berlatar belakang gradasi biru tua transparan dengan border `rgba(57,136,255,.48)`.
- Di dalamnya terdapat dua layer lingkaran/halo:
  - Lingkaran luar/dalam `core-ring` berputar halus (`cx=20 cy=20 r=15` dengan `stroke-dasharray="2 5"` atau titik-titik radial jam).
  - Waveform electrocardiogram/energy pulse di tengah: `d="M4 21h6l4-11 7 21 5-14 3 4h7"`.
  - Stroke: `stroke-width: 2.6`, `stroke-dasharray: 9 5`, dan animasi bergerak mengalir `waveFlow` (`to { stroke-dashoffset: -28; }`).
  - Efek halo bertingkat di luar emblem (`::before` dan `::after` dengan ekspansi `scale(1.28)` dan `opacity: 0` pada delay 1.4s).
  - Status live-dot hijau dengan pulse radial lembut (`dotPulse`).

## 2. Requirement
Ganti dan sempurnakan `src/components/Common/AGYAgentVisual.tsx`:
1. Masukkan kode CSS dan SVG persis seperti referensi HTML/CSS pengguna:
   - Waveform path: `M4 21h6l4-11 7 21 5-14 3 4h7`
   - Core ring berputar: `<circle class="core-ring" cx="20" cy="20" r="15" stroke-dasharray="2 5" />`
   - Keyframes:
     ```css
     @keyframes waveFlow { to { stroke-dashoffset: -28; } }
     @keyframes rotate { to { transform: rotate(360deg); } }
     @keyframes halo { 0% { transform: scale(.92); opacity: .7; } 100% { transform: scale(1.28); opacity: 0; } }
     @keyframes dotPulse { 0% { box-shadow: 0 0 0 0 rgba(0,214,160,.48); } 70% { box-shadow: 0 0 0 7px rgba(0,214,160,0); } 100% { box-shadow: 0 0 0 0 rgba(0,214,160,0); } }
     @keyframes breathe { 0%, 100% { transform: scale(.98); opacity: .25; } 50% { transform: scale(1.09); opacity: .65; } }
     ```
2. Pastikan prop size fleksibel (`sm`: 36px, `md`: 50px, `lg`: 58px) dan state mencakup `working`, `idle`/`online`, dan `offline`.
3. Standar: **NOKOMEN** (Zero comments di kode).
4. Build frontend: `npm run build:frontend`.
