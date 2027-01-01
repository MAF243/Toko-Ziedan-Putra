-- Additive Week 4 aggregate. Prior migrations and existing rows stay unchanged.
ALTER TYPE public."MovementType" ADD VALUE 'SALE_OUT';

CREATE TABLE public."Sale" (
  "id" uuid PRIMARY KEY,
  "organizationId" uuid NOT NULL REFERENCES public."Organization"("id") ON DELETE RESTRICT,
  "storeId" uuid NOT NULL,
  "createdByUserId" uuid NOT NULL REFERENCES public."User"("id") ON DELETE RESTRICT,
  "reference" varchar(38) NOT NULL,
  "soldAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "status" varchar(12) NOT NULL DEFAULT 'POSTED',
  "source" varchar(12) NOT NULL DEFAULT 'MANUAL',
  "currencyCode" varchar(3) NOT NULL,
  "storeNameSnapshot" varchar(120) NOT NULL,
  "actorNameSnapshot" varchar(100) NOT NULL,
  "totalAmount" numeric(18,2) NOT NULL,
  "itemCount" integer NOT NULL,
  "idempotencyKey" uuid NOT NULL,
  "requestFingerprint" char(64) NOT NULL,
  CONSTRAINT "Sale_store_fkey" FOREIGN KEY ("organizationId","storeId") REFERENCES public."Store"("organizationId","id") ON DELETE RESTRICT,
  CONSTRAINT "Sale_domain" CHECK ("status"='POSTED' AND "source"='MANUAL' AND "totalAmount">=0 AND "itemCount" BETWEEN 1 AND 50 AND "requestFingerprint" ~ '^[a-f0-9]{64}$'),
  CONSTRAINT "Sale_organizationId_id_storeId_key" UNIQUE ("organizationId","id","storeId"),
  CONSTRAINT "Sale_organizationId_reference_key" UNIQUE ("organizationId","reference"),
  CONSTRAINT "Sale_organizationId_createdByUserId_idempotencyKey_key" UNIQUE ("organizationId","createdByUserId","idempotencyKey")
);
CREATE INDEX "Sale_organizationId_soldAt_id_idx" ON public."Sale"("organizationId","soldAt","id");
CREATE INDEX "Sale_organizationId_storeId_soldAt_id_idx" ON public."Sale"("organizationId","storeId","soldAt","id");
CREATE TABLE public."SaleItem" (
  "id" uuid PRIMARY KEY,
  "organizationId" uuid NOT NULL REFERENCES public."Organization"("id") ON DELETE RESTRICT,
  "saleId" uuid NOT NULL,
  "storeId" uuid NOT NULL,
  "productId" uuid NOT NULL,
  "inventoryId" uuid NOT NULL,
  "skuSnapshot" varchar(64) NOT NULL,
  "nameSnapshot" varchar(120) NOT NULL,
  "unitSnapshot" varchar(24) NOT NULL,
  "quantity" integer NOT NULL,
  "unitPrice" numeric(18,2) NOT NULL,
  "unitCostSnapshot" numeric(18,2),
  "lineTotal" numeric(18,2) NOT NULL,
  "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SaleItem_sale_fkey" FOREIGN KEY ("organizationId","saleId","storeId") REFERENCES public."Sale"("organizationId","id","storeId") ON DELETE RESTRICT,
  CONSTRAINT "SaleItem_product_fkey" FOREIGN KEY ("organizationId","productId") REFERENCES public."Product"("organizationId","id") ON DELETE RESTRICT,
  CONSTRAINT "SaleItem_inventory_fkey" FOREIGN KEY ("organizationId","inventoryId","storeId","productId") REFERENCES public."Inventory"("organizationId","id","storeId","productId") ON DELETE RESTRICT,
  CONSTRAINT "SaleItem_domain" CHECK ("quantity" BETWEEN 1 AND 1000000000 AND "unitPrice">=0 AND ("unitCostSnapshot" IS NULL OR "unitCostSnapshot">=0) AND "lineTotal"="unitPrice"*"quantity"),
  CONSTRAINT "SaleItem_saleId_productId_key" UNIQUE ("saleId","productId"),
  CONSTRAINT "SaleItem_org_id_inventory_store_product_key" UNIQUE ("organizationId","id","inventoryId","storeId","productId")
);
CREATE INDEX "SaleItem_organizationId_productId_createdAt_idx" ON public."SaleItem"("organizationId","productId","createdAt");
ALTER TABLE public."StockMovement" ADD COLUMN "saleItemId" uuid;
CREATE UNIQUE INDEX "StockMovement_saleItemId_key" ON public."StockMovement"("saleItemId");
CREATE UNIQUE INDEX "StockMovement_sale_identity_key" ON public."StockMovement"("organizationId","saleItemId","inventoryId","storeId","productId");
ALTER TABLE public."StockMovement" ADD CONSTRAINT "StockMovement_saleItem_fkey"
  FOREIGN KEY ("organizationId","saleItemId","inventoryId","storeId","productId")
  REFERENCES public."SaleItem"("organizationId","id","inventoryId","storeId","productId") ON DELETE RESTRICT;
