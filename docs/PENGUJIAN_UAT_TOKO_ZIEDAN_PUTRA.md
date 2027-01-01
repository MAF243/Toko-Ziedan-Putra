# Dokumen Pengujian Kelayakan Sistem - User Acceptance Testing (UAT)

**Nama Sistem:** Sistem Pendukung Keputusan Optimasi Persediaan Produk dan Restock pada Toko Ziedan Putra Berbasis Website Menggunakan Metode TOPSIS  
**Versi / Build:** Edisi Akademik `academic-toko-ziedan-putra` (Build 27 Desember 2026)  
**Lingkungan Uji:** Docker Stack Lokal (`http://localhost:8081` - Web React/Vite + API NestJS + PostgreSQL 17)  
**Data Uji:** Dataset B Simulasi Toko Ziedan Putra (15 produk, 2 supplier, 150 baris historis berlabel `SYNTHETIC`) + data uji fiktif multi-satuan  
**Status Dokumen:** Rencana, Skenario, Data Uji, & Lembar Eksekusi UAT (Pra-Verifikasi Teknis Lulus; Menunggu Eksekusi & Persetujuan Pengguna Akhir Toko Ziedan Putra)  

> **Catatan Etika & Integritas Pengujian:** Sesuai prinsip UAT yang benar, pengujian penerimaan pengguna tidak boleh dicampur atau digantikan oleh pengujian developer semata. Kolom hasil pra-verifikasi teknis di bawah ini mencatat hasil uji fungsional oleh tim pengembang, sedangkan kolom **Hasil Aktual Pengguna**, **Status UAT**, dan **Berita Acara Sign-Off** disediakan kosong untuk diisi secara jujur saat pelaksanaan UAT bersama Pemilik, Manajer, dan Staf Kasir Toko Ziedan Putra.

---

## 1. Gambaran Sistem & Tujuan UAT

### 1.1 Gambaran Sistem
Sistem Informasi & SPK Toko Ziedan Putra dirancang untuk mendigitalkan operasional harian toko ritel (pengelolaan master produk lengkap dengan foto, SKU/Barcode otomatis, konversi multi-satuan eceran, saldo inventori berbasis buku besar permanen, transaksi Kasir POS terpisah, dan impor penjualan historis) serta menyediakan rekomendasi prioritas belanja ulang (*restock*) menggunakan metode **TOPSIS** (7 kriteria: `C1` Volume Penjualan, `C2` Sisa Stok, `C3` Frekuensi Transaksi, `C4` Tren Permintaan, `C5` Kekritisan Stok, `C6` Lead Time Supplier, `C7` Margin Keuntungan) dan grafik tren keramaian toko.

### 1.2 Tujuan UAT
1. Memastikan setiap peran (`Pemilik`, `Manajer`, `Staf Kasir`, `Developer`) hanya mengakses menu dan data sesuai kewenangannya.
2. Memastikan alur pengelolaan produk (foto produk, SKU/Barcode otomatis, dropdown satuan, dan konversi multi-satuan seperti rokok per batang/bungkus atau beras per liter/karung) sesuai kebutuhan operasional Toko Ziedan Putra.
3. Memastikan transaksi pada Kasir POS Standalone menghitung total, kembalian, dan pemotongan stok satuan dasar secara akurat serta menghasilkan struk/faktur yang benar.
4. Memastikan setiap perubahan stok dan penjualan tercatat permanen (*immutable*) dan dapat ditelusuri melalui buku besar pergerakan stok.
5. Memastikan rekomendasi prioritas *restock* TOPSIS dan grafik tren keramaian toko mudah dipahami serta bermanfaat bagi Pemilik dalam pengambilan keputusan belanja ulang.
6. Menjadi dasar keputusan kelayakan penerimaan sistem (**Diterima**, **Diterima Bersyarat**, atau **Belum Diterima**).

---

## 2. Peran, Aktor, & Ruang Lingkup UAT

