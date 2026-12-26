import { Component, input } from '@angular/core';

@Component({
  selector: 'app-reinstate-panel',
  template: `
    <details>
      <summary>
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="#a5bed9"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M3 4v6h6M3 10a9 9 0 1 1 0 5" />
        </svg>
        <span>
          <strong>Reinstate tickets</strong>
          <span role="status">
            {{
              count() === 0
                ? 'No eligible tickets'
                : count() === 1
                  ? '1 eligible ticket'
                  : count() + ' eligible tickets'
            }}
          </span>
        </span>
        <span class="ticket-count" aria-hidden="true">{{ count() }}</span>
        <svg
          class="chevron"
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </summary>
      <div><ng-content /></div>
    </details>
  `,
  styles: `
    :host {
      display: block;
    }
    summary {
      display: flex;
      align-items: center;
      gap: 0.625rem;
      padding: 1rem;
      list-style: none;
      cursor: pointer;
    }
    summary::-webkit-details-marker {
      display: none;
    }
    summary:focus-visible {
      outline: 3px solid #83aaff;
      outline-offset: -3px;
      border-radius: 0.75rem;
    }
    summary strong {
      font-weight: 600;
    }
    [role='status'] {
      display: block;
      margin-top: 0.25rem;
      font-size: 0.875rem;
      color: #c1cfe0;
    }
    .ticket-count {
      margin-left: auto;
      min-width: 1.75rem;
      padding: 0.125rem 0.5rem;
      background: #294565;
      border-radius: 999px;
      text-align: center;
      font-size: 0.875rem;
    }
    details[open] .chevron {
      transform: rotate(180deg);
    }
    details > div {
      padding: 0 1rem 1rem;
    }
  `,
})
export class ReinstatePanel {
  readonly count = input.required<number>();
}
