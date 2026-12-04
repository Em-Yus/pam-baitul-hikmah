# PAM Air Satelit — Musholla Baitul Hikmah

Aplikasi **Web App (PWA di Netlify)** dan **Mobile App Android (`.apk` via Capacitor)** terintegrasi database **Firebase Cloud Firestore (Realtime & Offline-First)** untuk pengelolaan pengairan rumah tangga **Musholla Baitul Hikmah (Sukaseneng - Compreng - Subang)**.

---

## Fitur Utama MVP
- **4 Hak Akses (Role):** Super Admin, Bendahara Musholla, Penagih Bayaran, dan Pelanggan.
- **Login Multi-Opsi + Scan QR Code Kartu:**
  - **Semua Pengguna** (Staf & Pelanggan) memiliki Kartu Identitas QR yang bisa dipindai langsung di layar Login (kamera belakang maupun upload foto galeri).
  - **Pelanggan** juga bisa login cukup memakai **ID Pelanggan** saja (contoh: `BH-001`).
  - **Staf/Pengurus** juga bisa login memakai Email & Password; Super Admin bisa **Cabut & Reset QR** jika kartu staf hilang.
- **Offline-First & Realtime Sync:** Input angka kibik dan pembayaran tetap lancar tanpa sinyal di lapangan, otomatis tersinkron saat HP kembali online dan langsung tampil di Web & perangkat lain.
- **Perhitungan Otomatis Persis Spreadsheet:**
  - `Pemakaian = Jumlah Kibik Bulan Ini − Bulan Lalu`
  - `Tagihan = (Pemakaian × Rp 3.000) + Biaya Admin Rp 5.000` *(Biaya Admin tetap berlaku meski pemakaian 0 m³)*
  - Mendukung bayar **Lunas**, **Cicil/Sebagian**, dan **Akumulasi Tunggakan Otomatis**.
- **Cetak Struk & Kartu Lengkap (di sisi Penagih, Bendahara & Admin):**
  - **Printer Thermal Bluetooth 58mm (ESC/POS)** langsung dari Android APK (mendukung printer Bluetooth Classic SPP seperti VSC, Panda, Eppos, Iware, RPP02N, MTP-II).
  - **Struk Digital (PNG & Kirim WhatsApp)** serta cetak PDF browser.
  - **Kartu Pelanggan Tahunan** format resmi lengkap dengan QR Code (untuk login pelanggan & scan cepat penagih).
  - **Kartu Pengurus / ID Card Staf** dengan QR Login aman.
- **Verifikasi Setoran Penagih** oleh Bendahara Musholla.
- **Export Excel (`.xlsx`) 3 Sheet:** `TABEL TAGIHAN` (format matriks bulanan), `REKAP PEMBAYARAN`, dan `DAFTAR TUNGGAKAN`.
- **Push Notification Gratis (Rp 0):** Menggunakan Firebase Cloud Messaging (FCM) yang dipicu melalui **Netlify Functions** (gratis tanpa perlu upgrade Firebase Blaze/kartu kredit).

---

## 1. Menjalankan & Uji Coba Cepat (Mode Demo Lokal)

Tanpa perlu konfigurasi Firebase, aplikasi langsung berjalan dalam **Mode Demo Lokal** berisi data contoh:

```bash
npm install
npm run dev
```

Akun uji coba di Mode Demo:
| Role | Email / ID | Password |
|---|---|---|
| Super Admin | `admin@baitulhikmah.id` | `admin123` |
| Bendahara Musholla | `bendahara@baitulhikmah.id` | `bendahara123` |
| Penagih Bayaran | `penagih@baitulhikmah.id` | `penagih123` |
| Pelanggan | `BH-001` (ID Saja) | *(tanpa password)* |

Anda juga bisa langsung menguji tombol **Login Cepat via Scan QR Kartu** (tersedia simulasi scan di Mode Demo jika laptop tidak memiliki kamera).

---

## 2. Menghubungkan ke Firebase (Gratis — Spark Plan)

