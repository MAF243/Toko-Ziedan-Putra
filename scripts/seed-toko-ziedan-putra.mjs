import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_ORIGIN = process.env.APP_ORIGIN || 'http://localhost:8081';
const BASE_URL = `${WEB_ORIGIN}/api/v1`;

const DEVELOPER = {
  displayName: 'Developer SPK Toko Ziedan Putra',
  email: process.env.SEED_DEV_EMAIL || 'developer@tokoziedanputra.id',
  password: process.env.SEED_DEV_PASSWORD || 'DevZiedan2026!',
};

const OWNER = {
  displayName: 'Pemilik Toko Ziedan Putra',
  email: process.env.SEED_OWNER_EMAIL || 'pemilik@tokoziedanputra.id',
  password: process.env.SEED_OWNER_PASSWORD || 'ZiedanPutra2026!',
};

const MANAGER = {
  displayName: 'Manajer Toko Ziedan Putra',
  email: process.env.SEED_MANAGER_EMAIL || 'manajer@tokoziedanputra.id',
  password: process.env.SEED_MANAGER_PASSWORD || 'ManajerZiedan2026!',
};

const STAFF = {
  displayName: 'Staf Toko Ziedan Putra',
  email: process.env.SEED_STAFF_EMAIL || 'staf@tokoziedanputra.id',
  password: process.env.SEED_STAFF_PASSWORD || 'StafZiedan2026!',
};

// 15 Produk Simulasi dari Dataset B (B1_Katalog_Produk_SIMULASI.csv & B8_Matriks_TOPSIS_SIMULASI.csv)
// Seluruh data berlabel jujur SIMULASI / SYNTHETIC sesuai MASTER_SOT.md (tidak pernah dilabeli REAL).
const DATASET_B_PRODUCTS = [
  { sku: 'SIM-P01', name: 'Sampoerna Mild [Simulasi]', category: 'Rokok', unit: 'bungkus', supplierCode: 'SIM-S01', leadTimeDays: 2, sellingPrice: 35000, marginPct: 12, targetStock: 80, simVol60d: 743 },
  { sku: 'SIM-P02', name: 'Marlboro Filter [Simulasi]', category: 'Rokok', unit: 'bungkus', supplierCode: 'SIM-S01', leadTimeDays: 2, sellingPrice: 42000, marginPct: 14, targetStock: 68, simVol60d: 504 },
  { sku: 'SIM-P03', name: 'Diplomat Ungu [Simulasi]', category: 'Rokok', unit: 'bungkus', supplierCode: 'SIM-S02', leadTimeDays: 5, sellingPrice: 28000, marginPct: 13, targetStock: 62, simVol60d: 449 },
  { sku: 'SIM-P04', name: 'Sirup Marjan [Simulasi]', category: 'Minuman Musiman', unit: 'botol', supplierCode: 'SIM-S02', leadTimeDays: 5, sellingPrice: 24000, marginPct: 17, targetStock: 32, simVol60d: 118 },
  { sku: 'SIM-P05', name: 'Biskuit Kalengan [Simulasi]', category: 'Biskuit', unit: 'kaleng', supplierCode: 'SIM-S02', leadTimeDays: 5, sellingPrice: 55000, marginPct: 16, targetStock: 26, simVol60d: 81 },
  { sku: 'SIM-P06', name: 'Gula 1 kg [Simulasi]', category: 'Sembako', unit: 'pak', supplierCode: 'SIM-S01', leadTimeDays: 2, sellingPrice: 18000, marginPct: 9, targetStock: 57, simVol60d: 237 },
  { sku: 'SIM-P07', name: 'Kecap Botol [Simulasi]', category: 'Bumbu', unit: 'botol', supplierCode: 'SIM-S02', leadTimeDays: 5, sellingPrice: 16000, marginPct: 12, targetStock: 39, simVol60d: 156 },
  { sku: 'SIM-P08', name: 'Saus Botol [Simulasi]', category: 'Bumbu', unit: 'botol', supplierCode: 'SIM-S02', leadTimeDays: 5, sellingPrice: 14000, marginPct: 11, targetStock: 35, simVol60d: 145 },
  { sku: 'SIM-P09', name: 'Beras 1 kg [Simulasi]', category: 'Sembako', unit: 'pak', supplierCode: 'SIM-S01', leadTimeDays: 2, sellingPrice: 16500, marginPct: 8, targetStock: 58, simVol60d: 278 },
  { sku: 'SIM-P10', name: 'Minyak Goreng 1 L [Simulasi]', category: 'Sembako', unit: 'botol', supplierCode: 'SIM-S02', leadTimeDays: 5, sellingPrice: 19500, marginPct: 10, targetStock: 55, simVol60d: 172 },
  { sku: 'SIM-P11', name: 'Bedak Bayi [Simulasi]', category: 'Perawatan', unit: 'pcs', supplierCode: 'SIM-S02', leadTimeDays: 5, sellingPrice: 15000, marginPct: 15, targetStock: 20, simVol60d: 24 },
  { sku: 'SIM-P12', name: 'Lem [Simulasi]', category: 'Peralatan', unit: 'tube', supplierCode: 'SIM-S02', leadTimeDays: 5, sellingPrice: 8000, marginPct: 18, targetStock: 23, simVol60d: 35 },
  { sku: 'SIM-P13', name: 'Minuman Kemasan [Simulasi]', category: 'Minuman', unit: 'botol', supplierCode: 'SIM-S01', leadTimeDays: 2, sellingPrice: 6000, marginPct: 20, targetStock: 72, simVol60d: 458 },
  { sku: 'SIM-P14', name: 'Mi Instan [Simulasi]', category: 'Makanan', unit: 'bungkus', supplierCode: 'SIM-S01', leadTimeDays: 2, sellingPrice: 3500, marginPct: 18, targetStock: 89, simVol60d: 596 },
  { sku: 'SIM-P15', name: 'Sabun Mandi [Simulasi]', category: 'Perawatan', unit: 'pcs', supplierCode: 'SIM-S02', leadTimeDays: 5, sellingPrice: 5500, marginPct: 16, targetStock: 31, simVol60d: 127 },
];

