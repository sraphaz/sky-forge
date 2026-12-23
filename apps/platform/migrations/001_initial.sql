CREATE TABLE users (
  id INTEGER PRIMARY KEY, created_at TEXT NOT NULL, lang TEXT NOT NULL DEFAULT 'pt', deleted_at TEXT
);
CREATE TABLE github_identities (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, github_id INTEGER NOT NULL UNIQUE,
  login TEXT NOT NULL COLLATE NOCASE, name TEXT, avatar_url TEXT, linked_at TEXT NOT NULL, PRIMARY KEY (user_id)
);
CREATE UNIQUE INDEX github_identity_login ON github_identities(login);
CREATE TABLE sessions (token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at TEXT NOT NULL,
  pending TEXT   -- repositórios oferecidos na última autorização, cifrados, até a pessoa escolher quais liberar
);

CREATE TABLE organizations (id INTEGER PRIMARY KEY, slug TEXT NOT NULL UNIQUE COLLATE NOCASE, name TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE memberships (
  org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('owner','admin','member')), PRIMARY KEY (org_id, user_id)
);
-- Uma conta é uma pessoa ou uma organização. Todo recurso privado e todo crédito pertencem a uma conta.
CREATE TABLE accounts (
  id INTEGER PRIMARY KEY, user_id INTEGER UNIQUE REFERENCES users(id) ON DELETE SET NULL, org_id INTEGER UNIQUE REFERENCES organizations(id) ON DELETE SET NULL
);

CREATE TABLE github_installations (account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, installation_id INTEGER NOT NULL, github_account TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (account_id, installation_id));
CREATE TABLE repositories (
  id INTEGER PRIMARY KEY, github_id INTEGER UNIQUE, full_name TEXT NOT NULL UNIQUE COLLATE NOCASE, owner TEXT NOT NULL COLLATE NOCASE, description TEXT, url TEXT NOT NULL,
  is_private INTEGER NOT NULL DEFAULT 0, is_fork INTEGER NOT NULL DEFAULT 0, archived INTEGER NOT NULL DEFAULT 0, language TEXT, stars INTEGER NOT NULL DEFAULT 0,
  license TEXT, topics TEXT NOT NULL DEFAULT '[]', homepage TEXT, default_branch TEXT NOT NULL DEFAULT 'main', pushed_at TEXT, created_at TEXT, synced_at TEXT NOT NULL, is_demo INTEGER NOT NULL DEFAULT 0
);
-- Autorização explícita, repositório a repositório.
CREATE TABLE repository_grants (
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, repository_id INTEGER NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
  installation_id INTEGER, allow_ai INTEGER NOT NULL DEFAULT 0, allow_osv INTEGER NOT NULL DEFAULT 0, granted_at TEXT NOT NULL, PRIMARY KEY (account_id, repository_id)
);
CREATE TABLE repository_snapshots (
  repository_id INTEGER NOT NULL REFERENCES repositories(id) ON DELETE CASCADE, commit_sha TEXT NOT NULL, fingerprint TEXT NOT NULL, source_bytes INTEGER NOT NULL,
  kind TEXT NOT NULL, stage TEXT NOT NULL, collected_at TEXT NOT NULL, PRIMARY KEY (repository_id, commit_sha)
);

CREATE TABLE portfolios (
  login TEXT PRIMARY KEY COLLATE NOCASE, name TEXT, avatar_url TEXT, bio TEXT, user_id INTEGER UNIQUE REFERENCES users(id) ON DELETE SET NULL, claimed_at TEXT,
  visibility TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public','private')), ranking_opt_in INTEGER NOT NULL DEFAULT 0, statement TEXT,
  synced_at TEXT NOT NULL, is_demo INTEGER NOT NULL DEFAULT 0
);
-- Quem pediu exclusão não volta a ser indexado por uma busca de terceiros.
CREATE TABLE suppressed_logins (login_hash TEXT PRIMARY KEY, created_at TEXT NOT NULL);
CREATE TABLE contributions (
  login TEXT NOT NULL COLLATE NOCASE REFERENCES portfolios(login) ON DELETE CASCADE, repository TEXT NOT NULL COLLATE NOCASE, kind TEXT NOT NULL CHECK (kind IN ('owned','external')),
  role TEXT NOT NULL, share REAL, merged_pulls INTEGER, url TEXT, PRIMARY KEY (login, repository)
);

