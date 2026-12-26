import { HttpClient } from '@angular/common/http';
import { Injectable, NgZone, inject, signal } from '@angular/core';
import { Observable, map } from 'rxjs';

export interface QueueSnapshot {
  version: number;
  businessDate: string;
  serverTime: string;
  waiting: { ticketNumber: string }[];
  counters: {
    id: number;
    name: string;
    enabled: boolean;
    status: 'CLOSED' | 'AVAILABLE' | 'CALLED' | 'SERVING';
    currentTicket: string | null;
    callRevision: number;
  }[];
  waitingCount: number;
  atCountersCount: number;
  completedCount: number;
}

@Injectable({ providedIn: 'root' })
export class QueueStateService {
  private readonly http = inject(HttpClient);
  private readonly zone = inject(NgZone);
  private eventSource: EventSource | null = null;

  readonly snapshot = signal<QueueSnapshot | null>(null);
  readonly connected = signal(false);
  readonly stale = signal(false);

  ensureCsrf(): Observable<string> {
    return this.http.get<{ token: string }>('/api/auth/csrf').pipe(map((response) => response.token));
  }

  connect(): void {
    if (this.eventSource) return;
    this.ensureCsrf().subscribe({ error: () => this.stale.set(true) });
    this.http.get<QueueSnapshot>('/api/queue/state').subscribe({
      next: (snapshot) => this.accept(snapshot),
      error: () => this.stale.set(true),
    });

    if (typeof EventSource === 'undefined') return;
    this.eventSource = new EventSource('/api/queue/events');
    this.eventSource.onopen = () => this.zone.run(() => {
      this.connected.set(true);
      this.stale.set(false);
    });
    this.eventSource.onerror = () => this.zone.run(() => {
      this.connected.set(false);
      this.stale.set(true);
    });
    this.eventSource.addEventListener('queue-state', (event) => {
      const message = event as MessageEvent<string>;
      const snapshot = JSON.parse(message.data) as QueueSnapshot;
      this.zone.run(() => this.accept(snapshot));
    });
  }

  disconnect(): void {
    this.eventSource?.close();
    this.eventSource = null;
  }

  private accept(snapshot: QueueSnapshot): void {
    const current = this.snapshot();
    if (!current || snapshot.version > current.version) {
      this.snapshot.set(snapshot);
      this.connected.set(true);
      this.stale.set(false);
    }
  }
}
