import { HttpClient } from '@angular/common/http';
import { Injectable, NgZone, inject, signal } from '@angular/core';
import { Observable, Subscription, map } from 'rxjs';

export interface QueueCategory {
  id: number;
  name: string;
  permanent: boolean;
}

export interface QueueSnapshot {
  categories: QueueCategory[];
  version: number;
  businessDate: string;
  serverTime: string;
  waiting: { ticketNumber: string; categoryId: number }[];
  counters: {
    id: number;
    name: string;
    enabled: boolean;
    status: 'CLOSED' | 'AVAILABLE' | 'CALLED' | 'SERVING';
    currentTicket: string | null;
    categoryId: number;
    callRevision: number;
  }[];
  waitingCount: number;
  atCountersCount: number;
  completedCount: number;
}

export function waitingForCounter(snapshot: QueueSnapshot | null, id: number | null) {
  const counter = snapshot?.counters.find((item) => item.id === id);
  if (!snapshot || !counter) return [];
  return snapshot.waiting.filter((ticket) => ticket.categoryId === counter.categoryId);
}

@Injectable({ providedIn: 'root' })
export class QueueStateService {
  private readonly http = inject(HttpClient);
  private readonly zone = inject(NgZone);
  private eventSource: EventSource | null = null;

  private requests = new Subscription();

  readonly snapshot = signal<QueueSnapshot | null>(null);
  readonly connected = signal(false);
  readonly stale = signal(false);

  ensureCsrf(): Observable<string> {
    return this.http
      .get<{ token: string }>('/api/auth/csrf')
      .pipe(map((response) => response.token));
  }

  connect(): void {
    if (this.eventSource) return;
    this.requests.add(this.ensureCsrf().subscribe({ error: () => this.stale.set(true) }));
    this.refresh();

    if (typeof EventSource === 'undefined') return;
    const source = new EventSource('/api/queue/events');
    this.eventSource = source;
    source.onerror = () => {
      if (this.eventSource !== source) return;
      this.zone.run(() => {
        this.connected.set(false);
        this.stale.set(true);
      });
    };
    // A reopened transport is not ready for commands until the server replays its full state.
    source.addEventListener('queue-state', (event) => {
      if (this.eventSource !== source) return;
      const snapshot = JSON.parse((event as MessageEvent<string>).data) as QueueSnapshot;
      this.zone.run(() => this.accept(snapshot));
    });
  }

  refresh(): void {
    this.requests.add(
      this.http.get<QueueSnapshot>('/api/queue/state').subscribe({
        next: (snapshot) => this.accept(snapshot),
        error: () => {
          // A supplementary GET can fail after the live stream already delivered the change.
          if (!this.connected() || !this.snapshot()) this.stale.set(true);
        },
      }),
    );
  }

  disconnect(): void {
    this.eventSource?.close();
    this.eventSource = null;
    this.requests.unsubscribe();
    this.requests = new Subscription();
    this.connected.set(false);
  }

  private accept(snapshot: QueueSnapshot): void {
    const current = this.snapshot();
    if (current && snapshot.version < current.version) return;
    // A fresh response can confirm the cached version when reopening a route.
    if (!current || snapshot.version > current.version) this.snapshot.set(snapshot);
    this.connected.set(true);
    this.stale.set(false);
  }
}
