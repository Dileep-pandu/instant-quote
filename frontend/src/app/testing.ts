/** Shared test data, matching what the API returns for the assignment's worked example. */
import { Catalogue, PartConfig, Quote } from './api/models';

export const CATALOGUE: Catalogue = {
  materials: [
    { code: 'aluminium-6061', name: 'Aluminium 6061' },
    { code: 'pom', name: 'POM (Delrin)' },
  ],
  maxSizeMm: { length: 400, width: 400, height: 150 },
  leadTimes: [
    { code: 'economy', name: 'Economy', deliveryDays: 10 },
    { code: 'standard', name: 'Standard', deliveryDays: 5 },
    { code: 'expedited', name: 'Expedited', deliveryDays: 2 },
  ],
};

export const PART: PartConfig = {
  material: 'aluminium-6061',
  quantity: 25,
  dimensionsMm: { length: 50, width: 40, height: 20 },
};

const PRICES = {
  economy: {
    total: '304.20',
    unitPrice: '12.17',
    deliveryDate: '2027-01-08',
    adjustment: '-33.80',
  },
  standard: { total: '338.00', unitPrice: '13.52', deliveryDate: '2027-01-03', adjustment: '0.00' },
  expedited: {
    total: '507.00',
    unitPrice: '20.28',
    deliveryDate: '2026-12-31',
    adjustment: '169.00',
  },
};

export function makeQuote(overrides: Partial<Quote> = {}): Quote {
  return {
    currency: 'USD',
    options: CATALOGUE.leadTimes.map((leadTime) => {
      const { adjustment, ...price } = PRICES[leadTime.code as keyof typeof PRICES];
      return {
        ...leadTime,
        ...price,
        breakdown: [
          { code: 'parts', label: 'Parts', calculation: '12.80 × 25', amount: '320.00' },
          {
            code: 'quantity_discount',
            label: 'Quantity discount',
            calculation: '10%',
            amount: '-32.00',
          },
          { code: 'setup_fee', label: 'Setup fee', calculation: 'per order', amount: '50.00' },
          {
            code: 'lead_time',
            label: `${leadTime.name} lead time`,
            calculation: '',
            amount: adjustment,
          },
        ],
      };
    }),
    nextPriceBreak: null,
    ...overrides,
  };
}
