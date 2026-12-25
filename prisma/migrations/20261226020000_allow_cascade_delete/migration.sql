-- Deleting a business also deletes its users, and that step runs as the table owner.
-- The old version returned NULL there, which made Postgres silently keep the user rows.
CREATE OR REPLACE FUNCTION protect_super_admin() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF current_user = 'hourglass_app' THEN
    IF TG_OP = 'DELETE' THEN
      IF OLD."type" = 'SUPER_ADMIN' THEN RAISE EXCEPTION 'super admin is managed by setup only'; END IF;
      RETURN OLD;
    END IF;
    IF NEW."type" = 'SUPER_ADMIN' AND (TG_OP = 'INSERT' OR OLD."type" <> 'SUPER_ADMIN') THEN
      RAISE EXCEPTION 'super admin is managed by setup only';
    END IF;
    IF TG_OP = 'UPDATE' AND OLD."type" = 'SUPER_ADMIN' AND NEW."type" <> 'SUPER_ADMIN' THEN
      RAISE EXCEPTION 'super admin is managed by setup only';
    END IF;
  END IF;
  RETURN COALESCE(NEW, OLD);
END $$;
