-- Só o mínimo fica online: horários ocupados (sem nomes) e pedidos ainda não importados pelo app.
CREATE TABLE IF NOT EXISTS estado (k TEXT PRIMARY KEY, v TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS solicitacoes (
  id TEXT PRIMARY KEY,
  criado_em TEXT NOT NULL,
  profissional_id INTEGER,
  inicio TEXT NOT NULL,
  fim TEXT NOT NULL,
  nome TEXT NOT NULL,
  telefone TEXT NOT NULL,
  observacao TEXT,
  origem TEXT
);
CREATE INDEX IF NOT EXISTS idx_sol_origem ON solicitacoes(origem, criado_em);
