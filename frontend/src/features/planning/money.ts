import { z } from 'zod';
import { MAX_MONEY } from '../../components/ui/Form';

/** Form schemas and display-only helpers shared by the planning and wealth pages. */

export const positiveAmount = z
  .string()
  .min(1, 'Enter an amount.')
  .refine((v) => Number(v) > 0 && Number(v) <= MAX_MONEY, 'Enter an amount greater than 0, up to ₹1,00,00,00,000.');

/** Blank is allowed; anything typed must be a number inside the ceiling. */
export const optionalAmount = z
  .string()
  .refine((v) => v === '' || Math.abs(Number(v)) <= MAX_MONEY, 'Enter an amount up to ₹1,00,00,00,000.');

/** An empty box is not a zero balance. */
export const requiredBalance = z
  .string()
  .refine((v) => v.trim() !== '' && Math.abs(Number(v)) <= MAX_MONEY, 'Enter an amount.');

/** Presentation totals only, summed in paise so that they cannot drift. */
export function sumMoney(values: ReadonlyArray<number | string | null | undefined>): number {
  return values.reduce<number>((paise, value) => paise + Math.round(Number(value || 0) * 100), 0) / 100;
}
