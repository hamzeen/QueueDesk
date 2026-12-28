package com.queuedesk.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Executors;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.transaction.support.TransactionTemplate;

@EnabledIfEnvironmentVariable(named = "QUEUE_TEST_URL", matches = ".+")
class CategoryTests {
    private final String schema = "test_" + UUID.randomUUID().toString().replace("-", "");
    private JdbcTemplate db;
    private QueueService queue;
    private TransactionTemplate tx;

    @BeforeEach
    void setup() throws Exception {
        var source = new DriverManagerDataSource(System.getenv("QUEUE_TEST_URL") + "?currentSchema=" + schema, "postgres", "");
        db = new JdbcTemplate(source);
        tx = new TransactionTemplate(new DataSourceTransactionManager(source));
        queue = new QueueService(db, Clock.systemUTC());
        migrate("001");
        migrate("002");
        migrate("003");
    }

    private void migrate(String prefix) throws Exception {
        try (var files = Files.list(Path.of("../db/init"))) {
            var path = files.filter(file -> file.getFileName().toString().startsWith(prefix)).findFirst().orElseThrow();
            db.execute(Files.readString(path).replace("queuedesk", schema));
        }
    }

    @AfterEach
    void cleanup() {
        db.execute("DROP SCHEMA " + schema + " CASCADE");
    }

    @Test
    void migrationPreservesExistingRecordsAndCanRunAgain() throws Exception {
        db.update("INSERT INTO ticket (business_date, sequence_number, public_number, mobile_number, status) VALUES (CURRENT_DATE, 1, 'A001', '0771111111', 'COMPLETED')");
        migrate("004");
        migrate("005");
        migrate("004");
        migrate("005");
        assertThat(db.queryForList("SELECT category_id FROM counter", Long.class)).containsExactly(1L, 1L);
        assertThat(db.queryForObject("SELECT public_number FROM ticket JOIN queue_category c ON c.id = category_id WHERE c.name = 'General' AND status = 'COMPLETED'", String.class)).isEqualTo("A001");
    }

    private void change(Runnable action) {
        tx.executeWithoutResult(status -> action.run());
    }

    private void rejected(Runnable action) {
        assertThatThrownBy(() -> change(action)).isInstanceOf(BusinessException.class);
    }

    private long reports() {
        change(() -> queue.addCategory(" Reports "));
        return queue.snapshot().categories().getLast().id();
    }

    @Test
    void protectsAssignmentsAndArchivesCategories() throws Exception {
        migrate("004");
        migrate("005");
        rejected(() -> queue.removeCategory(1));
        assertThatIllegalArgumentException().isThrownBy(() -> queue.addCategory("  "));
        assertThatIllegalArgumentException().isThrownBy(() -> queue.addCategory("a".repeat(51)));
        long id = reports();
        assertThat(queue.snapshot().categories().getLast().name()).isEqualTo("Reports");
        rejected(() -> queue.addCategory("reports"));
        rejected(() -> queue.issue("0771111111", null));
        rejected(() -> queue.issue("0771111111", id));
        change(() -> queue.updateCounter(2, null, false, id));
        rejected(() -> queue.removeCategory(id));
        rejected(() -> queue.issue("0771111111", id));
        assertThat(queue.snapshot().waitingCount()).isZero();
        change(() -> queue.updateCounter(2, null, true, null));
        change(() -> queue.issue("0771111111", id));
        change(() -> queue.updateCounter(2, null, false, null));
        assertThat(queue.counterDetail(2).waitingCount()).isOne();
        rejected(() -> queue.updateCounter(2, null, null, 1L));
        change(() -> queue.updateCounter(2, null, true, null));
        change(() -> queue.callNext(2, null));
        // Rejected submissions for unassigned and closed Reports must not consume a number.
        assertThat(queue.counterDetail(2).currentTicket()).isEqualTo("A001");
        rejected(() -> queue.updateCounter(2, null, null, 1L));
        change(() -> queue.start(2, null));
        rejected(() -> queue.updateCounter(2, null, null, 1L));
        change(() -> queue.issue("0771111112", id));
        assertThat(queue.counterDetail(2).waitingCount()).isOne();
        change(() -> queue.complete(2, null));
        change(() -> queue.callNext(2, null));
        change(() -> queue.start(2, null));
        change(() -> queue.complete(2, null));
        change(() -> queue.updateCounter(2, null, null, 1L));
        change(() -> queue.removeCategory(id));
        assertThat(queue.snapshot().categories()).hasSize(1);
        assertThat(db.queryForObject("SELECT DISTINCT category_id FROM ticket WHERE status='COMPLETED'", Long.class)).isEqualTo(id);
        assertThat(reports()).isNotEqualTo(id);
        rejected(() -> queue.issue("0771111112", id));
        rejected(() -> queue.updateCounter(1, null, null, id));
        rejected(() -> queue.issue("0771111112", 999L));
    }

