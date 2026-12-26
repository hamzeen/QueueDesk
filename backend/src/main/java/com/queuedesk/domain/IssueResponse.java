package com.queuedesk.domain;

import java.time.Instant;
import java.time.LocalDate;

public record IssueResponse(
        String outcome,
        String ticketNumber,
        String status,
        LocalDate businessDate,
        Instant reinstatableUntil,
        Instant serverTime
) {
}
