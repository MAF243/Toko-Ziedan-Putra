-- Persist POS payment method, cash received, and change amount on Sale records
ALTER TABLE public."Sale"
  ADD COLUMN IF NOT EXISTS "paymentMethod" VARCHAR(16) NOT NULL DEFAULT 'CASH',
  ADD COLUMN IF NOT EXISTS "cashPaid" DECIMAL(18, 2),
  ADD COLUMN IF NOT EXISTS "changeAmount" DECIMAL(18, 2);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'Sale_paymentMethod_check'
  ) THEN
    ALTER TABLE public."Sale"
      ADD CONSTRAINT "Sale_paymentMethod_check"
      CHECK ("paymentMethod" IN ('CASH', 'NON_CASH'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'Sale_cashPaid_check'
  ) THEN
    ALTER TABLE public."Sale"
      ADD CONSTRAINT "Sale_cashPaid_check"
      CHECK ("cashPaid" IS NULL OR "cashPaid" >= "totalAmount");
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'Sale_changeAmount_check'
  ) THEN
    ALTER TABLE public."Sale"
      ADD CONSTRAINT "Sale_changeAmount_check"
      CHECK ("changeAmount" IS NULL OR "changeAmount" >= 0);
  END IF;
END $$;
