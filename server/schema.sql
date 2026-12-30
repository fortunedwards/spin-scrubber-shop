CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL,
  assigned_to TEXT,
  total BIGINT NOT NULL CHECK (total >= 0),
  savings BIGINT NOT NULL CHECK (savings >= 0),
  order_data JSONB NOT NULL
);

CREATE INDEX IF NOT EXISTS orders_created_at_idx ON orders (created_at DESC);
CREATE INDEX IF NOT EXISTS orders_status_idx ON orders (status);
CREATE INDEX IF NOT EXISTS orders_assigned_to_idx ON orders (assigned_to);
