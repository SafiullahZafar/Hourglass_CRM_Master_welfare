-- Prisma sends times as UTC text without an offset. Connections used the server's own time zone,
-- so saved times were shifted by that zone's offset. The app now connects in UTC, and this moves
-- the rows saved before that. On a server already set to UTC, or an empty database, nothing changes.
-- "RateLimit" is left alone because the database itself writes those times.
DO $$
DECLARE t text; changes text;
BEGIN
  IF current_setting('TimeZone') IN ('UTC', 'Etc/UTC', 'GMT') THEN RETURN; END IF;
  FOR t, changes IN
    SELECT table_name, string_agg(format('%1$I = (%1$I AT TIME ZONE current_setting(''TimeZone'')) AT TIME ZONE ''UTC''', column_name), ', ')
    FROM information_schema.columns
    WHERE table_schema = 'public' AND data_type = 'timestamp with time zone' AND table_name NOT IN ('_prisma_migrations', 'RateLimit')
    GROUP BY table_name
  LOOP
    EXECUTE format('UPDATE %I SET %s', t, changes);
  END LOOP;
END $$;
