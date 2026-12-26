package com.queuedesk.domain;

import java.time.Instant;

public record ReinstatableTicket(
        long id,
        String ticketNumber,
        long counterId,
        String counterName,
        String mobileNumber,
        Instant cancelledAt,
        Instant reinstatableUntil,
        long remainingSeconds
) {
}
