import { HttpClient } from '@angular/common/http';
import { Component, DestroyRef, OnInit, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { QueueStateService, QueueSnapshot } from '../../core/api/queue-state';
import { SignIn } from '../../shared/sign-in/sign-in';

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
  imports: [FormsModule, RouterLink, SignIn, ReinstatePanel],
  templateUrl: './admin-shell.html',
  styleUrl: './admin.css',
})
export class Admin implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly state = inject(QueueStateService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly authenticated = signal(false);
  protected readonly adminState = signal<AdminState | null>(null);
  protected readonly error = signal('');
  protected readonly busy = signal(false);
  protected readonly newCounterName = signal('');
  protected readonly editingName = signal<{ id: number; name: string } | null>(null);
  protected readonly success = signal('');
  protected readonly stale = this.state.stale;
  private readonly adminVersion = computed(() => this.adminState()?.snapshot.version);
  private stateRequest?: Subscription;
  private countdownTimer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    // Public queue updates carry the version, but only the admin endpoint lists no-shows.
    effect(() => {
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
    this.http.get<{ role: string }>('/api/auth/session').subscribe({
      next: (session) => {
        if (session.role === 'ADMIN') {
          this.authenticated.set(true);
          this.load();
        }
      },
    });
    this.destroyRef.onDestroy(() => {
      this.stateRequest?.unsubscribe();
      this.state.disconnect();
      if (this.countdownTimer) clearInterval(this.countdownTimer);
    });
  }

  openAdministration(): void {
    this.error.set('');
    this.authenticated.set(true);
    this.load();
  }

  logout(): void {
    this.state.ensureCsrf().subscribe({
      next: (csrfToken) => {
        this.http.post('/api/auth/logout', {}, { headers: { 'X-XSRF-TOKEN': csrfToken } }).subscribe(() => {
          this.stateRequest?.unsubscribe();
          this.authenticated.set(false);
          this.adminState.set(null);
        });
      },
    });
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

  addCounter(): void {
    if (this.busy()) return;
    this.error.set('');
    this.busy.set(true);
    this.state.ensureCsrf().subscribe({
      next: (csrfToken) => {
        this.http.post<QueueSnapshot>('/api/admin/counters', { name: this.newCounterName() }, { headers: { 'X-XSRF-TOKEN': csrfToken } }).subscribe({
          next: () => { this.newCounterName.set(''); this.load(); },
          error: (httpError) => this.error.set(httpError.error?.message ?? 'Could not add the counter.'),
          complete: () => this.busy.set(false),
        });
      },
      error: () => { this.error.set('Could not initialize secure counter operation.'); this.busy.set(false); },
    });
  }

  rename(id: number): void {
    const editing = this.editingName();
    if (!editing || editing.id !== id) return;
    this.patch(id, editing.name, undefined);
  }

  setEnabled(id: number, enabled: boolean): void { this.patch(id, undefined, enabled); }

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

  private patch(id: number, name: string | undefined, enabled: boolean | undefined): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.state.ensureCsrf().subscribe({
      next: (csrfToken) => {
        this.http.patch<QueueSnapshot>(`/api/admin/counters/${id}`, { name, enabled }, { headers: { 'X-XSRF-TOKEN': csrfToken } }).subscribe({
          next: () => { this.editingName.set(null); this.load(); },
          error: (httpError) => this.error.set(httpError.error?.message ?? 'Could not update the counter.'),
          complete: () => this.busy.set(false),
        });
      },
      error: () => { this.error.set('Could not initialize secure counter operation.'); this.busy.set(false); },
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
