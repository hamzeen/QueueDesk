package com.queuedesk.domain;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.stream.Collectors;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class QueueService {
    // 003 seeds the original Counter 1 first. The name and assignment are editable.
    private static final long DEFAULT_COUNTER_ID = 1L;
    private static final ZoneId BUSINESS_ZONE = ZoneId.of("Asia/Colombo");

    private final JdbcTemplate jdbcTemplate;
    private final Clock clock;

    public QueueService(JdbcTemplate jdbcTemplate, Clock clock) {
        this.jdbcTemplate = jdbcTemplate;
        this.clock = clock;
    }

    private LocalDate businessDate(Instant now) {
        return LocalDate.ofInstant(now, BUSINESS_ZONE);
    }

    private void enforceBusinessDay(Instant now) {
        LocalDate today = businessDate(now);
        jdbcTemplate.queryForObject("SELECT singleton_id FROM queue_control WHERE singleton_id = 1 FOR UPDATE", Integer.class);
        LocalDate stored = jdbcTemplate.queryForObject("SELECT business_date FROM queue_control WHERE singleton_id = 1", LocalDate.class);
        if (stored.equals(today)) return;

        jdbcTemplate.update("""
            UPDATE ticket
               SET status = 'CANCELLED', original_counter_id = COALESCE(original_counter_id, counter_id), counter_id = NULL, cancel_reason = 'DAY_CLOSED', cancelled_at = ?, revision = revision + 1
             WHERE business_date = ? AND status IN ('WAITING','CALLED','SERVING')
            """, Timestamp.from(now), stored);
        jdbcTemplate.update("UPDATE ticket SET queue_order = NULL, reinstatement_order = NULL WHERE status = 'CANCELLED'");
        jdbcTemplate.update("UPDATE queue_control SET business_date = ?, last_sequence = 0, next_queue_order = 0, revision = revision + 1, updated_at = ? WHERE singleton_id = 1",
                today, Timestamp.from(now));
    }

    @Transactional
    public IssueResponse issue(String suppliedMobile, Long categoryId) {
        String mobile = PhoneNumberNormalizer.normalize(suppliedMobile);
        Instant now = clock.instant();
        LocalDate today = businessDate(now);
        enforceBusinessDay(now);

        if (categoryId == null) {
            // Legacy single-service kiosks send only the mobile number.
            if (jdbcTemplate.queryForObject("SELECT COUNT(*) FROM queue_category WHERE active", Integer.class) != 1) {
                throw unavailableCategory();
            }
            categoryId = 1L;
        }
        requireActiveCategory(categoryId);
        boolean open = jdbcTemplate.queryForObject("""
                SELECT EXISTS (SELECT 1 FROM counter WHERE retired_at IS NULL AND category_id = ? AND enabled)
                """, Boolean.class, categoryId);
        if (!open) throw unavailableCategory();

        List<String> active = jdbcTemplate.query("SELECT status FROM ticket WHERE mobile_number = ? AND status IN ('WAITING','CALLED','SERVING') ORDER BY issued_at LIMIT 1",
                (rs, rowNum) -> rs.getString("status"), mobile);
        if (!active.isEmpty()) {
            String status = active.get(0);
            String number = jdbcTemplate.queryForObject("SELECT public_number FROM ticket WHERE mobile_number = ? AND status = ? ORDER BY issued_at DESC LIMIT 1", String.class, mobile, status);
            return new IssueResponse("EXISTING_ACTIVE", number, status, today, null, now);
        }

        Instant eligibilityCutoff = Instant.from(ZonedDateTime.ofInstant(now, BUSINESS_ZONE).minusMinutes(30));
        List<String> cancellationNumbers = jdbcTemplate.query("""
            SELECT public_number FROM ticket
             WHERE mobile_number = ? AND status = 'CANCELLED' AND cancel_reason = 'NO_SHOW'
               AND business_date = ? AND cancelled_at > ?
             ORDER BY cancelled_at DESC LIMIT 1
            """, (rs, rowNum) -> rs.getString("public_number"), mobile, today, Timestamp.from(eligibilityCutoff));
        if (!cancellationNumbers.isEmpty()) {
            String number = cancellationNumbers.get(0);
            Timestamp untilTimestamp = jdbcTemplate.queryForObject("SELECT cancelled_at + INTERVAL '30 minutes' FROM ticket WHERE mobile_number = ? AND public_number = ?",
                    Timestamp.class, mobile, number);
            Instant until = untilTimestamp.toInstant();
            return new IssueResponse("REINSTATEMENT_REQUIRED", number, "CANCELLED", today, until, now);
        }

        long sequence = jdbcTemplate.queryForObject("UPDATE queue_control SET last_sequence = last_sequence + 1, revision = revision + 1, updated_at = ? WHERE singleton_id = 1 RETURNING last_sequence", Long.class, Timestamp.from(now));
        long queueOrder = jdbcTemplate.queryForObject("UPDATE queue_control SET next_queue_order = next_queue_order + 1, updated_at = ? WHERE singleton_id = 1 RETURNING next_queue_order", Long.class, Timestamp.from(now));
        String publicNumber = "A" + String.format("%03d", sequence);

        Number ticketId = jdbcTemplate.queryForObject("""
            INSERT INTO ticket (business_date, sequence_number, public_number, mobile_number, status, queue_order, issued_at, revision, category_id)
            VALUES (?, ?, ?, ?, 'WAITING', ?, ?, 1, ?)
            RETURNING id
            """, Number.class, today, sequence, publicNumber, mobile, queueOrder, Timestamp.from(now), categoryId);
        jdbcTemplate.update("INSERT INTO ticket_event (ticket_id, event_type, event_time) VALUES (?, 'ISSUE', ?)", ticketId.longValue(), Timestamp.from(now));
        return new IssueResponse("ISSUED", publicNumber, "WAITING", today, null, now);
    }

    @Transactional
    public QueueSnapshot snapshot() {
        Instant now = clock.instant();
        enforceBusinessDay(now);
        LocalDate today = businessDate(now);
        long revision = jdbcTemplate.queryForObject("SELECT revision FROM queue_control WHERE singleton_id = 1", Long.class);

        List<QueueSnapshot.WaitingTicket> waiting = jdbcTemplate.query("""
            SELECT public_number, category_id FROM ticket
             WHERE status = 'WAITING' AND business_date = ?
             ORDER BY reinstatement_order NULLS LAST, queue_order ASC
            """, (rs, rowNum) -> new QueueSnapshot.WaitingTicket(rs.getString("public_number"), rs.getLong("category_id")), today);

        List<QueueSnapshot.CounterSnapshot> counters = jdbcTemplate.query("""
            SELECT c.id, c.name, c.enabled, c.category_id,
                   t.public_number,
                   COALESCE(t.status, 'AVAILABLE') AS ticket_status,
                   COALESCE(t.call_revision, 0) AS call_revision
              FROM counter c
              LEFT JOIN ticket t ON t.counter_id = c.id AND t.status IN ('CALLED','SERVING')
             WHERE c.retired_at IS NULL
             ORDER BY c.id
            """, (rs, rowNum) -> {
                boolean enabled = rs.getBoolean("enabled");
                String status = enabled ? rs.getString("ticket_status") : "CLOSED";
                if (enabled && "AVAILABLE".equals(status)) status = "AVAILABLE";
                return new QueueSnapshot.CounterSnapshot(
                        rs.getLong("id"), rs.getString("name"), enabled, status,
                        rs.getString("public_number"), rs.getInt("call_revision"), rs.getLong("category_id"));
            });

        long waitingCount = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM ticket WHERE status = 'WAITING' AND business_date = ?", Long.class, today);
        long atCounters = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM ticket WHERE status IN ('CALLED','SERVING') AND business_date = ?", Long.class, today);
        long completed = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM ticket WHERE status = 'COMPLETED' AND business_date = ?", Long.class, today);
        List<QueueSnapshot.Category> categories = jdbcTemplate.query("""
            SELECT id, name FROM queue_category WHERE active ORDER BY id
            """, (rs, row) -> new QueueSnapshot.Category(rs.getLong("id"), rs.getString("name"), rs.getLong("id") == 1));
        return new QueueSnapshot(revision, today, now, waiting, counters, waitingCount, atCounters, completed, categories);
    }

    @Transactional
    public QueueSnapshot callNext(long counterId, String expectedTicketId) {
        return transitionCounter(counterId, expectedTicketId, "CALL_NEXT");
    }

    @Transactional
    public QueueSnapshot recall(long counterId, String expectedTicketId) {
        return transitionCounter(counterId, expectedTicketId, "RECALL");
    }

    @Transactional
    public QueueSnapshot start(long counterId, String expectedTicketId) {
        return transitionCounter(counterId, expectedTicketId, "START");
    }

    @Transactional
    public QueueSnapshot complete(long counterId, String expectedTicketId) {
        return transitionCounter(counterId, expectedTicketId, "COMPLETE");
    }

    @Transactional
    public QueueSnapshot cancel(long counterId, String expectedTicketId) {
        return transitionCounter(counterId, expectedTicketId, "CANCEL");
    }

    private QueueSnapshot transitionCounter(long counterId, String expectedTicketId, String action) {
        Instant now = clock.instant();
        enforceBusinessDay(now);
        lockActiveCounter(counterId);
        Boolean enabled = jdbcTemplate.queryForObject("SELECT enabled FROM counter WHERE id = ?", Boolean.class, counterId);
        if (!enabled) throw new BusinessException(HttpStatus.CONFLICT, "COUNTER_CLOSED", "This counter is closed.");

        List<Long> assignedTickets = jdbcTemplate.query("SELECT id FROM ticket WHERE counter_id = ? AND status IN ('CALLED','SERVING') LIMIT 1",
                (rs, rowNum) -> rs.getLong("id"), counterId);
        Long assignedId = assignedTickets.isEmpty() ? null : assignedTickets.get(0);

        if ("CALL_NEXT".equals(action)) {
            if (assignedId != null) throw new BusinessException(HttpStatus.CONFLICT, "BUSY_COUNTER", "This counter is already assigned a ticket.");
            List<Long> waiting = jdbcTemplate.query("""
                SELECT id FROM ticket
                 WHERE status = 'WAITING' AND business_date = ?
                   AND category_id = (SELECT category_id FROM counter WHERE id = ? AND retired_at IS NULL)
                 ORDER BY reinstatement_order NULLS LAST, queue_order ASC LIMIT 1
                """, (rs, rowNum) -> rs.getLong("id"), businessDate(now), counterId);
            if (waiting.isEmpty()) throw new BusinessException(HttpStatus.CONFLICT, "QUEUE_EMPTY", "There are no waiting tickets.");
            Long ticketId = waiting.get(0);
            jdbcTemplate.update("UPDATE ticket SET status = 'CALLED', counter_id = ?, first_called_at = COALESCE(first_called_at, ?), last_called_at = ?, call_revision = call_revision + 1, queue_order = NULL, reinstatement_order = NULL, revision = revision + 1 WHERE id = ? AND status = 'WAITING'",
                    counterId, Timestamp.from(now), Timestamp.from(now), ticketId);
            jdbcTemplate.update("INSERT INTO ticket_event (ticket_id, event_type, counter_id, event_time) VALUES (?, 'CALL', ?, ?)", ticketId, counterId, Timestamp.from(now));
        } else {
            if (assignedId == null) throw new BusinessException(HttpStatus.CONFLICT, "INVALID_TRANSITION", "This counter has no active ticket.");
            if (expectedTicketId != null && assignedId.toString().equals(expectedTicketId) == false) {
                throw new BusinessException(HttpStatus.CONFLICT, "STALE_TICKET", "The assigned ticket changed.");
            }

            switch (action) {
                case "RECALL" -> {
                    String status = jdbcTemplate.queryForObject("SELECT status FROM ticket WHERE id = ?", String.class, assignedId);
                    if (!"CALLED".equals(status)) throw new BusinessException(HttpStatus.CONFLICT, "INVALID_TRANSITION", "Only called tickets can be recalled.");
                    jdbcTemplate.update("UPDATE ticket SET last_called_at = ?, call_revision = call_revision + 1, revision = revision + 1 WHERE id = ?", Timestamp.from(now), assignedId);
                    jdbcTemplate.update("INSERT INTO ticket_event (ticket_id, event_type, counter_id, event_time) VALUES (?, 'RECALL', ?, ?)", assignedId, counterId, Timestamp.from(now));
                }
                case "START" -> {
                    String status = jdbcTemplate.queryForObject("SELECT status FROM ticket WHERE id = ?", String.class, assignedId);
                    if (!"CALLED".equals(status)) throw new BusinessException(HttpStatus.CONFLICT, "INVALID_TRANSITION", "This ticket cannot start service.");
                    jdbcTemplate.update("UPDATE ticket SET status = 'SERVING', service_started_at = ?, revision = revision + 1 WHERE id = ?", Timestamp.from(now), assignedId);
                    jdbcTemplate.update("INSERT INTO ticket_event (ticket_id, event_type, counter_id, event_time) VALUES (?, 'START', ?, ?)", assignedId, counterId, Timestamp.from(now));
                }
                case "COMPLETE" -> {
                    String status = jdbcTemplate.queryForObject("SELECT status FROM ticket WHERE id = ?", String.class, assignedId);
                    if (!"SERVING".equals(status)) throw new BusinessException(HttpStatus.CONFLICT, "INVALID_TRANSITION", "This ticket cannot be completed.");
                    jdbcTemplate.update("UPDATE ticket SET status = 'COMPLETED', completed_at = ?, counter_id = NULL, revision = revision + 1 WHERE id = ?", Timestamp.from(now), assignedId);
                    jdbcTemplate.update("INSERT INTO ticket_event (ticket_id, event_type, counter_id, event_time) VALUES (?, 'COMPLETE', ?, ?)", assignedId, counterId, Timestamp.from(now));
                }
                case "CANCEL" -> {
                    String status = jdbcTemplate.queryForObject("SELECT status FROM ticket WHERE id = ?", String.class, assignedId);
                    if (!"CALLED".equals(status)) throw new BusinessException(HttpStatus.CONFLICT, "INVALID_TRANSITION", "Only called tickets can be cancelled as no-shows.");
                    jdbcTemplate.update("UPDATE ticket SET status = 'CANCELLED', cancel_reason = 'NO_SHOW', cancelled_at = ?, original_counter_id = COALESCE(original_counter_id, counter_id), counter_id = NULL, revision = revision + 1 WHERE id = ?", Timestamp.from(now), assignedId);
                    jdbcTemplate.update("INSERT INTO ticket_event (ticket_id, event_type, counter_id, event_time) VALUES (?, 'NO_SHOW', ?, ?)", assignedId, counterId, Timestamp.from(now));
                }
                default -> throw new BusinessException(HttpStatus.BAD_REQUEST, "INVALID_ACTION", "Unknown counter action.");
            }
        }
        jdbcTemplate.update("UPDATE queue_control SET revision = revision + 1, updated_at = ? WHERE singleton_id = 1", Timestamp.from(now));
        return snapshot();
    }

    @Transactional
    public QueueSnapshot reinstate(long ticketId) {
        Instant now = clock.instant();
        enforceBusinessDay(now);
        String status = jdbcTemplate.queryForObject("SELECT status FROM ticket WHERE id = ?", String.class, ticketId);
        if (!"CANCELLED".equals(status)) throw new BusinessException(HttpStatus.CONFLICT, "INVALID_TRANSITION", "Only cancelled tickets can be reinstated.");

        String reason = jdbcTemplate.queryForObject("SELECT cancel_reason FROM ticket WHERE id = ?", String.class, ticketId);
        if (!"NO_SHOW".equals(reason)) throw new BusinessException(HttpStatus.CONFLICT, "REINSTATEMENT_EXPIRED", "This ticket is not eligible for reinstatement.");

        LocalDate today = businessDate(now);
        LocalDate ticketDate = jdbcTemplate.queryForObject("SELECT business_date FROM ticket WHERE id = ?", LocalDate.class, ticketId);
        if (!today.equals(ticketDate)) throw new BusinessException(HttpStatus.CONFLICT, "REINSTATEMENT_EXPIRED", "The reinstatement window has expired.");

        Timestamp cancelledTimestamp = jdbcTemplate.queryForObject("SELECT cancelled_at FROM ticket WHERE id = ?", Timestamp.class, ticketId);
        Instant cancelledAt = cancelledTimestamp.toInstant();
        if (!cancelledAt.isAfter(now.minusSeconds(30 * 60))) throw new BusinessException(HttpStatus.CONFLICT, "REINSTATEMENT_EXPIRED", "The reinstatement window has expired.");

        String mobile = jdbcTemplate.queryForObject("SELECT mobile_number FROM ticket WHERE id = ?", String.class, ticketId);
        Integer active = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM ticket WHERE mobile_number = ? AND status IN ('WAITING','CALLED','SERVING')", Integer.class, mobile);
        if (active != null && active > 0) throw new BusinessException(HttpStatus.CONFLICT, "ACTIVE_TICKET_EXISTS", "This mobile number already has an active ticket.");

        long reinstatementOrder = jdbcTemplate.queryForObject("UPDATE queue_control SET next_queue_order = next_queue_order + 1, revision = revision + 1, updated_at = ? WHERE singleton_id = 1 RETURNING next_queue_order", Long.class, Timestamp.from(now));
        jdbcTemplate.update("UPDATE ticket SET status = 'WAITING', counter_id = NULL, queue_order = ?, reinstatement_order = ?, reinstated_at = ?, cancel_reason = NULL, cancelled_at = NULL, revision = revision + 1 WHERE id = ?",
                reinstatementOrder, reinstatementOrder, Timestamp.from(now), ticketId);
        jdbcTemplate.update("INSERT INTO ticket_event (ticket_id, event_type, event_time) VALUES (?, 'REINSTATE', ?)", ticketId, Timestamp.from(now));
        jdbcTemplate.update("UPDATE queue_control SET revision = revision + 1, updated_at = ? WHERE singleton_id = 1", Timestamp.from(now));
        return snapshot();
    }

    @Transactional
    public QueueSnapshot addCategory(String suppliedName) {
        Instant now = clock.instant();
        enforceBusinessDay(now);
        String name = suppliedName == null ? "" : suppliedName.strip();
        if (name.isEmpty() || name.codePointCount(0, name.length()) > 50) {
            throw new IllegalArgumentException("Enter a category name of 1 to 50 characters.");
        }
        if (jdbcTemplate.update("""
                INSERT INTO queue_category (name) VALUES (?)
                ON CONFLICT DO NOTHING
                """, name) == 0) {
            throw new BusinessException(HttpStatus.CONFLICT, "DUPLICATE_CATEGORY", "This category already exists.");
        }
        return configurationChanged(now);
    }

    @Transactional
    public QueueSnapshot removeCategory(long id) {
        Instant now = clock.instant();
        enforceBusinessDay(now);
        if (id == 1) {
            throw new BusinessException(HttpStatus.CONFLICT, "DEFAULT_CATEGORY", "The default category cannot be removed.");
        }
        requireActiveCategory(id);
        if (hasCounters(id)) {
            throw new BusinessException(HttpStatus.CONFLICT, "CATEGORY_ASSIGNED", "This category is assigned to one or more counters.");
        }
        checkOutstanding(id, now);
        jdbcTemplate.update("UPDATE queue_category SET active = FALSE WHERE id = ?", id);
        return configurationChanged(now);
    }

    private QueueSnapshot configurationChanged(Instant now) {
        jdbcTemplate.update("UPDATE queue_control SET revision = revision + 1, updated_at = ? WHERE singleton_id = 1", Timestamp.from(now));
        return snapshot();
    }

    private void requireActiveCategory(long id) {
        if (!jdbcTemplate.queryForObject("SELECT EXISTS (SELECT 1 FROM queue_category WHERE id = ? AND active)", Boolean.class, id)) {
            throw unavailableCategory();
        }
    }

    private BusinessException unavailableCategory() {
        return new BusinessException(HttpStatus.CONFLICT, "CATEGORY_UNAVAILABLE", "This service is unavailable. Please choose a service again.");
    }

    private boolean hasCounters(long id) {
        return jdbcTemplate.queryForObject("SELECT EXISTS (SELECT 1 FROM counter WHERE retired_at IS NULL AND category_id = ?)", Boolean.class, id);
    }

    private List<Long> outstandingCategories(Instant now) {
        return jdbcTemplate.queryForList("""
                SELECT DISTINCT category_id FROM ticket
                 WHERE business_date = ?
                       AND (status IN ('WAITING','CALLED','SERVING')
                            OR (status = 'CANCELLED' AND cancel_reason = 'NO_SHOW' AND cancelled_at > ?))
                """, Long.class, businessDate(now), Timestamp.from(now.minusSeconds(1800)));
    }

    private void checkOutstanding(long id, Instant now) {
        boolean outstanding = outstandingCategories(now).contains(id);
        if (outstanding) {
            throw new BusinessException(HttpStatus.CONFLICT, "OUTSTANDING_TICKETS", "This category has outstanding tickets.");
        }
    }

    @Transactional
    public QueueSnapshot addCounter(String name) {
        jdbcTemplate.queryForObject("SELECT singleton_id FROM queue_control WHERE singleton_id = 1 FOR UPDATE", Integer.class);
        validateCounterName(name);
        Instant now = clock.instant();
        Integer duplicate = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM counter WHERE retired_at IS NULL AND LOWER(BTRIM(name)) = LOWER(BTRIM(?))", Integer.class, name);
        if (duplicate != null && duplicate > 0) throw new BusinessException(HttpStatus.CONFLICT, "INVALID_INPUT", "A counter with this name already exists.");
        jdbcTemplate.update("INSERT INTO counter (name, enabled, created_at, updated_at) VALUES (?, TRUE, ?, ?)", name.trim(), Timestamp.from(now), Timestamp.from(now));
        jdbcTemplate.update("UPDATE queue_control SET revision = revision + 1, updated_at = ? WHERE singleton_id = 1", Timestamp.from(now));
        return snapshot();
    }

    // Every counter command takes the queue control lock first, then the individual row.
    private long lockActiveCounter(long counterId) {
        List<Long> categories = jdbcTemplate.query("SELECT category_id FROM counter WHERE id = ? AND retired_at IS NULL FOR UPDATE",
                (rs, row) -> rs.getLong("category_id"), counterId);
        if (categories.isEmpty()) throw new BusinessException(HttpStatus.NOT_FOUND, "COUNTER_NOT_FOUND", "Counter not found.");
        return categories.getFirst();
    }

    private void protectLastAssignment(long categoryId, Instant now) {
        boolean another = jdbcTemplate.queryForObject("""
                SELECT EXISTS (SELECT 1 FROM counter WHERE retired_at IS NULL AND category_id = ? OFFSET 1)
                """, Boolean.class, categoryId);
        if (!another) checkOutstanding(categoryId, now);
    }

    // Only the private admin response may infer eligibility from reinstatable tickets.
    public List<Long> removableCounterIds(QueueSnapshot snapshot) {
        if (snapshot.counters().size() < 2) return List.of();
        var outstanding = outstandingCategories(snapshot.serverTime());
        var counts = snapshot.counters().stream()
                .collect(Collectors.groupingBy(QueueSnapshot.CounterSnapshot::categoryId, Collectors.counting()));
        return snapshot.counters().stream()
                .filter(counter -> counter.id() != DEFAULT_COUNTER_ID && "CLOSED".equals(counter.status()))
                .filter(counter -> counts.get(counter.categoryId()) > 1 || !outstanding.contains(counter.categoryId()))
                .map(QueueSnapshot.CounterSnapshot::id)
                .toList();
    }

    private void requireIdleCounter(long counterId) {
        Integer busy = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM ticket WHERE counter_id = ? AND status IN ('CALLED','SERVING')", Integer.class, counterId);
        if (busy != null && busy > 0) throw new BusinessException(HttpStatus.CONFLICT, "BUSY_COUNTER", "A busy counter cannot be reassigned, disabled or deleted.");
    }

    @Transactional
    public QueueSnapshot deleteCounter(long counterId) {
        Instant now = clock.instant();
        enforceBusinessDay(now);
        long categoryId = lockActiveCounter(counterId);
        if (counterId == DEFAULT_COUNTER_ID) {
            throw new BusinessException(HttpStatus.CONFLICT, "DEFAULT_COUNTER", "The default counter cannot be removed.");
        }
        // The row lock protects the status check until the retirement transaction commits.
        if (jdbcTemplate.queryForObject("SELECT enabled FROM counter WHERE id = ?", Boolean.class, counterId)) {
            throw new BusinessException(HttpStatus.CONFLICT, "COUNTER_OPEN", "Close this counter before removing it.");
        }
        if (jdbcTemplate.queryForObject("SELECT COUNT(*) FROM counter WHERE retired_at IS NULL", Long.class) == 1) {
            throw new BusinessException(HttpStatus.CONFLICT, "LAST_COUNTER", "At least one counter must remain.");
        }
        requireIdleCounter(counterId);
        protectLastAssignment(categoryId, now);
        jdbcTemplate.update("UPDATE counter SET retired_at = ?, enabled = FALSE, updated_at = ? WHERE id = ?",
                Timestamp.from(now), Timestamp.from(now), counterId);
        return configurationChanged(now);
    }

    @Transactional
    public QueueSnapshot updateCounter(long counterId, String name, Boolean enabled, Long categoryId) {
        Instant now = clock.instant();
        enforceBusinessDay(now);
        long previous = lockActiveCounter(counterId);
        boolean reassign = categoryId != null && categoryId != previous;
        if (reassign) {
            requireActiveCategory(categoryId);
            protectLastAssignment(previous, now);
        }
        if (name != null) {
            validateCounterName(name);
            Integer duplicate = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM counter WHERE retired_at IS NULL AND id <> ? AND LOWER(BTRIM(name)) = LOWER(BTRIM(?))", Integer.class, counterId, name);
            if (duplicate != null && duplicate > 0) throw new BusinessException(HttpStatus.CONFLICT, "INVALID_INPUT", "A counter with this name already exists.");
        }
        if (reassign || Boolean.FALSE.equals(enabled)) {
            requireIdleCounter(counterId);
        }
        if (reassign) jdbcTemplate.update("UPDATE counter SET category_id = ?, updated_at = ? WHERE id = ?", categoryId, Timestamp.from(now), counterId);
        if (name != null) jdbcTemplate.update("UPDATE counter SET name = ?, updated_at = ? WHERE id = ?", name.trim(), Timestamp.from(now), counterId);
        if (enabled != null) jdbcTemplate.update("UPDATE counter SET enabled = ?, updated_at = ? WHERE id = ?", enabled, Timestamp.from(now), counterId);
        jdbcTemplate.update("UPDATE queue_control SET revision = revision + 1, updated_at = ? WHERE singleton_id = 1", Timestamp.from(now));
        return snapshot();
    }

    @Transactional(readOnly = true)
    public CounterDetail counterDetail(long counterId) {
        Instant now = clock.instant();
        LocalDate today = businessDate(now);
        List<Long> counterIds = jdbcTemplate.query("SELECT id FROM counter WHERE id = ? AND retired_at IS NULL", (rs, rowNum) -> rs.getLong("id"), counterId);
        if (counterIds.isEmpty()) {
            throw new BusinessException(HttpStatus.NOT_FOUND, "COUNTER_NOT_FOUND", "Counter not found.");
        }

        Long count = jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM ticket WHERE status = 'WAITING' AND business_date = ?
                  AND category_id = (SELECT category_id FROM counter WHERE id = ? AND retired_at IS NULL)
                """, Long.class, today, counterId);
        String name = jdbcTemplate.queryForObject("SELECT name FROM counter WHERE id = ?", String.class, counterId);
        Boolean enabled = jdbcTemplate.queryForObject("SELECT enabled FROM counter WHERE id = ?", Boolean.class, counterId);

        List<CounterDetail> details = jdbcTemplate.query("""
            SELECT t.id AS ticket_id, t.public_number, t.status, t.mobile_number
              FROM ticket t
             WHERE t.counter_id = ? AND t.status IN ('CALLED','SERVING')
             LIMIT 1
            """, (rs, rowNum) -> new CounterDetail(counterId, name, rs.getObject("ticket_id", Long.class), enabled,
                    rs.getString("status"), rs.getString("public_number"), rs.getString("mobile_number"), count), counterId);

        if (details.isEmpty()) {
            return new CounterDetail(counterId, name, null, enabled, enabled ? "AVAILABLE" : "CLOSED", null, null, count);
        }
        return details.get(0);
    }

    @Transactional(readOnly = true)
    public List<ReinstatableTicket> reinstatableTickets() {
        Instant now = clock.instant();
        LocalDate today = businessDate(now);
        Instant cutoff = now.minusSeconds(30 * 60);
        return jdbcTemplate.query("""
            SELECT t.id, t.public_number, t.counter_id, c.name AS counter_name,
                   t.mobile_number, t.cancelled_at,
                   t.cancelled_at + INTERVAL '30 minutes' AS reinstatable_until
              FROM ticket t
              JOIN counter c ON c.id = COALESCE(t.original_counter_id, t.counter_id)
             WHERE t.status = 'CANCELLED'
               AND t.cancel_reason = 'NO_SHOW'
               AND t.business_date = ?
               AND t.cancelled_at > ?
               AND NOT EXISTS (
                   SELECT 1 FROM ticket active
                    WHERE active.mobile_number = t.mobile_number
                      AND active.status IN ('WAITING','CALLED','SERVING')
               )
             ORDER BY t.cancelled_at DESC, t.id DESC
            """, (rs, rowNum) -> {
                Instant cancelledAt = rs.getTimestamp("cancelled_at").toInstant();
                Instant until = rs.getTimestamp("reinstatable_until").toInstant();
                long remaining = Math.max(0, (until.toEpochMilli() - now.toEpochMilli()) / 1000);
                return new ReinstatableTicket(
                        rs.getLong("id"), rs.getString("public_number"), rs.getLong("counter_id"),
                        rs.getString("counter_name"), rs.getString("mobile_number"), cancelledAt, until, remaining);
            }, today, Timestamp.from(cutoff));
    }

    private void validateCounterName(String name) {
        if (name == null || name.trim().isEmpty()) throw new IllegalArgumentException("Counter name is required");
        if (name.trim().length() > 80) throw new IllegalArgumentException("Counter name must be 80 characters or fewer");
    }
}
