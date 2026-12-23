PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS categories (
 id TEXT NOT NULL, owner TEXT NOT NULL, name TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('income','expense')),
 PRIMARY KEY(owner,id), UNIQUE(owner,kind,name)
);
CREATE TABLE IF NOT EXISTS recurring_rules (
 id TEXT PRIMARY KEY, owner TEXT NOT NULL, title TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('income','expense')),
 category TEXT NOT NULL, amount_cents INTEGER NOT NULL CHECK(amount_cents>0),
 start_month TEXT NOT NULL, day INTEGER NOT NULL CHECK(day BETWEEN 1 AND 31),
 variable INTEGER NOT NULL CHECK(variable IN (0,1)), end_month TEXT,
 FOREIGN KEY(owner,category) REFERENCES categories(owner,id)
);
CREATE TABLE IF NOT EXISTS entries (
 id TEXT PRIMARY KEY, owner TEXT NOT NULL, title TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('income','expense')),
 category TEXT NOT NULL, amount_cents INTEGER NOT NULL CHECK(amount_cents>0),
 month TEXT NOT NULL, due_date TEXT NOT NULL, paid_at TEXT, rule_id TEXT,
 variable INTEGER NOT NULL DEFAULT 0 CHECK(variable IN (0,1)),
 deleted INTEGER NOT NULL DEFAULT 0 CHECK(deleted IN (0,1)),
 UNIQUE(owner,rule_id,month), FOREIGN KEY(rule_id) REFERENCES recurring_rules(id),
 FOREIGN KEY(owner,category) REFERENCES categories(owner,id)
);
CREATE INDEX IF NOT EXISTS entries_owner_month ON entries(owner,month,deleted,due_date);
CREATE INDEX IF NOT EXISTS rules_owner ON recurring_rules(owner,start_month,end_month);
CREATE TABLE IF NOT EXISTS notification_reads (
 owner TEXT NOT NULL, entry_id TEXT NOT NULL, due_date TEXT NOT NULL,
 PRIMARY KEY(owner,entry_id,due_date)
);
