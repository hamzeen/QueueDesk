import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { QueueStateService } from '../../core/api/queue-state';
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

  protected readonly detail = signal<CounterDetail | null>(null);
  protected readonly loadFailure = signal<{ title: string; message: string } | null>(null);
  private readonly session = inject(StaffSession);
  protected readonly authenticated = computed(() => this.session.role() !== 'NONE');
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly snapshot = this.state.snapshot;
  protected readonly stale = this.state.stale;
  protected readonly counterId = signal(Number(this.route.snapshot.paramMap.get('id')));

  constructor() {
    effect(() => {
      if (!this.authenticated()) {
        this.detailRequest?.unsubscribe();
        this.detail.set(null);
        this.loadFailure.set(null);
        this.error.set('');
      }
    });
  }

  ngOnInit(): void {
    this.state.connect();
    const session$ = this.session.restore();
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.counterId.set(Number(params.get('id')));
      this.detail.set(null);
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
    if (this.destroyRef.destroyed || !this.authenticated()) return;

    this.detailRequest?.unsubscribe();
    this.loadFailure.set(null);
    const id = this.counterId();

    this.detailRequest = this.http
      .get<CounterDetail>(`/api/counters/${id}/current`)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (detail) => this.detail.set(detail),
        error: ({ status }: HttpErrorResponse) => {
          this.detail.set(null);
          this.loadFailure.set(
            status === 404
              ? {
                  title: 'Counter not found',
                  message: `Counter ${id} is not configured in QueueDesk.`,
                }
              : { title: 'Could not load counter', message: 'Reload the page to try again.' },
          );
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
    if (this.busy() || this.stale()) return;
    this.busy.set(true);
    this.error.set('');
    this.state.ensureCsrf().subscribe({
      next: (csrfToken) => {
        this.http
          .post(`/api/counters/${this.counterId()}/${action}`, body, {
            headers: { 'X-XSRF-TOKEN': csrfToken },
          })
          .subscribe({
            next: () => this.loadDetail(),
            error: (httpError) => {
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
