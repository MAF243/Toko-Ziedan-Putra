# Pengujian Fungsional (Blackbox Testing) — 10 Modul Toko Ziedan Putra

**Judul Sistem:** Sistem Pendukung Keputusan Optimasi Persediaan Produk dan Restock pada Toko Ziedan Putra Berbasis Website Menggunakan Metode TOPSIS  
**Lingkungan Uji:** Edisi Akademik Toko Ziedan Putra (`http://localhost:8081`)  
**Total Modul Diuji:** 10 Modul (25 Skenario Blackbox)  
**Hasil Pengujian:** **25 / 25 Valid (100%)**  
**Catatan Data:** Menggunakan data simulasi Dataset B (15 produk, 2 supplier, 150 baris historis berlabel `SYNTHETIC`).

---

## Modul 1: Autentikasi & Keamanan Sesi

| No | Komponen yang Diuji | Tampilan Aplikasi | Aktivitas | Hasil yang Diharapkan | Kesimpulan |
|:---:|:---|:---:|:---|:---|:---:|
| **1** | **Melakukan Login (Kredensial Valid)** | ![Melakukan Login (Kredensial Valid)](./blackbox_screenshots/bb_01_login_valid.png) | Memasukkan email pemilik (pemilik@tokoziedanputra.id) dan kata sandi yang valid pada halaman masuk Toko Ziedan Putra, lalu menekan tombol "Masuk". | Sistem memvalidasi kredensial (Argon2id), menerbitkan cookie sesi HttpOnly & token CSRF, serta mengarahkan pengguna langsung ke halaman Dashboard Toko Ziedan Putra. | **[✓] Valid**<br>[ ] Tidak Valid |
| **2** | **Penolakan Login (Kredensial Tidak Valid)** | ![Penolakan Login (Kredensial Tidak Valid)](./blackbox_screenshots/bb_02_login_invalid.png) | Memasukkan email terdaftar dengan kata sandi yang salah pada form masuk, lalu menekan tombol "Masuk". | Sistem menolak akses (HTTP 401), menampilkan notifikasi kesalahan yang aman beserta kode referensi requestId tanpa membocorkan status keberadaan email. | **[✓] Valid**<br>[ ] Tidak Valid |
| **3** | **Keluar Akun (Logout) & Invalidasi Sesi** | ![Keluar Akun (Logout) & Invalidasi Sesi](./blackbox_screenshots/bb_03_logout.png) | Menekan tombol ikon "Keluar akun" pada bagian kanan atas bilah navigasi (topbar). | Sistem mencabut sesi di sisi server, menghapus cookie sesi browser, membersihkan cache sesi, dan mengarahkan pengguna kembali ke halaman /login. | **[✓] Valid**<br>[ ] Tidak Valid |

---

## Modul 2: Dashboard Operasional

| No | Komponen yang Diuji | Tampilan Aplikasi | Aktivitas | Hasil yang Diharapkan | Kesimpulan |
|:---:|:---|:---:|:---|:---|:---:|
| **1** | **Menampilkan Ringkasan KPI & Kondisi Stok Fisik** | ![Menampilkan Ringkasan KPI & Kondisi Stok Fisik](./blackbox_screenshots/bb_04_dashboard_kpi.png) | Mengakses halaman Dashboard utama setelah login ke ruang kerja Toko Ziedan Putra. | Sistem menampilkan 4 kartu KPI real-time (Total Produk 15 SKU, Stok Kritis/Menipis, Penjualan Hari Ini, Cabang Toko), ringkasan penjualan 7 hari, dan grafik kondisi stok fisik. | **[✓] Valid**<br>[ ] Tidak Valid |
| **2** | **Daftar Penjualan Terbaru & Pintasan Aksi Cepat** | ![Daftar Penjualan Terbaru & Pintasan Aksi Cepat](./blackbox_screenshots/bb_05_dashboard_aksicepat.png) | Menggulir halaman Dashboard ke bagian bawah untuk memeriksa panel Peringatan Stok Kritis, Penjualan Terbaru, dan Aksi Cepat. | Sidebar tetap terkunci penuh (fixed), daftar transaksi terbaru tampil lengkap dengan nominal rupiah, dan tombol Aksi Cepat mengarah ke modul operasional terkait. | **[✓] Valid**<br>[ ] Tidak Valid |

---

## Modul 3: Manajemen Toko & Cabang

