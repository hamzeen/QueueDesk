import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, switchMap } from 'rxjs';

import { QueueStateService } from '../../core/api/queue-state';

@Component({
  selector: 'app-sign-in',
  templateUrl: './sign-in.html',
  styleUrl: './sign-in.css',
})
export class SignIn {
  private readonly http = inject(HttpClient);
  private readonly queueState = inject(QueueStateService);
  private readonly destroyRef = inject(DestroyRef);

  readonly mode = input.required<'admin' | 'operator'>();
  readonly signedIn = output<void>();

  protected readonly isAdmin = computed(() => this.mode() === 'admin');
  protected readonly visible = signal(false);
  protected readonly pending = signal(false);
  protected readonly error = signal<{ message: string; invalidCredential: boolean } | null>(null);

  private readonly credential = viewChild.required<ElementRef<HTMLInputElement>>('credential');

  constructor() {
    afterNextRender(() => {
      if (this.isAdmin()) {
        this.credential().nativeElement.focus();
      }
    });
  }

  protected signIn(event: Event, credential: string): void {
    event.preventDefault();
    if (this.pending() || !credential) return;

    this.error.set(null);
    this.visible.set(false);
    this.pending.set(true);
    const body = this.isAdmin() ? { password: credential } : { secret: credential };

    this.queueState
      .ensureCsrf()
      .pipe(
        switchMap((csrfToken) =>
          this.http.post(`/api/auth/${this.mode()}/login`, body, {
            headers: { 'X-XSRF-TOKEN': csrfToken },
          }),
        ),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.pending.set(false)),
      )
      .subscribe({
        next: () => this.signedIn.emit(),
        error: (response: HttpErrorResponse) => {
          const invalidCredential = response.status === 401;
          const invalidMessage = this.isAdmin()
            ? 'Incorrect password.'
            : 'Incorrect operator secret.';
          this.error.set({
            message: invalidCredential ? invalidMessage : 'Sign-in is unavailable. Try again.',
            invalidCredential,
          });
        },
      });
  }
}
