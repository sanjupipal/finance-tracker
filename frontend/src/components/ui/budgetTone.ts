/** The one budget colour rule (DESIGN_SYSTEM.md section 1): under 80, 80 to 99, 100 and over. */
export function budgetTone(percentage: number): 'positive' | 'warning' | 'negative' {
  if (percentage >= 100) return 'negative';
  return percentage >= 80 ? 'warning' : 'positive';
}
