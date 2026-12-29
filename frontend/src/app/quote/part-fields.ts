import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';

import { Catalogue } from '../api/models';
import { DIMENSIONS, PartForm, visibleError } from './part-form';

/** The inputs that describe a part, each with its error message. */
@Component({
  selector: 'app-part-fields',
  imports: [ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './part-fields.html',
  styleUrl: './part-fields.css',
})
export class PartFields {
  readonly form = input.required<PartForm>();
  readonly catalogue = input.required<Catalogue>();
  /** Messages from the API, keyed by control path, e.g. "dimensionsMm.length". */
  readonly apiErrors = input<ReadonlyMap<string, string>>(new Map());

  protected readonly dimensions = DIMENSIONS;

  protected errorFor(path: string): string | null {
    const control = this.form().get(path);
    return (control && visibleError(control)) ?? this.apiErrors().get(path) ?? null;
  }
}