ALTER TABLE public."StockMovement" ADD CONSTRAINT "StockMovement_sale_link"
  CHECK (("movementType"::text='SALE_OUT') = ("saleItemId" IS NOT NULL));

CREATE FUNCTION public.immutable_sale() RETURNS trigger LANGUAGE plpgsql
SET search_path = pg_catalog, public AS $$
BEGIN RAISE EXCEPTION 'posted_sale_is_immutable' USING ERRCODE='23514'; END $$;
CREATE TRIGGER immutable_sale BEFORE UPDATE OR DELETE ON public."Sale" FOR EACH ROW EXECUTE FUNCTION public.immutable_sale();
CREATE TRIGGER immutable_sale_item BEFORE UPDATE OR DELETE ON public."SaleItem" FOR EACH ROW EXECUTE FUNCTION public.immutable_sale();

-- Deferred checks make an incomplete aggregate impossible to commit, including
-- through a future accidentally added runtime write path. Audit is mandatory.
CREATE FUNCTION public.assert_sale_complete() RETURNS trigger LANGUAGE plpgsql
SET search_path = pg_catalog, public AS $$
DECLARE sale_id uuid; header public."Sale"; line_count bigint; amount numeric; units bigint; linked bigint;
BEGIN
  IF TG_TABLE_NAME='Sale' THEN sale_id:=NEW."id"; ELSE sale_id:=NEW."saleId"; END IF;
  SELECT * INTO STRICT header FROM public."Sale" WHERE "id"=sale_id;
  SELECT count(*),sum(si."lineTotal"),sum(si."quantity"),count(sm."id")
    INTO line_count,amount,units,linked FROM public."SaleItem" si
    LEFT JOIN public."StockMovement" sm ON sm."saleItemId"=si."id"
    WHERE si."saleId"=sale_id;
  IF line_count<>header."itemCount" OR amount IS DISTINCT FROM header."totalAmount"
    OR units>1000000000 OR linked<>line_count OR NOT EXISTS (
      SELECT 1 FROM public."AuditLog" a WHERE a."entityId"=sale_id
        AND a."organizationId"=header."organizationId" AND a."actorUserId"=header."createdByUserId" AND a."action"='sale.post') THEN
    RAISE EXCEPTION 'incomplete_posted_sale' USING ERRCODE='23514';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER complete_sale AFTER INSERT ON public."Sale"
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.assert_sale_complete();
CREATE CONSTRAINT TRIGGER complete_sale_item AFTER INSERT ON public."SaleItem"
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.assert_sale_complete();
REVOKE ALL ON FUNCTION public.immutable_sale(),public.assert_sale_complete() FROM PUBLIC,optibiz_app;
REVOKE UPDATE,DELETE,TRUNCATE ON public."Sale",public."SaleItem" FROM optibiz_app;

