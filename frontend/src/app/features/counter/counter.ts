import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { QueueStateService, waitingForCounter } from '../../core/api/queue-state';
import { counterRoute } from '../../core/counter-route';
import { StaffSession } from '../../core/api/staff-session';
import { SignIn } from '../../shared/sign-in/sign-in';
import { RouterLink } from '@angular/router';

interface CounterDetail {
  id: number;
  name: string;
  ticketId: number | null;
  enabled: boolean;
  status: 'CLOSED' | 'AVAILABLE' | 'CALLED' | 'SERVING';
  currentTicket: string | null;
  mobileNumber: string | null;
  waitingCount: number;
}

@Component({
  selector: 'app-counter',
  imports: [FormsModule, SignIn, RouterLink],
  templateUrl: './counter-shell.html',
  styleUrl: './counter.css',
})
export class Counter implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly state = inject(QueueStateService);
  private readonly destroyRef = inject(DestroyRef);
  private detailRequest?: Subscription;

  private failedVersion?: number;
  private requestedAssignment: string | null = null;
  private readonly privateDetail = signal<CounterDetail | null>(null);
  protected readonly loadFailure = signal<{ title: string; message: string } | null>(null);
  private readonly session = inject(StaffSession);
  protected readonly authenticated = computed(() => this.session.role() !== 'NONE');
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly snapshot = this.state.snapshot;
  protected readonly stale = this.state.stale;
  private readonly desk = counterRoute();
  protected readonly counterId = this.desk.id;

  private readonly live = computed(() =>
    this.snapshot()?.counters.find((c) => c.id === this.counterId()),
  );
  protected readonly removed = this.desk.missing;

  // Queue events never contain a mobile number. Only join a matching, authenticated record.
  protected readonly detail = computed(() => {
    const detail = this.privateDetail();
    if (!detail || this.removed()) return null;
    const live = this.live();
    if (!live) return detail;
    if (
      live.currentTicket &&
      (live.currentTicket !== detail.currentTicket ||
        this.requestedAssignment !== this.assignment())
    )
      return null;
    const matches = !!live.currentTicket;
    return {
      ...detail,
      ...live,
      mobileNumber: matches ? detail.mobileNumber : null,
      ticketId: matches ? detail.ticketId : null,
    };
  });

  // Ticket numbers repeat on a new business day.
  private readonly assignment = computed(() => {
    const number = this.live()?.currentTicket;
    return number ? this.snapshot()?.businessDate + '/' + number : null;
  });

  constructor() {
    effect(() => {
      if (!this.authenticated()) {
        this.detailRequest?.unsubscribe();
        this.privateDetail.set(null);
        this.loadFailure.set(null);
        this.error.set('');
        return;
      }
      if (this.removed()) {
        this.detailRequest?.unsubscribe();
        this.privateDetail.set(null);
        return;
      }
      if (this.stale()) {
        this.requestedAssignment = null;
        return;
      }
      const assignment = this.assignment();
      const version = this.snapshot()?.version;
      const retry = this.failedVersion !== undefined && version !== this.failedVersion;
      if (retry || (assignment && this.requestedAssignment !== assignment)) {
        this.privateDetail.set(null);
        this.loadDetail();
      }
    });
  }

  protected readonly waiting = computed(() => waitingForCounter(this.snapshot(), this.counterId()));

  ngOnInit(): void {
    this.state.connect();
    const session$ = this.session.restore();
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.detailRequest?.unsubscribe();
      this.privateDetail.set(null);
      this.loadFailure.set(null);
      this.error.set('');
      if (this.authenticated()) this.loadDetail();
    });
    session$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((role) => {
      if (role === 'OPERATOR' || role === 'ADMIN') this.loadDetail();
    });
    this.destroyRef.onDestroy(() => this.state.disconnect());
  }

  openCounter(): void {
    this.error.set('');
    this.session.role.set('OPERATOR');
    this.loadDetail();
  }

  selectCounter(id: number): void {
    this.router.navigate(['/counter', id]);
  }

  loadDetail(): void {
    if (this.destroyRef.destroyed || !this.authenticated() || this.removed()) return;

    this.detailRequest?.unsubscribe();
    this.loadFailure.set(null);
    this.failedVersion = undefined;
    this.requestedAssignment = this.assignment();
    const id = this.counterId();

    this.detailRequest = this.http
      .get<CounterDetail>(`/api/counters/${id}/current`)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (detail) => this.privateDetail.set(detail),
        error: ({ status }: HttpErrorResponse) => {
          if (status === 0 || status >= 500) this.failedVersion = this.snapshot()?.version;
          this.privateDetail.set(null);
          if (status === 404) {
            this.desk.missingId.set(id);
            return;
          }
          this.loadFailure.set({
            title: 'Could not load counter',
            message: 'Reload the page to try again.',
          });
        },
      });
  }

  callNext(): void {
    this.command('call-next', {});
  }
  recall(): void {
    this.command('recall', { expectedTicketId: String(this.detail()?.ticketId ?? '') });
  }
  start(): void {
    this.command('start', { expectedTicketId: String(this.detail()?.ticketId ?? '') });
  }
  complete(): void {
    this.command('complete', { expectedTicketId: String(this.detail()?.ticketId ?? '') });
  }
  cancel(): void {
    this.command('cancel', { expectedTicketId: String(this.detail()?.ticketId ?? '') });
  }

  private command(
    action: 'call-next' | 'recall' | 'start' | 'complete' | 'cancel',
    body: object,
  ): void {
    if (this.busy() || this.stale() || this.removed()) return;
    const id = this.counterId();
    this.busy.set(true);
    this.error.set('');
    this.state.ensureCsrf().subscribe({
      next: (csrfToken) => {
        if (
          this.destroyRef.destroyed ||
          id !== this.counterId() ||
          this.removed() ||
          this.stale() ||
          !this.authenticated()
        ) {
          this.busy.set(false);
          return;
        }
        this.http
          .post(`/api/counters/${id}/${action}`, body, {
            headers: { 'X-XSRF-TOKEN': csrfToken },
          })
          .subscribe({
            next: () => this.loadDetail(),
            error: (httpError) => {
              if (
                httpError.status === 404 &&
                httpError.error?.code === 'COUNTER_NOT_FOUND' &&
                id === this.counterId()
              ) {
                this.desk.missingId.set(id);
              }
              this.error.set(httpError.error?.message ?? 'The operation could not be completed.');
              this.busy.set(false);
            },
            complete: () => this.busy.set(false),
          });
      },
      error: () => {
        this.error.set('Could not initialize secure staff operation.');
        this.busy.set(false);
      },
    });
  }
}
