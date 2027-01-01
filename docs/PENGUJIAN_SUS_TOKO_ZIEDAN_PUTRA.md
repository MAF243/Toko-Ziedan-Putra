# Dokumen Evaluasi Usability - System Usability Scale (SUS) & Matriks Terpadu ISO/IEC 25010:2023

**Nama Sistem:** Sistem Pendukung Keputusan Optimasi Persediaan Produk dan Restock pada Toko Ziedan Putra Berbasis Website Menggunakan Metode TOPSIS  
**Versi / Build:** Edisi Akademik `academic-toko-ziedan-putra` (Build 27 Desember 2026)  
**Lingkungan Uji:** `http://localhost:8081`  
**Instrumen Utama:** System Usability Scale (SUS) oleh John Brooke (1986/1996) + Kerangka Kualitas Produk ISO/IEC 25010:2023  
**Status Pengumpulan Data:** Instrumen Kuesioner, Lembar Rekapitulasi, & Panduan Perhitungan Siap Pakai (Menunggu Pengisian Responden Nyata Toko Ziedan Putra Setelah Sesi UAT)  

> **Catatan Penting Integritas Akademik:** Skor SUS hanya sah bila berasal dari jawaban responden nyata yang telah mencoba sistem secara langsung (setelah menjalankan tugas UAT). Bagian **Lembar Rekapitulasi Responden** di bawah ini disediakan kosong untuk pengisian data lapangan, sedangkan bagian **Contoh Simulasi Perhitungan** secara eksplisit merupakan ilustrasi latihan tata cara hitung (bukan hasil survei responden nyata).

---

## 1. Pengantar System Usability Scale (SUS)

- **System Usability Scale (SUS)** adalah kuesioner ringkas terstandarisasi berisi **10 pernyataan** untuk mengukur persepsi *usability* (kemudahan belajar, efisiensi, konsistensi, dan kenyamanan penggunaan) suatu sistem informasi.
- Dikembangkan oleh **John Brooke (1986/1996)** menggunakan skala Likert 1 sampai 5.
- Pernyataan positif (nomor ganjil: `P1, P3, P5, P7, P9`) dan pernyataan negatif (nomor genap: `P2, P4, P6, P8, P10`) disusun secara bergantian untuk mengurangi bias pengisian otomatis.
- Skor akhir berada pada rentang **0 sampai 100**, namun **bukan merupakan persentase kepuasan atau persentase usability** (misalnya skor `79,0` tidak boleh ditulis sebagai "79% usability").
- SUS memberikan gambaran umum persepsi *usability* dan perlu dibaca bersama hasil **UAT**, catatan observasi tugas, serta komentar kualitatif pengguna.

---

## 2. Kuesioner Standar SUS (10 Pernyataan)

Redaksi 10 pernyataan berikut dipertahankan sesuai instrumen standar SUS agar keterbandingan skor tetap terjaga.

**Petunjuk Pengisian Responden:**  
Setelah selesai mencoba sistem Toko Ziedan Putra sesuai peran Anda, beri tanda centang (`✓`) pada satu angka pilihan untuk setiap pernyataan berikut:

**Skala Pilihan Jawaban:**  
`1 = Sangat tidak setuju` | `2 = Tidak setuju` | `3 = Netral` | `4 = Setuju` | `5 = Sangat setuju`

**Identitas Responden:**  
- Nama / Inisial: `............................`  
- Peran di Toko Ziedan Putra: `[ ] Pemilik (Owner)  [ ] Manajer  [ ] Staf Kasir  [ ] Lainnya: ........`  
- Tanggal Pengisian: `.... / .... / 2026`  