let csrfToken = '';
let sessionCookie = '';

async function request(endpoint, method = 'GET', body = null, extraHeaders = {}) {
  const headers = {
    Origin: WEB_ORIGIN,
    ...extraHeaders,
  };
  if (sessionCookie) headers['Cookie'] = sessionCookie;
  if (csrfToken && method !== 'GET') headers['X-CSRF-Token'] = csrfToken;
  if (body !== null && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(`${BASE_URL}${endpoint}`, {
    method,
    headers,
    body: body !== null ? (typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)) : null,
  });

  const setCookie = res.headers.get('set-cookie');
  if (setCookie) {
    const match = setCookie.match(/(?:__Host-)?optibiz_session=[^;]+/);
    if (match) sessionCookie = match[0];
  }

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : await res.text();
  return { status: res.status, ok: res.ok, data };
}

function isoDateDaysAgo(daysAgo) {
  const d = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

async function seed() {
  console.log('======================================================================');
  console.log('  SEEDING DATA SIMULASI DATASET B — TOKO ZIEDAN PUTRA (SPK TOPSIS)   ');
  console.log('======================================================================');
  console.log(`Target API: ${BASE_URL}\n`);

  // 1. CSRF & Register/Login Owner
  const csrfRes = await request('/auth/csrf');
  if (!csrfRes.ok) throw new Error(`Gagal inisialisasi CSRF: ${JSON.stringify(csrfRes.data)}`);
  csrfToken = csrfRes.data.csrfToken;

  let authRes = await request('/auth/login', 'POST', {
    email: OWNER.email,
    password: OWNER.password,
  });

  if (!authRes.ok) {
    authRes = await request('/auth/register', 'POST', OWNER);
    if (!authRes.ok) {
      throw new Error(`Gagal registrasi/login pemilik: ${JSON.stringify(authRes.data)}`);
    }
    console.log(`✓ Akun Pemilik baru dibuat: ${OWNER.email}`);
  } else {
    console.log(`✓ Login ke akun Pemilik eksisting: ${OWNER.email}`);
  }

  const authCsrf = await request('/auth/csrf');
  csrfToken = authCsrf.data.csrfToken;

  // 2. Pastikan Organisasi "Toko Ziedan Putra" ada
  const orgsRes = await request('/organizations');
  let org = Array.isArray(orgsRes.data)
    ? orgsRes.data.find((o) => o.slug === 'toko-ziedan-putra')
    : null;

  if (!org) {
    const createdOrg = await request('/organizations', 'POST', {
      name: 'Toko Ziedan Putra',
      slug: 'toko-ziedan-putra',
      timezone: 'Asia/Jakarta',
      currencyCode: 'IDR',
    });
    if (!createdOrg.ok) throw new Error(`Gagal membuat profil usaha: ${JSON.stringify(createdOrg.data)}`);
    org = createdOrg.data;
    console.log(`✓ Profil usaha dibuat: "${org.name}" (slug: ${org.slug})`);
  } else {
    console.log(`✓ Profil usaha sudah tersedia: "${org.name}" (slug: ${org.slug})`);
  }

  await request('/organizations/switch', 'POST', { organizationId: org.id });

  // 3. Pastikan Toko Utama TZP-01 ada
  const storesRes = await request(`/organizations/${org.id}/stores`);
  const existingStores = storesRes.data?.items ?? [];
  let store = existingStores.find((s) => s.code === 'TZP-01');

  if (!store) {
    const storeCreate = await request(`/organizations/${org.id}/stores`, 'POST', {
      name: 'Toko Ziedan Putra (Utama)',
      code: 'TZP-01',
      address: 'Toko Ziedan Putra — Objek Penelitian Akademik',
      timezone: 'Asia/Jakarta',
    });
    if (!storeCreate.ok) throw new Error(`Gagal membuat toko: ${JSON.stringify(storeCreate.data)}`);
    store = storeCreate.data;
    console.log(`✓ Toko utama dibuat: "${store.name}" (${store.code})`);
  } else {
    console.log(`✓ Toko utama sudah tersedia: "${store.name}" (${store.code})`);
  }

  // 4. Cek apakah produk simulasi sudah di-seed
  const existingProdsRes = await request(`/organizations/${org.id}/products?limit=100`);
  const existingProds = existingProdsRes.data?.items ?? [];
  if (existingProds.length >= 15) {
    console.log(`✓ 15 produk Dataset B sudah terdaftar (${existingProds.length} produk). Melewati duplikasi.`);
  } else {
    // 4a. Buat Kategori
    const catNames = [...new Set(DATASET_B_PRODUCTS.map((p) => p.category))];
    const existingCatsRes = await request(`/organizations/${org.id}/categories?limit=100`);
    const catMap = new Map((existingCatsRes.data?.items ?? []).map((c) => [c.name, c.id]));

    for (const catName of catNames) {
      if (!catMap.has(catName)) {
        const res = await request(`/organizations/${org.id}/categories`, 'POST', {
          name: catName,
          description: `Kategori produk Toko Ziedan Putra (Dataset B Simulasi)`,
        });
        if (!res.ok) throw new Error(`Gagal buat kategori ${catName}: ${JSON.stringify(res.data)}`);
        catMap.set(catName, res.data.id);
      }
    }
    console.log(`✓ ${catMap.size} kategori produk siap.`);

    // 4b. Buat 2 Supplier Simulasi (B2_Supplier_SIMULASI.csv)
    const existingSupsRes = await request(`/organizations/${org.id}/suppliers?limit=100`);
    const supMap = new Map((existingSupsRes.data?.items ?? []).map((s) => [s.code || s.name, s.id]));

    const suppliersToCreate = [
      {
        code: 'SIM-S01',
        name: 'Supplier Cepat (SIMULASI Dataset B)',
        contactName: 'Distributor Utama (Simulasi)',
        phone: '081200000001',
        defaultLeadTimeDays: 2,
      },
      {
        code: 'SIM-S02',
        name: 'Supplier Lambat (SIMULASI Dataset B)',
        contactName: 'Grosir Regional (Simulasi)',
        phone: '081200000002',
        defaultLeadTimeDays: 5,
      },
    ];

    for (const sup of suppliersToCreate) {
      if (!supMap.has(sup.code)) {
        const res = await request(`/organizations/${org.id}/suppliers`, 'POST', sup);
        if (!res.ok) throw new Error(`Gagal buat supplier ${sup.code}: ${JSON.stringify(res.data)}`);
        supMap.set(sup.code, res.data.id);
      }
    }
    console.log(`✓ 2 supplier simulasi (SIM-S01 & SIM-S02) siap.`);

    // 4c. Buat 15 Produk, Tautkan Supplier, Inisialisasi Saldo & Penjualan Operasional Awal
    const productBySku = new Map(existingProds.map((p) => [p.sku, p]));

    for (const item of DATASET_B_PRODUCTS) {
      const defaultCost = Number((item.sellingPrice * (1 - item.marginPct / 100)).toFixed(2));
      let prod = productBySku.get(item.sku);

      if (!prod) {
        const res = await request(`/organizations/${org.id}/products`, 'POST', {
          name: item.name,
          sku: item.sku,
          categoryId: catMap.get(item.category),
          unit: item.unit,
          sellingPrice: item.sellingPrice.toFixed(2),
          defaultCost: defaultCost.toFixed(2),
          description: `Produk simulasi Dataset B (Margin ${item.marginPct}%, Lead Time ${item.leadTimeDays} hr)`,
        });
        if (!res.ok) throw new Error(`Gagal buat produk ${item.sku}: ${JSON.stringify(res.data)}`);
        prod = res.data;
        productBySku.set(item.sku, prod);

        // Link preferred supplier
        const supplierId = supMap.get(item.supplierCode);
        if (supplierId) {
          await request(`/organizations/${org.id}/products/${prod.id}/suppliers`, 'POST', {
            supplierId,
            unitCost: defaultCost.toFixed(2),
            leadTimeDays: item.leadTimeDays,
            isPreferred: true,
          });
        }

        // Init inventory + OPENING stock (add small sample sold qty so final stock = targetStock)
        const sampleSoldToday = Math.max(1, Math.min(10, Math.round(item.simVol60d / 60)));
        const openingQty = item.targetStock + sampleSoldToday;

        const invRes = await request(`/organizations/${org.id}/inventory`, 'POST', {
          storeId: store.id,
          productId: prod.id,
        });
        if (!invRes.ok) throw new Error(`Gagal inisialisasi inventori ${item.sku}: ${JSON.stringify(invRes.data)}`);

        await request(`/organizations/${org.id}/inventory/adjustments`, 'POST', {
          inventoryId: invRes.data.id,
          quantityDelta: openingQty,
          movementType: 'OPENING',
          reason: 'Saldo awal simulasi Dataset B (Toko Ziedan Putra)',
        });

        // Catat 1 transaksi penjualan operasional hari ini sehingga buku besar mutasi & kasir terisi
        await request(
          `/organizations/${org.id}/sales`,
          'POST',
          {
            storeId: store.id,
            items: [{ productId: prod.id, quantity: sampleSoldToday }],
          },
          { 'Idempotency-Key': randomUUID() },
        );
      }
    }
    console.log('✓ 15 produk Dataset B, relasi supplier, saldo inventori, dan transaksi awal berhasil diisi.');

    // 5. Login sebagai Developer (khusus akses Analisis & Keputusan: Impor Historis & SPK TOPSIS)
    const devLogin = await request('/auth/login', 'POST', {
      email: DEVELOPER.email,
      password: DEVELOPER.password,
    });
    if (!devLogin.ok) {
      throw new Error(
        `Login Developer gagal (${DEVELOPER.email}). Jalankan "docker compose run --rm migrate node apps/api/prisma/seed-accounts.mjs" terlebih dahulu.`,
      );
    }
    const devCsrf = await request('/auth/csrf');
    csrfToken = devCsrf.data.csrfToken;
    await request('/organizations/switch', 'POST', { organizationId: org.id });

    // Unggah & Konfirmasi Dataset Historis SYNTHETIC (Dataset B) agar volume 60 hari & TOPSIS terisi penuh
    const csvLines = ['Date,SKU,Qty'];
    // Distribusikan sisa volume penjualan simulasi ke dalam 10 tanggal historis dalam jendela 30 hari terakhir
    for (const item of DATASET_B_PRODUCTS) {
      const sampleSoldToday = Math.max(1, Math.min(10, Math.round(item.simVol60d / 60)));
      const remainingVol = Math.max(0, item.simVol60d - sampleSoldToday);
      const buckets = 10;
      const basePerBucket = Math.floor(remainingVol / buckets);
      let rem = remainingVol % buckets;

      for (let b = 0; b < buckets; b++) {
        const qty = basePerBucket + (rem > 0 ? 1 : 0);
        if (rem > 0) rem--;
        if (qty > 0) {
          csvLines.push(`${isoDateDaysAgo(3 + b * 3)},${item.sku},${qty}`);
        }
      }
    }
    const csvContent = csvLines.join('\n') + '\n';
    const boundary = '----ZiedanPutraDatasetB' + randomUUID().replace(/-/g, '');
    let formBody = '';
    formBody += `--${boundary}\r\nContent-Disposition: form-data; name="storeId"\r\n\r\n${store.id}\r\n`;
    formBody += `--${boundary}\r\nContent-Disposition: form-data; name="sourceIdentifier"\r\n\r\ndataset-b-simulasi-ziedan\r\n`;
    formBody += `--${boundary}\r\nContent-Disposition: form-data; name="sourceType"\r\n\r\nSYNTHETIC\r\n`;
    formBody += `--${boundary}\r\nContent-Disposition: form-data; name="granularity"\r\n\r\nDAILY_PRODUCT_AGGREGATE\r\n`;
    formBody += `--${boundary}\r\nContent-Disposition: form-data; name="timezone"\r\n\r\nAsia/Jakarta\r\n`;
    formBody += `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="dataset_b_toko_ziedan_putra_simulasi.csv"\r\nContent-Type: text/csv\r\n\r\n${csvContent}\r\n`;
    formBody += `--${boundary}--\r\n`;

    const uploadRes = await request(
      `/organizations/${org.id}/historical-imports`,
      'POST',
      Buffer.from(formBody, 'utf-8'),
      {
        'Idempotency-Key': randomUUID(),
        'Content-Type': `multipart/form-data; boundary=${boundary}`,
      },
    );

    if (uploadRes.ok) {
      const batch = uploadRes.data;
      const mapRes = await request(`/organizations/${org.id}/historical-imports/${batch.id}/mapping`, 'PATCH', {
        expectedRevision: batch.mappingRevision,
        assignments: [
          { sourceHeader: 'Date', target: 'sales_date' },
          { sourceHeader: 'SKU', target: 'product_sku' },
          { sourceHeader: 'Qty', target: 'quantity' },
        ],
      });
      if (mapRes.ok) {
        const valRes = await request(`/organizations/${org.id}/historical-imports/${batch.id}/validate`, 'POST', {
          expectedRevision: mapRes.data.mappingRevision,
        });
        if (valRes.ok) {
          const confirmRes = await request(`/organizations/${org.id}/historical-imports/${batch.id}/confirm`, 'POST');
          if (confirmRes.ok) {
            console.log(`✓ Batch Impor Historis Dataset B (SYNTHETIC) terkonfirmasi: ${confirmRes.data.validRows ?? csvLines.length - 1} baris fakta.`);
          }
        }
      }
    } else {
      console.warn(`⚠ Peringatan unggah historis: ${JSON.stringify(uploadRes.data)}`);
    }
  }

  // 6. Verifikasi Hasil Evaluasi TOPSIS Toko Ziedan Putra menggunakan akun Developer
  const verifyDevLogin = await request('/auth/login', 'POST', {
    email: DEVELOPER.email,
    password: DEVELOPER.password,
  });
  if (!verifyDevLogin.ok) {
    throw new Error(
      `Login Developer gagal (${DEVELOPER.email}). Jalankan "docker compose run --rm migrate node apps/api/prisma/seed-accounts.mjs" terlebih dahulu.`,
    );
  }
  const verifyDevCsrf = await request('/auth/csrf');
  csrfToken = verifyDevCsrf.data.csrfToken;
  await request('/organizations/switch', 'POST', { organizationId: org.id });

  const evalRes = await request(`/organizations/${org.id}/decision-support/evaluate`, 'POST', {
    storeId: store.id,
  });
  if (!evalRes.ok) throw new Error(`Evaluasi TOPSIS gagal: ${JSON.stringify(evalRes.data)}`);

  console.log('\n----------------------------------------------------------------------');
  console.log('  HASIL PERANGKINGAN TOPSIS — TOKO ZIEDAN PUTRA (5 TERATAS)          ');
  console.log('----------------------------------------------------------------------');
  for (const r of (evalRes.data.ranking ?? []).slice(0, 5)) {
    console.log(
      `  Rank #${r.rank}: ${r.name.padEnd(32)} | Vi: ${r.preferenceScore.toFixed(4)} | Stok: ${String(r.rawValues.C2).padStart(2)} | Vol: ${String(r.rawValues.C1).padStart(3)} | [${r.recommendation}]`,
    );
  }
  console.log('\n======================================================================');
  console.log('  SEEDING TOKO ZIEDAN PUTRA SELESAI!                                  ');
  console.log(`  URL Aplikasi   : ${WEB_ORIGIN}/login`);
  console.log(`  Developer (SPK): ${DEVELOPER.email} / ${DEVELOPER.password}`);
  console.log(`  Pemilik (Owner): ${OWNER.email} / ${OWNER.password}`);
  console.log(`  Manajer        : ${MANAGER.email} / ${MANAGER.password}`);
  console.log(`  Staf           : ${STAFF.email} / ${STAFF.password}`);
  console.log('======================================================================');
}

seed().catch((err) => {
  console.error('\n❌ SEEDING GAGAL:', err);
  process.exit(1);
});
