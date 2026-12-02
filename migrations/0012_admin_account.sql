-- The one admin of the installation: the Cloudflare Access identity that
-- completed the setup wizard. At most one row; deleting it re-opens the wizard.
CREATE TABLE IF NOT EXISTS admin_account (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  email TEXT NOT NULL,
  sub TEXT NOT NULL,
  claimed_at TEXT NOT NULL
);
