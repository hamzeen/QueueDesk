import { TitleCasePipe } from '@angular/common';
import { Component, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { QueueSnapshot } from '../../core/api/queue-state';

type Counter = QueueSnapshot['counters'][number];

@Component({
  selector: 'app-counter-list',
  imports: [RouterLink, TitleCasePipe],
  templateUrl: './counter-list.html',
  styleUrl: './counter-list.css',
  host: {
    '(document:click)': 'dismissOutside($event.target)',
    '(document:focusin)': 'dismissOutside($event.target)',
    '(document:keydown.escape)': 'dismissMenu()',
  },
})
export class CounterList {
  readonly counters = input.required<Counter[]>();
  readonly categories = input.required<QueueSnapshot['categories']>();
  readonly assign = output<{ id: number; categoryId: number }>();
  readonly busy = input.required<boolean>();
  readonly stale = input.required<boolean>();
  readonly removableIds = input.required<readonly number[]>();
  readonly remove = output<Counter>();
  readonly rename = output<Counter>();
  readonly toggleCounter = output<Counter>();

  protected readonly menu = signal<{
    id: number;
    trigger: HTMLButtonElement;
    above: boolean;
  } | null>(null);

  protected assignCategory(counter: Counter, select: HTMLSelectElement): void {
    const categoryId = Number(select.value);
    // Keep the persisted option until the server confirms the assignment.
    select.value = String(counter.categoryId);
    this.assign.emit({ id: counter.id, categoryId });
  }

  protected toggleMenu(id: number, trigger: HTMLButtonElement): void {
    if (this.menu()?.id === id) {
      this.menu.set(null);
      return;
    }
    const rect = trigger.getBoundingClientRect();
    this.menu.set({ id, trigger, above: window.innerHeight - rect.bottom < 200 && rect.top > 200 });
  }

  protected dismissOutside(target: EventTarget | null): void {
    const current = this.menu();
    if (current && target instanceof Node && !current.trigger.parentElement?.contains(target)) {
      this.menu.set(null);
    }
  }

  protected dismissMenu(): void {
    this.menu()?.trigger.focus();
    this.menu.set(null);
  }
}
