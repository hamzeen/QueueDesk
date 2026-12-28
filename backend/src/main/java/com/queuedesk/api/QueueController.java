package com.queuedesk.api;

import com.queuedesk.domain.IssueResponse;
import com.queuedesk.domain.QueueService;
import com.queuedesk.domain.QueueSnapshot;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@RestController
@RequestMapping("/api")
public class QueueController {
    private final QueueService queueService;
    private final QueueSsePublisher ssePublisher;

    public QueueController(QueueService queueService, QueueSsePublisher ssePublisher) {
        this.queueService = queueService;
        this.ssePublisher = ssePublisher;
    }

    @PostMapping("/tickets")
    public ResponseEntity<IssueResponse> issue(@RequestBody IssueRequest request) {
        IssueResponse response = queueService.issue(request.mobile(), request.categoryId());
        if ("ISSUED".equals(response.outcome())) {
            ssePublisher.publish(queueService.snapshot());
        }
        HttpStatus status = "ISSUED".equals(response.outcome()) ? HttpStatus.CREATED : HttpStatus.OK;
        return ResponseEntity.status(status).body(response);
    }

    @GetMapping("/queue/state")
    public QueueSnapshot state() {
        return queueService.snapshot();
    }

    @GetMapping(value = "/queue/events", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter events() {
        SseEmitter emitter = ssePublisher.subscribe();
        ssePublisher.sendInitial(emitter, queueService.snapshot());
        return emitter;
    }

    public record IssueRequest(String mobile, Long categoryId) {}
}
