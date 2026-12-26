package com.queuedesk.domain;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public record QueueSnapshot(
        long version,
        LocalDate businessDate,
        Instant serverTime,
        List<WaitingTicket> waiting,
        List<CounterSnapshot> counters,
        long waitingCount,
        long atCountersCount,
        long completedCount
) {
    public record WaitingTicket(String ticketNumber) {}

    public record CounterSnapshot(
            long id,
            String name,
            boolean enabled,
            String status,
            String currentTicket,
            int callRevision
    ) {}
}
