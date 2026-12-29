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
import { PriceBreakdown } from './price-breakdown';

/** Connects the form to live pricing and shows the result. */
@Component({
  selector: 'app-quote-page',
  imports: [LeadTimeOptions, PartFields, PriceBreakdown],
  providers: [LiveQuote],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './quote-page.html',
  styleUrl: './quote-page.css',
})
export class QuotePage implements OnInit {
  private readonly liveQuote = inject(LiveQuote);
  private readonly destroyRef = inject(DestroyRef);

  readonly catalogue = input.required<Catalogue>();

  /** Built in ngOnInit because its limits come from the catalogue input. */
  protected form!: PartForm;
  protected readonly selectedLeadTime = signal('standard');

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
    this.form = createPartForm(this.catalogue().maxSizeMm, {
      material: '',
      quantity: 1,
      dimensionsMm: { length: null, width: null, height: null },
    });
    this.form.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.liveQuote.update(toPartConfig(this.form)));
  }

  protected retry(): void {
    this.liveQuote.retry();
  }

  /** Anything without an input of its own is shown as a general error, never swallowed. */
  private hasField(path: string | null): boolean {
    return path !== null && this.form.get(path) instanceof FormControl;
  }
}
