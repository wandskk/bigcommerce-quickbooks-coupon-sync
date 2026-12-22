CREATE TABLE IF NOT EXISTS order_syncs (
  order_id integer PRIMARY KEY,
  status text NOT NULL,
  coupon_codes text[] NOT NULL,
  document_id text,
  document_type text,
  attempts integer NOT NULL,
  failure_reason text,
  received_at timestamptz NOT NULL,
  waiting_since timestamptz,
  held_since timestamptz,
  updated_at timestamptz NOT NULL,
  version integer NOT NULL
);

-- Append only history of every saved state.
CREATE TABLE IF NOT EXISTS sync_events (
  order_id integer NOT NULL REFERENCES order_syncs (order_id),
  at timestamptz NOT NULL,
  status text NOT NULL,
  attempts integer NOT NULL,
  failure_reason text
);

-- Single row: the boolean key can only be true. Tokens are stored encrypted.
CREATE TABLE IF NOT EXISTS qbo_connection (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  realm_id text NOT NULL,
  access_token text NOT NULL,
  refresh_token text NOT NULL,
  access_expires_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);
