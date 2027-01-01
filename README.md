# Sistem Pendukung Keputusan Optimasi Persediaan Produk dan Restock pada Toko Ziedan Putra Berbasis Website Menggunakan Metode TOPSIS

Direktori ini adalah **Edisi Akademik Khusus Objek Penelitian Toko Ziedan Putra**, dipisahkan secara mandiri dari proyek SaaS multi-tenant (`optibiz` di direktori induk).

---

## Perbedaan dengan Edisi SaaS (`optibiz`)

| Aspek | Edisi Akademik (`academic-toko-ziedan-putra/`) | Edisi SaaS (`optibiz/` root) |
|---|---|---|
| **Objek & Tujuan** | Khusus **Toko Ziedan Putra** (Penelitian / Skripsi / Laporan Akademik) | Platform SaaS Multi-Tenant untuk berbagai pemilik bisnis ritel/UMKM |
| **Alur Login & Ruang Kerja** | Fokus tunggal (*single-tenant*): login langsung masuk Dashboard **Toko Ziedan Putra** tanpa pilihan buat/ganti organisasi lain | Mendukung registrasi publik, pembuatan banyak organisasi, dan *organization switcher* |
| **Fungsi & Arsitektur Inti** | Sama persis: 10 modul operasional + SPK TOPSIS 7 kriteria + Buku Besar Mutasi Stok *immutable* + Keamanan OWASP Top 10 | Sama (10 modul inti + rencana ekstensi SaaS komersial) |
| **Port & Docker Stack** | Project `ziedan-putra-spk`, port **`http://localhost:8081`**, database `ziedan_putra_spk` | Project `optibiz`, port **`http://localhost:8080`**, database `optibiz` |
| **Data Awal (Seed)** | Skrip `pnpm seed:ziedan` mengisi 15 produk, 2 supplier, stok, transaksi & impor historis dari **Dataset B (berlabel jujur SIMULASI / SYNTHETIC)** | Kosong / registrasi tenant mandiri |

---

## Cara Menjalankan (Terisolasi dari Versi SaaS)

Jalankan perintah berikut dari dalam folder `academic-toko-ziedan-putra`:

```powershell
# 1. Buat berkas .env lokal dengan kredensial acak untuk port 8081
pnpm setup:env

# 2. Jalankan kontainer Docker terisolasi (PostgreSQL, Migrasi, API, Web Nginx)
docker compose up -d --build

# 3. Provision 4 akun peran internal (Developer, Pemilik, Manajer, Staf)
docker compose run --rm migrate node apps/api/prisma/seed-accounts.mjs

# 4. Isi data awal Toko Ziedan Putra (Dataset B — Simulasi Akademik)
pnpm seed:ziedan
```

Akses aplikasi melalui browser di **`http://localhost:8081/login`** *(pastikan memakai `localhost`, bukan `127.0.0.1`, agar pemeriksaan CSRF origin cocok)*:

| Peran | Email | Kata Sandi | Akses Menu **Analisis & Keputusan** (SPK TOPSIS & Impor Historis) |
|---|---|---|---|
| **Developer** (`DEVELOPER`) | `developer@tokoziedanputra.id` | `DevZiedan2026!` | **Ya (Penuh)** — termasuk **Atur Bobot Kriteria TOPSIS** |
| **Pemilik** (`OWNER`) | `pemilik@tokoziedanputra.id` | `ZiedanPutra2026!` | **Ya (Tanpa Pengaturan Bobot TOPSIS)** — bobot standar tetap |
| **Manajer** (`MANAGER`) | `manajer@tokoziedanputra.id` | `ManajerZiedan2026!` | **Tidak** (disembunyikan & diblokir API HTTP 403) |
| **Staf** (`STAFF`) | `staf@tokoziedanputra.id` | `StafZiedan2026!` | **Tidak** (disembunyikan & diblokir API HTTP 403) |

*(Karena menggunakan nama project Docker dan port terpisah `8081`, edisi akademik ini dapat dijalankan bersamaan dengan edisi SaaS `optibiz` di port `8080` tanpa saling mengganggu).*

---

## Cakupan 10 Modul Fungsional

1. **Autentikasi Internal Toko Ziedan Putra** (Login Argon2id, HttpOnly Cookie, CSRF, Logout)
2. **Dashboard Operasional** (KPI persediaan, penjualan, peringatan stok kritis, aksi cepat)
3. **Manajemen Toko / Gudang** (`TZP-01` Toko Ziedan Putra)
4. **Manajemen Kategori & Master Produk** (15 SKU katalog + harga jual & biaya pokok)
5. **Manajemen Supplier** (Data pemasok dan *lead time* untuk kriteria C6)
6. **Inventori & Buku Besar Mutasi Stok (*Immutable Ledger*)** (Pencatatan mutasi permanen tanpa edit/hapus)
7. **Manajemen Penjualan (Kasir POS)** (Transaksi atomik, *idempotency*, rekonsiliasi stok otomatis)
8. **Manajemen Anggota & Hak Akses (RBAC)** (Developer, Pemilik, Manajer, Staf internal Toko Ziedan Putra)
9. **Impor Data Historis & Kualitas Data** (Akses Developer & Pemilik; pipeline staging -> mapping -> validasi -> preview -> konfirmasi `HistoricalSaleFact`)
10. **Decision Support System — Metode TOPSIS** (7 Kriteria C1–C7, *Benefit vs Cost*, matriks ternormalisasi, peringkat prioritas *restock* bersifat *advisory*; **Atur Bobot Kriteria** khusus Developer, sedangkan Pemilik melihat hasil TOPSIS dengan bobot standar)

---

## Catatan Provenance Data Akademik
Berkas CSV rujukan di `data/dataset_B/` dan hasil `pnpm seed:ziedan` merupakan **Data Simulasi Akademik (`SYNTHETIC` / Dataset B)** dan **tidak pernah dilabeli sebagai data transaksi kasir riil (`REAL`)**, sesuai kebijakan integritas data penelitian.
