# Pengujian Fungsional (Blackbox Testing) - Toko Ziedan Putra

**Judul Sistem:** Sistem Pendukung Keputusan Optimasi Persediaan Produk dan Restock pada Toko Ziedan Putra Berbasis Website Menggunakan Metode TOPSIS  
**Objek Pengujian:** Edisi Akademik `academic-toko-ziedan-putra`  
**Lingkungan Uji:** Docker Stack Lokal (`http://localhost:8081`, API NestJS + PostgreSQL 17 + Web React/Vite)  
**Tanggal Pembaruan:** 27 Desember 2026  
**Standar Acuan:** Pengujian Fungsional Black-Box (Equivalence Partitioning, Boundary Value Analysis, Decision Table, State Transition, Error Guessing) dengan konteks karakteristik *Functional Suitability* pada ISO/IEC 25010:2023  
**Data Uji:** Dataset B simulasi Toko Ziedan Putra (15 produk aktif, 2 supplier, 150 baris historis berlabel `SYNTHETIC`) + kasus uji terkontrol untuk foto produk, multi-satuan, dan dialog konfirmasi  

---

## 1. Ringkasan Laporan Hasil Pengujian Fungsional

| Total Test Case | Lulus (Valid / PASS) | Gagal (Tidak Valid / FAIL) | Persentase Kelulusan |
|:---:|:---:|:---:|:---:|
| **32** | **32** | **0** | **100,0%** |

> **Catatan Metodologi:** Seluruh 32 kasus uji (`TC-01` s.d. `TC-32`) diverifikasi langsung pada aplikasi berjalan (`http://localhost:8081`) dan didukung oleh pengujian otomatis unit test (`38/38` test `@optibiz/api` dan `73/73` test `@optibiz/web`). Pengujian fungsional ini membuktikan kesesuaian perilaku *input -> proses -> output* terhadap spesifikasi bisnis pada lingkup test case yang diuji, dan menjadi prasyarat sebelum pelaksanaan *User Acceptance Testing* (UAT) bersama pengguna Toko Ziedan Putra.

---

## 2. Penerapan Teknik Pengujian Black-Box

| Teknik Black-Box | Penerapan pada Sistem Toko Ziedan Putra | ID Kasus Uji Terkait |
|:---|:---|:---|
| **Equivalence Partitioning (EP)** | Partisi input valid vs tidak valid pada kredensial login, format gambar unggahan (`JPG/PNG/WebP` diterima; `SVG`/URL eksternal ditolak), dan validasi harga modal terhadap harga jual. | `TC-01`, `TC-02`, `TC-11` |
| **Boundary Value Analysis (BVA)** | Nilai batas jumlah pembelian POS (`0` ditolak, `1` diterima, batas stok `N` diterima, `N+1` ditolak), konversi multi-satuan (`1` ditolak, minimum `2` diterima), dan batas normalisasi bobot TOPSIS (`0,00` s.d. `0,50`). | `TC-12`, `TC-16`, `TC-20`, `TC-27` |
| **Decision Table** | Kombinasi aturan hak akses 4 peran (`DEVELOPER`, `OWNER`, `MANAGER`, `STAFF`) terhadap menu SPK TOPSIS, pengaturan bobot TOPSIS, Tren & Frekuensi, Impor Historis, dan Kasir POS. | `TC-23`, `TC-27`, `TC-30` |
| **State Transition** | Transisi siklus hidup batch Impor Historis (`STAGED -> MAPPED -> VALIDATED -> CONFIRMED`) tanpa regresi status, serta transisi modal Global Confirm Dialog (`Terbuka -> Batal/Escape/Backdrop` vs `Terbuka -> Konfirmasi`). | `TC-25`, `TC-26`, `TC-31`, `TC-32` |
| **Error Guessing** | Login kata sandi salah (HTTP 401), stok habis pada kasir POS, klik ganda submit penjualan (kunci idempotency), dan pencegahan ketidaksengajaan pada aksi destruktif (auto-fokus tombol Batal). | `TC-02`, `TC-19`, `TC-20`, `TC-32` |

---

## 3. Hasil Pengujian Black-Box per Modul

### Modul 1: Autentikasi & Keamanan Sesi

