package com.queuedesk.api;

import java.io.IOException;
import java.util.concurrent.CopyOnWriteArrayList;

import com.queuedesk.domain.QueueSnapshot;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@Component
public class QueueSsePublisher {
    private final CopyOnWriteArrayList<SseEmitter> emitters = new CopyOnWriteArrayList<>();

    public SseEmitter subscribe() {
        SseEmitter emitter = new SseEmitter(0L);
        emitters.add(emitter);
        emitter.onCompletion(() -> emitters.remove(emitter));
        emitter.onTimeout(() -> emitters.remove(emitter));
        emitter.onError(error -> emitters.remove(emitter));
        return emitter;
    }

    public void sendInitial(SseEmitter emitter, QueueSnapshot snapshot) {
        try {
            emitter.send(SseEmitter.event().id(Long.toString(snapshot.version())).name("queue-state").data(snapshot));
        } catch (IOException exception) {
            emitters.remove(emitter);
        }
    }

    public void publish(QueueSnapshot snapshot) {
        for (SseEmitter emitter : emitters) {
            try {
                emitter.send(SseEmitter.event().id(Long.toString(snapshot.version())).name("queue-state").data(snapshot));
            } catch (IOException exception) {
                emitter.complete();
                emitters.remove(emitter);
            }
        }
    }
}
