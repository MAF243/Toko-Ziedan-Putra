-- Multi-unit selling conversions per product (Approach #1: Base Unit + Conversion Units)
CREATE TABLE public."ProductUnit" (
  "id" uuid PRIMARY KEY,
  "organizationId" uuid NOT NULL REFERENCES public."Organization"("id") ON DELETE RESTRICT,
  "productId" uuid NOT NULL,
  "unitName" varchar(24) NOT NULL,
  "conversionQty" integer NOT NULL,
  "sellingPrice" numeric(18,2) NOT NULL,
  "isActive" boolean NOT NULL DEFAULT true,
  "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ProductUnit_product_fkey" FOREIGN KEY ("organizationId","productId") REFERENCES public."Product"("organizationId","id") ON DELETE CASCADE,
  CONSTRAINT "ProductUnit_domain" CHECK ("conversionQty" BETWEEN 2 AND 100000 AND "sellingPrice" > 0),
  CONSTRAINT "ProductUnit_organizationId_productId_unitName_key" UNIQUE ("organizationId","productId","unitName")
);

CREATE INDEX "ProductUnit_organizationId_productId_idx" ON public."ProductUnit"("organizationId","productId");
GRANT SELECT, INSERT, UPDATE, DELETE ON public."ProductUnit" TO optibiz_app;

-- Additive conversion snapshot columns on SaleItem (immutable_sale_item safe: no UPDATE executed)
ALTER TABLE public."SaleItem"
  ADD COLUMN "soldQuantity" integer,
  ADD COLUMN "conversionQty" integer NOT NULL DEFAULT 1;

ALTER TABLE public."SaleItem" DROP CONSTRAINT "SaleItem_domain";
ALTER TABLE public."SaleItem" ADD CONSTRAINT "SaleItem_domain" CHECK (
  "quantity" BETWEEN 1 AND 1000000000
  AND "conversionQty" BETWEEN 1 AND 100000
  AND ("soldQuantity" IS NULL OR "soldQuantity" BETWEEN 1 AND 1000000000)
  AND "quantity" = COALESCE("soldQuantity", "quantity") * "conversionQty"
  AND "unitPrice" >= 0
  AND ("unitCostSnapshot" IS NULL OR "unitCostSnapshot" >= 0)
  AND "lineTotal" = "unitPrice" * COALESCE("soldQuantity", "quantity")
);

ALTER TABLE public."SaleItem" DROP CONSTRAINT "SaleItem_saleId_productId_key";
ALTER TABLE public."SaleItem" ADD CONSTRAINT "SaleItem_saleId_productId_unitSnapshot_key" UNIQUE ("saleId","productId","unitSnapshot");
