-- =============================================================================
-- TRAKR — IDEMPOTENT SUPABASE / POSTGRESQL SCHEMA, VIEW & ATOMIC RPCs
-- Safe to run repeatedly on empty or existing databases.
-- Synced with Database.md and src/App.tsx.
-- =============================================================================

-- Required for gen_random_uuid()
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Helper trigger function: maintain updated_at automatically
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- 1. SOURCES (Physical wallets, digital banks, cash on hand)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.sources (
  id                TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  name              TEXT NOT NULL,
  role              TEXT NOT NULL DEFAULT '',
  icon              TEXT NOT NULL DEFAULT 'wallet',
  accent_token      TEXT NOT NULL DEFAULT 'var(--sky)',
  accent_soft_token TEXT NOT NULL DEFAULT 'var(--sky-soft)',
  balance           NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
  is_savings_hub    BOOLEAN NOT NULL DEFAULT FALSE,
  show_in_carousel  BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order        INTEGER NOT NULL DEFAULT 0,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_sources_updated_at ON public.sources;
CREATE TRIGGER trg_sources_updated_at
  BEFORE UPDATE ON public.sources
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 2. QUICK ACTIONS (Premade one-tap buttons for repetitive expenses/transfers)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.quick_actions (
  id          TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  label       TEXT NOT NULL,
  amount      NUMERIC(14, 2) NOT NULL CHECK (amount <> 0),
  source_id   TEXT NOT NULL REFERENCES public.sources(id) ON DELETE CASCADE,
  icon        TEXT NOT NULL DEFAULT 'wallet',
  sort_order  INTEGER NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_quick_actions_source
  ON public.quick_actions(source_id, sort_order);

-- -----------------------------------------------------------------------------
-- 3. TRANSACTIONS (Immutable ledger — negative = deduct, positive = add)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.transactions (
  id               TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  source_id        TEXT NOT NULL REFERENCES public.sources(id) ON DELETE CASCADE,
  quick_action_id  TEXT REFERENCES public.quick_actions(id) ON DELETE SET NULL,
  label            TEXT NOT NULL,
  amount           NUMERIC(14, 2) NOT NULL CHECK (amount <> 0),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_transactions_source_created
  ON public.transactions(source_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_transactions_created_desc
  ON public.transactions(created_at DESC);

-- -----------------------------------------------------------------------------
-- 4. SAVINGS BUCKETS (Virtual percentage categories backed by Maya)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.savings_buckets (
  id                 TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  backing_source_id  TEXT NOT NULL REFERENCES public.sources(id) ON DELETE CASCADE,
  name               TEXT NOT NULL,
  percent            NUMERIC(5, 2) NOT NULL CHECK (percent >= 0 AND percent <= 100),
  color_hex          TEXT NOT NULL DEFAULT '#0284c7',
  soft_token         TEXT NOT NULL DEFAULT 'var(--sky-soft)',
  subtext            TEXT NOT NULL DEFAULT '',
  has_drilldown      BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order         INTEGER NOT NULL DEFAULT 0,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_savings_buckets_backing
  ON public.savings_buckets(backing_source_id, sort_order);

DROP TRIGGER IF EXISTS trg_savings_buckets_updated_at ON public.savings_buckets;
CREATE TRIGGER trg_savings_buckets_updated_at
  BEFORE UPDATE ON public.savings_buckets
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 5. BUCKET ALLOCATIONS (Nested % or fixed PHP goals inside any bucket)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.bucket_allocations (
  id          TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  bucket_id   TEXT NOT NULL REFERENCES public.savings_buckets(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  mode        TEXT NOT NULL CHECK (mode IN ('percent', 'fixed')),
  value       NUMERIC(14, 2) NOT NULL CHECK (value >= 0),
  color_hex   TEXT NOT NULL DEFAULT '#0d9488',
  sort_order  INTEGER NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bucket_allocations_bucket
  ON public.bucket_allocations(bucket_id, sort_order);

DROP TRIGGER IF EXISTS trg_bucket_allocations_updated_at ON public.bucket_allocations;
CREATE TRIGGER trg_bucket_allocations_updated_at
  BEFORE UPDATE ON public.bucket_allocations
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 6. APP SETTINGS (Lightweight preferences & schema versioning)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.app_settings (
  key         TEXT PRIMARY KEY,
  value       JSONB NOT NULL,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_app_settings_updated_at ON public.app_settings;
CREATE TRIGGER trg_app_settings_updated_at
  BEFORE UPDATE ON public.app_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 7. SYNC-READY COLUMNS (local-first: user_id for RLS, updated_at/deleted_at for
--    incremental pull + tombstones). Idempotent; safe on existing databases.
--    NOTE: sources.balance is now the OPENING balance. The live balance is
--    derived from transactions (see sources_overview) so offline writes from
--    several devices can never double-apply.
-- -----------------------------------------------------------------------------
ALTER TABLE public.sources            ADD COLUMN IF NOT EXISTS user_id UUID DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.quick_actions      ADD COLUMN IF NOT EXISTS user_id UUID DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.transactions       ADD COLUMN IF NOT EXISTS user_id UUID DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.savings_buckets    ADD COLUMN IF NOT EXISTS user_id UUID DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.bucket_allocations ADD COLUMN IF NOT EXISTS user_id UUID DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.app_settings       ADD COLUMN IF NOT EXISTS user_id UUID DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE public.quick_actions ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE public.transactions  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE public.sources            ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
ALTER TABLE public.quick_actions      ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
ALTER TABLE public.transactions       ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
ALTER TABLE public.savings_buckets    ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
ALTER TABLE public.bucket_allocations ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
ALTER TABLE public.app_settings       ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

-- app_settings: one row per (user, key) instead of per key
ALTER TABLE public.app_settings DROP CONSTRAINT IF EXISTS app_settings_pkey;
ALTER TABLE public.app_settings ADD COLUMN IF NOT EXISTS id TEXT NOT NULL DEFAULT gen_random_uuid()::text;
ALTER TABLE public.app_settings ADD PRIMARY KEY (id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_app_settings_user_key ON public.app_settings(user_id, key);

DROP TRIGGER IF EXISTS trg_quick_actions_updated_at ON public.quick_actions;
CREATE TRIGGER trg_quick_actions_updated_at BEFORE UPDATE ON public.quick_actions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS trg_transactions_updated_at ON public.transactions;
CREATE TRIGGER trg_transactions_updated_at BEFORE UPDATE ON public.transactions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Pull-changes indexes: WHERE user_id = me AND updated_at > cursor
CREATE INDEX IF NOT EXISTS idx_sources_sync            ON public.sources(user_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_quick_actions_sync      ON public.quick_actions(user_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_transactions_sync       ON public.transactions(user_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_savings_buckets_sync    ON public.savings_buckets(user_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_bucket_allocations_sync ON public.bucket_allocations(user_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_app_settings_sync       ON public.app_settings(user_id, updated_at);

-- -----------------------------------------------------------------------------
-- VIEW: sources_overview (Each source paired with its latest transaction)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.sources_overview AS
SELECT
  s.id,
  s.name,
  s.role,
  s.icon,
  s.accent_token,
  s.accent_soft_token,
  (s.balance + COALESCE((SELECT SUM(t2.amount) FROM public.transactions t2
                         WHERE t2.source_id = s.id AND t2.deleted_at IS NULL), 0))::NUMERIC(14, 2) AS balance,
  s.is_savings_hub,
  s.show_in_carousel,
  s.sort_order,
  tx.id          AS latest_tx_id,
  tx.label       AS latest_tx_label,
  tx.amount      AS latest_tx_amount,
  tx.created_at  AS latest_tx_at
FROM public.sources s
LEFT JOIN LATERAL (
  SELECT t.id, t.label, t.amount, t.created_at
  FROM public.transactions t
  WHERE t.source_id = s.id AND t.deleted_at IS NULL
  ORDER BY t.created_at DESC
  LIMIT 1
) tx ON TRUE
WHERE s.deleted_at IS NULL
ORDER BY s.sort_order ASC, s.created_at ASC;

-- Use security_invoker on PostgreSQL 15+ to avoid Supabase linter warnings
DO $$
BEGIN
  IF current_setting('server_version_num')::int >= 150000 THEN
    EXECUTE 'ALTER VIEW public.sources_overview SET (security_invoker = true)';
  END IF;
END;
$$;

-- -----------------------------------------------------------------------------
-- RPC: log_transaction (idempotent ledger insert; client supplies the id)
-- Balance is derived from the ledger, so replaying the same id is harmless.
-- -----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.log_transaction(TEXT, TEXT, NUMERIC, TEXT);
CREATE OR REPLACE FUNCTION public.log_transaction(
  p_id              TEXT,
  p_source_id       TEXT,
  p_label           TEXT,
  p_amount          NUMERIC,
  p_quick_action_id TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER          -- RLS applies: users can only touch their own rows
SET search_path = public
AS $$
DECLARE
  v_tx public.transactions%ROWTYPE;
  v_id TEXT := COALESCE(p_id, gen_random_uuid()::text);
BEGIN
  IF p_amount IS NULL OR p_amount = 0 THEN
    RAISE EXCEPTION 'Amount must be a non-zero number';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.sources WHERE id = p_source_id AND deleted_at IS NULL) THEN
    RAISE EXCEPTION 'Source % not found', p_source_id;
  END IF;

  INSERT INTO public.transactions (id, source_id, quick_action_id, label, amount)
  VALUES (
    v_id,
    p_source_id,
    p_quick_action_id,
    COALESCE(NULLIF(TRIM(p_label), ''), CASE WHEN p_amount < 0 THEN 'Expense' ELSE 'Deposit' END),
    ROUND(p_amount, 2)
  )
  ON CONFLICT (id) DO NOTHING;

  SELECT * INTO v_tx FROM public.transactions WHERE id = v_id;

  RETURN jsonb_build_object('transaction', to_jsonb(v_tx));
END;
$$;

-- -----------------------------------------------------------------------------
-- RPC: update_bucket_splits (Atomic 100%-validated split update)
-- Expected input: [{"id": "emergency", "percent": 40}, ...]
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.update_bucket_splits(
  p_splits JSONB
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY INVOKER          -- RLS applies
SET search_path = public
AS $$
DECLARE
  v_total NUMERIC := 0;
  v_item  JSONB;
  v_pct   NUMERIC;
BEGIN
  IF jsonb_typeof(p_splits) <> 'array' OR jsonb_array_length(p_splits) = 0 THEN
    RAISE EXCEPTION 'Splits payload must be a non-empty JSON array';
  END IF;

  SELECT COALESCE(SUM((elem->>'percent')::NUMERIC), 0)
  INTO v_total
  FROM jsonb_array_elements(p_splits) AS elem;

  IF ABS(v_total - 100) > 0.005 THEN
    RAISE EXCEPTION 'Total bucket split must equal 100%% (got %)', v_total;
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_splits)
  LOOP
    v_pct := (v_item->>'percent')::NUMERIC;
    IF v_pct < 0 OR v_pct > 100 THEN
      RAISE EXCEPTION 'Each bucket percent must be between 0 and 100';
    END IF;

    UPDATE public.savings_buckets
    SET percent = ROUND(v_pct, 2)
    WHERE id = v_item->>'id';
  END LOOP;
END;
$$;

-- -----------------------------------------------------------------------------
-- ROW LEVEL SECURITY: each signed-in user sees and edits only their own rows.
-- The publishable key alone can no longer read data; the user must sign in
-- (Supabase Auth; enable "Anonymous sign-ins" for a no-login personal setup).
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['sources','quick_actions','transactions',
                           'savings_buckets','bucket_allocations','app_settings']
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_owner', t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL TO authenticated '
      'USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid())',
      t || '_owner', t);
  END LOOP;
END;
$$;

REVOKE ALL ON
  public.sources, public.quick_actions, public.transactions,
  public.savings_buckets, public.bucket_allocations, public.app_settings,
  public.sources_overview
FROM anon;

GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.sources, public.quick_actions, public.transactions,
  public.savings_buckets, public.bucket_allocations, public.app_settings
TO authenticated;
GRANT SELECT ON public.sources_overview TO authenticated;
REVOKE EXECUTE ON FUNCTION public.log_transaction(TEXT, TEXT, TEXT, NUMERIC, TEXT) FROM anon;
REVOKE EXECUTE ON FUNCTION public.update_bucket_splits(JSONB) FROM anon;
GRANT EXECUTE ON FUNCTION public.log_transaction(TEXT, TEXT, TEXT, NUMERIC, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_bucket_splits(JSONB) TO authenticated;

-- Notify PostgREST to reload schema cache after DDL changes
NOTIFY pgrst, 'reload schema';
