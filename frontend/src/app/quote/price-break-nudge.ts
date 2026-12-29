import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { PriceBreak } from '../api/models';

/** Suggests the next discount tier. The API decides when it is close enough to mention. */
@Component({
  selector: 'app-price-break-nudge',
  imports: [CurrencyPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let offer = priceBreak();
    <div>
      <p>
        Order {{ offer.quantity }} and pay {{ offer.perPartCost | currency: currency() }} per part
        (save {{ offer.discountPercent }}%)
      </p>
      <p class="note">Before setup fee and lead time.</p>
    </div>
    <button type="button" (click)="accepted.emit(offer.quantity)">
      Order {{ offer.quantity }}
    </button>
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem 1rem;
      align-items: center;
      justify-content: space-between;
      padding: 1rem;
      border: 1px solid var(--accent);
      border-radius: var(--radius);
      background: var(--surface);
    }
    p {
      margin: 0;
    }
    .note {
      color: var(--muted);
      font-size: 0.875rem;
    }
  `,
})
export class PriceBreakNudge {
  readonly priceBreak = input.required<PriceBreak>();
  readonly currency = input.required<string>();
  readonly accepted = output<number>();
}
