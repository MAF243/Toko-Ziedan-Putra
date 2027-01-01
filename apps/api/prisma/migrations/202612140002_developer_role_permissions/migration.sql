-- Register DEVELOPER role and restrict Analisis & Keputusan permissions exclusively to DEVELOPER.
INSERT INTO public."Role" ("code", "name")
VALUES ('DEVELOPER', 'Developer')
ON CONFLICT ("code") DO NOTHING;

INSERT INTO public."Permission" ("code", "description")
VALUES ('decision-support.read', 'Access TOPSIS decision support evaluation and criteria')
ON CONFLICT ("code") DO NOTHING;

INSERT INTO public."RolePermission" ("roleCode", "permissionCode")
SELECT 'DEVELOPER', "code" FROM public."Permission"
ON CONFLICT ("roleCode", "permissionCode") DO NOTHING;

DELETE FROM public."RolePermission"
WHERE "roleCode" IN ('OWNER', 'MANAGER', 'STAFF')
  AND "permissionCode" IN ('historical-import.manage', 'decision-support.read');
