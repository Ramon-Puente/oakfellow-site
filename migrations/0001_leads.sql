-- Oakfellow lead store (Cloudflare D1).
-- Every inquiry is written here before the visitor sees a confirmation, then
-- delivered to Notion, email and MailerLite. Contact details are cleared after
-- the retention period once every delivery has finished.

CREATE TABLE inquiries (
  id TEXT PRIMARY KEY,                    -- OAK-XXXXXX, shown to the visitor
  idempotency_key TEXT NOT NULL UNIQUE,   -- one per form load; blocks double submits
  fingerprint TEXT NOT NULL,              -- hash of email + message; '' once purged
  created_at TEXT NOT NULL,               -- ISO 8601 UTC
  status TEXT NOT NULL DEFAULT 'received',-- received | delivered | attention
  verified INTEGER NOT NULL,              -- 1 when the Turnstile check passed
  service TEXT NOT NULL,
  marketing_consent INTEGER NOT NULL,
  payload TEXT,                           -- JSON contact details and message; NULL once purged
  attribution TEXT NOT NULL,              -- JSON landing page, referrer, UTM tags (no personal data)
  ip_hash TEXT,                           -- salted hash for abuse checks; NULL once purged
  purged_at TEXT
);

CREATE INDEX inquiries_fingerprint ON inquiries (fingerprint, created_at);
CREATE INDEX inquiries_created ON inquiries (created_at);

CREATE TABLE deliveries (
  inquiry_id TEXT NOT NULL REFERENCES inquiries (id) ON DELETE CASCADE,
  channel TEXT NOT NULL,                  -- notion | notify | acknowledge | mailerlite
  status TEXT NOT NULL DEFAULT 'pending', -- pending | running | done | skipped | failed
  attempts INTEGER NOT NULL DEFAULT 0,
  next_attempt_at TEXT NOT NULL,
  lease_until TEXT,
  last_error TEXT,                        -- status code and API error code only
  external_ref TEXT,                      -- Notion page URL, email ID, …
  updated_at TEXT NOT NULL,
  PRIMARY KEY (inquiry_id, channel)
);

CREATE INDEX deliveries_due ON deliveries (status, next_attempt_at);

CREATE TABLE rate_limits (
  key TEXT NOT NULL,
  window_start INTEGER NOT NULL,          -- Unix hour
  count INTEGER NOT NULL,
  PRIMARY KEY (key, window_start)
);
