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
-- Links de confirmação de consulta (um por consulta). Só primeiro nome, dia, hora e dentista;
-- apagados no dia seguinte ao da consulta.
CREATE TABLE IF NOT EXISTS convites (
  token TEXT PRIMARY KEY,
  inicio TEXT NOT NULL,
  nome TEXT NOT NULL,
  dentista TEXT,
  expira_em TEXT NOT NULL,
  resposta TEXT,
  respondido_em TEXT,
  recebido INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_convites_expira ON convites(expira_em);
