ALTER TABLE public.loans ADD COLUMN IF NOT EXISTS topup_installment_deduction numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS topup_settled_installments jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS topup_rollover_amount numeric;