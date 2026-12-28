import { Component, DestroyRef, OnInit, computed, inject } from '@angular/core';
import { counterRoute } from '../../core/counter-route';
import { QueueStateService, waitingForCounter } from '../../core/api/queue-state';

@Component({
  selector: 'app-display',
  imports: [],
  templateUrl: './display-shell.html',
  styleUrl: './display.css',
})
export class Display implements OnInit {
  private readonly route = counterRoute();
  private readonly state = inject(QueueStateService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly displayId = this.route.id;
  protected readonly missing = this.route.missing;
  protected readonly snapshot = this.state.snapshot;
  protected readonly stale = this.state.stale;

  protected readonly waiting = computed(() => waitingForCounter(this.snapshot(), this.displayId()));

  ngOnInit(): void {
    this.state.connect();
    this.destroyRef.onDestroy(() => this.state.disconnect());
  }
}
