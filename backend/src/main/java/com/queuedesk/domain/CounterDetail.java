package com.queuedesk.domain;

public record CounterDetail(
        long id,
        String name,
        Long ticketId,
        boolean enabled,
        String status,
        String currentTicket,
        String mobileNumber,
        long waitingCount
) {
}
