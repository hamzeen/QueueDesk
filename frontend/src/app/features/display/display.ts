import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { QueueStateService } from '../../core/api/queue-state';

@Component({
  selector: 'app-display',
  imports: [],
  templateUrl: './display-shell.html',
  styleUrl: './display.css',
})
export class Display implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly state = inject(QueueStateService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly displayId = Number(this.route.snapshot.paramMap.get('id'));
  protected readonly snapshot = this.state.snapshot;
  protected readonly stale = this.state.stale;

  ngOnInit(): void {
    this.state.connect();
    this.destroyRef.onDestroy(() => this.state.disconnect());
  }
}
