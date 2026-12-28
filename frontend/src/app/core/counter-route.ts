import { computed, effect, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { QueueStateService } from './api/queue-state';

export function counterRoute() {
  const router = inject(Router);
  const state = inject(QueueStateService);
  const params = toSignal(inject(ActivatedRoute).paramMap, { requireSync: true });
  const id = computed(() => {
    const value = params().get('id') ?? '';
    return /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value)) ? Number(value) : null;
  });
  const missingId = signal<number | null>(null);
  const missing = computed(() => {
    const current = id();
    if (current === null || missingId() === current) return true;
    const snapshot = state.snapshot();
    return (
      !!snapshot &&
      state.connected() &&
      !state.stale() &&
      !snapshot.counters.some((counter) => counter.id === current)
    );
  });

  effect(() => {
    if (missing()) void router.navigate(['/kiosk'], { replaceUrl: true });
  });

  return { id, missing, missingId };
}
