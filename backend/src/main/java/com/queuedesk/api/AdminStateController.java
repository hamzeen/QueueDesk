package com.queuedesk.api;

import com.queuedesk.domain.QueueService;
import com.queuedesk.domain.QueueSnapshot;
import com.queuedesk.domain.ReinstatableTicket;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/admin")
public class AdminStateController {
    private final QueueService queueService;

    public AdminStateController(QueueService queueService) {
        this.queueService = queueService;
    }

    @GetMapping("/state")
    @Transactional
    public AdminState state() {
        QueueSnapshot snapshot = queueService.snapshot();
        return new AdminState(snapshot, queueService.reinstatableTickets(), queueService.removableCounterIds(snapshot));
    }

    public record AdminState(QueueSnapshot snapshot, List<ReinstatableTicket> reinstatableTickets, List<Long> removableCounterIds) {}
}
