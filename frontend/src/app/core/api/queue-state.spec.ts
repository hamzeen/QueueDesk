import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { QueueStateService } from './queue-state';

describe('QueueStateService live snapshots', () => {
  it('waits for the snapshot on reconnect and ignores delayed GETs and closed streams', () => {
    class Stream extends EventTarget {
      onerror?: () => void;
      onopen?: () => void;
      close = vi.fn();
      constructor() {
        super();
        streams.push(this);
      }
      receive(version: number) {
        this.dispatchEvent(
          new MessageEvent('queue-state', { data: JSON.stringify({ version, counters: [] }) }),
        );
      }
    }
    const streams: Stream[] = [];
    vi.stubGlobal('EventSource', Stream);
    try {
      TestBed.configureTestingModule({
        providers: [provideHttpClient(), provideHttpClientTesting()],
      });
      const queue = TestBed.inject(QueueStateService);
      const http = TestBed.inject(HttpTestingController);
      queue.connect();
      queue.connect();
      expect(streams.length).toBe(1);
      http.expectOne('/api/auth/csrf').flush({ token: 'csrf' });
      const initial = http.expectOne('/api/queue/state');
      const source = streams[0];
      source.receive(4);
      initial.flush({ version: 2 });
      expect(queue.snapshot()?.version).toBe(4);
      source.onerror!();
      source.onopen?.();
      expect(queue.stale()).toBe(true);
      source.receive(3);
      expect(queue.stale()).toBe(true);
      expect(queue.connected()).toBe(false);
      source.receive(4);
      expect(queue.stale()).toBe(false);
      source.receive(6);
      source.receive(5);
      expect(queue.snapshot()?.version).toBe(6);
      queue.disconnect();
      source.receive(7);
      expect(queue.snapshot()?.version).toBe(6);
      expect(queue.connected()).toBe(false);
      queue.connect();
      http.expectOne('/api/auth/csrf').flush({ token: 'csrf' });
      http.expectOne('/api/queue/state').flush({ version: 6, counters: [] });
      expect(queue.connected()).toBe(true);
      queue.disconnect();
      expect(source.close).toHaveBeenCalledTimes(1);
      http.verify();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