| ID | Komponen yang Diuji | Tampilan Aplikasi | Aktivitas | Hasil yang Diharapkan | Kesimpulan |
|:---:|:---|:---:|:---|:---|:---:|
| **TC-01** | **Melakukan Login (Kredensial Valid)** | ![TC-01 Login Valid](./blackbox_screenshots/bb_01_login_valid.png) | Memasukkan email pemilik (`pemilik@tokoziedanputra.id`) dan kata sandi valid pada halaman `/login`, lalu menekan tombol "Masuk". | Sistem memvalidasi kredensial (Argon2id), menerbitkan cookie sesi `HttpOnly` & token CSRF, lalu mengarahkan pengguna langsung ke halaman Dashboard Toko Ziedan Putra. | **[✓] Valid**<br>[ ] Tidak Valid |
| **TC-02** | **Penolakan Login (Kredensial Tidak Valid)** | ![TC-02 Login Invalid](./blackbox_screenshots/bb_02_login_invalid.png) | Memasukkan email terdaftar dengan kata sandi yang salah pada form masuk, lalu menekan tombol "Masuk". | Sistem menolak akses (HTTP 401), menampilkan notifikasi kesalahan aman beserta kode referensi `requestId` tanpa membocorkan apakah email terdaftar atau tidak. | **[✓] Valid**<br>[ ] Tidak Valid |
| **TC-03** | **Keluar Akun (Logout) & Invalidasi Sesi** | ![TC-03 Logout](./blackbox_screenshots/bb_03_logout.png) | Menekan tombol ikon "Keluar akun" pada bagian kanan atas bilah navigasi (topbar). | Sistem mencabut sesi di sisi server, menghapus cookie sesi browser, membersihkan cache klien, dan mengarahkan pengguna kembali ke halaman `/login`. | **[✓] Valid**<br>[ ] Tidak Valid |

---

### Modul 2: Dashboard Operasional

| ID | Komponen yang Diuji | Tampilan Aplikasi | Aktivitas | Hasil yang Diharapkan | Kesimpulan |
|:---:|:---|:---:|:---|:---|:---:|
| **TC-04** | **Menampilkan Ringkasan KPI & Kondisi Stok Fisik** | ![TC-04 Dashboard KPI](./blackbox_screenshots/bb_04_dashboard_kpi.png) | Mengakses halaman Dashboard utama setelah login ke ruang kerja Toko Ziedan Putra. | Sistem menampilkan 4 kartu KPI real-time (Total Produk, Stok Kritis/Menipis, Penjualan Hari Ini, Cabang Toko), ringkasan penjualan 7 hari, dan proporsi kondisi stok fisik. | **[✓] Valid**<br>[ ] Tidak Valid |
| **TC-05** | **Daftar Penjualan Terbaru & Pintasan Aksi Cepat** | ![TC-05 Dashboard Aksi Cepat](./blackbox_screenshots/bb_05_dashboard_aksicepat.png) | Menggulir halaman Dashboard ke bagian bawah untuk memeriksa panel Peringatan Stok Kritis, Penjualan Terbaru, dan Aksi Cepat. | Sidebar tetap terkunci penuh (*fixed*), daftar transaksi terbaru tampil lengkap dengan nominal rupiah, dan pintasan Aksi Cepat mengarah ke modul operasional terkait. | **[✓] Valid**<br>[ ] Tidak Valid |

---

### Modul 3: Manajemen Toko & Cabang

| ID | Komponen yang Diuji | Tampilan Aplikasi | Aktivitas | Hasil yang Diharapkan | Kesimpulan |
|:---:|:---|:---:|:---|:---|:---:|
| **TC-06** | **Menampilkan & Memfilter Daftar Cabang Toko** | ![TC-06 Daftar Toko](./blackbox_screenshots/bb_06_toko_list.png) | Membuka menu "Toko" pada sidebar dan memeriksa daftar cabang aktif beserta filter status (Semua, Aktif, Nonaktif). | Sistem menampilkan daftar toko milik Toko Ziedan Putra (`Toko Ziedan Putra Utama`, kode `TZP-01`, zona `Asia/Jakarta`, status Aktif) beserta kartu ringkasan jumlah toko. | **[✓] Valid**<br>[ ] Tidak Valid |
| **TC-07** | **Membuka Formulir Tambah Cabang Toko** | ![TC-07 Tambah Toko](./blackbox_screenshots/bb_07_toko_tambah_drawer.png) | Menekan tombol "+ Tambah toko" di kanan atas halaman Kelola Toko. | Drawer formulir penambahan toko muncul dengan kolom Kode toko, Nama, Alamat lengkap, dan Zona waktu bawaan `Asia/Jakarta` siap divalidasi. | **[✓] Valid**<br>[ ] Tidak Valid |

