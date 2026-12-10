# DESIGN.md — Golden Ratio & Core UI Principles (φ = 1.618)

## 1. Aturan Inti (Strict Rules)
- **Rasio Matematis:** Seluruh skala tipografi, jarak (*spacing*), dimensi komponen, sudut lengkung (*border-radius*), dan pembagian grid **WAJIB** mengikuti kelipatan atau pembagian **Golden Ratio ($\phi = 1.618$)** dari ukuran dasar `16px` (`1rem`).
- **Larangan Angka Acak:** Dilarang keras memakai ukuran *hardcoded* di luar token yang ditetapkan (hindari angka sembarang seperti `14px`, `18px`, `24px`, `30px`, atau `50px`).
- **Sinergi Prinsip Desain:** Setiap komponen dan halaman wajib mematuhi tiga hukum antarmuka: **Hierarki Visual**, **Jarak (Proximity & Whitespace)**, dan **Kontras**.

---

## 2. CSS Design Tokens (Copy-Paste Ready)

```css
:root {
  /* Golden Ratio Constants */
  --phi: 1.618;
  --phi-inv: 0.618;

  /* Typography Scale (Base: 16px × 1.618) */
  --text-xs: 0.625rem;    /* 10px  (16 ÷ 1.618) */
  --text-sm: 0.8125rem;   /* 13px  (16 ÷ √1.618 — step antara) */
  --text-base: 1rem;      /* 16px  (Base) */
  --text-md: 1.25rem;     /* 20px  (16 × √1.618 — step antara) */
  --text-lg: 1.625rem;    /* 26px  (16 × 1.618) */
  --text-xl: 2.625rem;    /* 42px  (26 × 1.618) */
  --text-2xl: 4.25rem;    /* 68px  (42 × 1.618) */

  /* Line Heights (1.618 untuk body, ~1.27 untuk heading) */
  --leading-xs: 1rem;       /* 16px */
  --leading-sm: 1.3125rem;  /* 21px */
  --leading-base: 1.625rem; /* 26px */
  --leading-md: 1.625rem;   /* 26px */
  --leading-lg: 2.125rem;   /* 34px */
  --leading-xl: 3.375rem;   /* 54px */
  --leading-2xl: 5.375rem;  /* 86px */

  /* Spacing & Padding Scale (Golden Progression) */
  --space-2xs: 0.25rem;   /* 4px   (6 ÷ 1.618) */
  --space-xs: 0.375rem;   /* 6px   (10 ÷ 1.618) */
  --space-sm: 0.625rem;   /* 10px  (16 ÷ 1.618) */
  --space-md: 1rem;       /* 16px  (Base) */
  --space-lg: 1.625rem;   /* 26px  (16 × 1.618) */
  --space-xl: 2.625rem;   /* 42px  (26 × 1.618) */
  --space-2xl: 4.25rem;   /* 68px  (42 × 1.618) */
  --space-3xl: 6.875rem;  /* 110px (68 × 1.618) */

  /* Border Radius Scale */
  --radius-sm: 0.375rem;  /* 6px   — Input, badge kecil */
  --radius-md: 0.625rem;  /* 10px  — Tombol standar, inner card */
  --radius-lg: 1rem;      /* 16px  — Kartu utama, modal */
  --radius-xl: 1.625rem;  /* 26px  — Container hero / section besar */
  --radius-pill: 9999px;  /* Pill  — Floating navbar, chip kategori */

  /* Surface & Contrast Tokens (Sesuaikan dengan tema terang/gelap) */
  --bg-canvas: #F8FAFC;       /* 61.8% — Latar utama halaman */
  --bg-surface: #FFFFFF;      /* 23.6% — Kartu / panel elevasi */
  --bg-subtle: #F1F5F9;       /* Area input / hover halus */
  --border-subtle: rgba(15, 23, 42, 0.08);

  --text-primary: #0F172A;    /* Kontras tinggi (> 12:1 terhadap canvas) */
  --text-secondary: #475569;  /* Kontras sedang (> 5.5:1 terhadap canvas) */
  --text-muted: #64748B;      /* Kontras minimum AA (> 4.5:1) */
  --accent-primary: #0F766E;  /* 14.6% — Aksi utama & highlight */
  --accent-contrast: #FFFFFF; /* Teks di atas warna aksen */
}
```

---

## 3. Pilar 1: Hierarki Visual (*Visual Hierarchy*)
Atur urutan pandang mata pengguna dari elemen terpenting ke informasi pendukung secara tegas:

1. **Aturan Satu Fokus Utama (*Single Focal Point*):**
   - Setiap layar atau *viewport* hanya boleh memiliki **1 elemen fokus utama** berukuran `--text-xl` (`42px`) atau `--text-2xl` (`68px`). Jangan pernah meletakkan dua judul besar berdekatan.
2. **Lompatan Skala 1.618×:**
   - Gunakan lompatan satu tingkat penuh (`× 1.618`) untuk membedakan level struktur:
     - **Statistik / Angka Kunci:** `68px` (Bold `700`, `letter-spacing: -0.03em`)
     - **Hero Title / H1:** `42px` (Bold `700`, `letter-spacing: -0.02em`)
     - **Section Heading / H2:** `26px` (SemiBold `600`, `letter-spacing: -0.015em`)
     - **Card Title / H3:** `20px` (SemiBold `600`, `letter-spacing: -0.01em`)
     - **Body / Paragraf Utama:** `16px` (Regular `400`, `line-height: 26px`)
     - **Label / Subtitle / Meta:** `13px` (Medium `500`, `line-height: 21px`)
     - **Badge / Timestamp / Overline:** `10px` (SemiBold `600`, `letter-spacing: 0.04em`, Uppercase)