| Peran dalam UAT | Aktor di Toko Ziedan Putra | Akun Uji | Tanggung Jawab & Hak Akses yang Diuji |
|:---|:---|:---|:---|
| **Pemilik Proses / Product Owner** | Pemilik Toko (`OWNER`) | `pemilik@tokoziedanputra.id` | Menyetujui ruang lingkup & kriteria penerimaan; menguji operasional penuh, laporan penjualan, rekomendasi SPK TOPSIS (tanpa ubah bobot), dan grafik Tren & Frekuensi (tanpa menu ML). |
| **Pengguna Akhir (Operasional)** | Manajer Toko (`MANAGER`) | `manajer@tokoziedanputra.id` | Menguji pengelolaan produk, kategori, supplier, saldo inventori, penyesuaian stok, dan memastikan akses menu Analisis & Keputusan ditolak. |
| **Pengguna Akhir (Kasir)** | Staf Kasir (`STAFF`) | `staf@tokoziedanputra.id` | Menguji transaksi harian pada Kasir POS Standalone (scan barcode, multi-satuan, pembayaran tunai/non-tunai, cetak struk) dan memastikan tidak bisa mengubah master data atau membuka SPK. |
| **Ahli Teknis / Tim Pengembang** | Developer SPK (`DEVELOPER`) | `developer@tokoziedanputra.id` | Memvalidasi konfigurasi 7 bobot TOPSIS, impor historis, ekspor dataset ML (`.csv`), serta menganalisis dan memperbaiki defect temuan UAT. |
| **Koordinator UAT / QA** | Peneliti / Koordinator Uji | - | Menyiapkan jadwal, data uji, lingkungan `http://localhost:8081`, mencatat hasil aktual, bukti tangkapan layar, defect, dan memfasilitasi *retest* serta *sign-off*. |

---

## 3. Alur Proses Bisnis yang Diuji

1. Pengguna masuk ke sistem sesuai akun perannya (`OWNER`, `MANAGER`, `STAFF`, `DEVELOPER`) dan memeriksa menu yang tampil.
2. Pemilik/Manajer menambah produk baru lengkap dengan foto, satuan dasar, dan konversi satuan tambahan (multi-satuan) tanpa mengetik SKU/Barcode manual.
3. Pemilik/Manajer menetapkan saldo stok awal dan melakukan penyesuaian stok dengan alasan wajib serta konfirmasi modal kustom.
4. Staf Kasir membuka aplikasi Kasir POS Standalone (`/pos/toko-ziedan-putra`), memilih produk eceran dan bungkusan/kemasan dalam satu transaksi, memproses pembayaran tunai/non-tunai, dan mencetak struk 80mm.
5. Pemilik/Manajer memeriksa pemotongan stok otomatis pada Saldo Inventori dan Buku Besar Pergerakan Stok.
6. Pemilik memeriksa halaman **Prioritas Belanja Ulang (SPK TOPSIS)** untuk melihat produk paling mendesak di-restock.
7. Pemilik memeriksa halaman **Tren & Frekuensi Penjualan** (harian/mingguan/bulanan, jam/hari/minggu paling ramai) dengan indikator warna hijau/kuning/merah dan kesimpulan teks.
8. Developer menguji perubahan sensitivitas bobot kriteria TOPSIS, impor data historis CSV, serta ekspor dataset ML.
9. Penguji menguji skenario negatif (input stok melebihi saldo, harga modal > harga jual, percobaan akses menu SPK dengan akun Staf/Manajer).
10. Pengguna keluar akun (*logout*) dan memastikan halaman terproteksi tidak dapat diakses kembali tanpa login.

---

## 4. Daftar Skenario & Test Case UAT (`TZP-UAT-01` s.d. `TZP-UAT-15`)