---

### Modul 4: Manajemen Kategori, Produk, Foto, Auto SKU/Barcode & Multi-Satuan

| ID | Komponen yang Diuji | Tampilan Aplikasi | Aktivitas | Hasil yang Diharapkan | Kesimpulan |
|:---:|:---|:---:|:---|:---|:---:|
| **TC-08** | **Menampilkan & Mencari Katalog Master Produk** | ![TC-08 Katalog Produk](./blackbox_screenshots/bb_08_produk_list.png) | Membuka menu "Kategori & Produk" pada tab Produk untuk melihat daftar SKU, harga jual, pencarian, dan pengurutan. | Sistem memuat seluruh 15 SKU aktif katalog produk Dataset B lengkap dengan kode SKU, satuan, harga jual rupiah, status Aktif, serta tombol Edit dan Nonaktifkan. | **[✓] Valid**<br>[ ] Tidak Valid |
| **TC-09** | **Mengelola Master Kategori Produk** | ![TC-09 Master Kategori](./blackbox_screenshots/bb_09_kategori_list.png) | Berpindah ke tab "Kategori" pada halaman Kategori & Produk. | Sistem menampilkan master kategori produk Toko Ziedan Putra (Rokok, Biskuit, Bumbu, Makanan, Minuman, Perawatan, dll.) dengan tombol "+ Tambah kategori". | **[✓] Valid**<br>[ ] Tidak Valid |
| **TC-10** | **Melihat Detail Produk & Tautan Supplier Pilihan** | ![TC-10 Detail Produk](./blackbox_screenshots/bb_10_produk_detail_supplier.png) | Mengklik salah satu nama produk pada tabel katalog untuk membuka halaman Detail Produk. | Sistem menampilkan informasi SKU, harga jual, status aktif, informasi multi-satuan (bila ada), serta tabel Supplier terhubung beserta lead time (hari) dan penanda Supplier pilihan tunggal. | **[✓] Valid**<br>[ ] Tidak Valid |
| **TC-11** | **Unggah Foto Produk, SKU & Barcode Otomatis, serta Dropdown Satuan** | ![TC-11 Foto Produk dan Auto SKU](./blackbox_screenshots/bb_26_produk_foto_autosku.png) | Membuka drawer "+ Tambah produk", mengunggah foto JPG/PNG/WebP, memilih satuan dari dropdown (`Liter (L)`), mengisi nama & harga tanpa mengisi SKU/Barcode, lalu menyimpan. | Foto dikompresi otomatis dan tampil di pratinjau/tabel/POS; SKU (`TZP-P###`) dan Barcode EAN-13 valid (`8992026#####C`) terisi otomatis oleh server; input non-gambar atau SVG ditolak. | **[✓] Valid**<br>[ ] Tidak Valid |
| **TC-12** | **Konfigurasi Multi-Satuan / Konversi Eceran Produk** | ![TC-12 Multi Satuan Produk](./blackbox_screenshots/bb_27_produk_multisatuan.png) | Pada drawer produk, memilih satuan dasar `Batang` (Rp 2.500), menekan "+ Tambah Satuan", lalu mengisi `Bungkus` dengan isi konversi `16` batang dan harga jual `Rp 38.000`, kemudian menyimpan. | Sistem menyimpan konversi `ProductUnit` (menolak konversi < 2 atau duplikat satuan dasar) dan menampilkan ringkasan `1 bungkus = 16 batang (Rp 38.000)` pada produk. | **[✓] Valid**<br>[ ] Tidak Valid |

---

### Modul 5: Manajemen Supplier

