import { HttpClient } from '@angular/common/http';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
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
  protected readonly receipt = signal<IssueResponse | null>(null);
  protected readonly snapshot = this.state.snapshot;
  protected readonly connected = this.state.connected;
  protected readonly stale = this.state.stale;

  ngOnInit(): void {
    this.state.connect();
    this.destroyRef.onDestroy(() => this.state.disconnect());
  }

  submit(): void {
    if (this.submitting() || this.receipt()) return;
    if (!this.mobile().trim()) {
      this.error.set('Enter a mobile number.');
      return;
    }
    this.error.set('');
    this.submitting.set(true);
    this.state.ensureCsrf().subscribe({
      next: (csrfToken) => this.issueTicket(csrfToken),
      error: () => {
        this.submitting.set(false);
        this.error.set('Secure ticket service is temporarily unavailable.');
      },
    });
  }

  private issueTicket(csrfToken: string): void {
    this.http.post<IssueResponse>('/api/tickets', { mobile: this.mobile().trim() }, { headers: { 'X-XSRF-TOKEN': csrfToken } }).subscribe({
      next: (response) => {
        this.submitting.set(false);
        this.receipt.set(response);
        this.startReceiptTimeout();
      },
      error: (httpError) => {
        this.submitting.set(false);
        this.error.set(httpError.error?.message ?? 'Ticket service is temporarily unavailable.');
      },
    });
  }

  done(): void {
    if (this.timeoutId) clearTimeout(this.timeoutId);
    this.timeoutId = null;
    this.receipt.set(null);
    this.mobile.set('');
    this.error.set('');
  }

  private startReceiptTimeout(): void {
    if (this.timeoutId) clearTimeout(this.timeoutId);
    this.timeoutId = setTimeout(() => this.done(), 60_000);
  }
}