| No | Komponen yang Diuji | Tampilan Aplikasi | Aktivitas | Hasil yang Diharapkan | Kesimpulan |
|:---:|:---|:---:|:---|:---|:---:|
| **1** | **Menampilkan & Memfilter Daftar Cabang Toko** | ![Menampilkan & Memfilter Daftar Cabang Toko](./blackbox_screenshots/bb_06_toko_list.png) | Membuka menu "Toko" pada sidebar dan memeriksa daftar cabang aktif beserta filter status (Semua, Aktif, Nonaktif). | Sistem menampilkan daftar toko milik Toko Ziedan Putra (Toko Ziedan Putra Utama, kode TZP-01, zona Asia/Jakarta, status Aktif) beserta kartu ringkasan jumlah toko. | **[✓] Valid**<br>[ ] Tidak Valid |
| **2** | **Membuka Formulir Tambah Cabang Toko** | ![Membuka Formulir Tambah Cabang Toko](./blackbox_screenshots/bb_07_toko_tambah_drawer.png) | Menekan tombol "+ Tambah toko" di kanan atas halaman Kelola Toko. | Drawer formulir penambahan toko muncul dengan kolom Kode toko, Nama, Alamat lengkap, dan Zona waktu bawaan Asia/Jakarta siap divalidasi. | **[✓] Valid**<br>[ ] Tidak Valid |

---

## Modul 4: Manajemen Kategori & Produk

| No | Komponen yang Diuji | Tampilan Aplikasi | Aktivitas | Hasil yang Diharapkan | Kesimpulan |
|:---:|:---|:---:|:---|:---|:---:|
| **1** | **Menampilkan & Mencari Katalog Master Produk** | ![Menampilkan & Mencari Katalog Master Produk](./blackbox_screenshots/bb_08_produk_list.png) | Membuka menu "Kategori & Produk" pada tab Produk untuk melihat daftar SKU, harga jual, dan kontrol pencarian/pengurutan. | Sistem memuat seluruh 15 SKU katalog produk simulasi Dataset B lengkap dengan kode SKU, harga jual rupiah, status Aktif, serta tombol Edit dan Nonaktifkan. | **[✓] Valid**<br>[ ] Tidak Valid |
| **2** | **Mengelola Master Kategori Produk** | ![Mengelola Master Kategori Produk](./blackbox_screenshots/bb_09_kategori_list.png) | Berpindah ke tab "Kategori" pada halaman Kategori & Produk. | Sistem menampilkan 9 master kategori produk Toko Ziedan Putra (Rokok, Sembako, Bumbu, Makanan, Minuman, dll.) dengan header kolom "Kategori" dan tombol "+ Tambah kategori". | **[✓] Valid**<br>[ ] Tidak Valid |
| **3** | **Melihat Detail Produk & Tautan Supplier Pilihan** | ![Melihat Detail Produk & Tautan Supplier Pilihan](./blackbox_screenshots/bb_10_produk_detail_supplier.png) | Mengklik salah satu nama produk pada tabel katalog untuk membuka halaman Detail Produk. | Sistem menampilkan informasi SKU, harga jual, status aktif, serta tabel Supplier produk yang terhubung beserta lead time (hari), biaya pasok, dan tanda Supplier pilihan. | **[✓] Valid**<br>[ ] Tidak Valid |

---

## Modul 5: Manajemen Supplier

| No | Komponen yang Diuji | Tampilan Aplikasi | Aktivitas | Hasil yang Diharapkan | Kesimpulan |
|:---:|:---|:---:|:---|:---|:---:|
| **1** | **Menampilkan Direktori Mitra Supplier** | ![Menampilkan Direktori Mitra Supplier](./blackbox_screenshots/bb_11_supplier_list.png) | Membuka menu "Supplier" pada sidebar operasional. | Sistem menampilkan daftar pemasok aktif (Supplier Cepat & Supplier Lambat SIMULASI Dataset B) dengan header kolom "Supplier", kontak person, nomor telepon, dan status. | **[✓] Valid**<br>[ ] Tidak Valid |
| **2** | **Membuka Formulir Tambah Supplier & Lead Time** | ![Membuka Formulir Tambah Supplier & Lead Time](./blackbox_screenshots/bb_12_supplier_tambah_drawer.png) | Menekan tombol "+ Tambah supplier" di pojok kanan atas halaman Supplier. | Drawer formulir tambah supplier tampil dengan input Nama, Kontak Person, No. Telepon, Email, Alamat, serta Lead time (hari) yang dipakai pada perhitungan kriteria C6 TOPSIS. | **[✓] Valid**<br>[ ] Tidak Valid |

---

## Modul 6: Manajemen Inventori & Buku Besar Mutasi Stok