    @Test
    void routesAndReinstatesWithinCategoryWhileNumberingGlobally() throws Exception {
        migrate("004");
        migrate("005");
        change(() -> queue.issue("0771111111", null));
        long id = reports();
        change(() -> queue.updateCounter(2, null, null, id));
        change(() -> queue.issue("0771111112", id));
        change(() -> queue.issue("0771111113", 1L));
        assertThat(queue.snapshot().waitingCount()).isEqualTo(3);
        assertThat(queue.counterDetail(2).waitingCount()).isEqualTo(1);
        change(() -> queue.callNext(2, null));
        assertThat(queue.counterDetail(2).currentTicket()).isEqualTo("A002");
        change(() -> queue.cancel(2, null));
        rejected(() -> queue.updateCounter(2, null, null, 1L));
        change(() -> queue.issue("0771111114", id));
        change(() -> queue.reinstate(2));
        change(() -> queue.callNext(1, null));
        change(() -> queue.callNext(2, null));
        assertThat(queue.counterDetail(1).currentTicket()).isEqualTo("A001");
        assertThat(queue.counterDetail(2).currentTicket()).isEqualTo("A002");
        assertThat(queue.snapshot().waiting()).extracting(QueueSnapshot.WaitingTicket::ticketNumber)
                .containsExactly("A003", "A004");
    }

    @Test
    void rejectsUnknownCategoriesAndKeepsTheLastCounterForOutstandingWork() throws Exception {
        migrate("004");
        migrate("005");
        rejected(() -> queue.updateCounter(1, null, null, 999L));
        long id = reports();
        rejected(() -> queue.issue("0771234567", null));
        change(() -> queue.updateCounter(2, null, null, id));
        change(() -> queue.issue("0771234567", id));
        change(() -> queue.callNext(2, null));
        change(() -> queue.cancel(2, null));
        rejected(() -> queue.updateCounter(2, null, null, 1L));
        change(() -> queue.updateCounter(2, null, false, null));
        rejected(() -> queue.updateCounter(2, null, null, 1L));
        change(() -> queue.reinstate(1));
        assertThat(queue.counterDetail(2).waitingCount()).isOne();
        rejected(() -> queue.callNext(1, null));
        change(() -> queue.updateCounter(2, null, true, null));
        change(() -> queue.callNext(2, null));
        assertThat(queue.counterDetail(2).currentTicket()).isEqualTo("A001");
    }

    @Test
    void concurrentCallsClaimDistinctTickets() throws Exception {
        migrate("004");
        migrate("005");
        change(() -> queue.issue("0771111111", 1L));
        change(() -> queue.issue("0771111112", 1L));
        try (var pool = Executors.newFixedThreadPool(2)) {
            var first = pool.submit(() -> change(() -> queue.callNext(1, null)));
            var second = pool.submit(() -> change(() -> queue.callNext(2, null)));
            first.get();
            second.get();
        }
        assertThat(queue.snapshot().counters()).extracting(QueueSnapshot.CounterSnapshot::currentTicket)
                .containsExactlyInAnyOrder("A001", "A002");
    }

