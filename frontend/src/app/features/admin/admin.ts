import { DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, DestroyRef, OnInit, computed, effect, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription, finalize, switchMap } from 'rxjs';
import { QueueStateService, QueueSnapshot } from '../../core/api/queue-state';
import { StaffSession } from '../../core/api/staff-session';
import { SignIn } from '../../shared/sign-in/sign-in';

import { CounterEditor } from './counter-editor';
import { CounterList } from './counter-list';
import { ReinstatePanel } from './reinstate-panel';

export interface ReinstatableTicket {
  id: number;
  ticketNumber: string;
  counterId: number;
  counterName: string;
  mobileNumber: string;
  reinstatableUntil: string;
  remainingSeconds: number;
}

interface AdminState {
  snapshot: QueueSnapshot;
  reinstatableTickets: ReinstatableTicket[];
}

@Component({
  selector: 'app-admin',
  imports: [DatePipe, SignIn, CounterEditor, CounterList, ReinstatePanel],
  templateUrl: './admin-shell.html',
  styleUrl: './admin.css',
})
export class Admin implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly state = inject(QueueStateService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly session = inject(StaffSession);
  protected readonly authenticated = computed(() => this.session.role() === 'ADMIN');
  protected readonly adminState = signal<AdminState | null>(null);
  protected readonly error = signal('');
  protected readonly busy = signal(false);
  private readonly editor = viewChild(CounterEditor);
  protected readonly success = signal('');
  protected readonly stale = this.state.stale;
  private readonly adminVersion = computed(() => this.adminState()?.snapshot.version);
  private stateRequest?: Subscription;
  private countdownTimer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    // Public queue updates carry the version, but only the admin endpoint lists no-shows.
    effect(() => {
      if (!this.authenticated()) {
        this.stateRequest?.unsubscribe();
        this.adminState.set(null);
        this.error.set('');
        this.success.set('');
        return;
      }
      const latest = this.state.snapshot();
      const version = this.adminVersion();
      if (latest && version !== undefined && latest.version > version && !this.busy()) {
        this.load();
      }
    });
  }

  ngOnInit(): void {
    this.state.connect();
    this.startCountdown();
    this.session.restore().pipe(takeUntilDestroyed(this.destroyRef)).subscribe((role) => {
      if (role === 'ADMIN') this.load();
    });
    this.destroyRef.onDestroy(() => {
      this.stateRequest?.unsubscribe();
      this.state.disconnect();
      if (this.countdownTimer) clearInterval(this.countdownTimer);
    });
  }

  openAdministration(): void {
    this.error.set('');
    this.session.role.set('ADMIN');
    this.load();
  }

  load(): void {
    this.stateRequest?.unsubscribe();
    this.stateRequest = this.http.get<AdminState>('/api/admin/state').subscribe({
      next: (state) => {
        const now = Date.now();
        const tickets = state.reinstatableTickets
          .map((ticket) => ({
            ...ticket,
            remainingSeconds: Math.max(0, Math.ceil((Date.parse(ticket.reinstatableUntil) - now) / 1000)),
          }))
          .filter((ticket) => ticket.remainingSeconds > 0);
        this.adminState.set({ ...state, reinstatableTickets: tickets });
      },
      error: (httpError) => this.error.set(httpError.status === 401 || httpError.status === 403 ? 'Your admin session expired.' : 'Could not load administration.'),
    });
  }

  protected saveCounter(id: number | null, change: { name: string } | { enabled: boolean }): void {
    if (this.busy()) return;
    const dialog = 'name' in change ? this.editor() : undefined;
    dialog?.error.set('');
    dialog?.saving.set(true);
    this.error.set('');
    this.busy.set(true);
    this.state.ensureCsrf().pipe(
      switchMap((token) => {
        const headers = { 'X-XSRF-TOKEN': token };
        const url = '/api/admin/counters';
        return id === null
          ? this.http.post<QueueSnapshot>(url, change, { headers })
          : this.http.patch<QueueSnapshot>(`${url}/${id}`, change, { headers });
      }),
      finalize(() => {
        dialog?.saving.set(false);
        this.busy.set(false);
      }),
    ).subscribe({
      next: () => {
        dialog?.close();
        this.load();
      },
      error: (response) => {
        const message = response.error?.message ?? (id === null ? 'Could not add the counter.' : 'Could not update the counter.');
        (dialog?.error ?? this.error).set(message);
      },
    });
  }

  reinstate(id: number): void {
    if (this.busy()) return;
    const ticket = this.adminState()?.reinstatableTickets.find((item) => item.id === id);
    this.busy.set(true);
    this.error.set('');
    this.success.set('');
    this.state.ensureCsrf().subscribe({
      next: (csrfToken) => {
        this.http.post<QueueSnapshot>(`/api/admin/tickets/${id}/reinstate`, {}, { headers: { 'X-XSRF-TOKEN': csrfToken } }).subscribe({
          next: () => {
            const admin = this.adminState();
            if (admin) {
              this.adminState.set({
                ...admin,
                reinstatableTickets: admin.reinstatableTickets.filter((item) => item.id !== id),
              });
            }
            this.success.set(ticket ? `${ticket.ticketNumber} reinstated at the front of the waiting queue.` : 'Ticket reinstated at the front of the waiting queue.');
            this.load();
          },
          error: (httpError) => this.error.set(httpError.error?.message ?? 'The ticket could no longer be reinstated.'),
          complete: () => this.busy.set(false),
        });
      },
      error: () => { this.error.set('Could not initialize secure reinstatement.'); this.busy.set(false); },
    });
  }

  remainingLabel(ticket: ReinstatableTicket): string {
    const seconds = ticket.remainingSeconds;
    if (seconds <= 0) return 'Expired';
    const minutes = Math.floor(seconds / 60);
    const remainder = seconds % 60;
    return `${minutes}:${remainder.toString().padStart(2, '0')} remaining`;
  }

  private startCountdown(): void {
    if (this.countdownTimer) return;
    this.countdownTimer = setInterval(() => {
      const admin = this.adminState();
      if (!admin) return;
      const now = Date.now();
      const tickets = admin.reinstatableTickets
        .map((ticket) => ({
          ...ticket,
          remainingSeconds: Math.max(0, Math.ceil((Date.parse(ticket.reinstatableUntil) - now) / 1000)),
        }))
        .filter((ticket) => ticket.remainingSeconds > 0);
      const expired = admin.reinstatableTickets.filter((ticket) => !tickets.some((nextTicket) => nextTicket.id === ticket.id));
      if (expired.length > 0) {
        this.success.set(expired.length === 1
          ? `${expired[0].ticketNumber} expired and was removed. The customer may request a fresh ticket.`
          : `${expired.map((ticket) => ticket.ticketNumber).join(', ')} expired and were removed. Customers may request fresh tickets.`);
      }
      if (tickets.length !== admin.reinstatableTickets.length || tickets.some((ticket, index) => ticket.remainingSeconds !== admin.reinstatableTickets[index]?.remainingSeconds)) {
        this.adminState.set({ ...admin, reinstatableTickets: tickets });
      }
    }, 1000);
  }
}