| ID | Komponen yang Diuji | Tampilan Aplikasi | Aktivitas | Hasil yang Diharapkan | Kesimpulan |
|:---:|:---|:---:|:---|:---|:---:|
| **TC-13** | **Menampilkan Direktori Mitra Supplier** | ![TC-13 Daftar Supplier](./blackbox_screenshots/bb_11_supplier_list.png) | Membuka menu "Supplier" pada sidebar operasional. | Sistem menampilkan daftar pemasok aktif (Supplier Cepat & Supplier Lambat Dataset B) beserta kontak person, nomor telepon, dan status aktif. | **[✓] Valid**<br>[ ] Tidak Valid |
| **TC-14** | **Membuka Formulir Tambah Supplier & Lead Time** | ![TC-14 Tambah Supplier](./blackbox_screenshots/bb_12_supplier_tambah_drawer.png) | Menekan tombol "+ Tambah supplier" di pojok kanan atas halaman Supplier. | Drawer formulir tambah supplier tampil dengan input Nama, Kontak Person, No. Telepon, Email, Alamat, serta Lead time (hari) yang dipakai pada perhitungan kriteria C6 TOPSIS. | **[✓] Valid**<br>[ ] Tidak Valid |

---

### Modul 6: Manajemen Inventori & Buku Besar Mutasi Stok

| ID | Komponen yang Diuji | Tampilan Aplikasi | Aktivitas | Hasil yang Diharapkan | Kesimpulan |
|:---:|:---|:---:|:---|:---|:---:|
| **TC-15** | **Pemantauan Saldo Persediaan Fisik Real-Time** | ![TC-15 Saldo Inventori](./blackbox_screenshots/bb_13_inventori_saldo.png) | Membuka menu "Saldo Inventori" untuk memeriksa kuantitas stok fisik tiap SKU dan panel riwayat mutasi terbaru. | Sistem menampilkan 4 kartu ringkasan (Total SKU, Total Unit Fisik, Stok Menipis <= 10, Stok Habis), tabel saldo stok per produk, dan panel riwayat pergerakan kronologis tanpa terpotong. | **[✓] Valid**<br>[ ] Tidak Valid |
| **TC-16** | **Dialog Penyesuaian Stok & Validasi Batas Stok Negatif** | ![TC-16 Penyesuaian Stok](./blackbox_screenshots/bb_14_inventori_adjust_modal.png) | Menekan tombol "Sesuaikan stok" pada produk, menguji input pengurangan melebihi stok dan input valid beserta alasan wajib. | Sistem memblokir penyesuaian yang menyebabkan stok negatif atau nol tanpa perubahan, serta meminta konfirmasi Custom Confirm Dialog sebelum mencatat mutasi permanen. | **[✓] Valid**<br>[ ] Tidak Valid |
| **TC-17** | **Menampilkan Buku Besar Pergerakan Stok (Immutable Ledger)** | ![TC-17 Buku Besar Mutasi](./blackbox_screenshots/bb_15_mutasi_buku_besar.png) | Membuka menu "Pergerakan Stok" pada sidebar untuk memeriksa riwayat mutasi permanen. | Sistem menampilkan lencana "Buku Besar Otoritatif", 4 kartu KPI (Total Mutasi, Mutasi Masuk, Mutasi Keluar, Integritas Audit), filter pencarian, dan tabel riwayat hanya-baca. | **[✓] Valid**<br>[ ] Tidak Valid |

---

### Modul 7: Manajemen Penjualan & Kasir POS Standalone (Multi-Satuan)