    @Test
    void reopeningPreservesOrderAndNewCountersDefaultToGeneral() throws Exception {
        migrate("004");
        migrate("005");
        long id = reports();
        change(() -> queue.updateCounter(2, null, null, id));
        change(() -> queue.issue("0771111111", id));
        change(() -> queue.issue("0771111112", id));
        change(() -> queue.updateCounter(2, null, false, null));
        rejected(() -> queue.issue("0771111113", id));
        rejected(() -> queue.callNext(2, null));
        rejected(() -> queue.callNext(1, null));
        change(() -> queue.addCounter("Lab"));
        assertThat(queue.snapshot().counters().getLast().categoryId()).isEqualTo(1L);
        assertThat(queue.snapshot().waitingCount()).isEqualTo(2);
        change(() -> queue.updateCounter(2, null, true, null));
        change(() -> queue.callNext(2, null));
        assertThat(queue.counterDetail(2).currentTicket()).isEqualTo("A001");
        assertThat(queue.snapshot().waiting()).containsExactly(new QueueSnapshot.WaitingTicket("A002", id));
        change(() -> queue.updateCounter(3, null, null, id));
        change(() -> queue.callNext(3, null));
        assertThat(queue.counterDetail(3).currentTicket()).isEqualTo("A002");
    }

    @Test
    void submissionRechecksAfterConcurrentClosureCommits() throws Exception {
        migrate("004");
        migrate("005");
        long id = reports();
        change(() -> queue.updateCounter(2, null, null, id));
        try (var pool = Executors.newSingleThreadExecutor()) {
            var submitted = tx.execute(status -> {
                queue.updateCounter(2, null, false, null);
                return pool.submit(() -> rejected(() -> queue.issue("0771111111", id)));
            });
            submitted.get();
        }
        assertThat(queue.snapshot().waitingCount()).isZero();
        assertThat(db.queryForObject("SELECT COUNT(*) FROM ticket", Long.class)).isZero();
    }

    @Test
    void retirementPreservesHistoryAndBlocksEveryOperationOnTheOldId() throws Exception {
        migrate("004");
        migrate("005");
        change(() -> queue.issue("0771111111", 1L));
        change(() -> queue.callNext(2, null));
        rejected(() -> queue.deleteCounter(2));
        change(() -> queue.start(2, null));
        rejected(() -> queue.deleteCounter(2));
        change(() -> queue.complete(2, null));
        change(() -> queue.updateCounter(2, null, false, null));
        List<Long> events = db.queryForList("SELECT id FROM ticket_event WHERE counter_id = 2 ORDER BY id", Long.class);
        assertThat(events).isNotEmpty();
        long version = queue.snapshot().version();
        change(() -> queue.deleteCounter(2));
        assertThat(queue.snapshot().version()).isGreaterThan(version);
        assertThat(queue.snapshot().counters()).extracting(QueueSnapshot.CounterSnapshot::id).containsExactly(1L);
        rejected(() -> queue.deleteCounter(1));
        rejected(() -> queue.deleteCounter(2));
        rejected(() -> queue.updateCounter(2, null, true, null));
        rejected(() -> queue.counterDetail(2));
        rejected(() -> queue.callNext(2, null));
        assertThat(db.queryForObject("SELECT name FROM counter WHERE id=2 AND retired_at IS NOT NULL", String.class))
                .isEqualTo("Counter 2");
        change(() -> queue.addCounter("Counter 2"));
        assertThat(queue.snapshot().counters().getLast().id()).isNotEqualTo(2);
        assertThat(db.queryForObject("SELECT COUNT(*) FROM ticket_event WHERE counter_id = 2", Long.class)).isPositive();
        assertThat(db.queryForList("SELECT id FROM ticket_event WHERE counter_id = 2 ORDER BY id", Long.class))
                .isEqualTo(events);
        assertThat(queue.snapshot().completedCount()).isOne();
    }

