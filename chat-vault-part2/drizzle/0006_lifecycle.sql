CREATE TABLE lifecycle_nonces(jti uuid PRIMARY KEY, expires_at timestamptz NOT NULL);
--> statement-breakpoint
CREATE INDEX lifecycle_nonce_expiry ON lifecycle_nonces(expires_at);
--> statement-breakpoint
CREATE TABLE lifecycle_deletions(
 job_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 request_id uuid NOT NULL UNIQUE,
 idempotency_key text NOT NULL UNIQUE,
 operation_hash text NOT NULL,
 binding_hash text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 verified_at timestamptz
);