| No | Komponen yang Diuji | Tampilan Aplikasi | Aktivitas | Hasil yang Diharapkan | Kesimpulan |
|:---:|:---|:---:|:---|:---|:---:|
| **1** | **Pemantauan Saldo Persediaan Fisik Real-Time** | ![Pemantauan Saldo Persediaan Fisik Real-Time](./blackbox_screenshots/bb_13_inventori_saldo.png) | Membuka menu "Saldo Inventori" untuk memeriksa kuantitas stok fisik tiap SKU dan panel riwayat mutasi terbaru. | Sistem menampilkan 4 kartu ringkasan (Total SKU, Total Unit Fisik, Stok Menipis, Stok Habis), tabel saldo stok per produk, dan panel riwayat pergerakan kronologis. | **[✓] Valid**<br>[ ] Tidak Valid |
| **2** | **Membuka Dialog Penyesuaian Stok dengan Alasan Wajib** | ![Membuka Dialog Penyesuaian Stok dengan Alasan Wajib](./blackbox_screenshots/bb_14_inventori_adjust_modal.png) | Menekan tombol "Sesuaikan stok" pada salah satu baris produk di tabel Saldo Inventori. | Modal penyesuaian stok terbuka menampilkan stok saat ini, input perubahan jumlah (+/-), serta kolom alasan wajib agar setiap koreksi terekam ke buku besar audit. | **[✓] Valid**<br>[ ] Tidak Valid |
| **3** | **Menampilkan Buku Besar Pergerakan Stok (Immutable Ledger)** | ![Menampilkan Buku Besar Pergerakan Stok (Immutable Ledger)](./blackbox_screenshots/bb_15_mutasi_buku_besar.png) | Membuka menu "Pergerakan Stok" pada sidebar untuk memeriksa riwayat mutasi permanen. | Sistem menampilkan lencana "Buku Besar Otoritatif", 4 kartu KPI (Total Mutasi, Mutasi Masuk, Mutasi Keluar, Integritas Audit 100%), filter pencarian, dan tabel riwayat hanya-baca. | **[✓] Valid**<br>[ ] Tidak Valid |

---

## Modul 7: Manajemen Penjualan (Kasir POS)

| No | Komponen yang Diuji | Tampilan Aplikasi | Aktivitas | Hasil yang Diharapkan | Kesimpulan |
|:---:|:---|:---:|:---|:---|:---:|
| **1** | **Menampilkan Riwayat Penjualan & Panel Detail Nota** | ![Menampilkan Riwayat Penjualan & Panel Detail Nota](./blackbox_screenshots/bb_16_penjualan_riwayat.png) | Membuka menu "Penjualan" dan memilih salah satu transaksi pada tabel Daftar Penjualan. | Sistem menampilkan daftar seluruh nota transaksi penjualan dengan nomor referensi unik, kasir, jumlah item, total rupiah, serta panel Detail Penjualan di sisi kanan. | **[✓] Valid**<br>[ ] Tidak Valid |
| **2** | **Antarmuka Catat Penjualan Kasir (POS)** | ![Antarmuka Catat Penjualan Kasir (POS)](./blackbox_screenshots/bb_17_penjualan_buat_pos.png) | Menekan tombol "+ Catat Penjualan" lalu memilih toko "Toko Ziedan Putra (Utama)" pada dropdown toko penjualan. | Sistem memuat daftar produk yang memiliki stok tersedia di toko tersebut, menampilkan ringkasan subtotal otomatis, serta tombol "Konfirmasi penjualan" dengan kunci idempotency. | **[✓] Valid**<br>[ ] Tidak Valid |
| **3** | **Melihat Detail Faktur Penjualan Permanen** | ![Melihat Detail Faktur Penjualan Permanen](./blackbox_screenshots/bb_18_penjualan_faktur_detail.png) | Mengklik nomor referensi transaksi atau tautan "Buka Faktur & Rincian Produk". | Sistem membuka halaman Detail Penjualan berisi banner status tercatat permanen (stok telah dikurangi), metadata toko/waktu/kasir, dan rincian produk beserta harga satuan & subtotal. | **[✓] Valid**<br>[ ] Tidak Valid |

---

## Modul 8: Manajemen Profil Usaha & Hak Akses (RBAC)

| No | Komponen yang Diuji | Tampilan Aplikasi | Aktivitas | Hasil yang Diharapkan | Kesimpulan |
|:---:|:---|:---:|:---|:---|:---:|
| **1** | **Pengaturan Profil Usaha Toko Ziedan Putra** | ![Pengaturan Profil Usaha Toko Ziedan Putra](./blackbox_screenshots/bb_19_profil_usaha.png) | Membuka menu "Profil Toko Usaha" pada kelompok Pengaturan di sidebar. | Sistem menampilkan formulir identitas usaha Toko Ziedan Putra (Nama, Alamat ruang kerja toko-ziedan-putra, Zona waktu Asia/Jakarta, Mata uang IDR) dengan tombol simpan. | **[✓] Valid**<br>[ ] Tidak Valid |
| **2** | **Daftar Anggota & Matriks Hak Akses Peran (RBAC)** | ![Daftar Anggota & Matriks Hak Akses Peran (RBAC)](./blackbox_screenshots/bb_20_anggota_rbac.png) | Membuka menu "Anggota & Peran" untuk meninjau daftar akun internal dan tabel izin peran. | Sistem menampilkan tanggal hari ini secara dinamis, daftar anggota aktif, ringkasan profil usaha, serta Matriks Hak Akses Peran yang membedakan izin OWNER, MANAGER, dan STAFF. | **[✓] Valid**<br>[ ] Tidak Valid |