    @Test
    void deletingTheOnlyDeskForAServiceMustProtectItsQueueAndReinstatableTickets() throws Exception {
        migrate("004");
        migrate("005");
        long id = reports();
        change(() -> queue.updateCounter(2, null, null, id));
        change(() -> queue.issue("0771111111", id));
        change(() -> queue.updateCounter(2, null, false, null));
        assertThat(tryDelete(2)).isEqualTo("OUTSTANDING_TICKETS");
        change(() -> queue.updateCounter(2, null, true, null));
        change(() -> queue.callNext(2, null));
        change(() -> queue.cancel(2, null));
        change(() -> queue.updateCounter(2, null, false, null));
        assertThat(tryDelete(2)).isEqualTo("OUTSTANDING_TICKETS");
        change(() -> queue.updateCounter(2, null, true, null));
        change(() -> queue.addCounter("Backup"));
        change(() -> queue.updateCounter(3, null, null, id));
        change(() -> queue.updateCounter(2, null, false, null));
        change(() -> queue.deleteCounter(2));
        change(() -> queue.updateCounter(3, null, false, null));
        assertThat(tryDelete(3)).isEqualTo("OUTSTANDING_TICKETS");
        assertThat(queue.removableCounterIds(queue.snapshot())).isEmpty();
        change(() -> queue.updateCounter(3, null, true, null));
        change(() -> queue.reinstate(1));
        change(() -> queue.callNext(3, null));
        assertThat(queue.counterDetail(3).currentTicket()).isEqualTo("A001");
    }

    @Test
    void protectsTheInitialCounterEvenAfterRenamingOrClosingIt() throws Exception {
        migrate("004");
        migrate("005");
        assertThat(tryDelete(1)).isEqualTo("DEFAULT_COUNTER");
        change(() -> queue.updateCounter(1, "Main desk", false, null));
        assertThat(tryDelete(1)).isEqualTo("DEFAULT_COUNTER");
        assertThat(tryDelete(2)).isEqualTo("COUNTER_OPEN");
        assertThat(queue.removableCounterIds(queue.snapshot())).isEmpty();
        change(() -> queue.updateCounter(2, "Counter 1", false, null));
        assertThat(queue.removableCounterIds(queue.snapshot())).containsExactly(2L);
        assertThat(tryDelete(2)).isEqualTo("OK");
        assertThat(tryDelete(1)).isEqualTo("DEFAULT_COUNTER");
        assertThat(queue.snapshot().counters()).extracting(QueueSnapshot.CounterSnapshot::id).containsExactly(1L);
    }

    @Test
    void protectsTheLastClosedCounterEvenOnLegacyInstallationsWithoutIdOne() throws Exception {
        migrate("004");
        migrate("005");
        db.update("UPDATE counter SET id = id + 100, enabled = FALSE");
        try (var pool = Executors.newFixedThreadPool(2)) {
            var first = pool.submit(() -> tryDelete(101));
            var second = pool.submit(() -> tryDelete(102));
            assertThat(List.of(first.get(), second.get())).containsExactlyInAnyOrder("OK", "LAST_COUNTER");
        }
        assertThat(queue.snapshot().counters()).hasSize(1);
    }

    @Test
    void openingWinsWhenItCommitsBeforeTheQueuedRemoval() throws Exception {
        migrate("004");
        migrate("005");
        change(() -> queue.updateCounter(2, null, false, null));
        try (var pool = Executors.newSingleThreadExecutor()) {
            var removal = tx.execute(status -> {
                queue.updateCounter(2, null, true, null);
                return pool.submit(() -> tryDelete(2));
            });
            assertThat(removal.get()).isEqualTo("COUNTER_OPEN");
        }
        assertThat(queue.counterDetail(2).enabled()).isTrue();
    }

    private String tryDelete(long id) {
        try {
            change(() -> queue.deleteCounter(id));
            return "OK";
        } catch (BusinessException error) {
            return error.code();
        }
    }
}