CREATE TABLE methodologies (id TEXT NOT NULL, version TEXT NOT NULL, hash TEXT NOT NULL, first_used_at TEXT NOT NULL, PRIMARY KEY (id, version));
CREATE TABLE assessments (id INTEGER PRIMARY KEY, account_id INTEGER REFERENCES accounts(id) ON DELETE CASCADE, repository_id INTEGER NOT NULL REFERENCES repositories(id) ON DELETE CASCADE, created_at TEXT NOT NULL);
CREATE UNIQUE INDEX assessment_scope ON assessments(COALESCE(account_id, 0), repository_id);
CREATE TABLE assessment_runs (
  id TEXT PRIMARY KEY, assessment_id INTEGER NOT NULL REFERENCES assessments(id) ON DELETE CASCADE, depth TEXT NOT NULL CHECK (depth IN ('index','deep')),
  commit_sha TEXT NOT NULL, methodology_version TEXT NOT NULL, methodology_hash TEXT NOT NULL, engine_version TEXT NOT NULL, model TEXT NOT NULL DEFAULT 'none',
  state TEXT NOT NULL DEFAULT 'queued' CHECK (state IN ('queued','running','succeeded','failed','cancelled')), stage TEXT NOT NULL DEFAULT 'queued', progress TEXT NOT NULL DEFAULT '{}',
  attempts INTEGER NOT NULL DEFAULT 0, not_before TEXT NOT NULL, lease_until TEXT, cancel_requested INTEGER NOT NULL DEFAULT 0, error TEXT,
  size_class TEXT, credits INTEGER NOT NULL DEFAULT 0, entitlement_id INTEGER, max_usd REAL NOT NULL DEFAULT 0, spent_usd REAL NOT NULL DEFAULT 0, tokens INTEGER NOT NULL DEFAULT 0,
  checkpoint TEXT, report TEXT, report_hash TEXT, index_score REAL, coverage REAL, published INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL, started_at TEXT, finished_at TEXT
);
-- Mesmo commit, metodologia, motor e modelo: a execução existente é reaproveitada, nunca cobrada de novo.
CREATE UNIQUE INDEX run_identity ON assessment_runs(assessment_id, depth, commit_sha, methodology_hash, engine_version, model) WHERE state IN ('queued','running','succeeded');
CREATE INDEX run_queue ON assessment_runs(state, not_before);
CREATE TABLE dimension_scores (run_id TEXT NOT NULL REFERENCES assessment_runs(id) ON DELETE CASCADE, dimension TEXT NOT NULL, score REAL, coverage REAL NOT NULL, confidence TEXT, PRIMARY KEY (run_id, dimension));
CREATE TABLE criterion_results (run_id TEXT NOT NULL REFERENCES assessment_runs(id) ON DELETE CASCADE, criterion TEXT NOT NULL, status TEXT NOT NULL, score INTEGER, confidence TEXT, origin TEXT NOT NULL, PRIMARY KEY (run_id, criterion));
CREATE TRIGGER finished_run_is_immutable BEFORE UPDATE OF report, report_hash, commit_sha, methodology_version, methodology_hash, index_score, coverage ON assessment_runs
WHEN OLD.state = 'succeeded' AND NOT (NEW.report IS NULL AND NEW.report_hash IS OLD.report_hash AND NEW.commit_sha = OLD.commit_sha AND NEW.methodology_hash = OLD.methodology_hash AND NEW.index_score IS OLD.index_score AND NEW.coverage IS OLD.coverage)  -- a retenção pode apagar o texto, não reescrevê-lo
BEGIN SELECT RAISE(ABORT, 'avaliação concluída é imutável'); END;

CREATE TABLE ranking_entries (
  theme TEXT NOT NULL, repository_id INTEGER NOT NULL REFERENCES repositories(id) ON DELETE CASCADE, login TEXT NOT NULL COLLATE NOCASE REFERENCES portfolios(login) ON DELETE CASCADE,
  run_id TEXT NOT NULL REFERENCES assessment_runs(id) ON DELETE CASCADE, methodology_version TEXT NOT NULL, cohort TEXT NOT NULL, score REAL NOT NULL, coverage REAL NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY (theme, repository_id)
);
CREATE TABLE experience_events (
  login TEXT NOT NULL COLLATE NOCASE REFERENCES portfolios(login) ON DELETE CASCADE, event_key TEXT NOT NULL, kind TEXT NOT NULL, ref TEXT NOT NULL, repository TEXT NOT NULL, fingerprint TEXT NOT NULL,
  xp INTEGER NOT NULL, run_id TEXT NOT NULL REFERENCES assessment_runs(id) ON DELETE CASCADE, created_at TEXT NOT NULL, PRIMARY KEY (login, event_key)
);
CREATE TABLE achievements (login TEXT NOT NULL COLLATE NOCASE REFERENCES portfolios(login) ON DELETE CASCADE, achievement TEXT NOT NULL, repository TEXT NOT NULL, run_id TEXT NOT NULL REFERENCES assessment_runs(id) ON DELETE CASCADE, earned_at TEXT NOT NULL, PRIMARY KEY (login, achievement));

