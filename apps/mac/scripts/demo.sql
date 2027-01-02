-- Made-up data for screenshots, relative to the current month.
INSERT INTO categories (id, name, color) VALUES (1, 'Logement', '#2867b2'), (2, 'Courses', '#4f8c1e'), (3, 'Sorties', '#d3602b'),
  (4, 'Transports', '#008c80'), (5, 'Abonnements', '#7058c4'), (6, 'Salaire', '#a98000');
INSERT INTO recurring_rules (type, amount, description, category_id, frequency, start_date) VALUES
  ('expense', 95000, 'Loyer', 1, 'monthly', date('now', 'start of month', '-5 months', '+2 days')),
  ('expense', 1399, 'Musique', 5, 'monthly', date('now', 'start of month', '-5 months', '+11 days')),
  ('income', 285000, 'Salaire', 6, 'monthly', date('now', 'start of month', '-5 months'));
WITH RECURSIVE n(i) AS (SELECT 0 UNION ALL SELECT i + 1 FROM n WHERE i < 89)
INSERT INTO transactions (type, amount, description, date, category_id)
  SELECT 'expense', 900 + (i * 737) % 6400,
    CASE i % 3 WHEN 0 THEN 'Marché' WHEN 1 THEN 'Restaurant' ELSE 'Billet de train' END,
    date('now', '-' || (i * 2) || ' days'), 2 + i % 3 FROM n;
INSERT INTO budgets (category_id, amount) VALUES (2, 20000), (3, 9000), (5, 2000);
INSERT INTO accounts (name, kind, type, current_value, institution) VALUES ('Compte courant', 'asset', 'checking', 324500, 'Banque A'),
  ('Livret', 'asset', 'savings', 1250000, 'Banque A'), ('Actions', 'asset', 'brokerage', 2180000, 'Courtier B'),
  ('Prêt auto', 'liability', 'loan', 640000, NULL);
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 8)
INSERT INTO net_worth_snapshots (date, total_assets, total_liabilities, net_worth)
  SELECT date('now', '-' || i || ' months'), 3754500 - i * 90000, 640000 + i * 20000, 3114500 - i * 110000 + (i % 3) * 30000 FROM n;
UPDATE accounts SET valuation = 'tracked' WHERE name = 'Actions';
INSERT INTO holdings (account_id, symbol, name, quantity, cost_basis, market_value)
  SELECT id, 'ACME', 'Acme Industries', 42, 1100000, 1420000 FROM accounts WHERE name = 'Actions' UNION ALL
  SELECT id, NULL, 'Fonds monde', 12.5, 800000, 760000 FROM accounts WHERE name = 'Actions';
INSERT INTO market_quotes (symbol, date, currency, close, previous_close, change_pct) VALUES ('ACME', date('now', '-1 day'), 'EUR', 338.1, 352.2, -4.0);
INSERT INTO gazette_articles (symbol, name, date, change_pct, position_value, headline, dek, body, explained, sources) VALUES
  ('ACME', 'Acme Industries', date('now', '-1 day'), -4.0, 1420000, 'Acme recule après des livraisons décevantes',
   'Exemple fictif : le titre perd 4 % sur la séance.',
   'Le titre Acme a cédé 4 % après des livraisons sous les attentes [1].' || char(10, 10) || 'Votre position de 14 200 € a perdu environ 592 € sur la séance.',
   1, '[{"title":"Acme livre moins que prévu","url":"https://example.com/acme","publisher":"Exemple"}]'),
  ('ACME', 'Acme Industries', date('now', '-9 days'), 3.4, 1480000, 'Acme progresse sans raison claire',
   'Exemple fictif : aucune annonce ce jour-là.', 'Aucun titre publié n''explique la hausse.', 0, '[]');
INSERT INTO asset_transfers (date, amount, note, from_account_id, to_account_id) VALUES
  (date('now', '-6 days'), 30000, 'Épargne mensuelle', (SELECT id FROM accounts WHERE name = 'Compte courant'), (SELECT id FROM accounts WHERE name = 'Livret')),
  (date('now', '-20 days'), 15000, NULL, NULL, (SELECT id FROM accounts WHERE name = 'Livret'));
INSERT INTO investment_snapshots (date, total_value, note) VALUES (date('now', '-4 months'), 1910000, NULL),
  (date('now', '-2 months'), 2050000, 'Versement de 1 000 €'), (date('now', '-3 days'), 2180000, NULL);