| ID | Komponen yang Diuji | Tampilan Aplikasi | Aktivitas | Hasil yang Diharapkan | Kesimpulan |
|:---:|:---|:---:|:---|:---|:---:|
| **TC-18** | **Menampilkan Riwayat Penjualan & Panel Detail Nota** | ![TC-18 Riwayat Penjualan](./blackbox_screenshots/bb_16_penjualan_riwayat.png) | Membuka menu "Riwayat Penjualan" dan memilih salah satu transaksi pada tabel daftar penjualan. | Sistem menampilkan seluruh nota transaksi penjualan dengan nomor referensi unik, kasir, jumlah item, total rupiah, serta panel ringkasan transaksi di sisi kanan. | **[✓] Valid**<br>[ ] Tidak Valid |
| **TC-19** | **Antarmuka Catat Penjualan dengan Kunci Idempotency** | ![TC-19 Catat Penjualan](./blackbox_screenshots/bb_17_penjualan_buat_pos.png) | Membuka halaman pencatatan penjualan, memilih toko aktif, menambahkan item stok tersedia, dan menguji klik konfirmasi transaksi. | Sistem memuat produk berstok aktif, menghitung pratinjau subtotal, menampilkan dialog konfirmasi, dan mencegah duplikasi transaksi lewat kunci idempotency UUIDv4. | **[✓] Valid**<br>[ ] Tidak Valid |
| **TC-20** | **Kasir POS Standalone: Transaksi Campuran Multi-Satuan & Pembayaran Tunai** | ![TC-20 POS Multi Satuan](./blackbox_screenshots/bb_28_pos_standalone_multisatuan.png) | Membuka menu "Buka Kasir (POS)" (`/pos/toko-ziedan-putra`), memilih `1 bungkus` (16 batang = Rp 38.000) dan `3 batang` (Rp 7.500) dari produk bersisa stok `50 batang`, lalu membayar Tunai Rp 50.000. | Keranjang menampilkan indikator `Potong stok: 16 batang`, server memvalidasi total `Rp 45.500`, menghitung kembalian `Rp 4.500`, dan mengurangi saldo stok tepat menjadi `31 batang` (`50 - 19`). | **[✓] Valid**<br>[ ] Tidak Valid |
| **TC-21** | **Detail Faktur Penjualan & Rincian Konversi Satuan** | ![TC-21 Faktur Multi Satuan](./blackbox_screenshots/bb_29_faktur_multisatuan.png) | Mengklik "Lihat Faktur" setelah checkout POS atau membuka detail transaksi pada Riwayat Penjualan. | Sistem menampilkan metode bayar (`Tunai / QRIS`), uang diterima, kembalian, jumlah terjual per satuan (`3 batang` dan `1 bungkus`), serta catatan `Potong stok: 16 unit dasar` secara permanen. | **[✓] Valid**<br>[ ] Tidak Valid |

---

### Modul 8: Manajemen Profil Usaha, Hak Akses (RBAC) & Log Audit

| ID | Komponen yang Diuji | Tampilan Aplikasi | Aktivitas | Hasil yang Diharapkan | Kesimpulan |
|:---:|:---|:---:|:---|:---|:---:|
| **TC-22** | **Pengaturan Profil Usaha Toko Ziedan Putra** | ![TC-22 Profil Usaha](./blackbox_screenshots/bb_19_profil_usaha.png) | Membuka menu "Profil Toko Usaha" pada kelompok Pengaturan di sidebar. | Sistem menampilkan formulir identitas usaha Toko Ziedan Putra (Nama, slug `toko-ziedan-putra`, Zona waktu `Asia/Jakarta`, Mata uang `IDR`) beserta tombol simpan. | **[✓] Valid**<br>[ ] Tidak Valid |
| **TC-23** | **Daftar Anggota, Pemisahan Hak Akses 4 Peran (RBAC) & Log Audit** | ![TC-23 Anggota dan RBAC](./blackbox_screenshots/bb_20_anggota_rbac.png) | Membuka menu "Anggota & Peran" untuk meninjau akun `DEVELOPER`, `OWNER`, `MANAGER`, `STAFF`, matriks hak akses, dan tab Log Audit. | Sistem menampilkan 4 peran terpisah: `DEVELOPER` dapat mengatur bobot TOPSIS & ekspor dataset ML; `OWNER` melihat SPK & Tren tanpa kontrol ML/bobot; `MANAGER` dan `STAFF` dibatasi dari menu Analisis & Keputusan (HTTP 403 di API). | **[✓] Valid**<br>[ ] Tidak Valid |

---

### Modul 9: Historical Data Import & Data Quality Pipeline

