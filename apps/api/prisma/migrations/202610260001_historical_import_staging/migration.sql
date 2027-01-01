-- Staging only. No accepted facts or operational Sales/Inventory writes.
CREATE TABLE public."HistoricalImportSource" (
 "id" UUID PRIMARY KEY, "organizationId" UUID NOT NULL REFERENCES public."Organization"("id") ON DELETE RESTRICT,
 "identifier" VARCHAR(100) NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "HistoricalImportSource_organizationId_id_key" UNIQUE("organizationId","id"),
 CONSTRAINT "HistoricalImportSource_organizationId_identifier_key" UNIQUE("organizationId","identifier"),
 CONSTRAINT "historical_source_identifier" CHECK ("identifier" ~ '^[A-Za-z0-9][A-Za-z0-9_.:-]{0,99}$')
);
CREATE TABLE public."HistoricalImportBatch" (
 "id" UUID PRIMARY KEY, "organizationId" UUID NOT NULL REFERENCES public."Organization"("id") ON DELETE RESTRICT,
 "storeId" UUID NOT NULL, "sourceId" UUID NOT NULL, "createdByUserId" UUID NOT NULL REFERENCES public."User"("id") ON DELETE RESTRICT,
 "idempotencyKey" UUID NOT NULL, "requestFingerprint" CHAR(64) NOT NULL,
 "storageKey" VARCHAR(100) NOT NULL UNIQUE, "rawFileSha256" CHAR(64) NOT NULL, "fileSize" INTEGER NOT NULL,
 "originalFilename" VARCHAR(255) NOT NULL, "format" VARCHAR(4) NOT NULL, "granularity" VARCHAR(24) NOT NULL,
 "sourceType" VARCHAR(12) NOT NULL, "timezone" VARCHAR(64) NOT NULL, "status" VARCHAR(24) NOT NULL DEFAULT 'UPLOADED',
 "headers" JSONB NOT NULL DEFAULT '[]', "sheets" JSONB NOT NULL DEFAULT '[]', "sheetName" VARCHAR(100),
 "mappingRevision" INTEGER NOT NULL DEFAULT 0, "validationRevision" INTEGER NOT NULL DEFAULT 0,
 "validRowCount" INTEGER NOT NULL DEFAULT 0, "invalidRowCount" INTEGER NOT NULL DEFAULT 0,
 "duplicateCount" INTEGER NOT NULL DEFAULT 0, "conflictCount" INTEGER NOT NULL DEFAULT 0,
 "fileReplay" BOOLEAN NOT NULL DEFAULT FALSE, "issues" JSONB NOT NULL DEFAULT '[]',
 "claimToken" UUID, "claimExpiresAt" TIMESTAMP(3), "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" TIMESTAMP(3) NOT NULL, "expiresAt" TIMESTAMP(3) NOT NULL, "retentionUntil" TIMESTAMP(3) NOT NULL, "rawPurgedAt" TIMESTAMP(3),
 CONSTRAINT "HistoricalImportBatch_organizationId_id_key" UNIQUE("organizationId","id"),
 CONSTRAINT "HistoricalImportBatch_org_actor_idempotency_key" UNIQUE("organizationId","createdByUserId","idempotencyKey"),
 CONSTRAINT "HistoricalImportBatch_store_fkey" FOREIGN KEY("organizationId","storeId") REFERENCES public."Store"("organizationId","id") ON DELETE RESTRICT,
 CONSTRAINT "HistoricalImportBatch_source_fkey" FOREIGN KEY("organizationId","sourceId") REFERENCES public."HistoricalImportSource"("organizationId","id") ON DELETE RESTRICT,
 CONSTRAINT "historical_batch_bounds" CHECK ("fileSize" BETWEEN 1 AND 5242880 AND "mappingRevision" BETWEEN 0 AND 1000 AND "validationRevision" BETWEEN 0 AND "mappingRevision" AND "validRowCount" BETWEEN 0 AND 10000 AND "invalidRowCount" BETWEEN 0 AND 10000 AND "duplicateCount" BETWEEN 0 AND 10000 AND "conflictCount" BETWEEN 0 AND 10000 AND "expiresAt" > "createdAt" AND "retentionUntil" >= "expiresAt"),
 CONSTRAINT "historical_batch_profile" CHECK ("format" IN ('CSV','XLSX') AND "granularity" IN ('TRANSACTION_ITEM','DAILY_PRODUCT_AGGREGATE') AND "sourceType" IN ('REAL','SYNTHETIC','UNKNOWN') AND "status" IN ('UPLOADED','MAPPING_REQUIRED','VALIDATING','PREVIEW_READY','INVALID','FAILED','EXPIRED')),
 CONSTRAINT "historical_batch_hashes" CHECK ("rawFileSha256" ~ '^[a-f0-9]{64}$' AND "requestFingerprint" ~ '^[a-f0-9]{64}$'),
 CONSTRAINT "historical_batch_json" CHECK (jsonb_typeof("headers")='array' AND jsonb_array_length("headers")<=32 AND jsonb_typeof("sheets")='array' AND jsonb_array_length("sheets")<=16 AND jsonb_typeof("issues")='array' AND jsonb_array_length("issues")<=64)
);
CREATE INDEX "HistoricalImportBatch_organizationId_storeId_createdAt_id_idx" ON public."HistoricalImportBatch"("organizationId","storeId","createdAt","id");
CREATE INDEX "HistoricalImportBatch_organizationId_sourceId_rawFileSha256_idx" ON public."HistoricalImportBatch"("organizationId","sourceId","rawFileSha256");
CREATE INDEX "HistoricalImportBatch_retentionUntil_rawPurgedAt_idx" ON public."HistoricalImportBatch"("retentionUntil","rawPurgedAt");
CREATE TABLE public."HistoricalImportRevision" (
 "organizationId" UUID NOT NULL, "batchId" UUID NOT NULL, "revision" INTEGER NOT NULL,
 "assignments" JSONB NOT NULL, "headers" JSONB NOT NULL, "sheetName" VARCHAR(100),
 "createdByUserId" UUID NOT NULL REFERENCES public."User"("id") ON DELETE RESTRICT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY("organizationId","batchId","revision"),
 FOREIGN KEY("organizationId","batchId") REFERENCES public."HistoricalImportBatch"("organizationId","id") ON DELETE RESTRICT,
 CHECK("revision" BETWEEN 1 AND 1000 AND jsonb_typeof("assignments")='array' AND jsonb_array_length("assignments")<=32 AND jsonb_typeof("headers")='array' AND jsonb_array_length("headers")<=32)
);
CREATE TABLE public."HistoricalImportRow" (
 "organizationId" UUID NOT NULL, "batchId" UUID NOT NULL, "revision" INTEGER NOT NULL, "record" INTEGER NOT NULL,
 "reference" JSONB NOT NULL, "normalized" JSONB, "productId" UUID, "classification" VARCHAR(12) NOT NULL,
 "duplicate" VARCHAR(16) NOT NULL, "issues" JSONB NOT NULL, "sourceId" UUID NOT NULL,
 "semanticKey" TEXT, "semanticPayload" TEXT, "keySha256" CHAR(64), "payloadSha256" CHAR(64),
 PRIMARY KEY("organizationId","batchId","revision","record"),
 FOREIGN KEY("organizationId","batchId","revision") REFERENCES public."HistoricalImportRevision"("organizationId","batchId","revision") ON DELETE RESTRICT,
 FOREIGN KEY("organizationId","sourceId") REFERENCES public."HistoricalImportSource"("organizationId","id") ON DELETE RESTRICT,
 FOREIGN KEY("organizationId","productId") REFERENCES public."Product"("organizationId","id") ON DELETE RESTRICT,
 CHECK("record" BETWEEN 1 AND 10001 AND "classification" IN ('VALID','INVALID') AND "duplicate" IN ('DISTINCT','EXACT_REPLAY','CONFLICT','POSSIBLE_MATCH') AND jsonb_typeof("issues")='array' AND jsonb_array_length("issues")<=32 AND octet_length("normalized"::text)<=16384 AND octet_length("semanticKey")<=2048 AND octet_length("semanticPayload")<=2048)
);
CREATE INDEX "HistoricalImportRow_organizationId_sourceId_keySha256_idx" ON public."HistoricalImportRow"("organizationId","sourceId","keySha256");
CREATE INDEX "HistoricalImportRow_organizationId_sourceId_payloadSha256_idx" ON public."HistoricalImportRow"("organizationId","sourceId","payloadSha256");
CREATE TABLE public."HistoricalImportValidationIssue" (
 "id" UUID PRIMARY KEY, "organizationId" UUID NOT NULL, "batchId" UUID NOT NULL, "revision" INTEGER NOT NULL,
 "record" INTEGER NOT NULL, "sequence" INTEGER NOT NULL, "issue" JSONB NOT NULL,
 FOREIGN KEY("organizationId","batchId","revision") REFERENCES public."HistoricalImportRevision"("organizationId","batchId","revision") ON DELETE RESTRICT,
 UNIQUE("organizationId","batchId","revision","record","sequence"),
 CHECK("record" BETWEEN 0 AND 10001 AND "sequence" BETWEEN 0 AND 31 AND octet_length("issue"::text)<=2048)
);
-- Metadata is append-only; batch updates allow only legal staging progression.
CREATE FUNCTION public.historical_import_batch_transition() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF (NEW."organizationId",NEW."storeId",NEW."sourceId",NEW."createdByUserId",NEW."idempotencyKey",NEW."requestFingerprint",NEW."storageKey",NEW."rawFileSha256",NEW."fileSize",NEW."format",NEW."granularity",NEW."sourceType",NEW."timezone",NEW."createdAt",NEW."expiresAt",NEW."retentionUntil") IS DISTINCT FROM
    (OLD."organizationId",OLD."storeId",OLD."sourceId",OLD."createdByUserId",OLD."idempotencyKey",OLD."requestFingerprint",OLD."storageKey",OLD."rawFileSha256",OLD."fileSize",OLD."format",OLD."granularity",OLD."sourceType",OLD."timezone",OLD."createdAt",OLD."expiresAt",OLD."retentionUntil") THEN
   RAISE EXCEPTION 'historical_import_provenance_immutable' USING ERRCODE='23514';
 END IF;
 IF NEW."mappingRevision" < OLD."mappingRevision" OR NEW."mappingRevision" > OLD."mappingRevision"+1 OR NEW."validationRevision" < OLD."validationRevision" THEN RAISE EXCEPTION 'historical_import_revision_order' USING ERRCODE='23514'; END IF;
 IF OLD."status"='EXPIRED' AND NEW."status"<>'EXPIRED' THEN RAISE EXCEPTION 'historical_import_expired' USING ERRCODE='23514'; END IF;
 IF OLD."status"<>NEW."status" AND NOT (
   NEW."status"='EXPIRED' OR
   (OLD."status"='UPLOADED' AND NEW."status" IN ('MAPPING_REQUIRED','INVALID','FAILED')) OR
   (OLD."status" IN ('MAPPING_REQUIRED','INVALID','FAILED','PREVIEW_READY') AND NEW."status" IN ('VALIDATING','MAPPING_REQUIRED')) OR
   (OLD."status"='VALIDATING' AND NEW."status" IN ('PREVIEW_READY','INVALID','FAILED','MAPPING_REQUIRED'))
 ) THEN RAISE EXCEPTION 'historical_import_transition' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER historical_import_batch_transition BEFORE UPDATE ON public."HistoricalImportBatch" FOR EACH ROW EXECUTE FUNCTION public.historical_import_batch_transition();
REVOKE ALL ON FUNCTION public.historical_import_batch_transition() FROM PUBLIC,optibiz_app;
REVOKE ALL ON public."HistoricalImportSource",public."HistoricalImportBatch",public."HistoricalImportRevision",public."HistoricalImportRow",public."HistoricalImportValidationIssue" FROM PUBLIC,optibiz_app;
GRANT SELECT,INSERT ON public."HistoricalImportSource",public."HistoricalImportRevision",public."HistoricalImportRow",public."HistoricalImportValidationIssue" TO optibiz_app;
GRANT SELECT,INSERT,UPDATE ON public."HistoricalImportBatch" TO optibiz_app;
INSERT INTO public."Permission"("code","description") VALUES ('historical-import.manage','Stage and inspect tenant historical imports; no operational posting');
INSERT INTO public."RolePermission"("roleCode","permissionCode") VALUES ('OWNER','historical-import.manage'),('MANAGER','historical-import.manage');
