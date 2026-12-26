SET search_path TO queuedesk, public;

INSERT INTO queuedesk.counter (name, enabled)
SELECT 'Counter 1', TRUE
WHERE NOT EXISTS (SELECT 1 FROM queuedesk.counter);

INSERT INTO queuedesk.counter (name, enabled)
SELECT 'Counter 2', TRUE
WHERE NOT EXISTS (SELECT 1 FROM queuedesk.counter WHERE id <> 1)
  AND (SELECT COUNT(*) FROM queuedesk.counter) = 1;
