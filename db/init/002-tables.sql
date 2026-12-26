SET search_path TO queuedesk, public;

CREATE TABLE IF NOT EXISTS queuedesk.queue_control (
    singleton_id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (singleton_id = 1),
    business_date DATE NOT NULL,
    last_sequence INTEGER NOT NULL DEFAULT 0 CHECK (last_sequence >= 0),
    next_queue_order BIGINT NOT NULL DEFAULT 0,
    revision BIGINT NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS queuedesk.counter (
    id BIGSERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT counter_name_nonblank CHECK (BTRIM(name) <> ''),
    CONSTRAINT counter_name_length CHECK (CHAR_LENGTH(name) <= 80)
);

CREATE TABLE IF NOT EXISTS queuedesk.ticket (
    id BIGSERIAL PRIMARY KEY,
    business_date DATE NOT NULL,
    sequence_number INTEGER NOT NULL CHECK (sequence_number > 0),
    public_number TEXT NOT NULL,
    mobile_number TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('WAITING','CALLED','SERVING','COMPLETED','CANCELLED')),
    queue_order BIGINT,
    reinstatement_order BIGINT,
    counter_id BIGINT REFERENCES queuedesk.counter(id),
    original_counter_id BIGINT REFERENCES queuedesk.counter(id),
    cancel_reason TEXT CHECK (cancel_reason IN ('NO_SHOW','DAY_CLOSED')),
    issued_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    first_called_at TIMESTAMPTZ,
    last_called_at TIMESTAMPTZ,
    call_revision INTEGER NOT NULL DEFAULT 0,
    service_started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    cancelled_at TIMESTAMPTZ,
    reinstated_at TIMESTAMPTZ,
    revision BIGINT NOT NULL DEFAULT 1,
    CONSTRAINT ticket_unique_date_sequence UNIQUE (business_date, sequence_number),
    CONSTRAINT ticket_unique_public_number UNIQUE (business_date, public_number),
    CONSTRAINT ticket_waiting_queue_fields CHECK (
        (status = 'WAITING' AND counter_id IS NULL AND queue_order IS NOT NULL)
        OR (status <> 'WAITING')
    ),
    CONSTRAINT ticket_assigned_fields CHECK (
        (status IN ('CALLED','SERVING') AND counter_id IS NOT NULL)
        OR (status NOT IN ('CALLED','SERVING'))
    )
);

CREATE TABLE IF NOT EXISTS queuedesk.ticket_event (
    id BIGSERIAL PRIMARY KEY,
    ticket_id BIGINT NOT NULL REFERENCES queuedesk.ticket(id),
    event_type TEXT NOT NULL,
    counter_id BIGINT REFERENCES queuedesk.counter(id),
    event_time TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    event_detail TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS ticket_one_active_phone
    ON queuedesk.ticket (mobile_number)
    WHERE status IN ('WAITING','CALLED','SERVING');

CREATE UNIQUE INDEX IF NOT EXISTS ticket_one_counter_called
    ON queuedesk.ticket (counter_id)
    WHERE status IN ('CALLED','SERVING');

CREATE INDEX IF NOT EXISTS ticket_waiting_order
    ON queuedesk.ticket (status, queue_order);

CREATE INDEX IF NOT EXISTS ticket_today_cancelled
    ON queuedesk.ticket (business_date, status, cancelled_at);

CREATE UNIQUE INDEX IF NOT EXISTS counter_unique_name
    ON queuedesk.counter (LOWER(BTRIM(name)));

INSERT INTO queuedesk.queue_control (
    singleton_id, business_date, last_sequence, next_queue_order, revision, updated_at
)
VALUES (1, (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Colombo')::date, 0, 0, 0, CURRENT_TIMESTAMP)
ON CONFLICT (singleton_id) DO NOTHING;