| ID | Skenario | Aktor | Prasyarat | Langkah Ringkas | Kriteria Penerimaan |
|:---:|:---|:---|:---|:---|:---|
| **TZP-UAT-01** | Login & tampilan menu sesuai peran | Owner / Manajer / Staf / Developer | 4 akun uji aktif; pengguna di `/login` | Masuk dengan masing-masing akun dan amati menu sidebar | Dashboard tampil sesuai identitas peran; menu Analisis & Keputusan hanya tampil untuk Developer & Owner. |
| **TZP-UAT-02** | Tambah produk dengan foto, auto SKU/Barcode & dropdown satuan | Owner / Manajer | Login Owner/Manajer; kategori aktif tersedia | Buka Produk -> `+ Tambah produk` -> unggah foto -> pilih satuan dari dropdown -> isi nama & harga -> Simpan | Foto tampil di daftar & POS; SKU (`TZP-P###`) dan Barcode EAN-13 (`899...`) dibuat otomatis tanpa ketik manual. |
| **TZP-UAT-03** | Konfigurasi produk multi-satuan (eceran & kemasan) | Owner / Manajer | Login Owner/Manajer; drawer produk terbuka | Pilih satuan dasar `batang` (Rp 2.500) -> `+ Tambah Satuan` -> `bungkus` = `16` batang (Rp 38.000) -> Simpan | Konversi tersimpan benar; badge `1 bungkus = 16 batang (Rp 38.000)` tampil pada produk. |
| **TZP-UAT-04** | Validasi aturan harga & input produk tidak valid | Owner / Manajer | Drawer produk terbuka | Coba simpan harga jual `0` atau biaya dasar lebih besar dari harga jual | Sistem menolak penyimpanan dengan pesan kesalahan bahasa Indonesia yang jelas; data rusak tidak tersimpan. |
| **TZP-UAT-05** | Penyesuaian stok dengan alasan wajib & konfirmasi modal kustom | Owner / Manajer | Produk terdaftar pada Saldo Inventori | Klik `Sesuaikan stok` -> isi delta `+50` & alasan -> konfirmasi di Custom Confirm Dialog | Saldo stok bertambah tepat `+50`, tercatat di Pergerakan Stok permanen; modal kustom tampil tanpa dialog bawaan browser. |
| **TZP-UAT-06** | Validasi batas penyesuaian stok negatif | Owner / Manajer | Produk memiliki stok `10` | Coba kurangi stok `-15` pada modal Penyesuaian Stok | Sistem memblokir pengiriman dan menampilkan peringatan bahwa stok tidak boleh kurang dari 0. |
| **TZP-UAT-07** | Transaksi Kasir POS Standalone dengan multi-satuan & pembayaran tunai | Staf Kasir / Owner | Stok produk multi-satuan `50 batang`; buka `/pos/toko-ziedan-putra` | Tambah `1 bungkus` + `3 batang` -> `Lanjut Pembayaran` -> `Tunai` -> bayar Rp 50.000 -> `Konfirmasi Tunai` | Total tagihan tepat Rp 45.500, kembalian Rp 4.500, struk 80mm menampilkan `1 bungkus` & `3 batang`, stok tersisa tepat `31 batang`. |
| **TZP-UAT-08** | Pembatasan stok habis & overselling di Kasir POS | Staf Kasir | Ada produk stok `0` dan produk stok `5` | Coba klik produk stok `0`; tambah produk stok `5` melebihi 5 unit | Produk stok `0` bertanda `STOK HABIS` dan nonaktif; tombol `+` pada keranjang terkunci saat mencapai batas stok. |
| **TZP-UAT-09** | Penelusuran faktur & buku besar mutasi permanen | Owner / Manajer | Transaksi `TZP-UAT-07` selesai | Buka `Riwayat Penjualan` -> `Lihat Faktur` dan buka `Pergerakan Stok` | Rincian item, metode bayar, kembalian, dan potongan stok satuan dasar tampil konsisten dan tidak dapat diubah/dihapus. |
| **TZP-UAT-10** | Membaca rekomendasi prioritas restock SPK TOPSIS (Pemilik) | Owner | Dataset B & stok aktif tersedia | Buka menu `Decision Support (SPK)` | Tabel urutan prioritas restock tampil dari skor `Vi` tertinggi ke terendah dengan label mudah dipahami (`Pesan Segera`, `Prioritas Tinggi`, `Pantau Stok`, `Stok Aman`) tanpa slider bobot teknis. |
| **TZP-UAT-11** | Penyesuaian bobot kriteria TOPSIS (Khusus Developer) | Developer | Login akun Developer | Buka `Decision Support (SPK)` -> `Atur Bobot Kriteria` -> ubah bobot lalu klik reset | Diagram donat dan urutan prioritas berubah responsif dengan normalisasi otomatis 100%; tombol reset mengembalikan bobot standar. |
| **TZP-UAT-12** | Membaca grafik Tren & Frekuensi Keramaian Toko (Pemilik) | Owner | Data penjualan POS + historis tersedia | Buka `Tren & Frekuensi` -> uji tab `Per Hari/Minggu/Bulan` dan `Jam Aktif Saja/Semua 24 Jam` | Batang grafik rapat mudah dibandingkan, terdapat garis rata-rata, warna hijau/kuning/merah, dan kesimpulan teks; kontrol ekspor dataset ML tersembunyi dari Pemilik. |
| **TZP-UAT-13** | Impor data historis & ekspor dataset ML (Khusus Developer) | Developer | Login akun Developer; file CSV historis tersedia | Buka `Impor Historis` untuk tinjau batch & buka `Tren & Frekuensi` -> `Ekspor Dataset ML (.csv)` | Batch tervalidasi terisolasi dari stok operasional; file CSV dataset temporal terunduh lengkap dengan fitur tanggal, hari, minggu, jam, transaksi, unit, dan omzet. |
| **TZP-UAT-14** | Pembatasan hak akses antar peran (RBAC) | Manajer / Staf | Login akun Staf atau Manajer | Coba akses URL `/app/toko-ziedan-putra/decision-support` dan `/app/toko-ziedan-putra/analytics` secara langsung | Halaman menampilkan `Akses tidak tersedia` dan API mengembalikan HTTP 403; data SPK/analitik tidak bocor. |
| **TZP-UAT-15** | Konfirmasi aman aksi destruktif & logout | Owner | Login Owner; buka `Anggota & Peran` | Klik `Nonaktifkan` anggota -> tekan `Escape` -> lalu klik tombol `Keluar akun` | Dialog varian `danger` otomatis memfokuskan tombol `Batal`, `Escape` membatalkan pencabutan akses; logout mengakhiri sesi dan mengarahkan ke `/login`. |