-- Runtime has no UPDATE privilege on Inventory. Expose only a bounded,
-- tenant/store-scoped lock operation; balances remain writable only by ledger.
CREATE FUNCTION public.lock_sale_inventory(org uuid, store uuid, products uuid[])
RETURNS TABLE ("id" uuid,"productId" uuid,"quantityOnHand" integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
  IF cardinality(products) NOT BETWEEN 1 AND 50 THEN
    RAISE EXCEPTION 'invalid_sale_lock_set' USING ERRCODE='23514';
  END IF;
  RETURN QUERY SELECT i."id",i."productId",i."quantityOnHand"
    FROM public."Inventory" i WHERE i."organizationId"=org AND i."storeId"=store
    AND i."productId"=ANY(products) ORDER BY i."id" FOR UPDATE;
END $$;
REVOKE ALL ON FUNCTION public.lock_sale_inventory(uuid,uuid,uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.lock_sale_inventory(uuid,uuid,uuid[]) TO optibiz_app;

INSERT INTO public."Permission"("code","description") VALUES
('sale.read','Read tenant posted sales'),('sale.create','Post tenant sales and replay own submissions');
INSERT INTO public."RolePermission"("roleCode","permissionCode")
SELECT r::public."RoleCode",p FROM unnest(ARRAY['OWNER','MANAGER','STAFF']) r
CROSS JOIN unnest(ARRAY['sale.read','sale.create']) p;

CREATE OR REPLACE FUNCTION public.apply_stock_movement() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public AS $$
DECLARE balance integer; current_version integer; next_balance bigint; active_store boolean; active_product boolean;
BEGIN
  SELECT i."quantityOnHand", i."version" INTO balance, current_version FROM public."Inventory" i
    WHERE i."id" = NEW."inventoryId" AND i."organizationId" = NEW."organizationId"
      AND i."storeId" = NEW."storeId" AND i."productId" = NEW."productId" FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'inventory_not_found' USING ERRCODE = '23503'; END IF;
  SELECT s."isActive" INTO active_store FROM public."Store" s
    WHERE s."id" = NEW."storeId" AND s."organizationId" = NEW."organizationId" FOR SHARE;
  SELECT p."isActive" INTO active_product FROM public."Product" p
    WHERE p."id" = NEW."productId" AND p."organizationId" = NEW."organizationId" FOR SHARE;
  IF NOT active_store OR NOT active_product THEN RAISE EXCEPTION 'inactive_stock_resource' USING ERRCODE = '23514'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public."Membership" m WHERE m."organizationId" = NEW."organizationId"
    AND m."userId" = NEW."createdByUserId" AND m."status" = 'ACTIVE') THEN
    RAISE EXCEPTION 'stock_actor_not_member' USING ERRCODE = '23514';
  END IF;
  IF NEW."quantityDelta" = 0 OR
    (NEW."movementType" IN ('OPENING','ADJUSTMENT_IN') AND NEW."quantityDelta" <= 0) OR
    (NEW."movementType"::text IN ('ADJUSTMENT_OUT','SALE_OUT') AND NEW."quantityDelta" >= 0) THEN
    RAISE EXCEPTION 'invalid_stock_delta' USING ERRCODE = '23514';
  END IF;
  IF NEW."movementType" = 'OPENING' AND (balance <> 0 OR EXISTS (
    SELECT 1 FROM public."StockMovement" m WHERE m."inventoryId" = NEW."inventoryId")) THEN
    RAISE EXCEPTION 'opening_already_recorded' USING ERRCODE = '23514';
  END IF;
  IF NEW."movementType"::text = 'SALE_OUT' THEN
    IF NEW."saleItemId" IS NULL OR NOT EXISTS (
      SELECT 1 FROM public."SaleItem" si JOIN public."Sale" s ON s."id" = si."saleId"
      WHERE si."id" = NEW."saleItemId" AND si."organizationId" = NEW."organizationId"
        AND si."storeId" = NEW."storeId" AND si."productId" = NEW."productId"
        AND si."inventoryId" = NEW."inventoryId" AND si."quantity" = -NEW."quantityDelta"
        AND s."createdByUserId" = NEW."createdByUserId") THEN
      RAISE EXCEPTION 'invalid_sale_movement' USING ERRCODE = '23514';
    END IF;
  ELSIF NEW."saleItemId" IS NOT NULL THEN
    RAISE EXCEPTION 'manual_movement_cannot_reference_sale' USING ERRCODE = '23514';
  END IF;
  next_balance := balance::bigint + NEW."quantityDelta"::bigint;
  IF next_balance < 0 OR next_balance > 1000000000 THEN
    RAISE EXCEPTION 'stock_out_of_range' USING ERRCODE = '23514';
  END IF;
  NEW."quantityBefore" := balance;
  NEW."quantityAfter" := next_balance;
  NEW."sequence" := current_version + 1;
  -- Timestamp is assigned after taking the lock, preserving chain ordering.
  NEW."createdAt" := clock_timestamp();
  UPDATE public."Inventory" SET "quantityOnHand" = next_balance, "version" = NEW."sequence", "updatedAt" = NEW."createdAt"
    WHERE "id" = NEW."inventoryId" AND "organizationId" = NEW."organizationId";
  RETURN NEW;
END $$;
