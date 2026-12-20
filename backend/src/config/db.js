import pg from "pg";
import { config } from "./env.js";

const { Pool } = pg;

export const pool = new Pool({
  connectionString: config.databaseUrl,
  ssl: config.nodeEnv === "production" ? { rejectUnauthorized: true } : undefined,
  max: 10,
  idleTimeoutMillis: 300000,
  connectionTimeoutMillis: 15000,
  keepAlive: true,
  keepAliveInitialDelayMillis: 10000
});

let lastActivityAt = 0;

export function touchDatabaseActivity() {
  lastActivityAt = Date.now();
}

export async function query(text, params) {
  touchDatabaseActivity();
  const res = await pool.query(text, params);
  return res;
}

let securitySchemaReady;

export function ensureSecuritySchema() {
  if (!securitySchemaReady) {
    securitySchemaReady = query(`
      ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS account_type TEXT NOT NULL DEFAULT 'user';
      ALTER TABLE users DROP CONSTRAINT IF EXISTS users_account_type_check;
      ALTER TABLE users ADD CONSTRAINT users_account_type_check CHECK (account_type IN ('user','seller'));
      ALTER TABLE users ADD COLUMN IF NOT EXISTS notify_email BOOLEAN NOT NULL DEFAULT true;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS notify_new_documents BOOLEAN NOT NULL DEFAULT true;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS notify_document_updates BOOLEAN NOT NULL DEFAULT true;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_public_id TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS whatsapp TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_type TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS education_level TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS field_of_study TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS institution TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS interests TEXT[] NOT NULL DEFAULT '{}';
      ALTER TABLE users ADD COLUMN IF NOT EXISTS learning_goal TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS two_factor_enabled BOOLEAN NOT NULL DEFAULT false;
      ALTER TABLE documents ADD COLUMN IF NOT EXISTS extracted_text TEXT;
      ALTER TABLE documents ADD COLUMN IF NOT EXISTS password_hash TEXT;
      ALTER TABLE documents ADD COLUMN IF NOT EXISTS folder TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS two_factor_secret TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS two_factor_confirmed_at TIMESTAMPTZ;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS recovery_email TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS recovery_email_verified_at TIMESTAMPTZ;
      CREATE TABLE IF NOT EXISTS user_backup_codes (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        code_hash TEXT NOT NULL,
        used_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS idx_user_backup_codes_user ON user_backup_codes (user_id);
      ALTER TABLE email_codes DROP CONSTRAINT IF EXISTS email_codes_purpose_check;
      ALTER TABLE email_codes ADD CONSTRAINT email_codes_purpose_check CHECK (purpose IN ('verify_email','reset_password','verify_recovery'));
      ALTER TABLE credit_transactions DROP CONSTRAINT IF EXISTS credit_transactions_reason_check;
      ALTER TABLE credit_transactions ADD CONSTRAINT credit_transactions_reason_check CHECK (reason IN ('initial','upload','download','admin','purchase','purchase_saspay','private_upload','feature'));
    `).catch((err) => {
      securitySchemaReady = null;
      throw err;
    });
  }
  return securitySchemaReady;
}

let featureSchemaReady;