---

## 5. Data Uji & Acuan Domain

| Kode | Data / Masukan Uji | Acuan / Ekspektasi yang Disiapkan | Tujuan |
|:---:|:---|:---|:---|
| **DU-01** | Akun 4 peran (`developer@`, `pemilik@`, `manajer@`, `staf@tokoziedanputra.id`) | Menu dan respons HTTP sesuai matriks RBAC | Uji autentikasi & pembatasan hak akses |
| **DU-02** | Produk `Rokok Uji` dasar `batang` (Rp 2.500), tambahan `bungkus` = `16` batang (Rp 38.000), stok awal `50` | Penjualan `1 bungkus + 3 batang` = Rp 45.500; sisa stok = `31 batang` | Uji konversi multi-satuan & integritas stok |
| **DU-03** | Input invalid: harga jual `0`, biaya dasar `15.000` > harga jual `10.000`, file `.svg` | Pesan validasi menolak penyimpanan | Uji validasi aturan bisnis & keamanan unggahan |
| **DU-04** | Batas stok: stok `5`, percobaan kurangi `-6` atau checkout `6` unit | Ditolak sebelum transaksi diproses | Uji batas minimum/maksimum (BVA) |
| **DU-05** | Dataset B Simulasi (`15 produk`, `150 baris historis`, `2 supplier`) | Peringkat TOPSIS terurut monoton turun (`Rank #1` memiliki `Vi` tertinggi); total bobot 100% | Uji konsistensi keluaran SPK TOPSIS |

---

## 6. Lembar Pencatatan Hasil Eksekusi UAT (Siap Isi)