3. **Alur Baca F-Pattern & Z-Pattern:**
   - **Halaman Konten / Dashboard (F-Pattern):** Letakkan ringkasan status terpenting di kiri atas, diikuti daftar vertikal dengan rata kiri yang lurus.
   - **Landing Page / Hero (Z-Pattern):** Letakkan logo di kiri atas, CTA utama di kanan atas, *headline* utama di tengah-kiri, dan visual/ilustrasi produk di kanan.

---

## 4. Pilar 2: Jarak & Ruang Kosong (*Spacing, Whitespace & Proximity*)
Gunakan jarak bukan sekadar sisa ruang, melainkan alat untuk mengelompokkan informasi secara logis:

1. **Hukum Kedekatan (*Law of Proximity* — Inner < Group < Container < Section):**
   - Jarak elemen di dalam satu grup **harus selalu lebih kecil** daripada jarak antar-grup menggunakan anak tangga Golden Ratio:
     - **Label ke nilai/inputnya:** `--space-xs` (`6px`)
     - **Antar-elemen dalam satu kartu (*gap*):** `--space-sm` (`10px`) atau `--space-md` (`16px`)
     - **Padding internal kartu (*card padding*):** `--space-lg` (`26px`) di desktop, `16px 26px` di mobile
     - **Jarak antar-kartu dalam satu grid:** `--space-lg` (`26px`)
     - **Jarak antar-section halaman:** `--space-2xl` (`68px`) di mobile, `--space-3xl` (`110px`) di desktop
2. **Padding Asimetris (Rasio 1 : 1.618):**
   - Komponen interaktif wajib memakai padding horizontal `1.618×` lebih lebar dari padding vertikal agar terlihat proporsional secara optik:
     - **Tombol Kecil / Chip:** `padding: 6px 10px` (tinggi `26px`)
     - **Tombol Standar:** `padding: 10px 16px` (tinggi `42px`)
     - **Tombol Utama (CTA):** `padding: 16px 26px` (tinggi `54px` atau `68px`)
3. **Target Ruang Negatif (*Whitespace*):**
   - Sisakan minimal **38.2% area kosong** (*breathing room*) di sekitar blok konten.
   - Batasi panjang baris teks maksimal **`68ch`** (~`680px` pada font `16px`) agar mata tidak lelah saat berpindah baris.

---

## 5. Pilar 3: Kontras (*Contrast*)
Ciptakan pemisahan yang tegas tanpa membuat tampilan terasa ramai atau berat:

1. **Kontras Warna & Aksesibilitas (WCAG AA/AAA):**
   - **Teks Utama (`--text-primary`):** Wajib memiliki rasio kontras minimal **7:1** terhadap latar belakang.
   - **Teks Sekunder (`--text-secondary`):** Wajib memiliki rasio kontras minimal **4.5:1**. Bedakan kepentingan teks melalui **warna dan ketebalan (*font-weight*)**, bukan mengecilkan ukuran di bawah `13px`.
2. **Kontras Permukaan (*Tonal Elevation* vs Garis):**
   - Hindari penggunaan garis tepi (*border*) hitam atau tebal (`> 1px`) untuk memisahkan kartu.
   - Gunakan kontras permukaan bertingkat: latar halaman `--bg-canvas` (`#F8FAFC`) dipadukan dengan kartu `--bg-surface` (`#FFFFFF`) serta garis batas sangat halus `1px solid var(--border-subtle)`.
3. **Kontras Aksi & Tombol (*Action Hierarchy*):**
   - **Aksi Utama (Primary CTA):** Warna solid penuh (`--accent-primary`) dengan teks kontras tinggi (`--accent-contrast`). Maksimal **1 tombol solid** per area layar.
   - **Aksi Sekunder (Secondary):** Latar transparan atau `--bg-subtle` dengan teks `--text-primary` dan border halus.
   - **Aksi Tersier (Ghost / Link):** Tanpa latar dan tanpa border, hanya mengandalkan warna aksen dan ikon berukuran `--space-md` (`16px`).

---

## 6. Proporsi Layout, Grid & Warna (61.8% · 23.6% · 14.6%)
1. **Desktop Grid (`max-width: 1100px`):**
   - `grid-template-columns: 1.618fr 1fr; gap: 26px;`
   - **Kolom Utama:** `680px` (**61.8%**) | **Kolom Pendukung / Sidebar:** `420px` (**38.2%**)
2. **Mobile Viewport (`max-width: 420px`):**
   - **Area Fokus Atas (*Hero / Active Task*):** `61.8vh`
   - **Area Daftar Sekunder:** `38.2vh`
   - **Floating Bottom Navbar:** Tinggi `68px`, margin bawah `16px`, *border-radius* `9999px` (pill).
3. **Distribusi Warna Layar:**
   - **61.8% Dominan (`--bg-canvas`):** Ruang kosong & latar utama.
   - **23.6% Sekunder (`--bg-surface` & `--text-secondary`):** Kartu, kontainer, dan teks pendukung.
   - **14.6% Aksen (`--accent-primary`):** Tombol CTA utama, indikator progres aktif, dan angka sorotan.