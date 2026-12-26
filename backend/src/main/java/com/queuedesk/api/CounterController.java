package com.queuedesk.api;

import com.queuedesk.domain.QueueService;
import com.queuedesk.domain.QueueSnapshot;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/counters")
public class CounterController {
    private final QueueService queueService;
    private final QueueSsePublisher ssePublisher;

    public CounterController(QueueService queueService, QueueSsePublisher ssePublisher) {
        this.queueService = queueService;
        this.ssePublisher = ssePublisher;
    }

    @PostMapping("/{id}/call-next")
    public QueueSnapshot callNext(@PathVariable long id, @RequestBody(required = false) ExpectedRequest request) {
        QueueSnapshot snapshot = queueService.callNext(id, request == null ? null : request.expectedTicketId());
        ssePublisher.publish(snapshot);
        return snapshot;
    }

    @PostMapping("/{id}/recall")
    public QueueSnapshot recall(@PathVariable long id, @RequestBody ExpectedRequest request) {
        QueueSnapshot snapshot = queueService.recall(id, request.expectedTicketId());
        ssePublisher.publish(snapshot);
        return snapshot;
    }

    @PostMapping("/{id}/start")
    public QueueSnapshot start(@PathVariable long id, @RequestBody ExpectedRequest request) {
        QueueSnapshot snapshot = queueService.start(id, request.expectedTicketId());
        ssePublisher.publish(snapshot);
        return snapshot;
    }

    @PostMapping("/{id}/complete")
    public QueueSnapshot complete(@PathVariable long id, @RequestBody ExpectedRequest request) {
        QueueSnapshot snapshot = queueService.complete(id, request.expectedTicketId());
        ssePublisher.publish(snapshot);
        return snapshot;
    }

    @PostMapping("/{id}/cancel")
    public QueueSnapshot cancel(@PathVariable long id, @RequestBody ExpectedRequest request) {
        QueueSnapshot snapshot = queueService.cancel(id, request.expectedTicketId());
        ssePublisher.publish(snapshot);
        return snapshot;
    }

    public record ExpectedRequest(String expectedTicketId, Long expectedTicketRevision) {}
}
