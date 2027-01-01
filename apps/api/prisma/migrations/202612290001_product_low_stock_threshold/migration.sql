-- Configurable per-product low-stock threshold (default 10 base units)
ALTER TABLE public."Product"
  ADD COLUMN "lowStockThreshold" integer NOT NULL DEFAULT 10;

ALTER TABLE public."Product"
  ADD CONSTRAINT "Product_lowStockThreshold_domain"
  CHECK ("lowStockThreshold" BETWEEN 0 AND 1000000);
