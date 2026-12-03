# Adobe Stock Vector Automation Bot

Pipeline otomatisasi berbasis **Python**, **Adobe ExtendScript (JSX)**, dan **Google Gemini Vision API** untuk mengubah gambar ikon raster (`.png` / `.jpg`) menjadi file vektor **Illustrator 10 EPS** berlatar transparan sekaligus menghasilkan file **`metadata.csv`** (Judul, 30 Keyword SEO, dan Kategori Adobe Stock) secara otomatis dalam satu kali jalan.

---

## Alur Kerja Sistem

```text
[01_raw_png/] ──> Adobe Illustrator (trace_batch.jsx) ──> [02_clean_eps/*.eps]
                                                                 │
[metadata.csv] <── Gemini Vision AI (main.py) <──────────────────┘
```

1. **Auto Image Trace & Cleanup:** Membuka Adobe Illustrator secara otomatis, men-trace gambar menjadi vektor solid (maks. 6 warna atau hitam-putih), melubangi area putih di dalam objek agar benar-benar transparan, menyapu serpihan vektor mikro, meratakan posisi objek di tengah *artboard* (`2000x2000 px`), lalu menyimpannya sebagai **Illustrator 10 EPS**.
2. **Auto SEO Metadata:** Mengompres salinan gambar di RAM (`512x512 px`) untuk menghemat kuota API, lalu meminta Gemini Vision AI membuatkan judul komersial, 30 *keyword* relevan (bebas kata terlarang seperti *vector*, *illustration*, *ai*, dll.), dan ID kategori Adobe Stock ke dalam `metadata.csv`.

---

## Fitur Utama

- **Lubang Transparan Otomatis (`Live Pathfinder Merge`):** Tidak hanya menghapus kotak putih di luar objek, tetapi juga melubangi bagian tengah objek tertutup (seperti lubang donat, roda, atau celah ikon) agar siap pakai di atas latar warna apa pun.
- **Anti-Penolakan *Quality Issues*:** Otomatis menghapus serpihan vektor mikro (`< 6 pt²`) sisa proses *tracing*.
- **Hemat Kuota API (~75%):** Gambar dikompresi di memori sebelum dikirim ke API tanpa mengubah kualitas gambar asli.
- **Multi-API Key & Model Fallback:** Mendukung rotasi beberapa API key dari akun Google berbeda serta perpindahan model otomatis jika terkena batas kuota harian (`429`).
- **Resumable Pipeline:** Progres disimpan baris demi baris ke `metadata.csv`. Jika proses terhenti di tengah jalan (internet putus atau kuota habis), jalankan ulang bot dan skrip akan otomatis melanjutkan dari file yang belum diproses.

---

## Tahap 1: Persiapan Sebelum Instalasi

Sebelum mengunduh aplikasi apa pun, pastikan hal-hal berikut sudah siap:

