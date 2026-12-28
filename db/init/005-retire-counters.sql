BEGIN;

-- Keep historical counter IDs for tickets, reinstatements and events.
ALTER TABLE queuedesk.counter ADD COLUMN IF NOT EXISTS retired_at TIMESTAMPTZ;

-- Reserve names only for counters that can still be used.
CREATE UNIQUE INDEX IF NOT EXISTS counter_active_name
    ON queuedesk.counter (LOWER(BTRIM(name))) WHERE retired_at IS NULL;
DROP INDEX IF EXISTS queuedesk.counter_unique_name;

COMMIT;
