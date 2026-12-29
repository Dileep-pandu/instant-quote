import { Location } from '@angular/common';
import { Injectable, inject } from '@angular/core';

import { Catalogue } from '../api/models';
import { PartDraft } from './part-form';

const DEFAULT_LEAD_TIME = 'standard';

export interface LinkedQuote {
  draft: PartDraft;
  leadTime: string;
}

/**
 * Keeps the configuration in the page's query string, so refreshing or sharing the link brings
 * it back. Prices are never stored: they are fetched again.
 */
@Injectable({ providedIn: 'root' })
export class QuoteLink {
  private readonly location = inject(Location);

  /** Whether the page was opened with a configuration in the link. */
  hasQuote(): boolean {
    return this.location.path().includes('?');
  }

  /** Reads the link. Codes that are not in the catalogue are treated as not chosen. */
  read({ materials, leadTimes }: Catalogue): LinkedQuote {
    const params = new URLSearchParams(this.location.path().split('?')[1]);
    const known = (options: { code: string }[], name: string) =>
      options.find((option) => option.code === params.get(name))?.code;
    return {
      draft: {
        material: known(materials, 'material') ?? '',
        // A new form starts at 1, but an emptied quantity stays empty after a refresh.
        quantity: this.hasQuote() ? toNumber(params.get('quantity')) : 1,
        dimensionsMm: {
          length: toNumber(params.get('length')),
          width: toNumber(params.get('width')),
          height: toNumber(params.get('height')),
        },
      },
      leadTime: known(leadTimes, 'leadTime') ?? DEFAULT_LEAD_TIME,
    };
  }

  /** Replaces the current history entry, so Back leaves the page instead of undoing edits. */
  write({ draft, leadTime }: LinkedQuote): void {
    const values = {
      material: draft.material,
      ...draft.dimensionsMm,
      quantity: draft.quantity,
      leadTime,
    };
    const params = new URLSearchParams();
    for (const [name, value] of Object.entries(values)) {
      if (value !== null && value !== '') params.set(name, String(value));
    }
    this.location.replaceState(this.location.path().split('?')[0], params.toString());
  }
}

function toNumber(text: string | null): number | null {
  const value = text?.trim() ? Number(text) : NaN;
  return Number.isFinite(value) ? value : null;
}
