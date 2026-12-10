---
description: Aturan wajib khusus proyek PAM Air Satelit Musholla Baitul Hikmah — menerapkan sistem desain Golden Ratio (DESAIN.md) dan standar arsitektur aplikasi.
---

# Aturan Khusus Proyek — PAM Air Satelit Musholla Baitul Hikmah

Aturan ini berlaku **khusus untuk proyek ini** (`d:\06 Air Satelit Baitul Hikmah`) dan seluruh subdirektorinya.

## 1. Wajib Mematuhi Sistem Desain Golden Ratio (`DESAIN.md`)

Seluruh pembuatan komponen baru, pembaruan tampilan, layout, tipografi, jarak (*spacing*), sudut lengkung (*border-radius*), dan warna **WAJIB** mengikuti spesifikasi di [DESAIN.md](./DESAIN.md):

@[DESAIN.md](./DESAIN.md)

### Penyesuaian Palet Khusus Proyek Ini
- Gunakan kanvas & permukaan bersih dari `DESAIN.md`:
  - `--bg-canvas: #F8FAFC` (61.8% latar utama)
  - `--bg-surface: #FFFFFF` (23.6% kartu/panel elevasi)
  - `--bg-subtle: #F1F5F9` (area input/hover halus)
  - `--border-subtle: rgba(15, 23, 42, 0.08)` (hindari border tebal `> 1px` pada kartu)
  - `--text-primary: #0F172A`, `--text-secondary: #475569`, `--text-muted: #64748B`
  - `--accent-primary: #0F766E` (`--accent-hover: #115E59`, `--accent-soft: #F0FDFA`) untuk 14.6% aksi utama & sorotan.
- **Sentuhan Emas Halus (Identitas Musholla Baitul Hikmah):**
  - Gunakan aksen emas lembut (`--accent-gold: #B45309`, `--accent-gold-bg: #FFFBEB`, `--accent-gold-border: rgba(180, 83, 9, 0.22)`) **khusus** untuk indikator tunggakan/peringatan, badge peran Super Admin, dan tombol/lencana Kartu QR — jangan mendominasi latar utama.
- **Token CSS & Utility Kelas Golden Ratio (`src/index.css`):**
  - Gunakan token `--text-*`, `--leading-*`, `--space-*`, `--radius-*` serta kelas bantu `.phi-*` / `.btn-phi-*` / `.surface-card` yang sudah didefinisikan di `src/index.css`.
  - Dilarang memakai angka ukuran acak di luar skala Golden Ratio (`4px`, `6px`, `10px`, `16px`, `20px`, `26px`, `42px`, `68px`, `110px`, `9999px`).
  - Maksimal **1 tombol solid primer** (`--accent-primary`) per area/kartu agar hierarki aksi tetap tegas.
  - Pada mobile, pertahankan **Floating Pill Bottom Navbar** (tinggi `68px`, margin bawah `16px`, `border-radius: 9999px`).
- **Standar Tabel Data (Wajib Sticky Header):**
  - Setiap `<table>` di halaman maupun modal **WAJIB** dibungkus `.table-wrapper` (`tabIndex={0}`, `role="region"`, `aria-labelledby`/`aria-label`) dengan kelas `.responsive-data-table` agar `<thead>` & `<thead> th` selalu **sticky** (`position: sticky; inset-block-start: 0`) di dalam scrollport `max-block-size: min(61.8dvh, 540px)` dengan latar solid (`var(--bg-subtle)`) dan `scroll-padding-block-start` untuk aksesibilitas fokus.
  - Pada `@media print`, `.table-wrapper` dan header sticky wajib di-reset (`max-block-size: none; overflow: visible; position: static`) agar seluruh baris tercetak utuh.

## 2. Pengaman Fungsional Proyek
- Pertahankan arsitektur **100% gratis** (Firebase Spark + Netlify Free + Self-Hosted OTA).
- Jangan merusak aturan cetak `@media print` untuk **Struk Thermal 58mm** (`.print-thermal-58`), **Kartu Pelanggan Tahunan** (`.print-customer-card`), dan **Kartu Pengurus** (`.print-staff-card`).
- Jangan mengubah native Android (`android/`) jika perubahan murni UI/JS — rilis pembaruan melalui **Web + OTA** (`npm run build:netlify` lalu `netlify deploy --prod`).