1. **Sistem Operasi:** Windows 10 atau Windows 11 (64-bit).
2. **Akun Google & Gemini API Key (Gratis):**
   - Buka [Google AI Studio](https://aistudio.google.com/apikey) dan login dengan akun Google.
   - Klik **Create API key**, pilih proyek (atau buat baru), lalu salin kode API key yang muncul (simpan di Notepad sementara).
   - *(Tips)* Kamu bisa membuat API key dari 2–3 akun Google berbeda untuk menggandakan batas pemakaian gratis harian.

---

## Tahap 2: Instalasi Aplikasi Wajib

Pasang ketiga aplikasi berikut secara berurutan jika belum ada di komputermu:

### 1. Adobe Illustrator
- Gunakan **Adobe Illustrator 2021** (direkomendasikan) atau **CC 2020 ke atas**.
- **Aturan Wajib 1 (Bahasa):** Pastikan bahasa instalasi Adobe Illustrator adalah **English (North America)**. Skrip otomatis memanggil perintah menu bahasa Inggris (`Live Pathfinder Merge`); jika memakai bahasa lain, proses pelubangan transparan akan gagal.
- **Aturan Wajib 2 (Buka Manual 1 Kali):** Setelah selesai instalasi, buka Adobe Illustrator secara manual minimal **1 kali**, tutup semua *pop-up* awal (*Welcome Screen* / *What's New*), buat 1 kanvas kosong sebentar, lalu tutup aplikasi (`Alt + F4`). Langkah ini mencegah bot macet akibat tertahan *pop-up* instalasi baru.

### 2. Python (Versi 3.10 ke atas)
- Unduh installer Python untuk Windows di [python.org/downloads](https://www.python.org/downloads/).
- Jalankan file installer (`.exe`).
- **PENTING:** Pada layar pertama instalasi, **wajib centang kotak `Add python.exe to PATH`** di bagian paling bawah sebelum mengklik **Install Now**.
- Setelah selesai, buka Command Prompt (CMD) dan ketik `python --version` (atau `py --version`) untuk memastikan Python sudah terbaca.

### 3. Visual Studio Code (VS Code)
- Unduh dan pasang [Visual Studio Code](https://code.visualstudio.com/) dengan pengaturan bawaan untuk mempermudah pengeditan konfigurasi dan menjalankan terminal.

---

## Tahap 3: Unduh & Konfigurasi Proyek Bot

### 1. Unduh Kode Repositori
- **Cara Git:** Buka terminal dan jalankan:
  ```bash
  git clone [https://github.com/](https://github.com/)<username-github-kamu>/adobestock-bot.git
  cd adobestock-bot
  ```
- **Cara Manual (Tanpa Git):** Klik tombol hijau **Code** di halaman atas repositori ini → pilih **Download ZIP** → ekstrak ke folder yang mudah diakses, misalnya `C:\adobestock-bot`.

### 2. Install Library Python
Buka folder proyek di VS Code (`File -> Open Folder`), buka terminal (`Ctrl + ~`), lalu jalankan:
```bash
pip install -r requirements.txt
```
*(Jika muncul error `'pip' is not recognized`, gunakan perintah: `py -m pip install -r requirements.txt`)*

### 3. Konfigurasi File `.env`
1. Di dalam folder proyek, duplikat atau ubah nama file **`.env.example`** menjadi **`.env`**.
2. Buka file **`.env`** dan isi konfigurasi berikut:
   ```env
   # Masukkan 1 atau beberapa API key Gemini (pisahkan dengan koma tanpa spasi)
   GEMINI_API_KEY=AIzaSyContohKeyPertama,AIzaSyContohKeyKedua

   # Lokasi file Illustrator.exe di komputermu (tanpa tanda kutip)
   ILLUSTRATOR_EXE=C:\Program Files\Adobe\Adobe Illustrator 2021\Support Files\Contents\Windows\Illustrator.exe
   ```
3. **Cara Cek Lokasi `Illustrator.exe` (Jika memakai versi selain 2021):**
   - Cari **Adobe Illustrator** di *Start Menu* Windows → klik kanan → **Open file location**.
   - Jika masih berupa *shortcut*, klik kanan lagi → **Open file location** sampai masuk ke folder `...\Support Files\Contents\Windows\`.
   - Klik 1x file **`Illustrator.exe`**, tekan **`Ctrl + Shift + C`**, lalu tempel ke baris `ILLUSTRATOR_EXE=` di file `.env` dan **hapus tanda kutip (`"`)** di awal dan akhirnya.
4. Tekan **`Ctrl + S`** untuk menyimpan `.env`.

---

## Tahap 4: Cara Penggunaan (Alur Produksi)

### Langkah 1: Siapkan Gambar Mentah
Masukkan file gambar ikon (`.png`, `.jpg`, atau `.jpeg`) ke dalam folder **`01_raw_png/`**.

**Kriteria gambar agar lolos kurasi Adobe Stock:**
- Latar belakang putih polos solid (`#FFFFFF`).
- Desain vektor *flat* 2D dengan **4 hingga 6 warna solid** (tanpa gradasi warna, tanpa efek 3D, dan tanpa bayangan/*drop shadow*).
- **Penting:** Hindari penggunaan warna putih murni (`#FFFFFF`) di bagian dalam objek (ganti dengan abu-abu sangat muda atau krem tipis) jika ingin lubang objek dihapus transparan.
- Unggah maksimal **10–15 ikon** per *batch* dengan variasi bentuk yang jelas berbeda agar terhindar dari penolakan *Similar Content*.

### Langkah 2: Atur Mode Trace (Opsional)
Buka file **`trace_batch.jsx`** jika ingin menyesuaikan pengaturan di baris paling atas:
- `var TRACE_MODE = "COLOR";` → Ubah ke `"MONO"` jika ingin membuat ikon siluet hitam-putih 1 warna.
- `var REMOVE_ALL_WHITE = true;` → Ubah ke `false` jika objek memiliki elemen berwarna putih di bagian dalam yang tidak boleh ikut dilubangi.

### Langkah 3: Jalankan Bot
Ketik perintah berikut di terminal VS Code:
```bash
python main.py
```
*(Atau `py main.py` jika perintah `python` tidak dikenali).*

Biarkan komputer bekerja otomatis:
- **Tahap `[1/2]`:** Adobe Illustrator akan terbuka otomatis, memproses seluruh gambar di `01_raw_png/`, menyimpan hasil `.eps` ke `02_clean_eps/`, lalu menutup sendiri.
- **Tahap `[2/2]`:** Terminal akan memproses metadata AI satu per satu hingga muncul pesan `Selesai! File metadata tersimpan di: ...\metadata.csv`.

### Langkah 4: Upload ke Portal Adobe Stock
1. Buka [contributor.stock.adobe.com](https://contributor.stock.adobe.com/) dan klik **Upload**.
2. Tarik semua file **`.eps`** dari dalam folder **`02_clean_eps/`** ke halaman upload.
3. Klik tombol **Upload CSV** di bagian atas halaman kontributor, lalu pilih file **`metadata.csv`**. Judul, 30 *keyword*, dan kategori setiap file akan terisi otomatis.
4. Periksa sekilas pratinjau aset dan klik **Submit**.

### Langkah 5: Bersihkan Folder untuk Batch Berikutnya
Setelah aset selesai di-*submit*, kosongkan isi folder **`01_raw_png/`**, **`02_clean_eps/`**, serta hapus file **`metadata.csv`** sebelum memulai *batch* baru. *(Jangan menghapus file `.gitkeep` di dalam folder tersebut).*

---

## Troubleshooting (Solusi Masalah Umum)

| Masalah / Pesan Error | Penyebab | Solusi |
| :--- | :--- | :--- |
| `'python' / 'pip' is not recognized` | Python belum terbaca di terminal atau opsi `PATH` terlewat saat instalasi. | Tutup dan buka ulang VS Code, atau ganti perintah menjadi `py -m pip install -r requirements.txt` dan `py main.py`. |
| `Illustrator.exe tidak ditemukan` | Versi atau folder instalasi Adobe Illustrator berbeda dari default 2021. | Perbarui path di file `.env` pada baris `ILLUSTRATOR_EXE=` dan pastikan tidak ada tanda kutip (`"`). |
| Illustrator terbuka tapi diam / macet | Muncul *pop-up* sambutan saat Illustrator baru dipasang atau bahasa bukan English. | Tutup paksa Illustrator, buka manual 1x untuk menutup semua *pop-up*, dan pastikan bahasa aplikasi adalah **English (North America)**. |
| `Key #1 limit (429), lanjut cadangan...` | Kuota gratis API key pertama sudah mencapai batas harian. | Biarkan bot berpindah ke API key cadangan, atau tambahkan API key baru dari akun Google lain di `.env` (pisahkan dengan koma). |
| Bagian dalam ikon ikut bolong transparan | Warna di dalam objek terlalu mendekati putih murni (`RGB > 245`). | Ubah `REMOVE_ALL_WHITE = false` di `trace_batch.jsx`, atau gunakan warna abu-abu muda/krem pada bagian dalam gambar sumber. |

---

## Author

**Alip Saefulloh**
- GitHub: [@alipsaefulloh](https://github.com/alipsaefulloh)
- Portfolio: [aleeverse.ct.ws](https://aleeverse.ct.ws)
- LinkedIn: [Alip Saefulloh](https://www.linkedin.com/in/alipsaefulloh)

Jika alat ini membantu workflow microstock kamu, silakan beri bintang (**Star**) pada repositori ini.