| Kode | Pernyataan Standar SUS | 1 (STS) | 2 (TS) | 3 (N) | 4 (S) | 5 (SS) |
|:---:|:---|:---:|:---:|:---:|:---:|:---:|
| **P1** | Saya berpikir akan sering menggunakan sistem ini. | ☐ | ☐ | ☐ | ☐ | ☐ |
| **P2** | Saya merasa sistem ini terlalu rumit. | ☐ | ☐ | ☐ | ☐ | ☐ |
| **P3** | Saya merasa sistem ini mudah digunakan. | ☐ | ☐ | ☐ | ☐ | ☐ |
| **P4** | Saya membutuhkan bantuan orang teknis untuk dapat menggunakan sistem ini. | ☐ | ☐ | ☐ | ☐ | ☐ |
| **P5** | Saya merasa berbagai fungsi dalam sistem ini terintegrasi dengan baik. | ☐ | ☐ | ☐ | ☐ | ☐ |
| **P6** | Saya merasa terlalu banyak ketidakkonsistenan dalam sistem ini. | ☐ | ☐ | ☐ | ☐ | ☐ |
| **P7** | Saya membayangkan kebanyakan orang akan belajar menggunakan sistem ini dengan cepat. | ☐ | ☐ | ☐ | ☐ | ☐ |
| **P8** | Saya merasa sistem ini sangat merepotkan untuk digunakan. | ☐ | ☐ | ☐ | ☐ | ☐ |
| **P9** | Saya merasa percaya diri menggunakan sistem ini. | ☐ | ☐ | ☐ | ☐ | ☐ |
| **P10** | Saya perlu belajar banyak hal sebelum dapat menggunakan sistem ini. | ☐ | ☐ | ☐ | ☐ | ☐ |

**Komentar / Masukan Tambahan Responden (Opsional untuk Identifikasi Perbaikan UI/UX):**  
`....................................................................................................`

---

## 3. Aturan & Rumus Perhitungan Skor SUS

Perhitungan skor setiap responden dilakukan dalam 3 langkah:

1. **Hitung kontribusi pernyataan ganjil (`P1, P3, P5, P7, P9`):**
   $$\text{Kontribusi}_{\text{ganjil}} = \text{Jawaban} - 1$$
   *(Contoh: jawaban `4` menghasilkan kontribusi `4 - 1 = 3`)*

2. **Hitung kontribusi pernyataan genap (`P2, P4, P6, P8, P10`):**
   $$\text{Kontribusi}_{\text{genap}} = 5 - \text{Jawaban}$$
   *(Contoh: jawaban `2` menghasilkan kontribusi `5 - 2 = 3`)*

3. **Jumlahkan seluruh 10 kontribusi (rentang 0-40), lalu kalikan `2,5`:**
   $$\text{Skor SUS Responden} = \left(\sum_{i=1}^{10} \text{Kontribusi}_i\right) \times 2,5$$

4. **Hitung Skor SUS Kelompok (Rata-Rata Seluruh Responden):**
   $$\text{Skor SUS Kelompok} = \frac{\sum_{r=1}^{N} \text{Skor SUS}_r}{N}$$

**Pedoman Interpretasi:**
- Benchmark klasik yang sering dirujuk berada di sekitar **68** (bukan batas universal mutlak; tetap harus dibaca bersama konteks jenis sistem, profil responden, tugas yang dijalankan, dan komentar pengguna).
- Jangan menyebut skor SUS sebagai persentase (misalnya jangan menulis "skor 79 = 79% puas").

---

## 4. Lembar Rekapitulasi Responden Nyata Toko Ziedan Putra (Kosong Siap Isi)

Isi tabel berikut berdasarkan jawaban kuesioner aktual dari pengguna Toko Ziedan Putra:

| Responden | Peran | P1 | P2 | P3 | P4 | P5 | P6 | P7 | P8 | P9 | P10 | Total Kontribusi (0-40) | Skor SUS (0-100) |
|:---:|:---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| **R1** | Pemilik Toko (`OWNER`) | | | | | | | | | | | | |
| **R2** | Manajer (`MANAGER`) | | | | | | | | | | | | |
| **R3** | Staf Kasir 1 (`STAFF`) | | | | | | | | | | | | |
| **R4** | Staf Kasir 2 (`STAFF`) | | | | | | | | | | | | |
| **R5** | Perwakilan Pengguna / Admin | | | | | | | | | | | | |
| **Rata-Rata** | **Skor SUS Kelompok** | | | | | | | | | | | **-** | **`[ ... ]`** |

---

## 5. Ilustrasi Contoh Perhitungan SUS (Simulasi Latihan - Bukan Data Survei Nyata)

Bagian ini hanya merupakan contoh langkah perhitungan agar pengolah data dapat memverifikasi rumus sebelum memasukkan data survei asli Toko Ziedan Putra.

### 5.1 Contoh Hitung 1 Responden (Ilustrasi)

| Item | P1 | P2 | P3 | P4 | P5 | P6 | P7 | P8 | P9 | P10 |
|:---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| **Jenis Item** | Ganjil | Genap | Ganjil | Genap | Ganjil | Genap | Ganjil | Genap | Ganjil | Genap |
| **Jawaban Simulasi** | 4 | 2 | 5 | 1 | 4 | 2 | 5 | 2 | 4 | 1 |
| **Kontribusi** | 3 | 3 | 4 | 4 | 3 | 3 | 4 | 3 | 3 | 4 |

