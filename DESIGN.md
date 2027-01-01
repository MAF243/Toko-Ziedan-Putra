---
name: Toko Ziedan Putra Design System (SPK TOPSIS & POS)
description: Calm, accountable retail operations, multi-unit POS terminal, and advisory TOPSIS restock decision-support interface built on The Ledger Desk visual language for Toko Ziedan Putra.
colors:
  ledger-teal: "#00897b"
  ledger-teal-deep: "#00796b"
  ledger-teal-wash: "#e0f2f1"
  signal-emerald: "#059669"
  obsidian-slate: "#0f172a"
  obsidian-card: "#1e293b"
  obsidian-border: "#334155"
  counter-mist: "#f4f7fa"
  paper-white: "#ffffff"
  subtle-surface: "#f8fafc"
  ledger-border: "#e2e8f0"
  ink-primary: "#0f172a"
  ink-body: "#334155"
  ink-muted: "#64748b"
  ink-caption: "#94a3b8"
  status-warning: "#f59e0b"
  status-danger: "#e11d48"
  status-info: "#0284c7"
typography:
  display:
    fontFamily: "ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
    fontSize: "3rem"
    fontWeight: 900
    lineHeight: 1.15
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 900
    lineHeight: 1.2
    letterSpacing: "-0.025em"
  title:
    fontFamily: "ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
    fontSize: "1rem"
    fontWeight: 700
    lineHeight: 1.4
  body:
    fontFamily: "ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
    fontSize: "0.6875rem"
    fontWeight: 700
    lineHeight: 1.3
    letterSpacing: "0.06em"
rounded:
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  pill: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
---

# Design System: Sistem SPK TOPSIS & Operasional Toko Ziedan Putra

## 1. Visual North Star: "The Ledger Desk"

Sistem Toko Ziedan Putra dirancang dengan prinsip **The Ledger Desk**: ruang kerja bersih berbasis kertas putih (`#ffffff`) di atas latar Counter Mist (`#f4f7fa`), dijangkar oleh bilah navigasi samping tetap Obsidian Slate (`#0f172a`) pada desktop (`>= 1024px`) dan laci geser responsif pada perangkat bergerak. Seluruh angka rupiah, stok fisik, HPP, estimasi laba kotor, dan skor TOPSIS (`Vi`) memakai `tabular-nums` agar dapat dipindai cepat di meja kasir maupun oleh pemilik toko.

## 2. Arsitektur Antarmuka, Mobile-Native, & Code Splitting

Aplikasi memisahkan dua mode antarmuka utama dan menerapkan **route-level code splitting** (`React.lazy` + `Suspense`) pada `apps/web/src/app/router.tsx`:

1. **Mode Admin & Analisis (`/app/toko-ziedan-putra/*`)**:
   - **Desktop (`>= 1024px`)**: Fixed sidebar Obsidian Slate (`256px`) + sticky topbar + tabel penuh dan modal terpusat seragam (`max-w-2xl` 2-kolom untuk Produk, `max-w-lg` untuk form singkat).
   - **Mobile Native (`< 1024px` / PWA `manifest.webmanifest`)**: Compact frosted top app bar (`56px`), **Fixed Bottom Tab Bar** 5 tujuan utama (`Beranda`, `Produk`, tombol tengah terangkat `Kasir`, `Stok`, dan `Menu` yang membuka **Native Bottom Sheet Menu**), **Native Card List** pada halaman Produk, Inventori, Penjualan, dan SPK TOPSIS tanpa scroll tabel horizontal, serta seluruh modal/konfirmasi otomatis tampil sebagai **Native Bottom Sheet** (`rounded-t-3xl`, drag handle, safe-area inset, klik backdrop/`Escape` untuk batal).
2. **Mode Kasir POS Layar Penuh (`/pos/toko-ziedan-putra`)**: Bebas dari sidebar admin agar area produk dan keranjang kasir maksimal pada layar desktop, tablet, maupun kasir sentuh.

## 3. Palet Warna & Semantik Operasional

- **Ledger Teal (`#00897b`) & Deep (`#00796b`)**: Maksimal 10% luas layar, khusus untuk CTA primer, tab aktif, focus ring, dan prioritas #1 TOPSIS.
- **Signal Emerald (`#059669`)**: Item navigasi aktif, status stok aman, indikator grafik "Ramai" (`>= 70%`), serta penambahan stok masuk (`+`).
- **Status Warning (`#f59e0b`)**: Stok menipis (berdasarkan `lowStockThreshold` per produk), indikator grafik "Sedang" (`35% - 69%`), dan konfirmasi nonaktifkan.
- **Status Danger (`#e11d48`)**: Stok habis (`0`), indikator grafik "Sepi" (`< 35%`), selisih keluar (`-`), dan aksi cabut akses.

## 4. Sistem Komponen Modular

Seluruh komponen antarmuka dipisah berdasarkan tanggung jawab agar mudah dirawat:

- **Global Custom Confirm Dialog (`apps/web/src/components/confirm/`)**:
  - `ConfirmContext.tsx`, `ConfirmDialog.tsx`, `useConfirm.ts` menggantikan seluruh `window.confirm()` bawaan browser.
  - Mendukung varian `danger`, `warning`, `primary`, dan `info`, tombol `Escape`/klik backdrop untuk batal, auto-focus aman ke tombol Batal pada varian `danger`, serta body scroll-lock.
