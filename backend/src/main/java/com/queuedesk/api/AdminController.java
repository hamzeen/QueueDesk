package com.queuedesk.api;

import com.queuedesk.domain.QueueService;
import com.queuedesk.domain.QueueSnapshot;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin")
public class AdminController {
    private final QueueService queueService;
    private final QueueSsePublisher ssePublisher;

    public AdminController(QueueService queueService, QueueSsePublisher ssePublisher) {
        this.queueService = queueService;
        this.ssePublisher = ssePublisher;
    }

    @PostMapping("/counters")
    public QueueSnapshot addCounter(@RequestBody CounterRequest request) {
        QueueSnapshot snapshot = queueService.addCounter(request.name());
        ssePublisher.publish(snapshot);
        return snapshot;
    }

    @PatchMapping("/counters/{id}")
    public QueueSnapshot updateCounter(@PathVariable long id, @RequestBody CounterRequest request) {
        QueueSnapshot snapshot = queueService.updateCounter(id, request.name(), request.enabled());
        ssePublisher.publish(snapshot);
        return snapshot;
    }

    @PostMapping("/tickets/{id}/reinstate")
    public QueueSnapshot reinstate(@PathVariable long id) {
        QueueSnapshot snapshot = queueService.reinstate(id);
        ssePublisher.publish(snapshot);
        return snapshot;
    }

    public record CounterRequest(String name, Boolean enabled) {}
}