| ID | Komponen yang Diuji | Tampilan Aplikasi | Aktivitas | Hasil yang Diharapkan | Kesimpulan |
|:---:|:---|:---:|:---|:---|:---:|
| **TC-24** | **Dashboard Riwayat & Validitas Dataset Historis** | ![TC-24 Impor Riwayat](./blackbox_screenshots/bb_21_impor_riwayat.png) | Membuka menu "Impor Historis" pada kelompok Analisis & Keputusan. | Sistem menampilkan 4 KPI (Total Batch, 150 Baris Valid, 0 Perlu Perbaikan, Validitas 100,0%), banner isolasi staging (tidak mengubah stok operasional), dan daftar batch berlabel `SYNTHETIC`. | **[✓] Valid**<br>[ ] Tidak Valid |
| **TC-25** | **Tinjau Detail Batch, Transisi Status & Perlindungan Status Confirmed** | ![TC-25 Impor Detail](./blackbox_screenshots/bb_22_impor_detail.png) | Mengklik berkas `dataset_b_toko_ziedan_putra_simulasi.csv` pada tabel riwayat batch. | Halaman Tinjau Dataset menampilkan metadata 4-kolom, lencana "Telah dikonfirmasi", tabel baris tervalidasi, serta menjaga status `CONFIRMED` agar tidak mengalami regresi menjadi `EXPIRED`. | **[✓] Valid**<br>[ ] Tidak Valid |

---

### Modul 10: Decision Support System (SPK Metode TOPSIS) & Analitik Tren Penjualan

| ID | Komponen yang Diuji | Tampilan Aplikasi | Aktivitas | Hasil yang Diharapkan | Kesimpulan |
|:---:|:---|:---:|:---|:---|:---:|
| **TC-26** | **Pengaturan 7 Bobot Kriteria TOPSIS (Khusus Developer)** | ![TC-26 Bobot TOPSIS](./blackbox_screenshots/bb_23_spk_bobot_kriteria.png) | Login sebagai Developer, membuka menu "Decision Support (SPK)", lalu menekan tombol "Atur Bobot Kriteria". | Panel penyesuaian sensitivitas 7 kriteria (`C1` s.d. `C7`) terbuka dengan normalisasi otomatis ke 100%; pada akun Pemilik (Owner), tombol pengaturan bobot disembunyikan sesuai hak akses. | **[✓] Valid**<br>[ ] Tidak Valid |
| **TC-27** | **Perangkingan Prioritas Restock & Diagram Proporsi Bobot** | ![TC-27 Peringkat TOPSIS](./blackbox_screenshots/bb_24_spk_peringkat_grafik.png) | Meninjau tabel Peringkat Alternatif dan diagram donat Bobot Penilaian Aktif pada halaman SPK TOPSIS. | Sistem mengurutkan 15 produk Dataset B secara monoton turun berdasarkan nilai preferensi `Vi` (0,000 s.d. 1,000), menghitung hanya supplier aktif untuk `C6/C7`, dan menampilkan diagram donat 100% rapi tanpa terpotong. | **[✓] Valid**<br>[ ] Tidak Valid |
| **TC-28** | **Matriks Ternormalisasi, Benefit vs Cost & Kesimpulan Rekomendasi** | ![TC-28 Matriks TOPSIS](./blackbox_screenshots/bb_25_spk_matriks_rekomendasi.png) | Menggulir halaman SPK TOPSIS ke bawah untuk memeriksa detail perhitungan dan kesimpulan rekomendasi. | Sistem menampilkan grafik perbandingan skor, Matriks Ternormalisasi (0-1), tabel Kriteria Benefit vs Cost, dan rekomendasi pengadaan bersifat *advisory*. | **[✓] Valid**<br>[ ] Tidak Valid |
| **TC-29** | **Grafik Tren Penjualan (Harian/Mingguan/Bulanan) & Keramaian per Jam/Hari/Minggu** | ![TC-29 Grafik Tren dan Frekuensi](./blackbox_screenshots/bb_30_analitik_tren_frekuensi.png) | Membuka menu "Tren & Frekuensi", menguji tab `Per Hari`, `Per Minggu`, `Per Bulan`, mode `Jam Aktif Saja` vs `Semua 24 Jam`, serta indikator warna merah/kuning/hijau. | Batang grafik tampil rapat bersebelahan dengan skala sumbu Y, garis rata-rata putus-putus, indikator warna (Hijau >= 70%, Kuning 35-69%, Merah < 35%), dan kotak "Kesimpulan untuk Pemilik"; tombol ekspor CSV ML hanya tampil untuk akun Developer. | **[✓] Valid**<br>[ ] Tidak Valid |

---

### Modul 11: Komponen Antarmuka Global (Custom Confirm Dialog)