---

## Modul 9: Historical Data Import & Data Quality Pipeline

| No | Komponen yang Diuji | Tampilan Aplikasi | Aktivitas | Hasil yang Diharapkan | Kesimpulan |
|:---:|:---|:---:|:---|:---|:---:|
| **1** | **Dashboard Riwayat & Validitas Dataset Historis** | ![Dashboard Riwayat & Validitas Dataset Historis](./blackbox_screenshots/bb_21_impor_riwayat.png) | Membuka menu "Impor Historis" pada kelompok Analisis & Keputusan. | Sistem menampilkan 4 KPI (Total Batch, 150 Baris Valid, 0 Perlu Perbaikan, Tingkat Validitas 100.0%), banner isolasi staging (DEC-006), serta tabel riwayat batch berlabel SYNTHETIC. | **[✓] Valid**<br>[ ] Tidak Valid |
| **2** | **Tinjau Detail Batch & Pratinjau Baris Normalisasi** | ![Tinjau Detail Batch & Pratinjau Baris Normalisasi](./blackbox_screenshots/bb_22_impor_detail.png) | Mengklik berkas dataset_b_toko_ziedan_putra_simulasi.csv pada tabel Riwayat dataset. | Sistem membuka halaman Tinjau Dataset berisi kartu metadata 4-kolom, lencana "Telah dikonfirmasi", tabel baris tervalidasi (SKU, tanggal, jumlah, status Valid), dan catatan kualitas. | **[✓] Valid**<br>[ ] Tidak Valid |

---

## Modul 10: Decision Support System — Metode TOPSIS

| No | Komponen yang Diuji | Tampilan Aplikasi | Aktivitas | Hasil yang Diharapkan | Kesimpulan |
|:---:|:---|:---:|:---|:---|:---:|
| **1** | **Pengaturan 7 Bobot Kriteria TOPSIS (C1–C7)** | ![Pengaturan 7 Bobot Kriteria TOPSIS (C1–C7)](./blackbox_screenshots/bb_23_spk_bobot_kriteria.png) | Membuka menu "Decision Support (SPK)" lalu menekan tombol "Atur Bobot Kriteria". | Panel penyesuaian sensitivitas 7 kriteria SOT (C1 Volume 20%, C2 Sisa Stok 25% Cost, C3 Frekuensi 10%, C4 Tren 10%, C5 Kekritisan 15%, C6 Lead Time 15%, C7 Margin 5%) terbuka bersama 6 kartu KPI. | **[✓] Valid**<br>[ ] Tidak Valid |
| **2** | **Perangkingan Prioritas Restock & Grafik Proporsi Bobot** | ![Perangkingan Prioritas Restock & Grafik Proporsi Bobot](./blackbox_screenshots/bb_24_spk_peringkat_grafik.png) | Meninjau tabel Peringkat Alternatif dan diagram lingkaran Bobot Kriteria pada halaman SPK TOPSIS. | Sistem mengurutkan 15 produk Dataset B secara monoton turun berdasarkan nilai preferensi Vi (Rank #1 Sampoerna Mild 0.596 berstatus Sangat Prioritas) serta menampilkan diagram donat total bobot 100%. | **[✓] Valid**<br>[ ] Tidak Valid |
| **3** | **Matriks Ternormalisasi, Benefit vs Cost & Kesimpulan Rekomendasi** | ![Matriks Ternormalisasi, Benefit vs Cost & Kesimpulan Rekomendasi](./blackbox_screenshots/bb_25_spk_matriks_rekomendasi.png) | Menggulir halaman SPK TOPSIS ke bawah untuk memeriksa detail perhitungan dan kesimpulan rekomendasi. | Sidebar tetap terkunci penuh (fixed), sistem menampilkan grafik perbandingan per kriteria, Matriks Ternormalisasi (0–1), tabel Kriteria Benefit vs Cost, Prioritas Pengadaan, dan Kesimpulan Rekomendasi bersifat advisory. | **[✓] Valid**<br>[ ] Tidak Valid |

