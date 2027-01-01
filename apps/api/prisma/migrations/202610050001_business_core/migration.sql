-- CreateEnum
CREATE TYPE "MovementType" AS ENUM ('OPENING', 'ADJUSTMENT_IN', 'ADJUSTMENT_OUT');

-- AlterTable
ALTER TABLE "AuditLog" ADD COLUMN     "metadata" JSONB;

-- CreateTable
CREATE TABLE "Store" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "address" VARCHAR(500),
    "timezone" VARCHAR(64) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Store_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Category" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" VARCHAR(500),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Category_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Product" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "categoryId" UUID NOT NULL,
    "sku" VARCHAR(64) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" VARCHAR(500),
    "sellingPrice" DECIMAL(18,2) NOT NULL,
    "defaultCost" DECIMAL(18,2),
    "barcode" VARCHAR(64),
    "unit" VARCHAR(24) NOT NULL,
    "packSize" INTEGER NOT NULL DEFAULT 1,
    "minimumOrderQuantity" INTEGER,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Product_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Supplier" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "code" VARCHAR(40),
    "name" VARCHAR(120) NOT NULL,
    "contactName" VARCHAR(120),
    "email" VARCHAR(254),
    "phone" VARCHAR(40),
    "address" VARCHAR(500),
    "defaultLeadTimeDays" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Supplier_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductSupplier" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "productId" UUID NOT NULL,
    "supplierId" UUID NOT NULL,
    "supplierSku" VARCHAR(64),
    "unitCost" DECIMAL(18,2),
    "leadTimeDays" INTEGER NOT NULL,
    "minimumOrderQuantity" INTEGER,
    "isPreferred" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductSupplier_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Inventory" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "storeId" UUID NOT NULL,
    "productId" UUID NOT NULL,
    "quantityOnHand" INTEGER NOT NULL DEFAULT 0,
    "version" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Inventory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockMovement" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "storeId" UUID NOT NULL,
    "productId" UUID NOT NULL,
    "inventoryId" UUID NOT NULL,
    "movementType" "MovementType" NOT NULL,
    "quantityDelta" INTEGER NOT NULL,
    "quantityBefore" INTEGER NOT NULL,
    "quantityAfter" INTEGER NOT NULL,
    "sequence" INTEGER NOT NULL,
    "reason" VARCHAR(500) NOT NULL,
    "createdByUserId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StockMovement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Store_organizationId_id_key" ON "Store"("organizationId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Store_organizationId_code_key" ON "Store"("organizationId", "code");

-- CreateIndex
CREATE INDEX "Category_organizationId_name_idx" ON "Category"("organizationId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "Category_organizationId_id_key" ON "Category"("organizationId", "id");

-- CreateIndex
CREATE INDEX "Product_organizationId_categoryId_idx" ON "Product"("organizationId", "categoryId");

-- CreateIndex
CREATE UNIQUE INDEX "Product_organizationId_id_key" ON "Product"("organizationId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Product_organizationId_sku_key" ON "Product"("organizationId", "sku");

-- CreateIndex
CREATE UNIQUE INDEX "Product_organizationId_barcode_key" ON "Product"("organizationId", "barcode");

-- CreateIndex
CREATE UNIQUE INDEX "Supplier_organizationId_id_key" ON "Supplier"("organizationId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Supplier_organizationId_code_key" ON "Supplier"("organizationId", "code");

-- CreateIndex
CREATE INDEX "ProductSupplier_organizationId_supplierId_idx" ON "ProductSupplier"("organizationId", "supplierId");

-- CreateIndex
CREATE UNIQUE INDEX "ProductSupplier_organizationId_productId_supplierId_key" ON "ProductSupplier"("organizationId", "productId", "supplierId");

-- CreateIndex
CREATE INDEX "Inventory_organizationId_productId_idx" ON "Inventory"("organizationId", "productId");

-- CreateIndex
CREATE UNIQUE INDEX "Inventory_organizationId_id_storeId_productId_key" ON "Inventory"("organizationId", "id", "storeId", "productId");

-- CreateIndex
CREATE UNIQUE INDEX "Inventory_organizationId_storeId_productId_key" ON "Inventory"("organizationId", "storeId", "productId");

-- CreateIndex
CREATE INDEX "StockMovement_organizationId_createdAt_id_idx" ON "StockMovement"("organizationId", "createdAt", "id");

-- CreateIndex
CREATE INDEX "StockMovement_organizationId_storeId_createdAt_idx" ON "StockMovement"("organizationId", "storeId", "createdAt");

-- CreateIndex
CREATE INDEX "StockMovement_organizationId_productId_createdAt_idx" ON "StockMovement"("organizationId", "productId", "createdAt");

-- CreateIndex
CREATE INDEX "StockMovement_inventoryId_createdAt_idx" ON "StockMovement"("inventoryId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "StockMovement_inventoryId_sequence_key" ON "StockMovement"("inventoryId", "sequence");

-- AddForeignKey
ALTER TABLE "Store" ADD CONSTRAINT "Store_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Category" ADD CONSTRAINT "Category_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Product" ADD CONSTRAINT "Product_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Product" ADD CONSTRAINT "Product_organizationId_categoryId_fkey" FOREIGN KEY ("organizationId", "categoryId") REFERENCES "Category"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Supplier" ADD CONSTRAINT "Supplier_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductSupplier" ADD CONSTRAINT "ProductSupplier_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductSupplier" ADD CONSTRAINT "ProductSupplier_organizationId_productId_fkey" FOREIGN KEY ("organizationId", "productId") REFERENCES "Product"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductSupplier" ADD CONSTRAINT "ProductSupplier_organizationId_supplierId_fkey" FOREIGN KEY ("organizationId", "supplierId") REFERENCES "Supplier"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Inventory" ADD CONSTRAINT "Inventory_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Inventory" ADD CONSTRAINT "Inventory_organizationId_storeId_fkey" FOREIGN KEY ("organizationId", "storeId") REFERENCES "Store"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Inventory" ADD CONSTRAINT "Inventory_organizationId_productId_fkey" FOREIGN KEY ("organizationId", "productId") REFERENCES "Product"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_organizationId_inventoryId_storeId_productId_fkey" FOREIGN KEY ("organizationId", "inventoryId", "storeId", "productId") REFERENCES "Inventory"("organizationId", "id", "storeId", "productId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Tenant-scoped canonical identifiers and domain bounds supplement Prisma's FKs.
CREATE UNIQUE INDEX "Category_tenant_name_ci" ON public."Category" ("organizationId", lower("name"));
CREATE UNIQUE INDEX "ProductSupplier_preferred" ON public."ProductSupplier" ("organizationId", "productId") WHERE "isPreferred";
ALTER TABLE public."Store" ADD CONSTRAINT "Store_code_canonical" CHECK ("code" ~ '^[A-Z0-9][A-Z0-9_-]{0,39}$');
ALTER TABLE public."Product" ADD CONSTRAINT "Product_domain" CHECK (
  "sku" ~ '^[A-Z0-9][A-Z0-9_-]{0,63}$' AND "sellingPrice" >= 0 AND
  ("defaultCost" IS NULL OR "defaultCost" >= 0) AND "packSize" BETWEEN 1 AND 1000000000 AND
  ("minimumOrderQuantity" IS NULL OR "minimumOrderQuantity" BETWEEN 1 AND 1000000000));
ALTER TABLE public."Supplier" ADD CONSTRAINT "Supplier_domain" CHECK (
  ("code" IS NULL OR "code" ~ '^[A-Z0-9][A-Z0-9_-]{0,39}$') AND "defaultLeadTimeDays" BETWEEN 0 AND 3650);
ALTER TABLE public."ProductSupplier" ADD CONSTRAINT "ProductSupplier_domain" CHECK (
  "leadTimeDays" BETWEEN 0 AND 3650 AND ("unitCost" IS NULL OR "unitCost" >= 0) AND
  ("minimumOrderQuantity" IS NULL OR "minimumOrderQuantity" BETWEEN 1 AND 1000000000));
ALTER TABLE public."Inventory" ADD CONSTRAINT "Inventory_quantity_range" CHECK ("quantityOnHand" BETWEEN 0 AND 1000000000);
ALTER TABLE public."StockMovement" ADD CONSTRAINT "StockMovement_math" CHECK (
  "quantityDelta" <> 0 AND "quantityDelta" BETWEEN -1000000000 AND 1000000000 AND
  "quantityBefore" BETWEEN 0 AND 1000000000 AND "quantityAfter" BETWEEN 0 AND 1000000000 AND
  "quantityAfter" = "quantityBefore" + "quantityDelta" AND length(btrim("reason")) BETWEEN 1 AND 500);

CREATE FUNCTION public.inventory_zero_only() RETURNS trigger LANGUAGE plpgsql
SET search_path = pg_catalog, public AS $$
BEGIN
  IF NEW."quantityOnHand" <> 0 OR NEW."version" <> 0 THEN RAISE EXCEPTION 'inventory_requires_zero_start' USING ERRCODE = '23514'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER inventory_zero_only BEFORE INSERT ON public."Inventory"
FOR EACH ROW EXECUTE FUNCTION public.inventory_zero_only();

-- Fixed search path and fully qualified tables; no dynamic SQL. This function
-- executes only through the trigger, never as a callable runtime write API.
CREATE FUNCTION public.apply_stock_movement() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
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
    (NEW."movementType" = 'ADJUSTMENT_OUT' AND NEW."quantityDelta" >= 0) THEN
    RAISE EXCEPTION 'invalid_stock_delta' USING ERRCODE = '23514';
  END IF;
  IF NEW."movementType" = 'OPENING' AND (balance <> 0 OR EXISTS (
    SELECT 1 FROM public."StockMovement" m WHERE m."inventoryId" = NEW."inventoryId")) THEN
    RAISE EXCEPTION 'opening_already_recorded' USING ERRCODE = '23514';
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
CREATE TRIGGER apply_stock_movement BEFORE INSERT ON public."StockMovement"
FOR EACH ROW EXECUTE FUNCTION public.apply_stock_movement();

CREATE FUNCTION public.immutable_stock_movement() RETURNS trigger LANGUAGE plpgsql
SET search_path = pg_catalog, public AS $$
BEGIN RAISE EXCEPTION 'stock_movement_is_immutable' USING ERRCODE = '23514'; END $$;
CREATE TRIGGER immutable_stock_movement BEFORE UPDATE OR DELETE ON public."StockMovement"
FOR EACH ROW EXECUTE FUNCTION public.immutable_stock_movement();

REVOKE ALL ON FUNCTION public.apply_stock_movement(), public.inventory_zero_only(), public.immutable_stock_movement() FROM PUBLIC, optibiz_app;
REVOKE UPDATE, DELETE, TRUNCATE ON public."Inventory" FROM optibiz_app;
REVOKE UPDATE, DELETE, TRUNCATE ON public."StockMovement" FROM optibiz_app;
REVOKE DELETE, TRUNCATE ON public."Store", public."Category", public."Product", public."Supplier", public."ProductSupplier" FROM optibiz_app;

INSERT INTO public."Permission" ("code", "description") VALUES
('store.read','Read tenant stores'), ('store.manage','Manage tenant stores'),
('category.read','Read tenant categories'), ('category.manage','Manage tenant categories'),
('product.read','Read tenant catalog and supplier links'), ('product.manage','Manage catalog and supplier links'),
('supplier.read','Read tenant suppliers'), ('supplier.manage','Manage tenant suppliers'),
('inventory.read','Read tenant inventory'), ('inventory.adjust','Create inventory and append stock adjustments'),
('stock_movement.read','Read immutable tenant stock ledger');
INSERT INTO public."RolePermission" ("roleCode", "permissionCode")
SELECT r::public."RoleCode", p."code" FROM unnest(ARRAY['OWNER','MANAGER']) r
CROSS JOIN public."Permission" p WHERE p."code" IN ('store.read','store.manage','category.read','category.manage',
'product.read','product.manage','supplier.read','supplier.manage','inventory.read','inventory.adjust','stock_movement.read');
INSERT INTO public."RolePermission" ("roleCode", "permissionCode") SELECT 'STAFF', p."code" FROM public."Permission" p
WHERE p."code" IN ('store.read','category.read','product.read','supplier.read','inventory.read','stock_movement.read');