- Total Kontribusi = `3 + 3 + 4 + 4 + 3 + 3 + 4 + 3 + 3 + 4 = 34`
- Skor SUS = `34 × 2,5 = 85,0` (artinya skor SUS responden simulasi adalah `85,0` dari `100`, bukan 85% pengguna puas).

### 5.2 Contoh Rekapitulasi 5 Responden (Ilustrasi Latihan)

| Responden (Simulasi) | P1 | P2 | P3 | P4 | P5 | P6 | P7 | P8 | P9 | P10 | Total Kontribusi | Skor SUS |
|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| R1 (Ilustrasi) | 5 | 2 | 4 | 2 | 5 | 2 | 4 | 2 | 5 | 2 | 33 | 82,5 |
| R2 (Ilustrasi) | 4 | 2 | 4 | 3 | 4 | 2 | 4 | 2 | 4 | 2 | 29 | 72,5 |
| R3 (Ilustrasi) | 5 | 1 | 5 | 2 | 4 | 1 | 5 | 2 | 5 | 1 | 37 | 92,5 |
| R4 (Ilustrasi) | 4 | 3 | 4 | 2 | 4 | 3 | 4 | 2 | 4 | 3 | 27 | 67,5 |
| R5 (Ilustrasi) | 5 | 2 | 4 | 2 | 5 | 2 | 4 | 3 | 5 | 2 | 32 | 80,0 |

$$\text{Rata-rata Skor SUS (Simulasi)} = \frac{82,5 + 72,5 + 92,5 + 67,5 + 80,0}{5} = 79,0$$

> **Pengingat:** Angka `79,0` di atas adalah contoh latihan dari materi pembelajaran. Untuk laporan akhir penelitian/skripsi, ganti dengan hasil rekapitulasi responden asli dari Tabel Bagian 4.

---

## 6. Matriks Penggabungan Keputusan UAT & SUS

Setelah data UAT dan SUS lapangan terkumpul, gabungkan keduanya menggunakan matriks keputusan berikut:

| Temuan UAT | Hasil SUS | Makna / Keputusan Tindak Lanjut |
|:---|:---|:---|
| **Kasus inti lulus** | **Skor SUS tinggi** (`>= 68`) | Sistem sesuai kebutuhan operasional Toko Ziedan Putra dan relatif mudah digunakan; siap diimplementasikan bila risiko teknis/keamanan lain terkendali. |
| **Kasus inti lulus** | **Skor SUS rendah** (`< 68`) | Fungsi sudah memenuhi kebutuhan, namun alur antarmuka masih terasa rumit; sederhanakan tampilan/navigasi berdasarkan komentar responden. |
| **Kasus inti gagal** | **Skor SUS tinggi** (`>= 68`) | Pengalaman penggunaan terasa nyaman, tetapi fungsi bisnis penting belum memenuhi syarat; perbaiki defect fungsional dan lakukan retest sebelum diterima. |
| **Kasus inti gagal** | **Skor SUS rendah** (`< 68`) | Terdapat masalah pada fungsi sekaligus usability; lakukan perbaikan menyeluruh dan pengujian ulang. |

**Kesalahan yang Harus Dihindari dalam Pelaporan:**
1. Mengklaim uji pengembang sebagai hasil UAT/SUS pengguna akhir.
2. Mengubah redaksi 10 pernyataan standar SUS tanpa alasan metodologis.
3. Menggunakan rumus `jawaban - 1` untuk item genap (seharusnya `5 - jawaban`).
4. Menyebut skor SUS sebagai persentase kepuasan atau persentase *usability*.
5. Mencampur karakteristik kualitas ISO/IEC 25010 edisi 2011 dan edisi 2023 dalam satu tabel.

---

## 7. Matriks Evaluasi Terpadu ISO/IEC 25010:2023 + UAT + SUS

Evaluasi kualitas produk perangkat lunak Toko Ziedan Putra merujuk secara konsisten pada **ISO/IEC 25010:2023** (9 karakteristik kualitas produk; *quality-in-use* terpisah pada ISO/IEC 25019:2023). Target pada tabel di bawah merupakan kriteria proyek (bukan ambang baku ISO).

