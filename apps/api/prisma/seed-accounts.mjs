import { randomUUID } from 'node:crypto';
import { hash, argon2id } from 'argon2';
import pg from 'pg';

const { Client } = pg;

const passwordOptions = {
  type: argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
};

const ORG = {
  name: 'Toko Ziedan Putra',
  slug: 'toko-ziedan-putra',
  timezone: 'Asia/Jakarta',
  currencyCode: 'IDR',
};

const ACCOUNTS = [
  {
    roleCode: 'DEVELOPER',
    displayName: 'Developer SPK Toko Ziedan Putra',
    email: process.env.SEED_DEV_EMAIL || 'developer@tokoziedanputra.id',
    password: process.env.SEED_DEV_PASSWORD || 'DevZiedan2026!',
  },
  {
    roleCode: 'OWNER',
    displayName: 'Pemilik Toko Ziedan Putra',
    email: process.env.SEED_OWNER_EMAIL || 'pemilik@tokoziedanputra.id',
    password: process.env.SEED_OWNER_PASSWORD || 'ZiedanPutra2026!',
  },
  {
    roleCode: 'MANAGER',
    displayName: 'Manajer Toko Ziedan Putra',
    email: process.env.SEED_MANAGER_EMAIL || 'manajer@tokoziedanputra.id',
    password: process.env.SEED_MANAGER_PASSWORD || 'ManajerZiedan2026!',
  },
  {
    roleCode: 'STAFF',
    displayName: 'Staf Toko Ziedan Putra',
    email: process.env.SEED_STAFF_EMAIL || 'staf@tokoziedanputra.id',
    password: process.env.SEED_STAFF_PASSWORD || 'StafZiedan2026!',
  },
];

async function main() {
  const connectionString =
    process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('MIGRATION_DATABASE_URL / DATABASE_URL tidak ditemukan di environment.');
  }

  const client = new Client({ connectionString });
  await client.connect();

  try {
    await client.query('BEGIN');

    // 1. Pastikan organisasi Toko Ziedan Putra tersedia
    let orgRes = await client.query(
      'SELECT id, name, slug FROM "Organization" WHERE slug = $1',
      [ORG.slug],
    );
    let orgId;
    if (orgRes.rows.length === 0) {
      orgId = randomUUID();
      await client.query(
        `INSERT INTO "Organization" (id, name, slug, timezone, "currencyCode", "createdAt", "updatedAt")
         VALUES ($1, $2, $3, $4, $5, NOW(), NOW())`,
        [orgId, ORG.name, ORG.slug, ORG.timezone, ORG.currencyCode],
      );
      console.log(`+ Organisasi dibuat: ${ORG.name} (${ORG.slug})`);
    } else {
      orgId = orgRes.rows[0].id;
      console.log(`= Organisasi sudah tersedia: ${orgRes.rows[0].name} (${orgRes.rows[0].slug})`);
    }

    // 2. Provision ke-4 akun (DEVELOPER, OWNER, MANAGER, STAFF) secara idempoten
    for (const acc of ACCOUNTS) {
      const existingUser = await client.query(
        'SELECT id, email FROM "User" WHERE email = $1',
        [acc.email],
      );

      let userId;
      if (existingUser.rows.length === 0) {
        userId = randomUUID();
        const passwordHash = await hash(acc.password, passwordOptions);
        await client.query(
          `INSERT INTO "User" (id, email, "displayName", "passwordHash", status, "createdAt", "updatedAt")
           VALUES ($1, $2, $3, $4, 'ACTIVE', NOW(), NOW())`,
          [userId, acc.email, acc.displayName, passwordHash],
        );
        console.log(`+ Akun dibuat [${acc.roleCode.padEnd(9)}]: ${acc.email}`);
      } else {
        userId = existingUser.rows[0].id;
        await client.query(
          `UPDATE "User" SET "displayName" = $2, status = 'ACTIVE', "updatedAt" = NOW() WHERE id = $1`,
          [userId, acc.displayName],
        );
        console.log(`= Akun eksisting [${acc.roleCode.padEnd(9)}]: ${acc.email}`);
      }

      await client.query(
        `INSERT INTO "Membership" (id, "userId", "organizationId", "roleCode", status, "createdAt", "updatedAt")
         VALUES ($1, $2, $3, $4::"RoleCode", 'ACTIVE', NOW(), NOW())
         ON CONFLICT ("organizationId", "userId")
         DO UPDATE SET "roleCode" = EXCLUDED."roleCode", status = 'ACTIVE', "updatedAt" = NOW()`,
        [randomUUID(), userId, orgId, acc.roleCode],
      );
    }

    await client.query('COMMIT');
    console.log('\nProvisioning 4 akun peran Toko Ziedan Putra selesai.');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error('Gagal provisioning akun:', err);
  process.exit(1);
});
