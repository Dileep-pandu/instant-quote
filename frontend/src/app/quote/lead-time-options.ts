import { CurrencyPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';

import { LeadTime, Quote } from '../api/models';

/**
 * The lead times side by side. The cards stay in place without a quote, showing dashes for
 * prices, so the page does not jump while the customer types.
 */
@Component({
  selector: 'app-lead-time-options',
  imports: [CurrencyPipe, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './lead-time-options.html',
  styleUrl: './lead-time-options.css',
})
export class LeadTimeOptions {
  readonly leadTimes = input.required<LeadTime[]>();
  readonly quote = input<Quote | null>(null);
  readonly selected = model.required<string>();

  protected readonly cards = computed(() =>
    this.leadTimes().map((leadTime) => ({
      leadTime,
      price: this.quote()?.options.find((option) => option.code === leadTime.code),
    })),
  );
}
