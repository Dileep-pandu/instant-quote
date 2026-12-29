import { AbstractControl, FormControl, FormGroup, ValidationErrors } from '@angular/forms';

import { Dimensions, PartConfig } from '../api/models';

export type Dimension = keyof Dimensions;

export const DIMENSIONS: readonly { key: Dimension; label: string }[] = [
  { key: 'length', label: 'Length' },
  { key: 'width', label: 'Width' },
  { key: 'height', label: 'Height' },
];

/** What the form starts with. Numbers are null while their input is empty. */
export interface PartDraft {
  material: string;
  quantity: number | null;
  dimensionsMm: Record<Dimension, number | null>;
}

/** Controls are nested and named like the API request, so API error paths match control paths. */
export type PartForm = FormGroup<{
  material: FormControl<string>;
  dimensionsMm: FormGroup<Record<Dimension, FormControl<number | null>>>;
  quantity: FormControl<number | null>;
}>;

/**
 * These validators give quick feedback on obvious mistakes, using limits from the catalogue.
 * The API validates everything again and stays the authority on what can be quoted.
 */
export function createPartForm(maxSize: Dimensions, draft: PartDraft): PartForm {
  const dimension = (key: Dimension, label: string) =>
    new FormControl(draft.dimensionsMm[key], dimensionValidator(label, maxSize[key]));
  return new FormGroup({
    material: new FormControl(draft.material, {
      nonNullable: true,
      validators: materialValidator,
    }),
    dimensionsMm: new FormGroup({
      length: dimension('length', 'Length'),
      width: dimension('width', 'Width'),
      height: dimension('height', 'Height'),
    }),
    quantity: new FormControl(draft.quantity, quantityValidator),
  });
}

/** The part to price, or null while the form is not valid. */
export function toPartConfig(form: PartForm): PartConfig | null {
  return form.valid ? (form.getRawValue() as PartConfig) : null;
}

/** The message to show for a control now, or null. */
export function visibleError(control: AbstractControl): string | null {
  // More typing cannot fix a value that is too large, so say so at once. Other problems may just
  // mean the customer is still typing ("0" on the way to "0.5"), so wait until they leave.
  if (control.dirty && control.hasError('tooLarge')) {
    return control.getError('tooLarge');
  }
  if (!control.touched || !control.errors) {
    return null;
  }
  return Object.values<string>(control.errors)[0];
}

function materialValidator({ value }: AbstractControl<string>): ValidationErrors | null {
  return value ? null : { required: 'Choose a material.' };
}

function dimensionValidator(label: string, max: number) {
  return ({ value }: AbstractControl<number | null>): ValidationErrors | null => {
    if (value === null) return { required: `Enter the ${label.toLowerCase()} in mm.` };
    if (value <= 0) return { notPositive: `${label} must be greater than 0.` };
    if (value > max) return { tooLarge: `${label} must be at most ${max} mm.` };
    return null;
  };
}

function quantityValidator({ value }: AbstractControl<number | null>): ValidationErrors | null {
  if (value === null) return { required: 'Enter a quantity.' };
  if (value <= 0) return { notPositive: 'Quantity must be greater than 0.' };
  if (!Number.isInteger(value)) return { notWhole: 'Quantity must be a whole number.' };
  return null;
}