| Karakteristik ISO/IEC 25010:2023 | Indikator / Target Proyek Toko Ziedan Putra | Metode / Instrumen Bukti | Status / Hasil Saat Ini |
|:---|:---|:---|:---|
| **1. Functional suitability** | Seluruh 11 modul (katalog multi-satuan, stok, POS, impor historis, SPK TOPSIS, analitik) sesuai aturan bisnis. | Blackbox (`TC-01` s.d. `TC-32`) + UAT (`TZP-UAT-01` s.d. `TZP-UAT-15`) | Blackbox `32/32` Valid (100%); UAT pengguna menunggu pelaksanaan lapangan. |
| **2. Performance efficiency** | Respons halaman katalog, checkout POS, dan evaluasi TOPSIS terasa cepat pada lingkungan target lokal. | Observasi waktu muat & build bundle Vite (`dist` terkompresi gzip ~194 KB) | Responsif pada uji lokal; uji beban multi-pengguna dapat dilakukan bila skala berkembang. |
| **3. Compatibility** | Aplikasi berjalan baik pada browser modern desktop (`1440x900`) dan perangkat mobile (`390x844`) serta cetak struk 80mm. | Uji lintas viewport Playwright (desktop & mobile) + mode cetak `@media print` | Lulus uji desktop & mobile pada Chromium; bebas *overflow* horizontal. |
| **4. Interaction capability** | Pemilik & kasir mudah memahami grafik batang, input produk (auto SKU/Barcode, dropdown satuan), dan modal konfirmasi kustom. | Kuesioner SUS (target proyek `>= 68`) + observasi tugas UAT | Antarmuka telah dipoles; menunggu pengisian skor SUS dari responden Toko Ziedan Putra. |
| **5. Reliability** | Pencegahan duplikasi transaksi (*idempotency key*), buku besar stok *immutable*, serta integritas transaksi PostgreSQL. | Unit test (`38` API + `73` Web) + constraint database `SaleItem_domain` & trigger ledger | Lulus seluruh unit test (`111/111`) dan uji transaksi campuran multi-satuan live. |
| **6. Security** | Isolasi tenant, kata sandi Argon2id, sesi `HttpOnly` + CSRF, CSP ketat, validasi unggahan foto (anti-SVG XSS), RBAC 4 peran. | Uji RBAC (`TC-23`, `TZP-UAT-14`), validasi DTO (`business-logic-fixes.unit.test.ts`), `security.test.tsx` | Lulus pengujian kontrol akses & validasi keamanan aplikasi. |
| **7. Maintainability** | Struktur modular NestJS + React/TypeScript terpisah per fitur (`business`, `sales`, `pos`, `decision-support`, `analytics`, `confirm`). | Typecheck ketat (`tsc --noEmit`), migrasi Prisma terversi, dan test regresi otomatis | Lulus `tsc --noEmit` dan seluruh suite regresi tanpa error. |
| **8. Flexibility** | Sistem dapat dipasang ulang secara konsisten melalui Docker Compose (`postgres`, `migrate`, `api`, `web`) dan mendukung multi-satuan fleksibel. | Uji rebuild & migrasi otomatis `docker compose up -d --build` | Lulus rebuild & migrasi otomatis tanpa intervensi manual. |
| **9. Safety** | Pencegahan kesalahan operasional berisiko (auto-fokus tombol `Batal` pada aksi destruktif, blokir stok negatif, blokir harga jual `<= 0` atau rugi). | Uji `ConfirmDialog` (`confirm.test.tsx`, `TC-30`, `TC-31`) + guard `CatalogService` & `SalesService` | Lulus uji pencegahan aksi tidak disengaja dan validasi batas bisnis. |

---

## 8. Referensi Akademik
1. Brooke, J. (1996). *SUS: A quick and dirty usability scale*. Dalam P. W. Jordan et al. (Eds.), *Usability Evaluation in Industry*. Taylor & Francis.
2. Brooke, J. (2013). *SUS: A Retrospective*. Journal of Usability Studies, 8(2), 29-40.
3. Bangor, A., Kortum, P., & Miller, J. (2008). *An empirical evaluation of the System Usability Scale*. International Journal of Human-Computer Interaction, 24(6), 574-594.
4. ISO/IEC 25010:2023. *Systems and software engineering - SQuaRE - Product quality model*.
5. ISO/IEC 25019:2023. *Systems and software engineering - SQuaRE - Quality-in-use model*.
6. ISO 9241-11:2018. *Ergonomics of human-system interaction - Part 11: Usability: Definitions and concepts*.
7. ISTQB. *Foundation Level Syllabus* - Acceptance testing concepts.
