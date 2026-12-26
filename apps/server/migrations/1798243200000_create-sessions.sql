-- Up Migration
CREATE TABLE sessions (
  token_hash bytea PRIMARY KEY,
  password_fingerprint bytea NOT NULL,
  client text NOT NULL CHECK (client IN ('web', 'android')),
  created_at timestamptz NOT NULL DEFAULT now(),
  renewed_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);

-- Down Migration
DROP TABLE sessions;
