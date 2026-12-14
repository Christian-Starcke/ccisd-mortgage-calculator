/**
 * 2026 income limits used for preliminary loan screening.
 *
 * GSE AMI: Freddie Mac 2026 AMI Counties by State. Harris (FIPS 48201) and
 * Galveston (FIPS 48167) both fall in the Houston-The Woodlands-Sugar Land
 * baseline at $105,100. Final HomeReady/Home Possible eligibility is
 * property-tract-specific.
 * https://sf.freddiemac.com/docs/xlsx/2026-mfi-cnty-ami-counties-by-state.xlsx
 */
export const CLEAR_CREEK_GSE_AMI_2026 = 105_100;

/**
 * USDA HB-1-3555 Appendix 5, FY2026, effective July 13, 2026 (PN 657).
 * Houston-The Woodlands-Sugar Land HUD Metro FMR Area moderate-income limits.
 * No part of Clear Creek ISD is currently USDA-eligible; these limits are kept
 * so the unavailable comparison screens the actual rule rather than an AMI
 * percentage.
 * https://www.rd.usda.gov/sites/default/files/rd-grhlimitmap.pdf
 */
export const USDA_MODERATE_INCOME_LIMITS_FY2026 = {
  households1To4: 122_800,
  households5To8: 162_100,
  /** Eight percent of the four-person limit for each person above eight. */
  additionalPersonAbove8: 9_824,
  sourceUrl: "https://www.rd.usda.gov/sites/default/files/rd-grhlimitmap.pdf",
} as const;

export function usdaModerateIncomeLimit(householdSize: number): number | null {
  if (!Number.isInteger(householdSize) || householdSize < 1) return null;
  if (householdSize <= 4) return USDA_MODERATE_INCOME_LIMITS_FY2026.households1To4;
  if (householdSize <= 8) return USDA_MODERATE_INCOME_LIMITS_FY2026.households5To8;
  return (
    USDA_MODERATE_INCOME_LIMITS_FY2026.households5To8 +
    (householdSize - 8) * USDA_MODERATE_INCOME_LIMITS_FY2026.additionalPersonAbove8
  );
}