| ID | Skenario | Pra-Verifikasi Teknis (Build 27 Des 2026) | Hasil Aktual Pengguna (Diisi Saat UAT) | Status UAT (`Lulus` / `Gagal` / `Blocked`) | Bukti / ID Defect |
|:---:|:---|:---:|:---|:---:|:---|
| **TZP-UAT-01** | Login & tampilan menu sesuai peran | Terverifikasi | `[Diisi penguji]` | `[ ] Lulus  [ ] Gagal  [ ] Blocked` | |
| **TZP-UAT-02** | Tambah produk foto, auto SKU/Barcode & dropdown satuan | Terverifikasi | `[Diisi penguji]` | `[ ] Lulus  [ ] Gagal  [ ] Blocked` | |
| **TZP-UAT-03** | Konfigurasi produk multi-satuan | Terverifikasi | `[Diisi penguji]` | `[ ] Lulus  [ ] Gagal  [ ] Blocked` | |
| **TZP-UAT-04** | Validasi aturan harga & input invalid | Terverifikasi | `[Diisi penguji]` | `[ ] Lulus  [ ] Gagal  [ ] Blocked` | |
| **TZP-UAT-05** | Penyesuaian stok & modal konfirmasi kustom | Terverifikasi | `[Diisi penguji]` | `[ ] Lulus  [ ] Gagal  [ ] Blocked` | |
| **TZP-UAT-06** | Validasi batas stok negatif | Terverifikasi | `[Diisi penguji]` | `[ ] Lulus  [ ] Gagal  [ ] Blocked` | |
| **TZP-UAT-07** | Transaksi POS multi-satuan & tunai | Terverifikasi | `[Diisi penguji]` | `[ ] Lulus  [ ] Gagal  [ ] Blocked` | |
| **TZP-UAT-08** | Pembatasan stok habis & overselling POS | Terverifikasi | `[Diisi penguji]` | `[ ] Lulus  [ ] Gagal  [ ] Blocked` | |
| **TZP-UAT-09** | Penelusuran faktur & buku besar mutasi | Terverifikasi | `[Diisi penguji]` | `[ ] Lulus  [ ] Gagal  [ ] Blocked` | |
| **TZP-UAT-10** | Rekomendasi prioritas restock TOPSIS (Owner) | Terverifikasi | `[Diisi penguji]` | `[ ] Lulus  [ ] Gagal  [ ] Blocked` | |
| **TZP-UAT-11** | Penyesuaian bobot TOPSIS (Developer) | Terverifikasi | `[Diisi penguji]` | `[ ] Lulus  [ ] Gagal  [ ] Blocked` | |
| **TZP-UAT-12** | Grafik Tren & Frekuensi Keramaian (Owner) | Terverifikasi | `[Diisi penguji]` | `[ ] Lulus  [ ] Gagal  [ ] Blocked` | |
| **TZP-UAT-13** | Impor historis & ekspor CSV ML (Developer) | Terverifikasi | `[Diisi penguji]` | `[ ] Lulus  [ ] Gagal  [ ] Blocked` | |
| **TZP-UAT-14** | Pembatasan hak akses antar peran (RBAC) | Terverifikasi | `[Diisi penguji]` | `[ ] Lulus  [ ] Gagal  [ ] Blocked` | |
| **TZP-UAT-15** | Konfirmasi aman aksi destruktif & logout | Terverifikasi | `[Diisi penguji]` | `[ ] Lulus  [ ] Gagal  [ ] Blocked` | |

---

## 7. Rumus Perhitungan, Prioritas Defect, & Kriteria Keputusan UAT

### 7.1 Rumus Tingkat Kelulusan UAT
$$\text{Tingkat Kelulusan UAT} = \frac{\text{Jumlah Kasus Lulus}}{\text{Jumlah Kasus yang Dieksekusi}} \times 100\%$$

- Kasus berstatus **Blocked** (terhalang kendala lingkungan/prasyarat) **tidak boleh dihitung sebagai Lulus**, dikeluarkan dari penyebut kasus dieksekusi, dan wajib dilaporkan secara terpisah.
- Persentase kelulusan tinggi **tidak otomatis berarti sistem diterima** apabila terdapat satu atau lebih kegagalan pada proses inti / defect prioritas **Kritis** (misalnya salah hitung tagihan POS, stok tidak terpotong akurat, kebocoran hak akses, atau peringkat TOPSIS keliru).

### 7.2 Definisi Status & Prioritas Defect

| Kategori | Definisi |
|:---|:---|
| **Lulus** | Hasil aktual pengguna memenuhi seluruh kriteria penerimaan kasus uji. |
| **Gagal** | Hasil aktual tidak memenuhi kriteria penerimaan. |
| **Blocked** | Kasus tidak dapat dijalankan karena lingkungan/prasyarat bermasalah (bukan lulus). |
| **Kritis** | Menghambat proses inti transaksi/stok/SPK atau berisiko tinggi pada integritas dan keamanan data. |
| **Mayor** | Fungsi penting gagal, namun masih tersedia solusi sementara (*workaround*) terbatas. |
| **Minor** | Masalah tampilan/redaksi teks yang tidak menghambat alur kerja utama. |

### 7.3 Kriteria Keputusan Penerimaan