export function ensureFeatureSchema() {
  if (!featureSchemaReady) {
    featureSchemaReady = query(`
      CREATE EXTENSION IF NOT EXISTS pgcrypto;

      CREATE TABLE IF NOT EXISTS credit_orders (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        reference TEXT NOT NULL UNIQUE,
        pack_id TEXT NOT NULL,
        pack_label TEXT,
        credits INTEGER NOT NULL CHECK (credits > 0),
        amount INTEGER NOT NULL CHECK (amount >= 0),
        currency TEXT NOT NULL DEFAULT 'XOF',
        operator TEXT NOT NULL CHECK (operator IN ('tmoney','moov')),
        payer_name TEXT,
        transaction_id TEXT,
        status TEXT NOT NULL DEFAULT 'awaiting_payment',
        admin_note TEXT,
        reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
        reviewed_at TIMESTAMPTZ,
        submitted_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        UNIQUE (operator, transaction_id)
      );
      ALTER TABLE credit_orders ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ;
      ALTER TABLE credit_orders ADD COLUMN IF NOT EXISTS payment_provider TEXT NOT NULL DEFAULT 'manual';
      ALTER TABLE credit_orders ADD COLUMN IF NOT EXISTS saspay_payment_id TEXT;
      ALTER TABLE credit_orders ADD COLUMN IF NOT EXISTS checkout_session_id TEXT;
      ALTER TABLE credit_orders ADD COLUMN IF NOT EXISTS checkout_url TEXT;
      ALTER TABLE credit_orders ADD COLUMN IF NOT EXISTS idempotency_key TEXT;
      ALTER TABLE credit_orders ADD COLUMN IF NOT EXISTS provider_status TEXT;
      ALTER TABLE credit_orders ADD COLUMN IF NOT EXISTS fee_charge_mode TEXT;
      ALTER TABLE credit_orders ADD COLUMN IF NOT EXISTS charged_amount NUMERIC(12,2);
      ALTER TABLE credit_orders ADD COLUMN IF NOT EXISTS net_amount NUMERIC(12,2);
      ALTER TABLE credit_orders ADD COLUMN IF NOT EXISTS fee_amount NUMERIC(12,2);
      ALTER TABLE credit_orders ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ;
      ALTER TABLE credit_orders ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ;
      ALTER TABLE credit_orders ADD COLUMN IF NOT EXISTS last_provider_check_at TIMESTAMPTZ;
      ALTER TABLE credit_orders ADD COLUMN IF NOT EXISTS webhook_received_at TIMESTAMPTZ;
      ALTER TABLE credit_orders ADD COLUMN IF NOT EXISTS saspay_network TEXT;
      ALTER TABLE credit_orders ADD COLUMN IF NOT EXISTS customer_phone TEXT;
      ALTER TABLE credit_orders ADD COLUMN IF NOT EXISTS prepayment_otp_required BOOLEAN NOT NULL DEFAULT false;
      ALTER TABLE credit_orders ADD COLUMN IF NOT EXISTS provider_instructions TEXT;
      ALTER TABLE credit_orders ADD COLUMN IF NOT EXISTS provider_data JSONB NOT NULL DEFAULT '{}'::jsonb;
      ALTER TABLE credit_orders ADD COLUMN IF NOT EXISTS retry_idempotency_key TEXT;
      DO $$
      DECLARE status_constraint text;
      BEGIN
        FOR status_constraint IN
          SELECT conname FROM pg_constraint
          WHERE conrelid = 'credit_orders'::regclass
            AND contype = 'c'
            AND pg_get_constraintdef(oid) LIKE '%status%'
        LOOP
          EXECUTE format('ALTER TABLE credit_orders DROP CONSTRAINT %I', status_constraint);
        END LOOP;
      END
      $$;
      ALTER TABLE credit_orders ADD CONSTRAINT credit_orders_status_check CHECK (status IN ('awaiting_payment','pending','processing','approved','rejected','cancelled'));
      CREATE UNIQUE INDEX IF NOT EXISTS idx_credit_orders_saspay_payment ON credit_orders (saspay_payment_id) WHERE saspay_payment_id IS NOT NULL;
      CREATE UNIQUE INDEX IF NOT EXISTS idx_credit_orders_saspay_session ON credit_orders (checkout_session_id) WHERE checkout_session_id IS NOT NULL;
      CREATE INDEX IF NOT EXISTS idx_credit_orders_status_created ON credit_orders (status, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_credit_orders_user_created ON credit_orders (user_id, created_at DESC);
      ALTER TABLE credit_transactions ADD COLUMN IF NOT EXISTS order_id UUID REFERENCES credit_orders(id) ON DELETE SET NULL;

      CREATE TABLE IF NOT EXISTS saspay_webhook_events (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        event TEXT NOT NULL,
        payment_id TEXT,
        checkout_session_id TEXT,
        provider_timestamp TEXT,
        payload JSONB NOT NULL,
        payload_hash TEXT NOT NULL UNIQUE,
        signature_valid BOOLEAN NOT NULL DEFAULT true,
        received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        processed_at TIMESTAMPTZ,
        result TEXT
      );

      CREATE TABLE IF NOT EXISTS favorites (
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        PRIMARY KEY (user_id, document_id)
      );
      CREATE INDEX IF NOT EXISTS idx_favorites_user_created ON favorites (user_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS follows (
        follower_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        author_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        PRIMARY KEY (follower_id, author_id),
        CHECK (follower_id <> author_id)
      );
      CREATE INDEX IF NOT EXISTS idx_follows_author ON follows (author_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS reports (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        reporter_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        document_id UUID REFERENCES documents(id) ON DELETE CASCADE,
        comment_id UUID REFERENCES comments(id) ON DELETE CASCADE,
        reason TEXT NOT NULL,
        details TEXT,
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','resolved','dismissed')),
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        resolved_at TIMESTAMPTZ,
        resolved_by UUID REFERENCES users(id) ON DELETE SET NULL,
        CHECK (document_id IS NOT NULL OR comment_id IS NOT NULL)
      );
      CREATE INDEX IF NOT EXISTS idx_reports_status_created ON reports (status, created_at DESC);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_reports_pending_document
        ON reports (reporter_id, document_id) WHERE status = 'pending' AND document_id IS NOT NULL;
      CREATE UNIQUE INDEX IF NOT EXISTS idx_reports_pending_comment
        ON reports (reporter_id, comment_id) WHERE status = 'pending' AND comment_id IS NOT NULL;

      ALTER TABLE documents ADD COLUMN IF NOT EXISTS content_hash TEXT;
      DROP INDEX IF EXISTS idx_documents_owner_content_hash;
      DROP INDEX IF EXISTS idx_documents_content_hash;
      DO $$
      BEGIN
        WITH ranked AS (
          SELECT id, row_number() OVER (PARTITION BY content_hash ORDER BY created_at ASC, id ASC) AS rn
          FROM documents
          WHERE content_hash IS NOT NULL
        )
        UPDATE documents AS d
        SET content_hash = NULL
        FROM ranked AS r
        WHERE d.id = r.id AND r.rn > 1;
      END $$;
      CREATE UNIQUE INDEX IF NOT EXISTS idx_documents_content_hash_unique ON documents (content_hash) WHERE content_hash IS NOT NULL;
      UPDATE documents
      SET cloudinary_public_id = cloudinary_resource_type,
          cloudinary_resource_type = 'raw'
      WHERE cloudinary_public_id = 'raw'
        AND cloudinary_resource_type IS NOT NULL
        AND cloudinary_resource_type <> 'raw';
      ALTER TABLE documents ADD COLUMN IF NOT EXISTS tags TEXT[] NOT NULL DEFAULT '{}';
      CREATE INDEX IF NOT EXISTS idx_documents_tags ON documents USING GIN (tags);
      ALTER TABLE documents ADD COLUMN IF NOT EXISTS search_vector TSVECTOR GENERATED ALWAYS AS (to_tsvector('french', coalesce(title,'') || ' ' || coalesce(description,'') || ' ' || coalesce(category,''))) STORED;
      CREATE INDEX IF NOT EXISTS idx_documents_search ON documents USING GIN (search_vector);

      CREATE TABLE IF NOT EXISTS notifications (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        type TEXT NOT NULL,
        title TEXT NOT NULL,
        message TEXT,
        link TEXT,
        actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
        document_id UUID REFERENCES documents(id) ON DELETE CASCADE,
        attachments JSONB NOT NULL DEFAULT '[]'::jsonb,
        read_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      ALTER TABLE notifications ADD COLUMN IF NOT EXISTS attachments JSONB NOT NULL DEFAULT '[]'::jsonb;
      CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON notifications (user_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON notifications (user_id, created_at DESC) WHERE read_at IS NULL;

      CREATE TABLE IF NOT EXISTS news_telegram_sent (
        url TEXT PRIMARY KEY,
        sent_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS idx_news_telegram_sent_at ON news_telegram_sent (sent_at DESC);

      CREATE TABLE IF NOT EXISTS push_subscriptions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        endpoint TEXT NOT NULL UNIQUE,
        p256dh TEXT NOT NULL,
        auth TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user ON push_subscriptions (user_id);

      // Tokens FCM des applications natives (APK Capacitor). Un même compte
      // peut avoir plusieurs appareils ; le token est la clé de déduplication.
      CREATE TABLE IF NOT EXISTS device_push_tokens (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        platform TEXT NOT NULL DEFAULT 'android',
        token TEXT NOT NULL UNIQUE,
        last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS idx_device_push_tokens_user ON device_push_tokens (user_id);

      CREATE TABLE IF NOT EXISTS admin_audit_log (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        admin_id UUID REFERENCES users(id) ON DELETE SET NULL,
        action TEXT NOT NULL,
        target_type TEXT NOT NULL,
        target_id UUID,
        details JSONB,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS idx_admin_audit_created ON admin_audit_log (created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_admin_audit_admin ON admin_audit_log (admin_id, created_at DESC);
      ALTER TABLE users ADD COLUMN IF NOT EXISTS paid_credits INTEGER NOT NULL DEFAULT 0;

      ALTER TABLE documents ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'approved';
      ALTER TABLE documents ADD COLUMN IF NOT EXISTS seller_id UUID REFERENCES users(id) ON DELETE SET NULL;
      ALTER TABLE documents ADD COLUMN IF NOT EXISTS featured_until TIMESTAMPTZ;
      ALTER TABLE documents ADD COLUMN IF NOT EXISTS featured_at TIMESTAMPTZ;
      ALTER TABLE documents ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
      CREATE INDEX IF NOT EXISTS idx_documents_deleted ON documents (owner_id, deleted_at) WHERE deleted_at IS NOT NULL;
      CREATE INDEX IF NOT EXISTS idx_documents_seller ON documents (seller_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_documents_status ON documents (status, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_documents_featured ON documents (featured_until DESC) WHERE featured_until IS NOT NULL;

      CREATE TABLE IF NOT EXISTS access_logs (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID REFERENCES users(id) ON DELETE SET NULL,
        action TEXT NOT NULL,
        document_id UUID REFERENCES documents(id) ON DELETE SET NULL,
        share_token_hash TEXT,
        ip_hash TEXT,
        user_agent TEXT,
        meta JSONB NOT NULL DEFAULT '{}'::jsonb,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS idx_access_logs_created ON access_logs (created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_access_logs_document ON access_logs (document_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_access_logs_user ON access_logs (user_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_access_logs_action ON access_logs (action, created_at DESC);

      CREATE TABLE IF NOT EXISTS seller_profiles (
        user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
        msisdn TEXT,
        network TEXT CHECK (network IN ('togocel','moov_tg')),
        country TEXT NOT NULL DEFAULT 'TG',
        kyc_status TEXT NOT NULL DEFAULT 'none',
        approved_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS idx_seller_profiles_status ON seller_profiles (status, created_at DESC);
      ALTER TABLE seller_profiles ADD COLUMN IF NOT EXISTS verified_badge BOOLEAN NOT NULL DEFAULT false;
      ALTER TABLE seller_profiles ADD COLUMN IF NOT EXISTS badge_granted_at TIMESTAMPTZ;

      CREATE TABLE IF NOT EXISTS document_orders (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
        buyer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        seller_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        amount_xof NUMERIC(12,2) NOT NULL CHECK (amount_xof >= 0),
        platform_fee_xof NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (platform_fee_xof >= 0),
        seller_share_xof NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (seller_share_xof >= 0),
        currency TEXT NOT NULL DEFAULT 'XOF',
        status TEXT NOT NULL DEFAULT 'awaiting_payment' CHECK (status IN ('awaiting_payment','processing','approved','rejected','cancelled')),
        payment_provider TEXT NOT NULL DEFAULT 'saspay',
        saspay_payment_id TEXT,
        checkout_session_id TEXT,
        checkout_url TEXT,
        idempotency_key TEXT,
        provider_status TEXT,
        fee_charge_mode TEXT,
        charged_amount NUMERIC(12,2),
        net_amount NUMERIC(12,2),
        fee_amount NUMERIC(12,2),
        paid_at TIMESTAMPTZ,
        verified_at TIMESTAMPTZ,
        last_provider_check_at TIMESTAMPTZ,
        webhook_received_at TIMESTAMPTZ,
        saspay_network TEXT,
        customer_phone TEXT,
        provider_instructions TEXT,
        provider_data JSONB NOT NULL DEFAULT '{}'::jsonb,
        retry_idempotency_key TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        UNIQUE (saspay_payment_id),
        UNIQUE (checkout_session_id)
      );
      CREATE INDEX IF NOT EXISTS idx_document_orders_buyer_created ON document_orders (buyer_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_document_orders_seller_created ON document_orders (seller_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_document_orders_document_created ON document_orders (document_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_document_orders_status_created ON document_orders (status, created_at DESC);

      CREATE TABLE IF NOT EXISTS document_purchases (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        buyer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
        order_id UUID NOT NULL REFERENCES document_orders(id) ON DELETE CASCADE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        UNIQUE (buyer_id, document_id)
      );
      CREATE INDEX IF NOT EXISTS idx_document_purchases_buyer ON document_purchases (buyer_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_document_purchases_document ON document_purchases (document_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS seller_ledger (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        seller_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        order_id UUID REFERENCES document_orders(id) ON DELETE SET NULL,
        payout_id UUID,
        amount NUMERIC(12,2) NOT NULL,
        entry_type TEXT NOT NULL CHECK (entry_type IN ('credit','debit')),
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS idx_seller_ledger_seller_created ON seller_ledger (seller_id, created_at DESC);
      ALTER TABLE seller_ledger ADD COLUMN IF NOT EXISTS available_at TIMESTAMPTZ;
      UPDATE seller_ledger SET available_at = created_at WHERE available_at IS NULL;

      CREATE TABLE IF NOT EXISTS seller_payouts (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        seller_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        amount NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
        status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested','approved','processing','paid','failed','cancelled')),
        idempotency_key TEXT NOT NULL UNIQUE,
        provider_payout_id TEXT,
        failure_reason TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        paid_at TIMESTAMPTZ
      );
      CREATE INDEX IF NOT EXISTS idx_seller_payouts_seller_created ON seller_payouts (seller_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_seller_payouts_status_created ON seller_payouts (status, created_at DESC);
    `).catch((err) => {
      featureSchemaReady = null;
      throw err;
    });
  }
  return featureSchemaReady;
}

