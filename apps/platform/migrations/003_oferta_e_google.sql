-- Abatimento da análise avulsa na assinatura: cada compra só pode ser usada uma vez.
ALTER TABLE orders ADD COLUMN discount_cents INTEGER NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN discount_order_id TEXT REFERENCES orders(id);
-- Entrar com o Google cria a conta; o GitHub pode ser conectado depois. O e-mail não é guardado.
CREATE TABLE google_identities (user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, google_sub TEXT NOT NULL UNIQUE, name TEXT, linked_at TEXT NOT NULL);
