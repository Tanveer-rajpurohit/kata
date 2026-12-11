-- Up Migration
-- migrator/app_user roles and grants arrive with 008_grants_and_rls.
CREATE TYPE user_role AS ENUM ('USER', 'ADMIN');

-- Down Migration
DROP TYPE user_role;
