import { Component, ElementRef, input, output, signal, viewChild } from '@angular/core';

@Component({
  selector: 'app-counter-editor',
  template: `
    <dialog #dialog aria-labelledby="counter-editor-title" (cancel)="cancel($event)">
      <form (submit)="$event.preventDefault(); submit()">
        <h2 id="counter-editor-title">{{ id() === null ? 'Add counter' : 'Rename counter' }}</h2>
        <label for="counter-name">Counter name</label>
        <input
          #field
          id="counter-name"
          autofocus
          required
          maxlength="80"
          autocomplete="off"
          [value]="name()"
          [disabled]="saving()"
          (input)="name.set(field.value); error.set('')"
        />
        @if (error()) {
          <p role="alert">{{ error() }}</p>
        }
        <footer>
          <button type="button" [disabled]="saving()" (click)="close()">Cancel</button>
          <button type="submit" [disabled]="busy() || !name().trim()">
            {{ id() === null ? 'Add counter' : 'Save' }}
          </button>
        </footer>
      </form>
    </dialog>
  `,
  styleUrl: './counter-editor.css',
})
export class CounterEditor {
  readonly busy = input.required<boolean>();
  readonly save = output<{ id: number | null; name: string }>();
  readonly error = signal('');
  readonly saving = signal(false);
  protected readonly id = signal<number | null>(null);
  protected readonly name = signal('');
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  open(counter?: { id: number; name: string }): void {
    this.id.set(counter?.id ?? null);
    this.name.set(counter?.name ?? '');
    this.error.set('');
    this.dialog().nativeElement.showModal();
  }

  close(): void {
    this.dialog().nativeElement.close();
  }

  protected cancel(event: Event): void {
    if (this.saving()) event.preventDefault();
  }

  protected submit(): void {
    const name = this.name().trim();
    if (name && !this.busy()) this.save.emit({ id: this.id(), name });
  }
}