1. Buka [Firebase Console](https://console.firebase.google.com/) → buat proyek baru (misal `pam-baitul-hikmah`).
2. Aktifkan **Authentication** → Sign-in method → aktifkan **Email/Password**.
   - Tambahkan akun Super Admin pertama Anda (catat **UID**-nya).
3. Aktifkan **Cloud Firestore** → buat database (lokasi terdekat: `asia-southeast2` Jakarta atau `asia-southeast1` Singapore).
   - Salin isi file `firestore.rules` ke tab **Firestore → Rules → Publish**.
   - Buat dokumen staf pertama di collection `users/{UID_ADMIN}` dengan field:
     `uid`, `name`, `email`, `phone`, `role: "super_admin"`, `qrToken: "TOKEN-ACAK-24-KARAKTER"`, `active: true`, `fcmTokens: []`.
4. Di **Project Settings → General → Your apps**, tambahkan Web App untuk mendapatkan nilai `VITE_FIREBASE_*`.
5. Di **Project Settings → Cloud Messaging → Web Push certificates**, klik **Generate key pair** untuk mendapatkan `VITE_FIREBASE_VAPID_KEY`.
6. Di **Project Settings → Service Accounts**, klik **Generate new private key** (JSON). Ambil 3 nilai berikut untuk Netlify Functions:
   - `FIREBASE_PROJECT_ID`
   - `FIREBASE_CLIENT_EMAIL`
   - `FIREBASE_PRIVATE_KEY` *(ganti newline menjadi `\n`)*
7. Salin `.env.example` menjadi `.env` untuk pengujian lokal (jangan commit `.env` ke Git).

---

## 3. Deploy Gratis ke Netlify

1. Push proyek ini ke repository GitHub Anda.
2. Buka [Netlify](https://app.netlify.com/) → **Add new site → Import from Git** → pilih repository ini.
   - Build command: `npm run build` *(otomatis terbaca dari `netlify.toml`)*
   - Publish directory: `dist`
3. Masuk ke **Site configuration → Environment variables**:
   - Tambahkan seluruh variabel `VITE_FIREBASE_*` (scope: Builds).
   - Tambahkan `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, dan `FIREBASE_PRIVATE_KEY` sebagai **Secret** (scope: Functions).
4. Klik **Deploy site**. Web App + PWA + API `/api/qr-login` & `/api/send-push` langsung aktif gratis!

---

## 4. Build File `.apk` Android (Tanpa Google Play Store)

### Opsi A — Otomatis Gratis lewat GitHub Actions (Tanpa Android Studio)
1. Di repository GitHub Anda, buka **Settings → Secrets and variables → Actions** dan masukkan variabel `VITE_FIREBASE_*` (jika sudah memakai Firebase; jika kosong, APK berjalan dalam Mode Demo).
2. Buka tab **Actions** → pilih workflow **Build Android APK (Air Satelit Baitul Hikmah)** → klik **Run workflow**.
3. Setelah selesai (±3 menit), unduh file **`Air-Satelit-Baitul-Hikmah-Android-APK`** (`app-debug.apk`) di bagian Artifacts, kirim ke HP Android via WhatsApp, dan langsung instal!

### Opsi B — Build Lokal di Android Studio
```bash
npm run cap:sync
npm run cap:open
```
Lalu di Android Studio pilih **Build → Build Bundle(s) / APK(s) → Build APK(s)**.

### Pengaturan Printer Thermal Bluetooth 58mm di Android
1. Nyalakan printer thermal 58mm Anda (VSC / Panda / Eppos / Iware / RPP02N / MTP-II).
2. Buka **Pengaturan Bluetooth HP Android** → pasangkan (*Pair*) printer tersebut (PIN default umumnya `0000` atau `1234`).
3. Buka aplikasi **Air Satelit Baitul Hikmah** di HP → menu **Atur / Pengaturan** → klik **Cari Printer Bluetooth yang Sudah Di-Pair** → pilih printer → klik **Uji Cetak 58mm**.

---

## 5. Update Aplikasi Android Secara OTA (Otomatis, Tanpa Build Ulang APK)

Mulai **v1.1.0**, aplikasi Android sudah tertanam plugin **`@capgo/capacitor-updater`** (self-hosted gratis di Netlify):
- Setiap kali deploy ke Netlify (`npm run build:netlify` atau `netlify deploy --prod`), otomatis terbit `/ota/version.json` dan `/ota/bundle.zip`.
- Saat HP Android online, aplikasi otomatis mengunduh pembaruan di latar belakang dan menampilkan tombol **Terapkan Sekarang** (atau langsung aktif saat aplikasi dibuka ulang) — tetap **100% offline-first** dan tanpa instal ulang `.apk`.
- Anda juga bisa cek manual kapan saja melalui menu **Pengaturan → Cek Pembaruan OTA Sekarang**.
- **Build `.apk` ulang hanya diperlukan** jika ada perubahan kode native Android (seperti `AndroidManifest.xml` atau `ThermalPrinterPlugin.java`).

