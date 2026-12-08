PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS meta (id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL DEFAULT 1, mutation TEXT);
INSERT OR IGNORE INTO meta(id) VALUES(1);
CREATE TABLE IF NOT EXISTS categories (
 id TEXT PRIMARY KEY, name_it TEXT NOT NULL, name_en TEXT NOT NULL,
 position INTEGER NOT NULL DEFAULT 0, archived INTEGER NOT NULL DEFAULT 0 CHECK(archived IN (0,1))
);
CREATE TABLE IF NOT EXISTS dishes (
 id TEXT PRIMARY KEY, category_id TEXT NOT NULL REFERENCES categories(id),
 name_it TEXT NOT NULL, name_en TEXT NOT NULL, description_it TEXT NOT NULL DEFAULT '', description_en TEXT NOT NULL DEFAULT '',
 price_cents INTEGER NOT NULL CHECK(price_cents>0), allergens TEXT NOT NULL DEFAULT '', image_url TEXT NOT NULL DEFAULT '',
 available INTEGER NOT NULL DEFAULT 1 CHECK(available IN (0,1)), archived INTEGER NOT NULL DEFAULT 0 CHECK(archived IN (0,1)), position INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS dishes_category ON dishes(category_id,position);
CREATE TABLE IF NOT EXISTS settings (id INTEGER PRIMARY KEY CHECK(id=1), json TEXT NOT NULL);
INSERT OR IGNORE INTO settings VALUES(1,'{"confirmed":false,"weekly":{"0":[["12:00","14:30"],["19:00","23:30"]],"1":[["19:00","23:30"]],"2":[["19:00","23:30"]],"3":[["19:00","23:30"]],"4":[["19:00","23:30"]],"5":[["12:00","14:30"],["19:00","23:30"]],"6":[["12:00","14:30"],["19:00","23:30"]]},"exceptions":{},"leadMinutes":{"pickup":30,"delivery":60},"maxDays":7,"slotMinutes":15,"asap":true,"delivery":{"enabled":true,"minimumCents":3000,"feeCents":0,"radiusKm":5,"latitude":null,"longitude":null}}');
CREATE TABLE IF NOT EXISTS orders (
 id TEXT PRIMARY KEY, number TEXT NOT NULL UNIQUE, idempotency_key TEXT NOT NULL UNIQUE, request_hash TEXT NOT NULL,
 created_at TEXT NOT NULL, language TEXT NOT NULL CHECK(language IN ('it','en')), mode TEXT NOT NULL CHECK(mode IN ('pickup','delivery')),
 requested_date TEXT NOT NULL, requested_time TEXT NOT NULL, choice TEXT NOT NULL CHECK(choice IN ('scheduled','asap')), estimate TEXT,
 customer_name TEXT NOT NULL, email TEXT NOT NULL, phone TEXT NOT NULL, address TEXT NOT NULL DEFAULT '', directions TEXT NOT NULL DEFAULT '',
 notes TEXT NOT NULL DEFAULT '', subtotal_cents INTEGER NOT NULL, delivery_cents INTEGER NOT NULL, total_cents INTEGER NOT NULL,
 rules_json TEXT NOT NULL, seen_at TEXT, seen_by TEXT
);
CREATE INDEX IF NOT EXISTS orders_date ON orders(requested_date,created_at,id);
CREATE TABLE IF NOT EXISTS order_items (
 order_id TEXT NOT NULL REFERENCES orders(id), dish_id TEXT NOT NULL, name_it TEXT NOT NULL, name_en TEXT NOT NULL,
 description_it TEXT NOT NULL, description_en TEXT NOT NULL, allergens TEXT NOT NULL, price_cents INTEGER NOT NULL,
 quantity INTEGER NOT NULL CHECK(quantity BETWEEN 1 AND 50), note TEXT NOT NULL, PRIMARY KEY(order_id,dish_id)
);
CREATE TABLE IF NOT EXISTS notifications (
 id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(id), channel TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'pending', attempts INTEGER NOT NULL DEFAULT 0, next_attempt INTEGER NOT NULL DEFAULT 0,
 lease_until INTEGER NOT NULL DEFAULT 0, claim TEXT, first_attempt INTEGER, provider_id TEXT, payload TEXT,
 last_error TEXT, updated_at TEXT, delivery_status TEXT, event_at TEXT,
 UNIQUE(order_id,channel)
);
CREATE INDEX IF NOT EXISTS notification_due ON notifications(status,next_attempt);
CREATE INDEX IF NOT EXISTS notification_delivery ON notifications(delivery_status);
CREATE INDEX IF NOT EXISTS notification_provider ON notifications(provider_id);
CREATE TABLE IF NOT EXISTS notification_attempts (
 id INTEGER PRIMARY KEY AUTOINCREMENT, notification_id TEXT NOT NULL REFERENCES notifications(id),
 attempted_at TEXT NOT NULL, result TEXT NOT NULL, detail TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS provider_events (
 id TEXT PRIMARY KEY, provider_id TEXT NOT NULL, type TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS provider_events_email ON provider_events(provider_id,created_at);
CREATE TABLE IF NOT EXISTS order_events (
 seq INTEGER PRIMARY KEY AUTOINCREMENT, order_id TEXT NOT NULL REFERENCES orders(id), kind TEXT NOT NULL
);
CREATE TRIGGER IF NOT EXISTS order_created AFTER INSERT ON orders BEGIN
 INSERT INTO order_events(order_id,kind) VALUES(NEW.id,'created');
END;
CREATE TRIGGER IF NOT EXISTS order_seen AFTER UPDATE OF seen_at ON orders BEGIN
 INSERT INTO order_events(order_id,kind) VALUES(NEW.id,'seen');
END;
CREATE TRIGGER IF NOT EXISTS notification_changed AFTER UPDATE ON notifications BEGIN
 INSERT INTO order_events(order_id,kind) VALUES(NEW.order_id,'notification');
END;
