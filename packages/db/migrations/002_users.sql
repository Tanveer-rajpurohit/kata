-- Up Migration
CREATE TABLE users (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  name          text        NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 100),
  email         text        NOT NULL CHECK (length(email) <= 254),
  password_hash text        NOT NULL,
  role          user_role   NOT NULL DEFAULT 'USER',
  token_version integer     NOT NULL DEFAULT 0,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX users_email_lower_uq ON users (lower(email));

-- Down Migration
DROP TABLE users;