| Keputusan | Kondisi Penerimaan | Tindak Lanjut |
|:---|:---|:---|
| **Diterima** | Seluruh skenario kritis lulus, tidak ada defect **Kritis** maupun **Mayor** terbuka, dan pemilik proses menyetujui. | Penandatanganan Berita Acara UAT dan persiapan implementasi. |
| **Diterima Bersyarat** | Seluruh skenario inti lulus, hanya tersisa defect **Minor** yang terkendali dengan tenggat perbaikan disepakati. | Dokumentasikan syarat perbaikan, penanggung jawab, dan jadwal retest. |
| **Belum Diterima** | Terdapat alur inti yang gagal, defect **Kritis** terbuka, keluaran perhitungan salah, atau retest belum lulus. | Tim pengembang memperbaiki defect lalu melaksanakan UAT ulang (*retest*). |

---

## 8. Formulir Pencatatan Defect & Alur Retest

Jika selama pelaksanaan UAT bersama pengguna ditemukan ketidaksesuaian, catat menggunakan format berikut:

| Elemen | Isian Temuan |
|:---|:---|
| **ID Defect** | `[Contoh: BUG-TZP-001]` |
| **Kasus UAT Terkait** | `[Contoh: TZP-UAT-07]` |
| **Deskripsi Masalah** | `[Uraikan perbedaan hasil aktual terhadap kriteria penerimaan]` |
| **Dampak Operasional** | `[Jelaskan dampak terhadap kasir / stok / keputusan restock]` |
| **Prioritas** | `[Kritis / Mayor / Minor]` |
| **Bukti** | `[Tangkapan layar, nomor referensi nota, waktu, akun uji]` |
| **Tindak Lanjut & Status Retest** | `[Perbaikan pengembang -> Verifikasi QA -> Retest pengguna -> Ditutup/Terbuka]` |

---

## 9. Checklist Kesiapan Sebelum Pelaksanaan UAT

- [ ] Kebutuhan operasional dan ruang lingkup 15 kasus uji disetujui Pemilik Toko Ziedan Putra.
- [ ] Kriteria penerimaan dan ambang keputusan disepakati sebelum pengujian dimulai.
- [ ] Peserta uji mewakili peran nyata (`Pemilik`, `Manajer`, `Staf Kasir`, `Developer`).
- [ ] Versi aplikasi (`academic-toko-ziedan-putra`) dan lingkungan (`http://localhost:8081`) aktif sehat.
- [ ] Seluruh akun uji 4 peran dan hak aksesnya tersedia.
- [ ] Data uji (`Dataset B` + data simulasi multi-satuan) aman dan tidak membuka data pribadi sensitif.
- [ ] Skenario mencakup alur normal, input tidak valid, nilai batas, dan pembatasan hak akses.
- [ ] Formulir bukti tangkapan layar, defect, dan jadwal *retest* tersedia.

---

## 10. Ringkasan Laporan & Berita Acara Persetujuan (Sign-Off)

**Ringkasan Eksekusi UAT (Diisi Setelah Pelaksanaan):**
- Total Kasus Direncanakan: `15`
- Kasus Dieksekusi: `[ ... ]` | Lulus: `[ ... ]` | Gagal: `[ ... ]` | Blocked: `[ ... ]`
- Tingkat Kelulusan: `[ ... ]%`
- Defect Kritis Terbuka: `[ ... ]` | Mayor: `[ ... ]` | Minor: `[ ... ]`
- **Keputusan Akhir:** `[ ] Diterima`  `[ ] Diterima Bersyarat`  `[ ] Belum Diterima`
- **Catatan / Alasan Keputusan:** `................................................................`

| Peran | Nama Lengkap | Tanggal | Tanda Tangan |
|:---|:---|:---|:---|
| **Pemilik Proses (Pemilik Toko Ziedan Putra)** | `........................` | `..../..../2026` | `..................` |
| **Perwakilan Pengguna (Manajer / Staf Kasir)** | `........................` | `..../..../2026` | `..................` |
| **Koordinator UAT / Pengembang** | `........................` | `..../..../2026` | `..................` |

---

## 11. Referensi
1. ISTQB. *Certified Tester Foundation Level Syllabus* - Acceptance Testing.
2. ISO/IEC 25010:2023. *Systems and software engineering - Systems and software Quality Requirements and Evaluation (SQuaRE) - Product quality model*.
3. ISO 9241-11:2018. *Ergonomics of human-system interaction - Part 11: Usability: Definitions and concepts*.
4. Suhendra Anjar D. *Materi Pembelajaran Pengujian Kelayakan Sistem Informasi Menggunakan User Acceptance Testing (UAT)*. STIKOM El Rahma.
