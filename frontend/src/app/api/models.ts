/** The API contract. Money arrives as decimal strings and is only ever displayed, never computed. */

export interface Dimensions {
  length: number;
  width: number;
  height: number;
}

export interface Material {
  code: string;
  name: string;
}

export interface LeadTime {
  code: string;
  name: string;
  deliveryDays: number;
}

export interface Catalogue {
  materials: Material[];
  maxSizeMm: Dimensions;
  leadTimes: LeadTime[];
}

export interface PartConfig {
  material: string;
  quantity: number;
  dimensionsMm: Dimensions;
}

export interface BreakdownLine {
  code: string;
  label: string;
  calculation: string;
  amount: string;
}

export interface LeadTimeOption extends LeadTime {
  deliveryDate: string;
  total: string;
  unitPrice: string;
  breakdown: BreakdownLine[];
}

export interface PriceBreak {
  quantity: number;
  discountPercent: number;
  perPartCost: string;
}

export interface Quote {
  currency: string;
  options: LeadTimeOption[];
  nextPriceBreak: PriceBreak | null;
}

export interface ApiError {
  /** Path of the field at fault, e.g. "dimensionsMm.length", or null for a general failure. */
  field: string | null;
  code: string;
  message: string;
}
