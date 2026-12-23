-- Web Push signing identity (private to this database and Worker).
CREATE TABLE IF NOT EXISTS push_vapid (
  id INTEGER PRIMARY KEY CHECK (id=1),
  public_key TEXT NOT NULL,
  private_key TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS push_subscriptions (
  endpoint TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at TEXT NOT NULL,
  last_test_at TEXT
);
CREATE INDEX IF NOT EXISTS push_subscriptions_owner ON push_subscriptions(owner);
CREATE TABLE IF NOT EXISTS push_deliveries (
  endpoint TEXT NOT NULL REFERENCES push_subscriptions(endpoint) ON DELETE CASCADE,
  cycle TEXT NOT NULL,
  sent_at TEXT NOT NULL,
  PRIMARY KEY (endpoint,cycle)
);
CREATE INDEX IF NOT EXISTS entries_reminder_due ON entries(deleted,kind,paid_at,due_date,owner);
CREATE INDEX IF NOT EXISTS invoices_reminder_due ON invoices(paid_at,due_date,owner);