- **Katalog & Multi-Satuan (`apps/web/src/features/business/`)**:
  - `catalog-page.tsx`: Tabel utama, pencarian, filter status aktif/nonaktif, aksi `Nonaktifkan`, dan aksi `Aktifkan Kembali` (individu & massal).
  - `catalog-drawer.tsx`: Laci geser kanan tambah/ubah data termasuk auto-generate SKU (`TZP-P###`), Barcode (`EAN-13`), dan `Batas stok menipis` (`lowStockThreshold`) per produk.
  - `product-photo-uploader.tsx`: Unggah foto produk dengan kompresi sisi klien (maks `480px` WebP/JPEG).
  - `multi-unit-editor.tsx`: Editor satuan jual/kulakan tambahan (misal `1 bungkus = 16 batang`, `1 sak = 60 liter`).
  - `restock-modal.tsx`: Modal **Terima Barang (Restock)** terintegrasi di halaman Inventori dan tabel SPK TOPSIS; mengonversi satuan kulakan menjadi penambahan satuan dasar (`ADJUSTMENT_IN`) secara otomatis ke buku besar stok.
- **Terminal Kasir POS (`apps/web/src/features/pos/`)**:
  - `pos-page.tsx`, `pos-header.tsx`, `pos-category-filter.tsx`, `pos-product-grid.tsx`, `pos-cart-sidebar.tsx`, `pos-payment-modal.tsx`, `pos-audio.ts`.
  - Mendukung pemindaian barcode hardware USB/Bluetooth otomatis, pintasan keyboard (`F2` fokus cari/scan, `F8` buka pembayaran, `F9` bayar tunai pas, `Esc` tutup modal), suara beep Web Audio API halus dengan tombol senyap/aktif, pemilihan multi-satuan per item, idempotensi transaksi, dan cetak struk termal 80mm.
- **Dashboard & Analitik Laba Kotor (`apps/web/src/features/dashboard/`, `apps/web/src/features/analytics/`)**:
  - Panel **Estimasi Laba Kotor & Margin** (Hari Ini, 7 Hari Terakhir, Bulan Ini) berbasis `SaleItem.unitCostSnapshot`.
  - `sales-frequency-charts.tsx`: Grafik batang rapat berskala sumbu-Y + garis rata-rata dengan indikator warna hijau/kuning/merah dan 4 dasar hitung (`Frekuensi Transaksi`, `Unit Terjual`, `Omzet`, `Laba Kotor`). Panel ekspor dataset CSV ML hanya tampil untuk peran `DEVELOPER`.
- **Pengaturan & Audit (`apps/web/src/features/organization/`)**:
  - `settings.tsx` + `audit-log-tab.tsx` untuk daftar anggota, matriks peran RBAC (`DEVELOPER`, `OWNER`, `MANAGER`, `STAFF`), profil organisasi, dan catatan audit permanen.

## 5. Sistem Animasi & Motion Ringan (GPU CSS + Reduced-Motion)

Seluruh animasi memakai CSS murni berbasis `transform` & `opacity` tanpa library berat serta otomatis nonaktif pada `@media (prefers-reduced-motion: reduce)`:

1. **Route Page Entrance (`.page-enter`)**: Transisi masuk halus `190ms` saat berpindah rute di dalam `Shell`.
2. **Skeleton Shimmer (`skeleton.tsx`, `.skeleton-shimmer`)**: Kerangka pemuatan halus pada Dashboard, Katalog, SPK TOPSIS, Analitik, dan Grid POS.
3. **Floating Slide-In Toast (`floating-toast.tsx`, `.toast-enter`, `.toast-progress`)**: Notifikasi meluncur mengambang dengan bilah progres otomatis tanpa menggeser tata letak halaman.
4. **POS Micro-Feedback (`.badge-pop`, `.cart-line-in`, `.checkmark-draw`)**: Umpan balik pop pada badge jumlah keranjang, slide baris item baru, dan animasi centang saat transaksi selesai.
5. **Chart Bar Grow (`.bar-grow-y`)**: Pertumbuhan batang grafik dari bawah dengan *micro-stagger* 14–15ms saat memuat atau mengganti metrik.
6. **Smooth Modal & Sheet Exit (`.confirm-backdrop-out`, `.mobile-sheet-out`)**: Transisi keluar halus `145ms` di seluruh modal dan bottom sheet.
7. **Native Mobile Swipe-Down (`use-overlay-dismiss.ts`)**: Gestur geser jari ke bawah pada *drag handle* / header bottom sheet untuk menutup panel secara alami di perangkat sentuh.

## 6. Kaidah Konsistensi (Do's & Don'ts)

- **Gunakan** `style={{ margin: 0 }}` pada setiap overlay `fixed inset-0` di dalam kontainer `space-y-*` agar backdrop penuh tanpa celah bawah.
- **Gunakan** `overflow-x: clip` (bukan `hidden`) pada `html, body` agar header sticky dan sidebar fixed selalu stabil.
- **Jangan** menampilkan metrik fiktif atau komponen kontrol bobot/dataset ML kepada peran non-Developer.
- **Jangan** memakai `window.confirm()` atau `window.alert()`; gunakan selalu `useConfirm()` dan komponen umpan balik inline.