let analyticsSchemaReady;

/*
 * Mesure d'audience agrégée : une ligne par jour / page / source / appareil.
 * Aucune adresse IP, aucun identifiant de visiteur et aucun horodatage fin ne
 * sont conservés. Le détail des pages vues n'est donc pas réversible.
 */
export function ensureAnalyticsSchema() {
  if (!analyticsSchemaReady) {
    analyticsSchemaReady = query(`
      CREATE TABLE IF NOT EXISTS analytics_daily (
        day DATE NOT NULL,
        path TEXT NOT NULL,
        referrer_host TEXT NOT NULL DEFAULT '',
        device TEXT NOT NULL DEFAULT 'desktop',
        views INTEGER NOT NULL DEFAULT 0 CHECK (views >= 0),
        PRIMARY KEY (day, path, referrer_host, device)
      );
      CREATE INDEX IF NOT EXISTS idx_analytics_daily_day ON analytics_daily (day);
    `).catch((err) => {
      analyticsSchemaReady = null;
      throw err;
    });
  }
  return analyticsSchemaReady;
}

let keepAliveTimer;

export function startDatabaseKeepAlive() {
  if (keepAliveTimer) return;
  if (process.env.DATABASE_KEEPALIVE_ENABLED !== "true") return;
  const interval = Number(process.env.DATABASE_KEEPALIVE_MS || 180000);
  const activityWindow = Number(process.env.DATABASE_ACTIVITY_WINDOW_MS || 600000);
  if (!Number.isFinite(interval) || interval <= 0) return;
  if (!Number.isFinite(activityWindow) || activityWindow <= 0) return;

  keepAliveTimer = setInterval(() => {
    if (Date.now() - lastActivityAt > activityWindow) return;
    pool.query("SELECT 1").catch((err) => {
      console.error("Keepalive base de données échoué:", err.message);
    });
  }, interval);
  keepAliveTimer.unref();
}
