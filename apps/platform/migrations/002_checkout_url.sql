-- Guardado para reabrir o mesmo pagamento em vez de criar outro.
ALTER TABLE orders ADD COLUMN checkout_url TEXT;
