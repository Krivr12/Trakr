-- =============================================================================
-- TRAKR — IDEMPOTENT STARTER SEED
-- Matches initial prototype data (PHP 25,095.00 total, Today -70, Maya 40/40/10/10).
-- Safe to run repeatedly because every row uses ON CONFLICT DO NOTHING.
-- =============================================================================

-- 1. Sources (Total = 1,845 + 10,000 + 12,450 + 800 = 25,095.00)
INSERT INTO public.sources (
  id, name, role, icon, accent_token, accent_soft_token, balance, is_savings_hub, show_in_carousel, sort_order
)
VALUES
  ('cash',     'Cash',     'On Hand',        'wallet', 'var(--amber)',  'var(--amber-soft)',  1845.00,  FALSE, TRUE,  1),
  ('maya',     'Maya',     'Savings Hub',    'vault',  'var(--teal)',   'var(--teal-soft)',   10000.00, TRUE,  TRUE,  2),
  ('maribank', 'MariBank', 'Main / Payroll', 'bank',   'var(--orange)', 'var(--orange-soft)', 12450.00, FALSE, TRUE,  3),
  ('gcash',    'GCash',    'Backup',         'phone',  'var(--sky)',    'var(--sky-soft)',    800.00,   FALSE, FALSE, 4)
ON CONFLICT (id) DO NOTHING;

-- 2. Quick Actions (6 starter one-tap buttons)
INSERT INTO public.quick_actions (id, label, amount, source_id, icon, sort_order)
VALUES
  ('q1', 'Commute Fare',     -70.00,  'cash',     'bus',           1),
  ('q2', 'Jeep / MRT',       -35.00,  'cash',     'route',         2),
  ('q3', 'Coffee / Drink',   -120.00, 'cash',     'coffee',        3),
  ('q4', 'Post-Run Meal',    -150.00, 'gcash',    'utensils',      4),
  ('q5', 'Transfer to Maya', 2500.00, 'maya',     'vault',         5),
  ('q6', 'Allowance / Pay',  5000.00, 'maribank', 'arrowDownLeft', 6)
ON CONFLICT (id) DO NOTHING;

-- 3. Latest Transactions (Today net: -70 + 2500 - 2500 = -70.00)
-- Timestamp guards ensure starter "today" entries stay on the current day even past midnight.
INSERT INTO public.transactions (id, source_id, quick_action_id, label, amount, created_at)
VALUES
  (
    'seed_tx_cash',
    'cash',
    'q1',
    'Commute Fare',
    -70.00,
    CASE WHEN EXTRACT(HOUR FROM NOW()) >= 3 THEN NOW() - INTERVAL '2 hours' ELSE NOW() - INTERVAL '2 minutes' END
  ),
  (
    'seed_tx_maya',
    'maya',
    'q5',
    'Transfer from MariBank',
    2500.00,
    CASE WHEN EXTRACT(HOUR FROM NOW()) >= 5 THEN NOW() - INTERVAL '4 hours' ELSE NOW() - INTERVAL '4 minutes' END
  ),
  (
    'seed_tx_maribank',
    'maribank',
    NULL,
    'Transfer to Maya',
    -2500.00,
    CASE WHEN EXTRACT(HOUR FROM NOW()) >= 5 THEN NOW() - INTERVAL '4 hours' ELSE NOW() - INTERVAL '4 minutes' END
  ),
  (
    'seed_tx_gcash',
    'gcash',
    NULL,
    'Load / Data Promo',
    -99.00,
    NOW() - INTERVAL '1 day'
  )
ON CONFLICT (id) DO NOTHING;

-- 4. Savings Buckets (Backed by Maya, summing to 100%)
INSERT INTO public.savings_buckets (
  id, backing_source_id, name, percent, color_hex, soft_token, subtext, has_drilldown, sort_order
)
VALUES
  ('emergency', 'maya', 'Emergency Funds', 40.00, '#22c55e', 'var(--teal-soft)',   'Unallocated · Ready', FALSE, 1),
  ('travel',    'maya', 'Travel Funds',    40.00, '#2563eb', 'var(--sky-soft)',    'Drill-down enabled',  TRUE,  2),
  ('savings',   'maya', 'Savings',         10.00, '#4f46e5', 'var(--indigo-soft)', 'Long-term reserve',   FALSE, 3),
  ('wants',     'maya', 'Wants',           10.00, '#f97316', 'var(--orange-soft)', 'Guilt-free spend',    FALSE, 4)
ON CONFLICT (id) DO NOTHING;

-- 5. Travel Funds Sub-Allocations (20% Vietnam, 80% Japan)
INSERT INTO public.bucket_allocations (id, bucket_id, name, mode, value, color_hex, sort_order)
VALUES
  ('t1', 'travel', 'Vietnam', 'percent', 20.00, '#22c55e', 1),
  ('t2', 'travel', 'Japan',   'percent', 80.00, '#2563eb', 2)
ON CONFLICT (id) DO NOTHING;

-- 6. App Settings
INSERT INTO public.app_settings (key, value)
VALUES
  ('schema_version', '"1.0.0"'::jsonb),
  ('currency',       '"PHP"'::jsonb),
  ('default_theme',  '"light"'::jsonb)
ON CONFLICT (key) DO NOTHING;