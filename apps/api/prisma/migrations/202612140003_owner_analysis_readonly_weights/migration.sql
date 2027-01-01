-- Migration 3: Grant OWNER access to Analisis & Keputusan (Decision Support read-only weights + Historical Imports),
-- while keeping custom TOPSIS weight tuning (decision-support.configure) exclusive to DEVELOPER.
-- MANAGER and STAFF remain strictly denied from Analisis & Keputusan.

INSERT INTO "Permission" (code, description)
VALUES ('decision-support.configure', 'Configure custom TOPSIS criteria weights')
ON CONFLICT (code) DO NOTHING;

INSERT INTO "RolePermission" ("roleCode", "permissionCode")
VALUES
  ('DEVELOPER'::"RoleCode", 'decision-support.configure'),
  ('OWNER'::"RoleCode", 'decision-support.read'),
  ('OWNER'::"RoleCode", 'historical-import.manage')
ON CONFLICT ("roleCode", "permissionCode") DO NOTHING;

DELETE FROM "RolePermission"
WHERE "roleCode" IN ('OWNER'::"RoleCode", 'MANAGER'::"RoleCode", 'STAFF'::"RoleCode")
  AND "permissionCode" = 'decision-support.configure';

DELETE FROM "RolePermission"
WHERE "roleCode" IN ('MANAGER'::"RoleCode", 'STAFF'::"RoleCode")
  AND "permissionCode" IN ('decision-support.read', 'historical-import.manage');
