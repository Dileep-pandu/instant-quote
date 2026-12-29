import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl } from '@angular/forms';

import { Catalogue } from '../api/models';
import { LeadTimeOptions } from './lead-time-options';
import { LiveQuote } from './live-quote';
import { PartFields } from './part-fields';
import { PartForm, createPartForm, toPartConfig } from './part-form';
import { PriceBreakNudge } from './price-break-nudge';
import { PriceBreakdown } from './price-breakdown';
import { QuoteLink } from './quote-link';

/** Connects the form to live pricing and shows the result. */
@Component({
  selector: 'app-quote-page',
  imports: [LeadTimeOptions, PartFields, PriceBreakNudge, PriceBreakdown],
  providers: [LiveQuote],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './quote-page.html',
  styleUrl: './quote-page.css',
})
export class QuotePage implements OnInit {
  private readonly liveQuote = inject(LiveQuote);
  private readonly link = inject(QuoteLink);
  private readonly destroyRef = inject(DestroyRef);

  readonly catalogue = input.required<Catalogue>();

  /** Built in ngOnInit because its limits come from the catalogue input. */
  protected form!: PartForm;
  protected readonly selectedLeadTime = signal('');

  protected readonly status = computed(() => this.liveQuote.state().status);
  protected readonly quote = computed(() => {
    const state = this.liveQuote.state();
    return state.status === 'ready' ? state.quote : null;
  });
  protected readonly selectedOption = computed(() =>
    this.quote()?.options.find((option) => option.code === this.selectedLeadTime()),
  );

  private readonly errors = computed(() => {
    const state = this.liveQuote.state();
    return state.status === 'failed' ? state.errors : [];
  });
  protected readonly fieldErrors = computed(
    () =>
      new Map(
        this.errors()
          .filter((error) => this.hasField(error.field))
          .map((error) => [error.field!, error.message]),
      ),
  );
  protected readonly generalError = computed(
    () => this.errors().find((error) => !this.hasField(error.field))?.message,
  );

  ngOnInit(): void {
    const { draft, leadTime } = this.link.read(this.catalogue());
    this.form = createPartForm(this.catalogue().maxSizeMm, draft);
    this.selectedLeadTime.set(leadTime);
    if (this.link.hasQuote()) {
      // Nobody is mid-typing in a link, so point out anything that is wrong with it right away.
      this.form.markAllAsTouched();
    }
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.saveLink();
      this.liveQuote.update(toPartConfig(this.form));
    });
    this.liveQuote.update(toPartConfig(this.form));
  }

  protected selectLeadTime(code: string): void {
    this.selectedLeadTime.set(code);
    this.saveLink();
  }

  protected orderQuantity(quantity: number): void {
    this.form.controls.quantity.setValue(quantity);
  }

  protected retry(): void {
    this.liveQuote.retry();
  }

  private saveLink(): void {
    this.link.write({ draft: this.form.getRawValue(), leadTime: this.selectedLeadTime() });
  }

  /** Anything without an input of its own is shown as a general error, never swallowed. */
  private hasField(path: string | null): boolean {
    return path !== null && this.form.get(path) instanceof FormControl;
  }
}
