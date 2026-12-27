import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationStart, Router } from '@angular/router';
import { filter, finalize } from 'rxjs';
import { StaffSession } from '../../core/api/staff-session';

@Component({
  selector: 'app-account-menu',
  templateUrl: './account-menu.html',
  styleUrl: './account-menu.css',
  host: {
    '(document:click)': 'dismissOutside($event.target)',
    '(document:focusin)': 'dismissOutside($event.target)',
    '(keydown.escape)': 'dismiss()',
  },
})
export class AccountMenu {
  private readonly session = inject(StaffSession);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  protected readonly role = this.session.role;
  protected readonly expanded = signal(false);
  protected readonly pending = signal(false);
  protected readonly failed = signal(false);

  constructor() {
    inject(Router)
      .events.pipe(
        filter((event) => event instanceof NavigationStart),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.expanded.set(false));
  }

  protected dismissOutside(target: EventTarget | null): void {
    if (this.expanded() && target instanceof Node && !this.host.nativeElement.contains(target)) {
      this.expanded.set(false);
    }
  }

  protected dismiss(): void {
    if (!this.expanded()) return;
    this.expanded.set(false);
    this.trigger().nativeElement.focus();
  }

  protected signOut(): void {
    if (this.pending()) return;
    this.pending.set(true);
    this.failed.set(false);
    this.session
      .logout()
      .pipe(finalize(() => this.pending.set(false)))
      .subscribe({
        next: () => this.expanded.set(false),
        error: () => this.failed.set(true),
      });
  }
}
