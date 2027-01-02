-- TEKO API schema v35. Additive only; existing records and internal IDs are preserved.

CREATE TABLE IF NOT EXISTS teko_schema_migrations (
  version integer PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS teko_users (
  id text PRIMARY KEY,
  email text NOT NULL,
  full_name text NOT NULL,
  phone text,
  role text NOT NULL DEFAULT 'Client' CHECK (role IN ('Client', 'Vendeur', 'Admin')),
  password_hash text NOT NULL,
  provider text NOT NULL DEFAULT 'email' CHECK (provider IN ('email', 'google')),
  google_sub text,
  invite_code text,
  referred_by text REFERENCES teko_users(id) ON DELETE SET NULL,
  profile jsonb NOT NULL DEFAULT '{}'::jsonb,
  disabled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS teko_users_email_ci_uq ON teko_users (lower(email));
CREATE UNIQUE INDEX IF NOT EXISTS teko_users_phone_uq ON teko_users (phone) WHERE phone IS NOT NULL AND phone <> '';
CREATE UNIQUE INDEX IF NOT EXISTS teko_users_invite_code_ci_uq ON teko_users (lower(invite_code)) WHERE invite_code IS NOT NULL;
ALTER TABLE teko_users ADD COLUMN IF NOT EXISTS google_sub text;
CREATE UNIQUE INDEX IF NOT EXISTS teko_users_google_sub_uq ON teko_users (google_sub) WHERE google_sub IS NOT NULL;
ALTER TABLE teko_users ADD COLUMN IF NOT EXISTS current_location_latitude double precision;
ALTER TABLE teko_users ADD COLUMN IF NOT EXISTS current_location_longitude double precision;
ALTER TABLE teko_users ADD COLUMN IF NOT EXISTS current_location_accuracy_m double precision;
ALTER TABLE teko_users ADD COLUMN IF NOT EXISTS current_location_city text;
ALTER TABLE teko_users ADD COLUMN IF NOT EXISTS current_location_region text;
ALTER TABLE teko_users ADD COLUMN IF NOT EXISTS current_location_country text;
ALTER TABLE teko_users ADD COLUMN IF NOT EXISTS current_location_consent_at timestamptz;
ALTER TABLE teko_users ADD COLUMN IF NOT EXISTS current_location_updated_at timestamptz;

CREATE TABLE IF NOT EXISTS teko_device_installations (
  id text PRIMARY KEY,
  installation_id text NOT NULL UNIQUE,
  platform text NOT NULL CHECK (platform IN ('android', 'ios')),
  manufacturer text,
  brand text,
  model_name text,
  os_version text,
  app_version text,
  app_build text,
  is_physical_device boolean,
  integrity_provider text NOT NULL DEFAULT 'none'
    CHECK (integrity_provider IN ('none', 'play_integrity', 'app_attest')),
  integrity_status text NOT NULL DEFAULT 'not_configured'
    CHECK (integrity_status IN ('not_configured', 'pending', 'verified', 'failed', 'unsupported')),
  integrity_last_verified_at timestamptz,
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS teko_device_installations_last_seen_idx
  ON teko_device_installations (last_seen_at DESC);
ALTER TABLE teko_device_installations
  ADD COLUMN IF NOT EXISTS supported_app_icon_ids text[] NOT NULL DEFAULT ARRAY[]::text[];
ALTER TABLE teko_device_installations
  ADD COLUMN IF NOT EXISTS applied_app_icon_id text;
ALTER TABLE teko_device_installations
  ADD COLUMN IF NOT EXISTS visual_identity_config_version integer NOT NULL DEFAULT 0;
ALTER TABLE teko_device_installations
  ADD COLUMN IF NOT EXISTS visual_identity_status text NOT NULL DEFAULT 'unreported'
    CHECK (visual_identity_status IN ('unreported', 'applied', 'unsupported', 'disabled', 'unavailable', 'failed'));
ALTER TABLE teko_device_installations
  ADD COLUMN IF NOT EXISTS visual_identity_checked_at timestamptz;

CREATE TABLE IF NOT EXISTS teko_device_user_links (
  device_id text NOT NULL REFERENCES teko_device_installations(id) ON DELETE CASCADE,
  user_id text NOT NULL REFERENCES teko_users(id) ON DELETE CASCADE,
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  login_count integer NOT NULL DEFAULT 1 CHECK (login_count > 0),
  PRIMARY KEY (device_id, user_id)
);
CREATE INDEX IF NOT EXISTS teko_device_user_links_user_idx
  ON teko_device_user_links (user_id, last_seen_at DESC);
CREATE INDEX IF NOT EXISTS teko_device_user_links_device_idx
  ON teko_device_user_links (device_id, first_seen_at DESC);
ALTER TABLE teko_device_user_links
  ADD COLUMN IF NOT EXISTS trusted_at timestamptz;

CREATE TABLE IF NOT EXISTS teko_device_events (
  id text PRIMARY KEY,
  device_id text REFERENCES teko_device_installations(id) ON DELETE SET NULL,
  installation_id text,
  user_id text REFERENCES teko_users(id) ON DELETE SET NULL,
  event_type text NOT NULL,
  ip_address text,
  city text,
  country text,
  user_agent text,
  risk_score integer NOT NULL DEFAULT 0 CHECK (risk_score BETWEEN 0 AND 100),
  risk_signals jsonb NOT NULL DEFAULT '[]'::jsonb,
  occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS teko_device_events_user_time_idx
  ON teko_device_events (user_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS teko_device_events_device_time_idx
  ON teko_device_events (device_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS teko_device_events_ip_time_idx
  ON teko_device_events (ip_address, occurred_at DESC);
CREATE INDEX IF NOT EXISTS teko_device_events_installation_time_idx
  ON teko_device_events (installation_id, occurred_at DESC);

CREATE TABLE IF NOT EXISTS teko_risk_assessments (
  entity_type text NOT NULL CHECK (entity_type IN ('user', 'order')),
  entity_id text NOT NULL,
  risk_score integer NOT NULL CHECK (risk_score BETWEEN 0 AND 100),
  risk_level text NOT NULL CHECK (risk_level IN ('low', 'medium', 'high', 'critical')),
  signals jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (entity_type, entity_id)
);
CREATE INDEX IF NOT EXISTS teko_risk_assessments_score_idx
  ON teko_risk_assessments (risk_score DESC, updated_at DESC);

CREATE TABLE IF NOT EXISTS teko_sessions (
  token_hash text PRIMARY KEY,
  user_id text NOT NULL REFERENCES teko_users(id) ON DELETE CASCADE,
  device_id text REFERENCES teko_device_installations(id) ON DELETE SET NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE teko_sessions
  ADD COLUMN IF NOT EXISTS device_id text REFERENCES teko_device_installations(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS teko_sessions_user_expiry_idx ON teko_sessions (user_id, expires_at);

CREATE TABLE IF NOT EXISTS teko_user_settings (
  user_id text PRIMARY KEY REFERENCES teko_users(id) ON DELETE CASCADE,
  settings jsonb NOT NULL DEFAULT '{"notifications":true,"promotions":true}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS teko_shops (
  id text PRIMARY KEY,
  owner_id text NOT NULL REFERENCES teko_users(id) ON DELETE CASCADE,
  name text NOT NULL,
  status text NOT NULL DEFAULT 'draft',
  visibility text NOT NULL DEFAULT 'private',
  city text,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  admin_certified_at timestamptz,
  admin_certified_by text REFERENCES teko_users(id) ON DELETE SET NULL,
  admin_private_at timestamptz,
  admin_private_by text REFERENCES teko_users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE teko_shops ADD COLUMN IF NOT EXISTS admin_certified_at timestamptz;
ALTER TABLE teko_shops ADD COLUMN IF NOT EXISTS admin_certified_by text REFERENCES teko_users(id) ON DELETE SET NULL;
ALTER TABLE teko_shops ADD COLUMN IF NOT EXISTS admin_private_at timestamptz;
ALTER TABLE teko_shops ADD COLUMN IF NOT EXISTS admin_private_by text REFERENCES teko_users(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS teko_shops_public_idx ON teko_shops (status, visibility, updated_at DESC);
CREATE INDEX IF NOT EXISTS teko_shops_owner_idx ON teko_shops (owner_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS teko_products (
  id text PRIMARY KEY,
  shop_id text NOT NULL REFERENCES teko_shops(id) ON DELETE CASCADE,
  owner_id text NOT NULL REFERENCES teko_users(id) ON DELETE CASCADE,
  name text NOT NULL,
  category text,
  price numeric(14,2) NOT NULL CHECK (price >= 0),
  status text NOT NULL DEFAULT 'draft',
  product_type text NOT NULL DEFAULT 'physical',
  stock integer CHECK (stock IS NULL OR stock >= 0),
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS teko_products_public_idx ON teko_products (status, category, updated_at DESC);
CREATE INDEX IF NOT EXISTS teko_products_shop_idx ON teko_products (shop_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS teko_products_owner_idx ON teko_products (owner_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS teko_cart_items (
  user_id text NOT NULL REFERENCES teko_users(id) ON DELETE CASCADE,
  product_id text NOT NULL REFERENCES teko_products(id) ON DELETE CASCADE,
  variant_key text NOT NULL DEFAULT '',
  quantity integer NOT NULL CHECK (quantity > 0),
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, product_id)
);
ALTER TABLE teko_cart_items ADD COLUMN IF NOT EXISTS variant_key text NOT NULL DEFAULT '';
DO $$
DECLARE
  existing_primary_key text;
BEGIN
  SELECT conname INTO existing_primary_key
    FROM pg_constraint
   WHERE conrelid = 'teko_cart_items'::regclass
     AND contype = 'p'
     AND pg_get_constraintdef(oid) NOT LIKE '%variant_key%';
  IF existing_primary_key IS NOT NULL THEN
    EXECUTE format('ALTER TABLE teko_cart_items DROP CONSTRAINT %I', existing_primary_key);
  END IF;
  IF NOT EXISTS (
    SELECT 1
      FROM pg_constraint
     WHERE conrelid = 'teko_cart_items'::regclass
       AND contype = 'p'
       AND pg_get_constraintdef(oid) LIKE '%variant_key%'
  ) THEN
    ALTER TABLE teko_cart_items
      ADD CONSTRAINT teko_cart_items_pkey PRIMARY KEY (user_id, product_id, variant_key);
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS teko_orders (
  id text PRIMARY KEY,
  buyer_id text NOT NULL REFERENCES teko_users(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'Commande reçue',
  payment_status text NOT NULL DEFAULT 'pending',
  refund_status text,
  payment_method text,
  payment_reference text,
  payment_phone text,
  subtotal numeric(14,2) NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  delivery_fee numeric(14,2) NOT NULL DEFAULT 0 CHECK (delivery_fee >= 0),
  protection_fee numeric(14,2) NOT NULL DEFAULT 0 CHECK (protection_fee >= 0),
  discount numeric(14,2) NOT NULL DEFAULT 0 CHECK (discount >= 0),
  total numeric(14,2) NOT NULL DEFAULT 0 CHECK (total >= 0),
  delivery_address text,
  delivery_latitude double precision,
  delivery_longitude double precision,
  received_confirmed_at timestamptz,
  cancellation_reason text,
  cancelled_by text,
  cancelled_at timestamptz,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS teko_orders_buyer_idx ON teko_orders (buyer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS teko_orders_status_idx ON teko_orders (status, created_at DESC);

CREATE TABLE IF NOT EXISTS teko_order_items (
  id bigserial PRIMARY KEY,
  order_id text NOT NULL REFERENCES teko_orders(id) ON DELETE CASCADE,
  product_id text NOT NULL,
  shop_id text NOT NULL,
  seller_id text NOT NULL REFERENCES teko_users(id) ON DELETE RESTRICT,
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_price numeric(14,2) NOT NULL CHECK (unit_price >= 0),
  item_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS teko_order_items_order_idx ON teko_order_items (order_id);
CREATE INDEX IF NOT EXISTS teko_order_items_seller_idx ON teko_order_items (seller_id, order_id);

CREATE TABLE IF NOT EXISTS teko_order_status_history (
  id bigserial PRIMARY KEY,
  order_id text NOT NULL REFERENCES teko_orders(id) ON DELETE CASCADE,
  status text NOT NULL,
  actor_user_id text REFERENCES teko_users(id) ON DELETE SET NULL,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS teko_order_history_idx ON teko_order_status_history (order_id, created_at);

CREATE TABLE IF NOT EXISTS teko_payment_events (
  id text PRIMARY KEY,
  order_id text NOT NULL REFERENCES teko_orders(id) ON DELETE CASCADE,
  actor_user_id text REFERENCES teko_users(id) ON DELETE SET NULL,
  event_type text NOT NULL CHECK (event_type IN ('verification', 'refund')),
  previous_status text,
  next_status text NOT NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS teko_payment_events_order_idx ON teko_payment_events (order_id, created_at DESC);

CREATE TABLE IF NOT EXISTS teko_reviews (
  id text PRIMARY KEY,
  order_id text NOT NULL REFERENCES teko_orders(id) ON DELETE CASCADE,
  product_id text NOT NULL REFERENCES teko_products(id) ON DELETE CASCADE,
  buyer_id text NOT NULL REFERENCES teko_users(id) ON DELETE CASCADE,
  rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment text NOT NULL DEFAULT '',
  is_hidden boolean NOT NULL DEFAULT false,
  hidden_at timestamptz,
  hidden_by text REFERENCES teko_users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (order_id, product_id)
);
ALTER TABLE teko_reviews ADD COLUMN IF NOT EXISTS is_hidden boolean NOT NULL DEFAULT false;
ALTER TABLE teko_reviews ADD COLUMN IF NOT EXISTS hidden_at timestamptz;
ALTER TABLE teko_reviews ADD COLUMN IF NOT EXISTS hidden_by text REFERENCES teko_users(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS teko_reviews_product_idx ON teko_reviews (product_id, created_at DESC);
CREATE INDEX IF NOT EXISTS teko_reviews_visible_product_idx ON teko_reviews (product_id, created_at DESC) WHERE is_hidden = false;

CREATE TABLE IF NOT EXISTS teko_favorites (
  user_id text NOT NULL REFERENCES teko_users(id) ON DELETE CASCADE,
  product_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, product_id)
);

CREATE TABLE IF NOT EXISTS teko_shop_follows (
  user_id text NOT NULL REFERENCES teko_users(id) ON DELETE CASCADE,
  shop_id text NOT NULL REFERENCES teko_shops(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, shop_id)
);

CREATE TABLE IF NOT EXISTS teko_notifications (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES teko_users(id) ON DELETE CASCADE,
  category text NOT NULL DEFAULT 'general',
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS teko_notifications_user_idx ON teko_notifications (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS teko_seller_certification_subscriptions (
  id text PRIMARY KEY,
  owner_id text NOT NULL REFERENCES teko_users(id) ON DELETE CASCADE,
  shop_id text NOT NULL REFERENCES teko_shops(id) ON DELETE CASCADE,
  amount_xof integer NOT NULL DEFAULT 5000 CHECK (amount_xof = 5000),
  status text NOT NULL DEFAULT 'pending_payment'
    CHECK (status IN ('pending_payment', 'active', 'expired', 'cancelled')),
  payment_status text NOT NULL DEFAULT 'pending'
    CHECK (payment_status IN ('pending', 'paid', 'failed')),
  payment_method text
    CHECK (payment_method IS NULL OR payment_method IN ('mixx', 'moov', 'wallet')),
  payment_reference text NOT NULL UNIQUE,
  provider_reference text,
  starts_at timestamptz,
  expires_at timestamptz,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (status <> 'active' OR (starts_at IS NOT NULL AND expires_at IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS teko_seller_cert_pending_shop_uq
  ON teko_seller_certification_subscriptions (shop_id)
  WHERE status = 'pending_payment';
CREATE INDEX IF NOT EXISTS teko_seller_cert_owner_history_idx
  ON teko_seller_certification_subscriptions (owner_id, shop_id, created_at DESC);
CREATE INDEX IF NOT EXISTS teko_seller_cert_expiry_idx
  ON teko_seller_certification_subscriptions (expires_at)
  WHERE status = 'active';
CREATE UNIQUE INDEX IF NOT EXISTS teko_seller_cert_provider_reference_uq
  ON teko_seller_certification_subscriptions (provider_reference)
  WHERE provider_reference IS NOT NULL;

CREATE TABLE IF NOT EXISTS teko_seller_certification_reminders (
  id text PRIMARY KEY,
  subscription_id text NOT NULL REFERENCES teko_seller_certification_subscriptions(id) ON DELETE CASCADE,
  owner_id text NOT NULL REFERENCES teko_users(id) ON DELETE CASCADE,
  shop_id text NOT NULL REFERENCES teko_shops(id) ON DELETE CASCADE,
  days_before smallint NOT NULL CHECK (days_before IN (5, 2)),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed')),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  last_error text,
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (subscription_id, days_before)
);
CREATE INDEX IF NOT EXISTS teko_seller_cert_reminder_retry_idx
  ON teko_seller_certification_reminders (status, updated_at);

CREATE TABLE IF NOT EXISTS teko_push_tokens (
  token text PRIMARY KEY,
  user_id text NOT NULL REFERENCES teko_users(id) ON DELETE CASCADE,
  device_id text REFERENCES teko_device_installations(id) ON DELETE SET NULL,
  platform text NOT NULL CHECK (platform IN ('ios', 'android')),
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE teko_push_tokens
  ADD COLUMN IF NOT EXISTS device_id text REFERENCES teko_device_installations(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS teko_push_tokens_user_idx
  ON teko_push_tokens (user_id, enabled);

CREATE TABLE IF NOT EXISTS teko_order_reports (
  id text PRIMARY KEY,
  order_id text NOT NULL REFERENCES teko_orders(id) ON DELETE CASCADE,
  reporter_id text NOT NULL REFERENCES teko_users(id) ON DELETE CASCADE,
  issues jsonb NOT NULL DEFAULT '[]'::jsonb,
  details text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS teko_withdrawal_accounts (
  id text PRIMARY KEY,
  owner_id text NOT NULL REFERENCES teko_users(id) ON DELETE CASCADE,
  shop_id text NOT NULL REFERENCES teko_shops(id) ON DELETE CASCADE,
  operator_id text NOT NULL,
  owner_name text NOT NULL,
  phone text NOT NULL,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (shop_id, operator_id)
);

CREATE TABLE IF NOT EXISTS teko_withdrawals (
  id text PRIMARY KEY,
  owner_id text NOT NULL REFERENCES teko_users(id) ON DELETE RESTRICT,
  shop_id text NOT NULL REFERENCES teko_shops(id) ON DELETE RESTRICT,
  account_id text REFERENCES teko_withdrawal_accounts(id) ON DELETE SET NULL,
  amount numeric(14,2) NOT NULL CHECK (amount > 0),
  fee_amount numeric(14,2) NOT NULL DEFAULT 0 CHECK (fee_amount >= 0),
  payout_amount numeric(14,2) NOT NULL CHECK (payout_amount >= 0),
  status text NOT NULL DEFAULT 'requested',
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE teko_withdrawals ADD COLUMN IF NOT EXISTS operator_id_snapshot text;
ALTER TABLE teko_withdrawals ADD COLUMN IF NOT EXISTS owner_name_snapshot text;
ALTER TABLE teko_withdrawals ADD COLUMN IF NOT EXISTS phone_snapshot text;
UPDATE teko_withdrawals w
   SET operator_id_snapshot = COALESCE(w.operator_id_snapshot, a.operator_id),
       owner_name_snapshot = COALESCE(w.owner_name_snapshot, a.owner_name),
       phone_snapshot = COALESCE(w.phone_snapshot, a.phone)
  FROM teko_withdrawal_accounts a
 WHERE a.id = w.account_id
   AND (w.operator_id_snapshot IS NULL OR w.owner_name_snapshot IS NULL OR w.phone_snapshot IS NULL);

CREATE TABLE IF NOT EXISTS teko_referral_transactions (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES teko_users(id) ON DELETE CASCADE,
  type text NOT NULL,
  coins_delta integer NOT NULL DEFAULT 0,
  amount_xof numeric(14,2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'available',
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS teko_referral_user_idx ON teko_referral_transactions (user_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS teko_referral_reward_referee_uq
  ON teko_referral_transactions ((data->>'referredUserId'))
  WHERE type = 'reward' AND data ? 'referredUserId';

CREATE TABLE IF NOT EXISTS teko_seller_codes (
  id text PRIMARY KEY,
  shop_id text NOT NULL REFERENCES teko_shops(id) ON DELETE CASCADE,
  owner_id text NOT NULL REFERENCES teko_users(id) ON DELETE CASCADE,
  code text NOT NULL,
  status text NOT NULL DEFAULT 'draft',
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (shop_id, code)
);

CREATE TABLE IF NOT EXISTS teko_ads (
  id text PRIMARY KEY,
  shop_id text NOT NULL REFERENCES teko_shops(id) ON DELETE CASCADE,
  owner_id text NOT NULL REFERENCES teko_users(id) ON DELETE CASCADE,
  product_id text REFERENCES teko_products(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'draft',
  starts_at timestamptz,
  ends_at timestamptz,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE teko_ads ALTER COLUMN product_id DROP NOT NULL;

CREATE TABLE IF NOT EXISTS teko_media_assets (
  id text PRIMARY KEY,
  owner_id text NOT NULL REFERENCES teko_users(id) ON DELETE CASCADE,
  shop_id text REFERENCES teko_shops(id) ON DELETE CASCADE,
  product_id text REFERENCES teko_products(id) ON DELETE CASCADE,
  storage_key text NOT NULL UNIQUE,
  public_url text,
  mime_type text NOT NULL,
  byte_size bigint NOT NULL CHECK (byte_size >= 0),
  is_private boolean NOT NULL DEFAULT false,
  storage_provider text NOT NULL DEFAULT 'local',
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE teko_media_assets
  ADD COLUMN IF NOT EXISTS storage_provider text NOT NULL DEFAULT 'local';
CREATE INDEX IF NOT EXISTS teko_media_assets_owner_created_idx
  ON teko_media_assets (owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS teko_media_assets_product_idx
  ON teko_media_assets (product_id)
  WHERE product_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS teko_media_assets_staged_idx
  ON teko_media_assets (created_at)
  WHERE product_id IS NULL;

CREATE TABLE IF NOT EXISTS teko_ai_daily_usage (
  user_id text NOT NULL REFERENCES teko_users(id) ON DELETE CASCADE,
  usage_day date NOT NULL,
  request_count integer NOT NULL DEFAULT 0 CHECK (request_count >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, usage_day)
);
CREATE INDEX IF NOT EXISTS teko_ai_daily_usage_day_idx
  ON teko_ai_daily_usage (usage_day);

CREATE TABLE IF NOT EXISTS teko_seller_kyc_submissions (
  id text PRIMARY KEY,
  owner_id text NOT NULL REFERENCES teko_users(id) ON DELETE CASCADE,
  document_type text NOT NULL CHECK (document_type IN ('national_id', 'passport', 'voter_card')),
  document_number_hmac text NOT NULL,
  full_name text NOT NULL,
  date_of_birth date,
  phone text NOT NULL,
  address text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  consent_at timestamptz NOT NULL,
  consent_version text NOT NULL,
  review_note text,
  reviewed_by text REFERENCES teko_users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE teko_seller_kyc_submissions
  ADD COLUMN IF NOT EXISTS date_of_birth date;
CREATE UNIQUE INDEX IF NOT EXISTS teko_seller_kyc_active_document_uq
  ON teko_seller_kyc_submissions (document_number_hmac)
  WHERE status IN ('pending', 'approved');
CREATE UNIQUE INDEX IF NOT EXISTS teko_seller_kyc_active_owner_uq
  ON teko_seller_kyc_submissions (owner_id)
  WHERE status IN ('pending', 'approved');
CREATE INDEX IF NOT EXISTS teko_seller_kyc_review_queue_idx
  ON teko_seller_kyc_submissions (status, created_at DESC);

CREATE TABLE IF NOT EXISTS teko_seller_kyc_fingerprints (
  document_number_hmac text PRIMARY KEY,
  owner_id text REFERENCES teko_users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS teko_seller_kyc_fingerprints_owner_idx
  ON teko_seller_kyc_fingerprints (owner_id);

CREATE TABLE IF NOT EXISTS teko_seller_kyc_files (
  id text PRIMARY KEY,
  submission_id text NOT NULL REFERENCES teko_seller_kyc_submissions(id) ON DELETE CASCADE,
  owner_id text NOT NULL REFERENCES teko_users(id) ON DELETE CASCADE,
  file_kind text NOT NULL CHECK (file_kind IN ('documentFront', 'documentBack', 'selfieWithDocument')),
  storage_key text NOT NULL UNIQUE,
  mime_type text NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp')),
  byte_size bigint NOT NULL CHECK (byte_size > 0),
  checksum_sha256 text,
  storage_provider text NOT NULL DEFAULT 'local',
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (submission_id, file_kind)
);
ALTER TABLE teko_seller_kyc_files
  ADD COLUMN IF NOT EXISTS storage_provider text NOT NULL DEFAULT 'local';
ALTER TABLE teko_seller_kyc_files
  ADD COLUMN IF NOT EXISTS checksum_sha256 text;
CREATE INDEX IF NOT EXISTS teko_seller_kyc_files_submission_idx
  ON teko_seller_kyc_files (submission_id, file_kind);
ALTER TABLE teko_seller_kyc_files ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
CREATE INDEX IF NOT EXISTS teko_seller_kyc_files_retention_idx
  ON teko_seller_kyc_files (deleted_at, submission_id);

CREATE TABLE IF NOT EXISTS teko_tracking_sessions (
  id text PRIMARY KEY,
  order_id text NOT NULL REFERENCES teko_orders(id) ON DELETE CASCADE,
  customer_token_hash text NOT NULL UNIQUE,
  courier_token_hash text NOT NULL UNIQUE,
  destination jsonb,
  courier_location jsonb,
  updated_at timestamptz,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS teko_audit_events (
  id text PRIMARY KEY,
  actor_user_id text REFERENCES teko_users(id) ON DELETE SET NULL,
  actor_name_snapshot text,
  ip_address text,
  city text,
  country text,
  user_agent text,
  event_type text NOT NULL,
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE teko_audit_events ADD COLUMN IF NOT EXISTS actor_name_snapshot text;
ALTER TABLE teko_audit_events ADD COLUMN IF NOT EXISTS ip_address text;
ALTER TABLE teko_audit_events ADD COLUMN IF NOT EXISTS city text;
ALTER TABLE teko_audit_events ADD COLUMN IF NOT EXISTS country text;
ALTER TABLE teko_audit_events ADD COLUMN IF NOT EXISTS user_agent text;
CREATE INDEX IF NOT EXISTS teko_audit_entity_idx ON teko_audit_events (entity_type, entity_id, created_at DESC);
CREATE INDEX IF NOT EXISTS teko_audit_ip_created_idx ON teko_audit_events (ip_address, created_at DESC);

CREATE TABLE IF NOT EXISTS teko_seller_balance_ledger (
  id text PRIMARY KEY,
  seller_id text NOT NULL REFERENCES teko_users(id) ON DELETE RESTRICT,
  shop_id text NOT NULL REFERENCES teko_shops(id) ON DELETE RESTRICT,
  source_type text NOT NULL CHECK (source_type IN ('order_credit', 'order_refund', 'withdrawal_reserve', 'withdrawal_release', 'admin_adjustment')),
  source_id text NOT NULL,
  amount_xof numeric(14,2) NOT NULL,
  balance_before_xof numeric(14,2) NOT NULL,
  balance_after_xof numeric(14,2) NOT NULL,
  reason text NOT NULL DEFAULT '',
  actor_user_id text REFERENCES teko_users(id) ON DELETE SET NULL,
  actor_name text,
  ip_address text,
  city text,
  country text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE teko_seller_balance_ledger
  DROP CONSTRAINT IF EXISTS teko_seller_balance_ledger_balance_after_xof_check;
ALTER TABLE teko_seller_balance_ledger
  DROP CONSTRAINT IF EXISTS teko_seller_balance_ledger_source_type_check;
ALTER TABLE teko_seller_balance_ledger
  ADD CONSTRAINT teko_seller_balance_ledger_source_type_check
  CHECK (source_type IN ('order_credit', 'order_refund', 'withdrawal_reserve', 'withdrawal_release', 'admin_adjustment'));
CREATE UNIQUE INDEX IF NOT EXISTS teko_seller_balance_source_uq
  ON teko_seller_balance_ledger (source_type, source_id, seller_id, shop_id);
CREATE INDEX IF NOT EXISTS teko_seller_balance_history_idx
  ON teko_seller_balance_ledger (seller_id, shop_id, created_at DESC);

WITH raw_events AS (
  SELECT 'order_credit'::text AS source_type, i.seller_id, i.shop_id, o.id AS source_id,
         sum(i.unit_price * i.quantity)::numeric(14,2) AS amount_xof,
         o.received_confirmed_at AS occurred_at, 0 AS sort_order,
         'Solde disponible après confirmation de réception'::text AS reason
    FROM teko_order_items i
    JOIN teko_orders o ON o.id = i.order_id
   WHERE o.status = 'Livrée' AND o.payment_status = 'paid' AND o.received_confirmed_at IS NOT NULL
   GROUP BY i.seller_id, i.shop_id, o.id, o.received_confirmed_at
  UNION ALL
  SELECT 'withdrawal_reserve', w.owner_id, w.shop_id, w.id, -w.amount,
         w.created_at, 1, 'Réservation du solde pour une demande de retrait'
    FROM teko_withdrawals w
  UNION ALL
  SELECT 'withdrawal_release', w.owner_id, w.shop_id, w.id, w.amount,
         w.updated_at, 2, 'Libération du solde après rejet ou annulation du retrait'
    FROM teko_withdrawals w
   WHERE w.status IN ('rejected', 'cancelled')
), pending_events AS (
  SELECT raw.*
    FROM raw_events raw
   WHERE NOT EXISTS (
     SELECT 1 FROM teko_seller_balance_ledger saved
      WHERE saved.source_type = raw.source_type
        AND saved.source_id = raw.source_id
        AND saved.seller_id = raw.seller_id
        AND saved.shop_id = raw.shop_id
   )
), snapshots AS (
  SELECT pending.*,
         COALESCE(sum(amount_xof) OVER (
           PARTITION BY seller_id, shop_id
           ORDER BY occurred_at, sort_order, source_type, source_id
           ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING
         ), 0)::numeric(14,2) AS balance_before,
         sum(amount_xof) OVER (
           PARTITION BY seller_id, shop_id
           ORDER BY occurred_at, sort_order, source_type, source_id
           ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
         )::numeric(14,2) AS balance_after
    FROM pending_events pending
)
INSERT INTO teko_seller_balance_ledger
  (id, seller_id, shop_id, source_type, source_id, amount_xof,
   balance_before_xof, balance_after_xof, reason, created_at)
SELECT 'ledger-' || md5(source_type || ':' || source_id || ':' || seller_id || ':' || shop_id),
       seller_id, shop_id, source_type, source_id, amount_xof,
       balance_before, balance_after, reason, occurred_at
  FROM snapshots
ON CONFLICT (source_type, source_id, seller_id, shop_id) DO NOTHING;

CREATE TABLE IF NOT EXISTS teko_security_events (
  id text PRIMARY KEY,
  event_type text NOT NULL,
  severity text NOT NULL CHECK (severity IN ('info', 'low', 'medium', 'high', 'critical')),
  actor_user_id text REFERENCES teko_users(id) ON DELETE SET NULL,
  actor_name text,
  target_user_id text REFERENCES teko_users(id) ON DELETE SET NULL,
  ip_address text,
  city text,
  country text,
  method text,
  path text,
  user_agent text,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS teko_security_events_time_idx ON teko_security_events (occurred_at DESC);
CREATE INDEX IF NOT EXISTS teko_security_events_ip_idx ON teko_security_events (ip_address, occurred_at DESC);
CREATE INDEX IF NOT EXISTS teko_security_events_type_idx ON teko_security_events (event_type, occurred_at DESC);

CREATE TABLE IF NOT EXISTS teko_admin_ip_blocks (
  id text PRIMARY KEY,
  ip_address text NOT NULL,
  reason text NOT NULL,
  blocked_by text REFERENCES teko_users(id) ON DELETE SET NULL,
  blocked_by_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  unblocked_by text REFERENCES teko_users(id) ON DELETE SET NULL,
  unblocked_by_name text,
  unblocked_at timestamptz,
  unblock_reason text
);
CREATE UNIQUE INDEX IF NOT EXISTS teko_admin_ip_blocks_active_ip_uq
  ON teko_admin_ip_blocks (ip_address) WHERE unblocked_at IS NULL;
CREATE INDEX IF NOT EXISTS teko_admin_ip_blocks_created_idx
  ON teko_admin_ip_blocks (created_at DESC);

CREATE TABLE IF NOT EXISTS teko_admin_accounts (
  user_id text PRIMARY KEY REFERENCES teko_users(id) ON DELETE CASCADE,
  admin_role text NOT NULL CHECK (admin_role IN ('super_admin', 'operations', 'finance', 'kyc_reviewer', 'auditor')),
  custom_permissions jsonb,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE teko_admin_accounts ADD COLUMN IF NOT EXISTS custom_permissions jsonb;
CREATE INDEX IF NOT EXISTS teko_admin_accounts_active_role_idx
  ON teko_admin_accounts (admin_role, active);

CREATE TABLE IF NOT EXISTS teko_admin_sessions (
  token_hash text PRIMARY KEY,
  user_id text NOT NULL REFERENCES teko_admin_accounts(user_id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS teko_admin_sessions_user_expiry_idx
  ON teko_admin_sessions (user_id, expires_at);

CREATE TABLE IF NOT EXISTS teko_admin_notifications (
  id text PRIMARY KEY,
  category text NOT NULL,
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  entity_type text,
  entity_id text,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS teko_admin_notifications_created_idx
  ON teko_admin_notifications (created_at DESC);

CREATE TABLE IF NOT EXISTS teko_runtime_settings (
  setting_key text PRIMARY KEY,
  setting_value jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by_user_id text REFERENCES teko_users(id) ON DELETE SET NULL,
  updated_by_name text,
  updated_by_telegram_user_id text,
  updated_by_telegram_chat_id text
);

CREATE TABLE IF NOT EXISTS teko_app_update_events (
  id text PRIMARY KEY,
  installation_id text NOT NULL,
  user_id text REFERENCES teko_users(id) ON DELETE SET NULL,
  platform text NOT NULL CHECK (platform IN ('android', 'ios')),
  app_version text,
  app_build text,
  state text NOT NULL CHECK (state IN ('disabled', 'current', 'recommended', 'required')),
  occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS teko_app_update_events_installation_time_idx
  ON teko_app_update_events (installation_id, platform, occurred_at DESC);
CREATE INDEX IF NOT EXISTS teko_app_update_events_state_time_idx
  ON teko_app_update_events (state, occurred_at DESC);
CREATE INDEX IF NOT EXISTS teko_app_update_events_time_platform_idx
  ON teko_app_update_events (occurred_at DESC, platform);

INSERT INTO teko_runtime_settings (setting_key, setting_value)
VALUES ('withdrawals_enabled', 'true'::jsonb)
ON CONFLICT (setting_key) DO NOTHING;

INSERT INTO teko_runtime_settings (setting_key, setting_value)
VALUES (
  'platform_controls',
  '{"configurationVersion":1,"services":{"registrations":{"enabled":true,"reason":""},"logins":{"enabled":true,"reason":""},"purchases":{"enabled":true,"reason":""},"payments":{"enabled":true,"reason":""},"sellerWithdrawals":{"enabled":true,"reason":""},"referrals":{"enabled":true,"reason":""}}}'::jsonb
)
ON CONFLICT (setting_key) DO NOTHING;

INSERT INTO teko_runtime_settings (setting_key, setting_value)
VALUES (
  'payment_config',
  '{"configurationVersion":1,"protectionFeePercent":3,"sellerWithdrawalFeePercent":4,"sellerCollectionFeePercent":0,"countries":[{"code":"TG","name":"Togo","currency":"XOF","status":"active","cashOnDeliveryEnabled":true,"operators":[{"id":"mixx","name":"Mixx by Yas","detail":"Mobile Money","status":"active","acceptsPayment":true,"acceptsWithdrawal":true,"minPaymentXof":null,"maxPaymentXof":1000000,"minWithdrawalXof":500,"maxWithdrawalXof":1000000},{"id":"moov","name":"Moov Money","detail":"Flooz","status":"active","acceptsPayment":true,"acceptsWithdrawal":true,"minPaymentXof":null,"maxPaymentXof":1000000,"minWithdrawalXof":500,"maxWithdrawalXof":1000000}]}]}'::jsonb
)
ON CONFLICT (setting_key) DO NOTHING;

INSERT INTO teko_runtime_settings (setting_key, setting_value)
VALUES (
  'app_update_policy',
  '{"android":{"mode":"disabled","currentVersion":"","currentBuild":"","minimumVersion":"","minimumBuild":"","title":"Nouvelle version disponible","message":"Installez la dernière version de TEKO pour continuer à profiter de la plateforme.","bannerAssetId":null},"ios":{"mode":"disabled","currentVersion":"","currentBuild":"","minimumVersion":"","minimumBuild":"","title":"Nouvelle version disponible","message":"Installez la dernière version de TEKO pour continuer à profiter de la plateforme.","bannerAssetId":null}}'::jsonb
)
ON CONFLICT (setting_key) DO NOTHING;

INSERT INTO teko_runtime_settings (setting_key, setting_value)
VALUES (
  'share_config',
  '{"enabled":false,"shareDomain":"share.myteko.africa","googlePlayUrl":"","appleAppStoreUrl":"","androidPackageName":"tg.teko.app","androidSha256CertFingerprint":"","iosTeamId":"","iosBundleId":"tg.teko.app","defaultDestination":""}'::jsonb
)
ON CONFLICT (setting_key) DO NOTHING;

CREATE TABLE IF NOT EXISTS teko_share_stats_daily (
  shop_id text NOT NULL REFERENCES teko_shops(id) ON DELETE CASCADE,
  day date NOT NULL,
  links_generated integer NOT NULL DEFAULT 0 CHECK (links_generated >= 0),
  landing_clicks integer NOT NULL DEFAULT 0 CHECK (landing_clicks >= 0),
  app_opens integer NOT NULL DEFAULT 0 CHECK (app_opens >= 0),
  google_play_redirects integer NOT NULL DEFAULT 0 CHECK (google_play_redirects >= 0),
  app_store_redirects integer NOT NULL DEFAULT 0 CHECK (app_store_redirects >= 0),
  PRIMARY KEY (shop_id, day)
);
CREATE INDEX IF NOT EXISTS teko_share_stats_day_idx
  ON teko_share_stats_daily (day DESC);
ALTER TABLE teko_share_stats_daily ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS teko_telegram_outbox (
  id text PRIMARY KEY,
  dedupe_key text UNIQUE,
  event_type text NOT NULL,
  message text NOT NULL,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  last_attempt_at timestamptz,
  locked_until timestamptz,
  last_error text,
  telegram_message_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz
);
CREATE INDEX IF NOT EXISTS teko_telegram_outbox_pending_idx
  ON teko_telegram_outbox (next_attempt_at, created_at)
  WHERE sent_at IS NULL;

CREATE TABLE IF NOT EXISTS teko_telegram_pending_actions (
  token text PRIMARY KEY,
  chat_id text NOT NULL,
  telegram_user_id text NOT NULL,
  actor_name text NOT NULL,
  action text NOT NULL CHECK (action IN ('withdrawals_toggle', 'ip_block', 'ip_unblock')),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz
);
CREATE INDEX IF NOT EXISTS teko_telegram_pending_actions_expiry_idx
  ON teko_telegram_pending_actions (expires_at)
  WHERE consumed_at IS NULL;

CREATE TABLE IF NOT EXISTS teko_telegram_updates (
  update_id bigint PRIMARY KEY,
  processed_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE teko_orders ADD COLUMN IF NOT EXISTS order_reference text;
ALTER TABLE teko_orders ADD COLUMN IF NOT EXISTS transaction_reference text;
ALTER TABLE teko_orders ADD COLUMN IF NOT EXISTS refund_reference text;
ALTER TABLE teko_orders ADD COLUMN IF NOT EXISTS provider_payment_reference text;
ALTER TABLE teko_orders ADD COLUMN IF NOT EXISTS provider_refund_reference text;
ALTER TABLE teko_payment_events ADD COLUMN IF NOT EXISTS provider_reference text;

CREATE TABLE IF NOT EXISTS teko_reference_counters (
  reference_day date NOT NULL,
  kind text NOT NULL CHECK (kind IN ('CMD', 'TXN', 'PAY', 'REF')),
  last_value bigint NOT NULL CHECK (last_value >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (reference_day, kind)
);

UPDATE teko_orders
   SET provider_payment_reference = payment_reference
 WHERE provider_payment_reference IS NULL
   AND payment_reference IS NOT NULL
   AND payment_reference NOT LIKE 'TEKO-PAY-%';

CREATE TEMP TABLE teko_reference_backfill (
  kind text NOT NULL,
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  reference_day date NOT NULL,
  reference_counter bigint NOT NULL,
  suffix text NOT NULL,
  PRIMARY KEY (kind, entity_type, entity_id)
) ON COMMIT DROP;

WITH RECURSIVE reference_rows AS (
  SELECT 'CMD'::text AS kind, 'order'::text AS entity_type, id AS entity_id,
         (created_at AT TIME ZONE 'UTC')::date AS reference_day, created_at AS sort_at
    FROM teko_orders WHERE order_reference IS NULL
  UNION ALL
  SELECT 'TXN', 'order', id, (created_at AT TIME ZONE 'UTC')::date, created_at
    FROM teko_orders WHERE transaction_reference IS NULL
  UNION ALL
  SELECT 'PAY', 'order', id, (created_at AT TIME ZONE 'UTC')::date, created_at
    FROM teko_orders
   WHERE payment_reference IS NULL OR payment_reference NOT LIKE 'TEKO-PAY-%'
  UNION ALL
  SELECT 'PAY', 'certification', id, (created_at AT TIME ZONE 'UTC')::date, created_at
    FROM teko_seller_certification_subscriptions
   WHERE payment_reference NOT LIKE 'TEKO-PAY-%'
  UNION ALL
  SELECT 'REF', 'order', id, (updated_at AT TIME ZONE 'UTC')::date, updated_at
    FROM teko_orders
   WHERE refund_reference IS NULL
     AND refund_status IN ('manual_pending', 'completed', 'refunded')
), numbered_references AS (
  SELECT *,
         row_number() OVER (PARTITION BY kind, reference_day ORDER BY sort_at, entity_type, entity_id) AS reference_counter
    FROM reference_rows
), encoded_references(kind, entity_type, entity_id, reference_day, reference_counter, suffix, remainder) AS (
  SELECT kind, entity_type, entity_id, reference_day, reference_counter, ''::text, reference_counter
    FROM numbered_references
  UNION ALL
  SELECT kind, entity_type, entity_id, reference_day, reference_counter,
         substr('0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ', (remainder % 36)::integer + 1, 1) || suffix,
         remainder / 36
    FROM encoded_references
   WHERE remainder > 0
)
INSERT INTO teko_reference_backfill (kind, entity_type, entity_id, reference_day, reference_counter, suffix)
SELECT kind, entity_type, entity_id, reference_day, reference_counter, lpad(suffix, 5, '0')
  FROM encoded_references
 WHERE remainder = 0;

UPDATE teko_orders AS orders
   SET order_reference = 'TEKO-CMD-' || to_char(refs.reference_day, 'YYYYMMDD') || '-' || refs.suffix
  FROM teko_reference_backfill AS refs
 WHERE refs.kind = 'CMD' AND refs.entity_type = 'order' AND refs.entity_id = orders.id;
UPDATE teko_orders AS orders
   SET transaction_reference = 'TEKO-TXN-' || to_char(refs.reference_day, 'YYYYMMDD') || '-' || refs.suffix
  FROM teko_reference_backfill AS refs
 WHERE refs.kind = 'TXN' AND refs.entity_type = 'order' AND refs.entity_id = orders.id;
UPDATE teko_orders AS orders
   SET payment_reference = 'TEKO-PAY-' || to_char(refs.reference_day, 'YYYYMMDD') || '-' || refs.suffix
  FROM teko_reference_backfill AS refs
 WHERE refs.kind = 'PAY' AND refs.entity_type = 'order' AND refs.entity_id = orders.id;
UPDATE teko_seller_certification_subscriptions AS subscriptions
   SET payment_reference = 'TEKO-PAY-' || to_char(refs.reference_day, 'YYYYMMDD') || '-' || refs.suffix
  FROM teko_reference_backfill AS refs
 WHERE refs.kind = 'PAY' AND refs.entity_type = 'certification' AND refs.entity_id = subscriptions.id;
UPDATE teko_orders AS orders
   SET refund_reference = 'TEKO-REF-' || to_char(refs.reference_day, 'YYYYMMDD') || '-' || refs.suffix
  FROM teko_reference_backfill AS refs
 WHERE refs.kind = 'REF' AND refs.entity_type = 'order' AND refs.entity_id = orders.id;

UPDATE teko_notifications AS notifications
   SET body = concat_ws(
         E'\n',
         nullif(notifications.body, ''),
         'Réf. commande : ' || orders.order_reference,
         'Réf. transaction : ' || orders.transaction_reference,
         'Réf. paiement : ' || orders.payment_reference,
         CASE WHEN orders.refund_reference IS NOT NULL
           THEN 'Réf. remboursement : ' || orders.refund_reference
           ELSE NULL
         END
       ),
       data = COALESCE(notifications.data, '{}'::jsonb) || jsonb_strip_nulls(jsonb_build_object(
         'orderReference', orders.order_reference,
         'transactionReference', orders.transaction_reference,
         'paymentReference', orders.payment_reference,
         'refundReference', orders.refund_reference
       ))
  FROM teko_orders AS orders
 WHERE notifications.data->>'orderId' = orders.id
   AND NOT (notifications.data ? 'orderReference');

INSERT INTO teko_reference_counters (reference_day, kind, last_value)
SELECT reference_day, kind, GREATEST(MAX(reference_counter), 100000)
  FROM teko_reference_backfill
 GROUP BY reference_day, kind
ON CONFLICT (reference_day, kind) DO UPDATE
   SET last_value = GREATEST(teko_reference_counters.last_value, EXCLUDED.last_value),
       updated_at = now();

CREATE UNIQUE INDEX IF NOT EXISTS teko_orders_order_reference_uq
  ON teko_orders (order_reference) WHERE order_reference IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS teko_orders_transaction_reference_uq
  ON teko_orders (transaction_reference) WHERE transaction_reference IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS teko_orders_payment_reference_uq
  ON teko_orders (payment_reference) WHERE payment_reference IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS teko_orders_refund_reference_uq
  ON teko_orders (refund_reference) WHERE refund_reference IS NOT NULL;

CREATE TABLE IF NOT EXISTS teko_home_banners (
  id text PRIMARY KEY,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 500),
  image_asset_id text NOT NULL REFERENCES teko_media_assets(id) ON DELETE RESTRICT,
  sort_order integer NOT NULL DEFAULT 0 CHECK (sort_order BETWEEN 0 AND 10000),
  is_active boolean NOT NULL DEFAULT false,
  starts_at timestamptz,
  ends_at timestamptz,
  clickable boolean NOT NULL DEFAULT false,
  action_type text NOT NULL DEFAULT 'none'
    CHECK (action_type IN ('none', 'product', 'shop', 'category', 'promotion', 'page', 'external', 'internal')),
  action_target text NOT NULL DEFAULT '',
  created_by text REFERENCES teko_users(id) ON DELETE SET NULL,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at > starts_at),
  CHECK (
    (clickable = false AND action_type = 'none' AND action_target = '')
    OR (clickable = true AND action_type = 'promotion' AND action_target = '')
    OR (clickable = true AND action_type NOT IN ('none', 'promotion') AND char_length(action_target) BETWEEN 1 AND 2048)
  )
);
CREATE INDEX IF NOT EXISTS teko_home_banners_active_schedule_idx
  ON teko_home_banners (sort_order, starts_at, ends_at)
  WHERE is_active = true;
CREATE INDEX IF NOT EXISTS teko_home_banners_image_asset_idx
  ON teko_home_banners (image_asset_id);

CREATE TABLE IF NOT EXISTS teko_home_banner_daily_stats (
  banner_id text NOT NULL REFERENCES teko_home_banners(id) ON DELETE CASCADE,
  day date NOT NULL DEFAULT CURRENT_DATE,
  impressions bigint NOT NULL DEFAULT 0 CHECK (impressions >= 0),
  clicks bigint NOT NULL DEFAULT 0 CHECK (clicks >= 0),
  PRIMARY KEY (banner_id, day)
);
CREATE INDEX IF NOT EXISTS teko_home_banner_daily_stats_day_idx
  ON teko_home_banner_daily_stats (day DESC);

CREATE TABLE IF NOT EXISTS teko_home_banner_event_keys (
  event_id text PRIMARY KEY,
  banner_id text NOT NULL REFERENCES teko_home_banners(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS teko_home_banner_event_keys_created_idx
  ON teko_home_banner_event_keys (created_at);

CREATE TABLE IF NOT EXISTS teko_app_icon_catalog (
  id text PRIMARY KEY CHECK (id IN ('classic-green', 'black', 'white', 'special', 'promotional')),
  label text NOT NULL,
  preview_asset_id text REFERENCES teko_media_assets(id) ON DELETE SET NULL,
  uploaded_by_user_id text REFERENCES teko_users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO teko_app_icon_catalog (id, label)
VALUES
  ('classic-green', 'Classique verte'),
  ('black', 'Noire'),
  ('white', 'Blanche'),
  ('special', 'Spéciale'),
  ('promotional', 'Promotionnelle')
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS teko_app_visual_identity_history (
  id text PRIMARY KEY,
  event_type text NOT NULL CHECK (event_type IN ('applied', 'scheduled', 'schedule_activated', 'restored', 'settings_updated', 'asset_uploaded')),
  previous_icon_id text REFERENCES teko_app_icon_catalog(id) ON DELETE SET NULL,
  current_icon_id text REFERENCES teko_app_icon_catalog(id) ON DELETE SET NULL,
  configuration_version integer NOT NULL,
  actor_user_id text REFERENCES teko_users(id) ON DELETE SET NULL,
  actor_name_snapshot text,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS teko_app_visual_identity_history_created_idx
  ON teko_app_visual_identity_history (created_at DESC);

INSERT INTO teko_runtime_settings (setting_key, setting_value)
VALUES (
  'visual_identity_config',
  '{"currentIconId":"classic-green","previousIconId":null,"activationDate":null,"scheduledActivation":null,"enabled":true,"platformAndroid":true,"platformIos":true,"configurationVersion":1,"theme":{"enabled":false,"colors":{"green":"#B9F36A","black":"#19352B","white":"#FFFFFF","surface":"#F4F5F7","muted":"#718078","canvas":"#F7F9FB","line":"#E6E2D7","forest":"#19352B","softGreen":"#EAF4D9"},"texts":{"homeTagline":""},"images":{"homeHeroUrl":null,"notificationImageUrl":null}}}'::jsonb
)
ON CONFLICT (setting_key) DO NOTHING;

-- TEKO traffic goes through the Plesk API. Keep the Supabase REST surface closed.
ALTER TABLE teko_schema_migrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_device_installations ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_device_user_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_device_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_risk_assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_user_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_shops ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_cart_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_order_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_payment_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_shop_follows ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_seller_certification_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_seller_certification_reminders ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_push_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_order_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_withdrawal_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_withdrawals ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_referral_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_seller_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_ads ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_media_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_ai_daily_usage ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_seller_kyc_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_seller_kyc_fingerprints ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_seller_kyc_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_tracking_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_seller_balance_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_security_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_admin_ip_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_app_update_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_admin_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_admin_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_admin_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_runtime_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_telegram_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_telegram_pending_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_telegram_updates ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_reference_counters ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_home_banners ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_home_banner_daily_stats ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_home_banner_event_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_app_icon_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_app_visual_identity_history ENABLE ROW LEVEL SECURITY;

-- Migration 17: establish the requested default payment cap once, while leaving
-- every configured minimum and withdrawal limit under administrator control.
DO $payment_limit_defaults$
DECLARE
  payment_config jsonb;
  updated_countries jsonb;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM teko_schema_migrations WHERE version = 17) THEN
    SELECT setting_value INTO payment_config
      FROM teko_runtime_settings
     WHERE setting_key = 'payment_config';

    IF payment_config IS NOT NULL AND EXISTS (
      SELECT 1
        FROM jsonb_array_elements(COALESCE(payment_config->'countries', '[]'::jsonb)) AS country(value)
        CROSS JOIN LATERAL jsonb_array_elements(COALESCE(country.value->'operators', '[]'::jsonb)) AS op(value)
       WHERE op.value->>'acceptsPayment' = 'true'
         AND country.value->>'currency' = 'XOF'
         AND (op.value->'maxPaymentXof' IS NULL OR op.value->'maxPaymentXof' = 'null'::jsonb)
    ) THEN
      SELECT jsonb_agg(
        CASE
          WHEN jsonb_typeof(country.value->'operators') = 'array'
            AND country.value->>'currency' = 'XOF'
            AND EXISTS (
              SELECT 1
                FROM jsonb_array_elements(COALESCE(country.value->'operators', '[]'::jsonb)) AS op(value)
               WHERE op.value->>'acceptsPayment' = 'true'
                 AND country.value->>'currency' = 'XOF'
                 AND (op.value->'maxPaymentXof' IS NULL OR op.value->'maxPaymentXof' = 'null'::jsonb)
            )
          THEN jsonb_set(
            country.value,
            '{operators}',
            (
              SELECT jsonb_agg(
                CASE
                  WHEN op.value->>'acceptsPayment' = 'true'
                    AND country.value->>'currency' = 'XOF'
                    AND (op.value->'maxPaymentXof' IS NULL OR op.value->'maxPaymentXof' = 'null'::jsonb)
                  THEN jsonb_set(op.value, '{maxPaymentXof}', '1000000'::jsonb, true)
                  ELSE op.value
                END
                ORDER BY op.ordinality
              )
                FROM jsonb_array_elements(COALESCE(country.value->'operators', '[]'::jsonb))
                     WITH ORDINALITY AS op(value, ordinality)
            ),
            true
          )
          ELSE country.value
        END
        ORDER BY country.ordinality
      )
        INTO updated_countries
        FROM jsonb_array_elements(COALESCE(payment_config->'countries', '[]'::jsonb))
             WITH ORDINALITY AS country(value, ordinality);

      UPDATE teko_runtime_settings
         SET setting_value = jsonb_set(
               payment_config,
               '{countries}',
               COALESCE(updated_countries, '[]'::jsonb),
               true
             ) || jsonb_build_object(
               'configurationVersion',
               GREATEST(1, COALESCE((payment_config->>'configurationVersion')::integer, 1)) + 1
             ),
             updated_at = now(),
             updated_by_name = 'Configuration initiale TEKO'
       WHERE setting_key = 'payment_config';
    END IF;
  END IF;
END
$payment_limit_defaults$;

CREATE TABLE IF NOT EXISTS teko_loyalty_spins (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES teko_users(id) ON DELETE CASCADE,
  order_id text NOT NULL UNIQUE REFERENCES teko_orders(id) ON DELETE CASCADE,
  order_reference text,
  status text NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'spun')),
  segment_id text,
  segment_index integer,
  coins_won integer NOT NULL DEFAULT 0 CHECK (coins_won >= 0),
  referral_transaction_id text,
  spun_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS teko_loyalty_spins_user_idx
  ON teko_loyalty_spins (user_id, status, created_at DESC);
ALTER TABLE teko_loyalty_spins ENABLE ROW LEVEL SECURITY;

INSERT INTO teko_runtime_settings (setting_key, setting_value)
VALUES (
  'loyalty_wheel',
  '{"configurationVersion":1,"enabled":true,"segments":[{"id":"seg-10","label":"+10","coins":10,"weight":30,"color":"#19352B","textColor":"#FFFFFF"},{"id":"seg-25","label":"+25","coins":25,"weight":28,"color":"#B9F36A","textColor":"#19352B"},{"id":"seg-50","label":"+50","coins":50,"weight":20,"color":"#EAF4D9","textColor":"#19352B"},{"id":"seg-75","label":"+75","coins":75,"weight":12,"color":"#19352B","textColor":"#FFFFFF"},{"id":"seg-100","label":"+100","coins":100,"weight":7,"color":"#B9F36A","textColor":"#19352B"},{"id":"seg-150","label":"+150","coins":150,"weight":3,"color":"#F2BD53","textColor":"#19352B"}]}'::jsonb
)
ON CONFLICT (setting_key) DO NOTHING;

CREATE TABLE IF NOT EXISTS teko_negotiation_conversations (
  id text PRIMARY KEY,
  product_id text NOT NULL REFERENCES teko_products(id) ON DELETE CASCADE,
  shop_id text NOT NULL REFERENCES teko_shops(id) ON DELETE CASCADE,
  buyer_id text NOT NULL REFERENCES teko_users(id) ON DELETE CASCADE,
  seller_id text NOT NULL REFERENCES teko_users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  last_message_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (product_id, buyer_id)
);
CREATE INDEX IF NOT EXISTS teko_neg_conv_buyer_idx
  ON teko_negotiation_conversations (buyer_id, last_message_at DESC);
CREATE INDEX IF NOT EXISTS teko_neg_conv_seller_idx
  ON teko_negotiation_conversations (seller_id, last_message_at DESC);
ALTER TABLE teko_negotiation_conversations ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS teko_negotiation_offers (
  id text PRIMARY KEY,
  conversation_id text NOT NULL REFERENCES teko_negotiation_conversations(id) ON DELETE CASCADE,
  product_id text NOT NULL REFERENCES teko_products(id) ON DELETE CASCADE,
  buyer_id text NOT NULL REFERENCES teko_users(id) ON DELETE CASCADE,
  seller_id text NOT NULL REFERENCES teko_users(id) ON DELETE CASCADE,
  proposer_id text NOT NULL REFERENCES teko_users(id) ON DELETE CASCADE,
  proposer_role text NOT NULL CHECK (proposer_role IN ('buyer', 'seller')),
  original_price integer NOT NULL CHECK (original_price > 0),
  proposed_price integer NOT NULL CHECK (proposed_price > 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'superseded', 'expired', 'used')),
  expires_at timestamptz NOT NULL,
  responded_at timestamptz,
  order_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS teko_neg_offers_conv_idx
  ON teko_negotiation_offers (conversation_id, created_at DESC);
ALTER TABLE teko_negotiation_offers ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS teko_negotiation_messages (
  id text PRIMARY KEY,
  conversation_id text NOT NULL REFERENCES teko_negotiation_conversations(id) ON DELETE CASCADE,
  sender_id text NOT NULL REFERENCES teko_users(id) ON DELETE CASCADE,
  sender_role text NOT NULL CHECK (sender_role IN ('buyer', 'seller')),
  kind text NOT NULL DEFAULT 'text' CHECK (kind IN ('text', 'offer')),
  body text NOT NULL DEFAULT '',
  offer_id text REFERENCES teko_negotiation_offers(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS teko_neg_messages_conv_idx
  ON teko_negotiation_messages (conversation_id, created_at ASC);
ALTER TABLE teko_negotiation_messages ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS teko_conversation_reports (
  id text PRIMARY KEY,
  conversation_id text REFERENCES teko_negotiation_conversations(id) ON DELETE SET NULL,
  product_id text,
  product_name text NOT NULL DEFAULT '',
  shop_id text,
  shop_name text NOT NULL DEFAULT '',
  reporter_id text NOT NULL REFERENCES teko_users(id) ON DELETE CASCADE,
  reported_user_id text NOT NULL REFERENCES teko_users(id) ON DELETE CASCADE,
  reason text NOT NULL,
  details text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'open',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS teko_conv_reports_conv_idx
  ON teko_conversation_reports (conversation_id, created_at DESC);
ALTER TABLE teko_conversation_reports ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS teko_negotiation_moderation_logs (
  id text PRIMARY KEY,
  conversation_id text REFERENCES teko_negotiation_conversations(id) ON DELETE SET NULL,
  product_id text,
  product_name text NOT NULL DEFAULT '',
  shop_id text,
  shop_name text NOT NULL DEFAULT '',
  sender_id text NOT NULL REFERENCES teko_users(id) ON DELETE CASCADE,
  sender_role text NOT NULL CHECK (sender_role IN ('buyer', 'seller')),
  detected_types text[] NOT NULL DEFAULT '{}',
  warning_level text NOT NULL DEFAULT 'notice' CHECK (warning_level IN ('notice', 'warning', 'escalated')),
  attempt_number integer NOT NULL DEFAULT 1,
  blocked_content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS teko_neg_mod_logs_created_idx
  ON teko_negotiation_moderation_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS teko_neg_mod_logs_sender_idx
  ON teko_negotiation_moderation_logs (sender_id, created_at DESC);
ALTER TABLE teko_negotiation_moderation_logs ENABLE ROW LEVEL SECURITY;

ALTER TABLE teko_conversation_reports
  ADD COLUMN IF NOT EXISTS product_id text,
  ADD COLUMN IF NOT EXISTS product_name text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS shop_id text,
  ADD COLUMN IF NOT EXISTS shop_name text NOT NULL DEFAULT '';
ALTER TABLE teko_conversation_reports
  ALTER COLUMN conversation_id DROP NOT NULL;
ALTER TABLE teko_conversation_reports
  DROP CONSTRAINT IF EXISTS teko_conversation_reports_conversation_id_fkey;
ALTER TABLE teko_conversation_reports
  ADD CONSTRAINT teko_conversation_reports_conversation_id_fkey
  FOREIGN KEY (conversation_id) REFERENCES teko_negotiation_conversations(id) ON DELETE SET NULL;

ALTER TABLE teko_negotiation_moderation_logs
  ADD COLUMN IF NOT EXISTS product_id text,
  ADD COLUMN IF NOT EXISTS product_name text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS shop_id text,
  ADD COLUMN IF NOT EXISTS shop_name text NOT NULL DEFAULT '';
ALTER TABLE teko_negotiation_moderation_logs
  ALTER COLUMN conversation_id DROP NOT NULL;
ALTER TABLE teko_negotiation_moderation_logs
  DROP CONSTRAINT IF EXISTS teko_negotiation_moderation_logs_conversation_id_fkey;
ALTER TABLE teko_negotiation_moderation_logs
  ADD CONSTRAINT teko_negotiation_moderation_logs_conversation_id_fkey
  FOREIGN KEY (conversation_id) REFERENCES teko_negotiation_conversations(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS teko_account_deletion_file_queue (
  id text PRIMARY KEY,
  storage_kind text NOT NULL CHECK (storage_kind IN ('public', 'kyc')),
  storage_key text NOT NULL,
  storage_provider text NOT NULL DEFAULT 'local',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (storage_kind, storage_key)
);
ALTER TABLE teko_account_deletion_file_queue
  ADD COLUMN IF NOT EXISTS storage_provider text NOT NULL DEFAULT 'local';
CREATE INDEX IF NOT EXISTS teko_account_deletion_file_queue_created_idx
  ON teko_account_deletion_file_queue (created_at);
ALTER TABLE teko_account_deletion_file_queue ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS teko_payment_attempts (
  id text PRIMARY KEY,
  buyer_id text NOT NULL REFERENCES teko_users(id) ON DELETE CASCADE,
  client_request_id text,
  request_fingerprint text NOT NULL DEFAULT '',
  payment_status text NOT NULL DEFAULT 'pending'
    CHECK (payment_status IN ('pending', 'paid', 'failed')),
  refund_status text,
  payment_method text NOT NULL,
  payment_reference text NOT NULL UNIQUE,
  transaction_reference text NOT NULL UNIQUE,
  provider_payment_reference text,
  payment_phone text,
  subtotal numeric(14, 2) NOT NULL CHECK (subtotal >= 0),
  delivery_fee numeric(14, 2) NOT NULL DEFAULT 0 CHECK (delivery_fee >= 0),
  protection_fee numeric(14, 2) NOT NULL DEFAULT 0 CHECK (protection_fee >= 0),
  discount numeric(14, 2) NOT NULL DEFAULT 0 CHECK (discount >= 0),
  total numeric(14, 2) NOT NULL CHECK (total >= 0),
  delivery_address text NOT NULL DEFAULT '',
  delivery_latitude double precision,
  delivery_longitude double precision,
  order_id text REFERENCES teko_orders(id) ON DELETE SET NULL,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS teko_payment_attempts_request_uq
  ON teko_payment_attempts (buyer_id, client_request_id)
  WHERE client_request_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS teko_payment_attempts_buyer_created_idx
  ON teko_payment_attempts (buyer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS teko_payment_attempts_status_created_idx
  ON teko_payment_attempts (payment_status, created_at DESC);
CREATE INDEX IF NOT EXISTS teko_payment_attempts_provider_reference_idx
  ON teko_payment_attempts (provider_payment_reference)
  WHERE provider_payment_reference IS NOT NULL;

CREATE TABLE IF NOT EXISTS teko_payment_attempt_events (
  id text PRIMARY KEY,
  payment_attempt_id text NOT NULL REFERENCES teko_payment_attempts(id) ON DELETE CASCADE,
  actor_user_id text REFERENCES teko_users(id) ON DELETE SET NULL,
  event_type text NOT NULL,
  previous_status text,
  next_status text,
  note text NOT NULL DEFAULT '',
  provider_reference text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS teko_payment_attempt_events_attempt_created_idx
  ON teko_payment_attempt_events (payment_attempt_id, created_at DESC);
ALTER TABLE teko_payment_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE teko_payment_attempt_events ENABLE ROW LEVEL SECURITY;
