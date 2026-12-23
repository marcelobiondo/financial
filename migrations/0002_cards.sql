CREATE TABLE IF NOT EXISTS cards (
 owner TEXT NOT NULL, id TEXT NOT NULL, name TEXT NOT NULL,
 closing_day INTEGER NOT NULL CHECK(closing_day BETWEEN 1 AND 31),
 due_day INTEGER NOT NULL CHECK(due_day BETWEEN 1 AND 31),
 PRIMARY KEY(owner,id), UNIQUE(owner,name)
);
CREATE TABLE IF NOT EXISTS card_purchases (
 owner TEXT NOT NULL, id TEXT NOT NULL, card_id TEXT NOT NULL,
 title TEXT NOT NULL, category TEXT NOT NULL, total_cents INTEGER NOT NULL CHECK(total_cents>0),
 purchased_on TEXT NOT NULL, installments INTEGER NOT NULL CHECK(installments BETWEEN 1 AND 36),
 PRIMARY KEY(owner,id), FOREIGN KEY(owner,card_id) REFERENCES cards(owner,id),
 FOREIGN KEY(owner,category) REFERENCES categories(owner,id)
);
CREATE TABLE IF NOT EXISTS invoices (
 owner TEXT NOT NULL, id TEXT NOT NULL, card_id TEXT NOT NULL, month TEXT NOT NULL,
 close_date TEXT NOT NULL, due_date TEXT NOT NULL, paid_at TEXT,
 PRIMARY KEY(owner,id), UNIQUE(owner,card_id,month),
 FOREIGN KEY(owner,card_id) REFERENCES cards(owner,id)
);
CREATE TABLE IF NOT EXISTS card_installments (
 owner TEXT NOT NULL, purchase_id TEXT NOT NULL, invoice_id TEXT NOT NULL,
 entry_id TEXT PRIMARY KEY, number INTEGER NOT NULL CHECK(number BETWEEN 1 AND 36),
 UNIQUE(owner,purchase_id,number), FOREIGN KEY(entry_id) REFERENCES entries(id),
 FOREIGN KEY(owner,purchase_id) REFERENCES card_purchases(owner,id),
 FOREIGN KEY(owner,invoice_id) REFERENCES invoices(owner,id)
);
CREATE INDEX IF NOT EXISTS card_installments_invoice ON card_installments(owner,invoice_id);
CREATE INDEX IF NOT EXISTS invoices_owner_month ON invoices(owner,month);
CREATE TRIGGER IF NOT EXISTS installment_invoice_unpaid
 BEFORE INSERT ON card_installments WHEN EXISTS(SELECT 1 FROM invoices WHERE owner=NEW.owner AND id=NEW.invoice_id AND paid_at IS NOT NULL)
 BEGIN SELECT RAISE(ABORT,'Invoice already paid'); END;
CREATE TRIGGER IF NOT EXISTS installment_delete_unpaid
 BEFORE DELETE ON card_installments WHEN EXISTS(SELECT 1 FROM invoices WHERE owner=OLD.owner AND id=OLD.invoice_id AND paid_at IS NOT NULL)
 BEGIN SELECT RAISE(ABORT,'Invoice already paid'); END;
