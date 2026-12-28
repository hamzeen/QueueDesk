import { HttpClient } from '@angular/common/http';
import {
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { QueueStateService } from '../../core/api/queue-state';

interface IssueResponse {
  outcome: 'ISSUED' | 'EXISTING_ACTIVE' | 'REINSTATEMENT_REQUIRED';
  ticketNumber: string;
  status: 'WAITING' | 'CALLED' | 'SERVING' | 'CANCELLED';
  reinstatableUntil?: string;
  serverTime?: string;
}

@Component({
  selector: 'app-kiosk',
  imports: [FormsModule],
  templateUrl: './kiosk-shell.html',
  styleUrl: './kiosk.css',
})
export class Kiosk implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly state = inject(QueueStateService);
  private readonly destroyRef = inject(DestroyRef);
  private timeoutId: ReturnType<typeof setTimeout> | null = null;

  protected readonly mobile = signal('');
  protected readonly submitting = signal(false);
  protected readonly error = signal('');
  protected readonly serviceRejected = signal(false);
  protected readonly receipt = signal<IssueResponse | null>(null);
  protected readonly snapshot = this.state.snapshot;
  protected readonly connected = this.state.connected;
  protected readonly stale = this.state.stale;

  protected readonly services = computed(() => {
    const snapshot = this.snapshot();
    const open = new Set(
      snapshot?.counters.filter((counter) => counter.enabled).map((counter) => counter.categoryId),
    );
    return (snapshot?.categories ?? []).map((category) => ({
      ...category,
      available: open.has(category.id),
    }));
  });
  protected readonly unavailable = computed(
    () => !this.services().some((service) => service.available),
  );
  protected readonly selection = linkedSignal({
    source: this.services,
    computation: (services, previous): string => {
      if (services.length === 1) return services[0].available ? String(services[0].id) : '';
      if (previous?.source.length === 1) return '';
      const value = previous?.value;
      return services.some((service) => service.available && String(service.id) === value)
        ? String(value)
        : '';
    },
  });

  ngOnInit(): void {
    this.state.connect();
    this.destroyRef.onDestroy(() => this.state.disconnect());
  }

  protected chooseService(select: HTMLSelectElement): void {
    const selected = this.services().find((service) => String(service.id) === select.value);
    if (!selected?.available) {
      this.selection.set('');
      select.value = '';
      return;
    }
    this.serviceRejected.set(false);
    this.selection.set(select.value);
  }

  submit(): void {
    if (
      this.submitting() ||
      this.receipt() ||
      this.stale() ||
      this.unavailable() ||
      !this.selection()
    )
      return;
    const categoryId = Number(this.selection());
    if (!this.mobile().trim()) {
      this.error.set('Enter a mobile number.');
      return;
    }
    this.serviceRejected.set(false);
    this.error.set('');
    this.submitting.set(true);
    this.state.ensureCsrf().subscribe({
      next: (csrfToken) => {
        // Live updates may have cleared the choice or switched to General during the request.
        if (this.stale() || Number(this.selection()) !== categoryId) {
          this.submitting.set(false);
          if (!this.stale()) this.refreshServices();
          return;
        }
        this.issueTicket(csrfToken, categoryId);
      },
      error: () => {
        this.submitting.set(false);
        this.error.set('Secure ticket service is temporarily unavailable.');
      },
    });
  }

  private issueTicket(csrfToken: string, categoryId: number): void {
    this.http
      .post<IssueResponse>(
        '/api/tickets',
        { mobile: this.mobile().trim(), categoryId },
        { headers: { 'X-XSRF-TOKEN': csrfToken } },
      )
      .subscribe({
        next: (response) => {
          this.submitting.set(false);
          if (this.services().length > 1) this.selection.set('');
          this.receipt.set(response);
          this.startReceiptTimeout();
        },
        error: (httpError) => {
          this.submitting.set(false);
          if (httpError.error?.code === 'CATEGORY_UNAVAILABLE') {
            this.refreshServices();
            return;
          }
          this.error.set(httpError.error?.message ?? 'Ticket service is temporarily unavailable.');
        },
      });
  }

  private refreshServices(): void {
    if (this.services().length > 1) this.selection.set('');
    this.serviceRejected.set(true);
    this.state.refresh();
  }

  done(): void {
    if (this.timeoutId) clearTimeout(this.timeoutId);
    this.timeoutId = null;
    this.receipt.set(null);
    this.mobile.set('');
    this.serviceRejected.set(false);
    this.error.set('');
  }

  private startReceiptTimeout(): void {
    if (this.timeoutId) clearTimeout(this.timeoutId);
    this.timeoutId = setTimeout(() => this.done(), 60_000);
  }
}
