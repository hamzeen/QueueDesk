package com.queuedesk.api;

import com.queuedesk.domain.CounterDetail;
import com.queuedesk.domain.QueueService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/counters")
public class CounterDetailController {
    private final QueueService queueService;

    public CounterDetailController(QueueService queueService) {
        this.queueService = queueService;
    }

    @GetMapping("/{id}/current")
    public CounterDetail current(@PathVariable long id) {
        return queueService.counterDetail(id);
    }
}