| ID | Komponen yang Diuji | Tampilan Aplikasi | Aktivitas | Hasil yang Diharapkan | Kesimpulan |
|:---:|:---|:---:|:---|:---|:---:|
| **TC-30** | **Dialog Konfirmasi Varian Peringatan (`warning`), Scroll Lock & Batal via Escape/Backdrop** | ![TC-30 Confirm Dialog Warning](./blackbox_screenshots/bb_31_confirm_dialog_warning.png) | Menekan tombol "Nonaktifkan" pada daftar produk di layar desktop & mobile, lalu menekan tombol `Escape` atau mengklik area backdrop gelap. | Modal kustom varian `warning` (ikon & tombol amber) menggantikan `window.confirm()`, mengunci scroll body (`overflow: hidden`), menutup halus saat `Escape`/backdrop diklik, dan membatalkan aksi (`false`). | **[✓] Valid**<br>[ ] Tidak Valid |
| **TC-31** | **Dialog Konfirmasi Varian Destruktif (`danger`) & Auto-Fokus Aman** | ![TC-31 Confirm Dialog Danger](./blackbox_screenshots/bb_32_confirm_dialog_danger.png) | Pada halaman Anggota & Peran, menekan tombol "Nonaktifkan" akses anggota untuk memicu dialog destruktif. | Modal kustom varian `danger` (ikon & tombol merah `rose-600`) muncul dan otomatis mengarahkan fokus keyboard ke tombol "Batal" untuk mencegah konfirmasi tidak disengaja. | **[✓] Valid**<br>[ ] Tidak Valid |
| **TC-32** | **Konfirmasi Penjualan & Antrean Promise Asynchronous (`useConfirm`)** | ![TC-32 Faktur Terkonfirmasi](./blackbox_screenshots/bb_18_penjualan_faktur_detail.png) | Mengonfirmasi pencatatan penjualan melalui modal varian `primary` (`#00897b`) dan menguji antrean dua pemanggilan `confirm()` secara berurutan. | Dialog mengembalikan Promise `true` saat tombol konfirmasi diklik, meneruskan transaksi ke server secara idempoten, dan menyelesaikan antrean modal secara berurutan tanpa error console. | **[✓] Valid**<br>[ ] Tidak Valid |

---

## 4. Riwayat Temuan Defect & Status Regression Test (Tahap Pra-UAT)

Seluruh cacat logika bisnis dan UI yang ditemukan selama audit internal pengembangan telah diperbaiki dan diverifikasi ulang (*regression test*):

| ID Defect | Kasus / Area Terkait | Severity | Keterangan Temuan | Status Akhir |
|:---:|:---|:---:|:---|:---:|
| **BUG-01** | `TC-11` (Master Produk) | Major | Harga jual bernilai 0 atau harga modal melebihi harga jual sebelumnya lolos validasi layanan katalog. | **Ditutup (Lulus Retest)** |
| **BUG-02** | `TC-10` & `TC-27` (Supplier & SPK) | Major | Lebih dari satu supplier dapat ditandai `isPreferred` sekaligus dan supplier nonaktif sempat terbaca pada kriteria C6/C7. | **Ditutup (Lulus Retest)** |
| **BUG-03** | `TC-25` (Impor Historis) | Major | Batch berstatus `CONFIRMED` berpotensi mengalami regresi status ke `EXPIRED`. | **Ditutup (Lulus Retest)** |
| **BUG-04** | `TC-27` & `TC-15` (UI Layout) | Minor | Kartu diagram donat bobot TOPSIS dan panel riwayat pergerakan stok sempat terpotong di tepi kanan; celah bawah pada modal overlay Tailwind v4. | **Ditutup (Lulus Retest)** |
| **BUG-05** | `TC-29` (Grafik Batang) | Minor | Jarak antar batang pada tampilan Per Minggu dan Per Bulan terlalu renggang sehingga perbandingan tinggi kurang jelas bagi pemilik. | **Ditutup (Lulus Retest)** |

**Keputusan Pengujian Fungsional:** Seluruh 32 test case Blackbox dinyatakan **Valid (100,0%)** dan tidak terdapat defect terbuka. Sistem siap dilanjutkan ke tahap **User Acceptance Testing (UAT)** dan **System Usability Scale (SUS)** bersama pengguna Toko Ziedan Putra.
