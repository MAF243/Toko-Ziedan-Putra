-- Historical sale facts: accepted analytical facts.
-- Does not mutate operational Sales, SaleItems, Inventory, or StockMovement.

ALTER TABLE public."HistoricalImportBatch" ADD COLUMN IF NOT EXISTS "acceptedAt" TIMESTAMP(3);

-- Drop old check constraint and re-add with CONFIRMED status
ALTER TABLE public."HistoricalImportBatch" DROP CONSTRAINT IF EXISTS "historical_batch_profile";
ALTER TABLE public."HistoricalImportBatch" ADD CONSTRAINT "historical_batch_profile" CHECK (
  "format" IN ('CSV','XLSX') AND
  "granularity" IN ('TRANSACTION_ITEM','DAILY_PRODUCT_AGGREGATE') AND
  "sourceType" IN ('REAL','SYNTHETIC','UNKNOWN') AND
  "status" IN ('UPLOADED','MAPPING_REQUIRED','VALIDATING','PREVIEW_READY','INVALID','FAILED','EXPIRED','CONFIRMED')
);

-- Update trigger function to allow transition to CONFIRMED
CREATE OR REPLACE FUNCTION public.historical_import_batch_transition() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF (NEW."organizationId",NEW."storeId",NEW."sourceId",NEW."createdByUserId",NEW."idempotencyKey",NEW."requestFingerprint",NEW."storageKey",NEW."rawFileSha256",NEW."fileSize",NEW."format",NEW."granularity",NEW."sourceType",NEW."timezone",NEW."createdAt",NEW."expiresAt",NEW."retentionUntil") IS DISTINCT FROM
    (OLD."organizationId",OLD."storeId",OLD."sourceId",OLD."createdByUserId",OLD."idempotencyKey",OLD."requestFingerprint",OLD."storageKey",OLD."rawFileSha256",OLD."fileSize",OLD."format",OLD."granularity",OLD."sourceType",OLD."timezone",OLD."createdAt",OLD."expiresAt",OLD."retentionUntil") THEN
   RAISE EXCEPTION 'historical_import_provenance_immutable' USING ERRCODE='23514';
 END IF;
 IF NEW."mappingRevision" < OLD."mappingRevision" OR NEW."mappingRevision" > OLD."mappingRevision"+1 OR NEW."validationRevision" < OLD."validationRevision" THEN RAISE EXCEPTION 'historical_import_revision_order' USING ERRCODE='23514'; END IF;
 IF OLD."status"='EXPIRED' AND NEW."status"<>'EXPIRED' THEN RAISE EXCEPTION 'historical_import_expired' USING ERRCODE='23514'; END IF;
 IF OLD."status"='CONFIRMED' AND NEW."status"<>'CONFIRMED' THEN RAISE EXCEPTION 'historical_import_already_confirmed' USING ERRCODE='23514'; END IF;
 IF OLD."status"<>NEW."status" AND NOT (
   NEW."status"='EXPIRED' OR
   (OLD."status"='UPLOADED' AND NEW."status" IN ('MAPPING_REQUIRED','INVALID','FAILED')) OR
   (OLD."status" IN ('MAPPING_REQUIRED','INVALID','FAILED','PREVIEW_READY') AND NEW."status" IN ('VALIDATING','MAPPING_REQUIRED')) OR
   (OLD."status"='VALIDATING' AND NEW."status" IN ('PREVIEW_READY','INVALID','FAILED','MAPPING_REQUIRED')) OR
   (OLD."status"='PREVIEW_READY' AND NEW."status"='CONFIRMED')
 ) THEN RAISE EXCEPTION 'historical_import_transition' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;

CREATE TABLE IF NOT EXISTS public."HistoricalSaleFact" (
  "id" UUID PRIMARY KEY,
  "organizationId" UUID NOT NULL REFERENCES public."Organization"("id") ON DELETE RESTRICT,
  "storeId" UUID NOT NULL,
  "sourceId" UUID NOT NULL,
  "productId" UUID,
  "batchId" UUID NOT NULL,
  "record" INTEGER NOT NULL,
  "granularity" VARCHAR(24) NOT NULL,
  "soldAt" TIMESTAMP(3) NOT NULL,
  "timezone" VARCHAR(64) NOT NULL,
  "quantity" INTEGER NOT NULL,
  "unitPrice" DECIMAL(18,2),
  "totalAmount" DECIMAL(18,2),
  "sourceRecordId" VARCHAR(100),
  "transactionId" VARCHAR(100),
  "skuSnapshot" VARCHAR(64) NOT NULL,
  "nameSnapshot" VARCHAR(120),
  "unitSnapshot" VARCHAR(24),
  "semanticKey" TEXT,
  "payloadSha256" CHAR(64),
  "acceptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "HistoricalSaleFact_organizationId_id_key" UNIQUE("organizationId", "id"),
  CONSTRAINT "HistoricalSaleFact_org_source_semantic_key" UNIQUE("organizationId", "sourceId", "semanticKey"),
  CONSTRAINT "HistoricalSaleFact_store_fkey" FOREIGN KEY("organizationId", "storeId") REFERENCES public."Store"("organizationId", "id") ON DELETE RESTRICT,
  CONSTRAINT "HistoricalSaleFact_source_fkey" FOREIGN KEY("organizationId", "sourceId") REFERENCES public."HistoricalImportSource"("organizationId", "id") ON DELETE RESTRICT,
  CONSTRAINT "HistoricalSaleFact_product_fkey" FOREIGN KEY("organizationId", "productId") REFERENCES public."Product"("organizationId", "id") ON DELETE RESTRICT,
  CONSTRAINT "HistoricalSaleFact_batch_fkey" FOREIGN KEY("organizationId", "batchId") REFERENCES public."HistoricalImportBatch"("organizationId", "id") ON DELETE RESTRICT,
  CONSTRAINT "historical_sale_fact_quantity" CHECK ("quantity" > 0 AND "quantity" <= 1000000)
);

CREATE INDEX IF NOT EXISTS "HistoricalSaleFact_org_store_soldAt_idx" ON public."HistoricalSaleFact"("organizationId", "storeId", "soldAt", "id");
CREATE INDEX IF NOT EXISTS "HistoricalSaleFact_org_product_soldAt_idx" ON public."HistoricalSaleFact"("organizationId", "productId", "soldAt", "id");
CREATE INDEX IF NOT EXISTS "HistoricalSaleFact_org_batch_idx" ON public."HistoricalSaleFact"("organizationId", "batchId", "record");

REVOKE ALL ON public."HistoricalSaleFact" FROM PUBLIC,optibiz_app;
GRANT SELECT, INSERT ON public."HistoricalSaleFact" TO optibiz_app;