CREATE TABLE orders (
  id TEXT PRIMARY KEY, account_id INTEGER NOT NULL REFERENCES accounts(id), kind TEXT NOT NULL CHECK (kind IN ('one_off','subscription')), plan TEXT, repository_id INTEGER REFERENCES repositories(id) ON DELETE SET NULL,
  size_class TEXT, amount_cents INTEGER NOT NULL, currency TEXT NOT NULL, commercial_version TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','paid','failed','canceled','refunded')),
  provider TEXT NOT NULL, provider_ref TEXT, created_at TEXT NOT NULL, paid_at TEXT
);
CREATE TABLE subscriptions (
  id INTEGER PRIMARY KEY, account_id INTEGER NOT NULL UNIQUE REFERENCES accounts(id), plan TEXT NOT NULL, state TEXT NOT NULL CHECK (state IN ('active','past_due','canceled')),
  period_start TEXT NOT NULL, period_end TEXT NOT NULL, cancel_at_period_end INTEGER NOT NULL DEFAULT 0, order_id TEXT NOT NULL REFERENCES orders(id)
);
CREATE TABLE entitlements (id INTEGER PRIMARY KEY, account_id INTEGER NOT NULL REFERENCES accounts(id), repository_id INTEGER REFERENCES repositories(id) ON DELETE SET NULL, size_class TEXT NOT NULL, order_id TEXT NOT NULL UNIQUE REFERENCES orders(id), state TEXT NOT NULL DEFAULT 'available' CHECK (state IN ('available','used','void')));
CREATE TABLE credit_ledger (id INTEGER PRIMARY KEY, account_id INTEGER NOT NULL REFERENCES accounts(id), amount INTEGER NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('grant','reserve','capture','release','expire')), ref TEXT NOT NULL, created_at TEXT NOT NULL, UNIQUE (kind, ref));
CREATE TRIGGER ledger_no_update BEFORE UPDATE ON credit_ledger BEGIN SELECT RAISE(ABORT, 'o extrato de créditos só aceita novos lançamentos'); END;
CREATE TRIGGER ledger_no_delete BEFORE DELETE ON credit_ledger BEGIN SELECT RAISE(ABORT, 'o extrato de créditos só aceita novos lançamentos'); END;
CREATE TABLE billing_events (provider TEXT NOT NULL, event_id TEXT NOT NULL, type TEXT NOT NULL, order_id TEXT, received_at TEXT NOT NULL, PRIMARY KEY (provider, event_id));

CREATE TABLE schedules (id INTEGER PRIMARY KEY, account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, repository_id INTEGER NOT NULL REFERENCES repositories(id) ON DELETE CASCADE, every_days INTEGER NOT NULL CHECK (every_days IN (7,30)), next_at TEXT NOT NULL, last_result TEXT, UNIQUE (account_id, repository_id));
CREATE TABLE consents (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, purpose TEXT NOT NULL, granted INTEGER NOT NULL, detail TEXT, at TEXT NOT NULL);
CREATE TABLE disputes (
  id INTEGER PRIMARY KEY, run_id TEXT NOT NULL REFERENCES assessment_runs(id) ON DELETE CASCADE, criterion TEXT NOT NULL, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, message TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'open' CHECK (state IN ('open','accepted','rejected')), resolution TEXT, created_at TEXT NOT NULL, resolved_at TEXT
);
CREATE TABLE audit_log (id INTEGER PRIMARY KEY, at TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL, outcome TEXT NOT NULL DEFAULT 'ok', detail TEXT);
CREATE TRIGGER audit_no_update BEFORE UPDATE ON audit_log BEGIN SELECT RAISE(ABORT, 'auditoria só aceita novos registros'); END;
CREATE TRIGGER audit_no_delete BEFORE DELETE ON audit_log BEGIN SELECT RAISE(ABORT, 'auditoria só aceita novos registros'); END;
CREATE TABLE http_cache (url TEXT PRIMARY KEY, etag TEXT, body TEXT NOT NULL, fetched_at TEXT NOT NULL);
