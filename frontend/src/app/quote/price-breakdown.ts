import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { LeadTimeOption } from '../api/models';

@Component({
  selector: 'app-price-breakdown',
  imports: [CurrencyPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <table>
      <caption>
        {{
          option().name
        }}
        price breakdown
      </caption>
      <tbody>
        @for (line of option().breakdown; track line.code) {
          <tr>
            <th scope="row">
              {{ line.label }} <span class="calculation">{{ line.calculation }}</span>
            </th>
            <td>{{ line.amount | currency: currency() }}</td>
          </tr>
        }
      </tbody>
      <tfoot>
        <tr>
          <th scope="row">Total</th>
          <td>{{ option().total | currency: currency() }}</td>
        </tr>
      </tfoot>
    </table>
  `,
  styles: `
    table {
      width: 100%;
      border-collapse: collapse;
    }
    caption {
      text-align: left;
      font-weight: 600;
      margin-bottom: 0.5rem;
    }
    th,
    td {
      padding: 0.5rem 0;
      border-bottom: 1px solid var(--border);
      text-align: left;
      font-weight: 400;
    }
    td {
      text-align: right;
      font-variant-numeric: tabular-nums;
    }
    .calculation {
      color: var(--muted);
      font-size: 0.875rem;
      margin-left: 0.25rem;
    }
    tfoot th,
    tfoot td {
      border: 0;
      font-weight: 700;
    }
  `,
})
export class PriceBreakdown {
  readonly option = input.required<LeadTimeOption>();
  readonly currency = input.required<string>();
}
