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
