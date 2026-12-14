import { CLEAR_CREEK_GSE_AMI_2026 } from "@/data/incomeLimits";
import type { LookupStatus, ResolvedParcel } from "./lookups/types";
import { LOAN_PROGRAMS } from "./loanPrograms";
import { roundCents } from "./money";
import type { LoanProgramId } from "./types";
import {
  DEFAULT_WINDSTORM_RATE_PER_THOUSAND,
  HOMEOWNERS_RATE_PER_THOUSAND,
} from "./windstorm";
import {
  DEFAULT_ELECTRICITY_RATE_PER_KWH,
  DEFAULT_GAS_CCF_PER_MONTH,
  DEFAULT_INTERNET_MONTHLY,
  DEFAULT_LIVING_SQFT,
  DEFAULT_PGA_PER_CCF,
} from "./householdUtilities";

/**
 * Starting assumptions.
 *
 * Every one of these is editable in the UI. They are chosen to be realistic for
 * a first-time buyer in Clear Creek ISD in late 2026 rather than flattering,
 * since a calculator that starts optimistic just moves the disappointment
 * later.
 */

export interface CalculatorState {
  // --- The house ---------------------------------------------------------
  addressQuery: string;
  resolvedParcel: ResolvedParcel | null;
  lookupStatus: LookupStatus;
  lookupError: string | null;
  purchasePrice: number;
  locationId: string;
  utilityDistrictId: string;
  /** Overrides the preset utility district rate, per $100 of value. */
  manualUtilityRatePer100: number | null;
  /** Per-code rate overrides when a parcel unit is missing from the county roll. */
  unknownRateOverrides: Record<string, number>;
  claimHomestead: boolean;
  /**
   * HOA is not in the CAD record. Unknown uses a location-typical estimate;
   * none is $0; known is the listing amount in annualHoaDues.
   */
  hoaCertainty: "unknown" | "none" | "known";
  annualHoaDues: number;
  /** Homeowners premium expressed per $1,000 of dwelling coverage. */
  insuranceRatePerThousand: number;
  /**
   * Separate windstorm premium per $1,000 of dwelling coverage. Applies only
   * inside the designated catastrophe area, which in this district means the
   * Galveston County half plus the part of Seabrook east of Highway 146.
   */
  windstormRatePerThousand: number;
  /**
   * Whether a separate windstorm policy is being assumed. Defaults from the
   * location or the parcel, and stays overridable, because for a Seabrook or
   * Pasadena address eligibility turns on the exact street rather than the
   * city and the buyer may know the answer when the calculator cannot.
   */
  separateWindstormPolicy: boolean;
  /**
   * True while `separateWindstormPolicy` is the calculator's own conservative
   * guess rather than something derived or confirmed, so the UI can ask.
   */
  windstormUncertain: boolean;
  inFloodZone: boolean;
  annualFloodInsurance: number;
  isNewConstruction: boolean;
  /** Tax appraised value, when it differs from the purchase price. */
  taxAppraisedValueOverride: number | null;
  /**
   * Bill the tax at the purchase price rather than the appraisal roll.
   *
   * Deliberately the intent and not a copied value: the roll is what will be
   * billed this year, but a buyer who wants the post-reassessment figure wants
   * it to track whatever price they end up at. Storing the price itself left a
   * stale number behind after any renegotiation and destroyed the roll value.
   */
  taxOnPurchasePrice: boolean;
  pidAnnualAssessment: number;
  monthlyMudUtility: number;

  // --- Running the house ---------------------------------------------------
  // Estimated separately from the payment and never folded into it: a lender
  // counts none of this, and mixing it in would corrupt DTI and escrow.
  /** Living area, which drives the electricity estimate. From the listing. */
  livingSqFt: number;
  electricityRatePerKwh: number;
  hasNaturalGas: boolean;
  /**
   * Average monthly gas usage in Ccf. The CenterPoint tariff is applied to it
   * rather than a flat bill being assumed, so the fixed customer charge stays
   * separate from usage and the summer figure comes out right.
   */
  gasCcfPerMonth: number;
  /** Purchased Gas Adjustment per Ccf: the pass-through cost of the gas. */
  gasPgaPerCcf: number;
  monthlyInternet: number;

  // --- You ---------------------------------------------------------------
  annualIncome: number;
  annualHouseholdIncome: number;
  householdSize: number;
  creditScore: number;
  monthlyDebtPayments: number;
  cashAvailable: number;
  firstTimeBuyer: boolean;
  isVeteran: boolean;
  vaFundingFeeExempt: boolean;
  /** Subsequent VA use raises the zero/low-down-payment funding fee. */
  vaHasUsedLoanBefore: boolean;
  /** Remaining entitlement can limit zero-down borrowing even with a COE. */
  vaHasFullEntitlement: boolean;
  texasHeroProfession: boolean;

  // --- The loan ----------------------------------------------------------
  programId: LoanProgramId;
  interestRate: number;
  termYears: number;
  downPaymentFraction: number;
  mortgageInsuranceRateOverride: number | null;
  discountPoints: number;
  extraMonthlyPrincipal: number;

  // --- Help --------------------------------------------------------------
  selectedAssistanceIds: string[];
  /** Unverified programs the buyer has confirmed are open, with current terms. */
  confirmedAssistanceIds: string[];
  sellerConcessions: number;
  lenderCredit: number;
  giftFunds: number;
  /**
   * When true, the detail panel uses programId + selectedAssistanceIds instead
   * of the auto-ranked answer card. Auto cards still show the engine picks.
   */
  manualOverride: boolean;

  // --- Assumptions -------------------------------------------------------
  annualAppreciationRate: number;
  annualExpenseGrowthRate: number;
  horizonYears: number;
  /** ISO date string for the assumed closing date. */
  closingDateIso: string;
  /** County-level GSE AMI; property-tract confirmation is separate. */
  areaMedianIncome: number | null;
  areaMedianIncomeConfirmed: boolean;
  /** USDA adjusted annual household income after eligible deductions. */
  usdaAdjustedAnnualIncome: number | null;
  /** Whether the address has been confirmed on the USDA eligibility map. */
  usdaAddressConfirmed: boolean | null;
  marginalTaxRate: number;
}

export type UpdateState = <K extends keyof CalculatorState>(
  key: K,
  value: CalculatorState[K],
) => void;

/**
 * localStorage key for `usePersistentState`. Bump the suffix when the stored
 * shape cannot be repaired by spreading `DEFAULT_STATE` over the parsed JSON.
 */
export const STORAGE_KEY = "ccisd-mortgage-calculator-v1";

/**
 * Repairs state read back out of localStorage.
 *
 * The stored object is merged over the defaults, so a value written by an older
 * build survives across upgrades — which is the point, and also the hazard.
 * `programId` indexes straight into the loan-program table, so a stored id that
 * no longer names a program (renamed, retired, or hand-edited) made
 * `buildCalculatorInputs` read `defaultDownPaymentFraction` off `undefined` and
 * take the whole page down with it. The calculator *is* the page, so there was
 * no route back except clearing site data by hand.
 *
 * Only fields that index into a table need checking. Unknown assistance ids are
 * already matched against the programme list and ignored, and an unknown
 * `locationId` resolves to the first preset.
 */
export function reviveState(stored: CalculatorState): CalculatorState {
  const revived = {
    ...DEFAULT_STATE,
    ...stored,
    selectedAssistanceIds: stored.selectedAssistanceIds ?? [],
    confirmedAssistanceIds: stored.confirmedAssistanceIds ?? [],
    unknownRateOverrides: stored.unknownRateOverrides ?? {},
    vaHasUsedLoanBefore: stored.vaHasUsedLoanBefore ?? false,
    vaHasFullEntitlement: stored.vaHasFullEntitlement ?? true,
    areaMedianIncomeConfirmed: stored.areaMedianIncomeConfirmed ?? false,
    usdaAdjustedAnnualIncome: stored.usdaAdjustedAnnualIncome ?? null,
  };
  // The default closing date is a rolling "45 days out", so a date saved by an
  // older session is not a user choice that should survive — once it is in the
  // past it silently freezes prepaid interest and the tax escrow deposit on a
  // day that already happened. Refresh it; the date input lets a buyer pin a
  // real contract date, and future dates are left alone.
  if (revived.closingDateIso < localTodayIso()) {
    revived.closingDateIso = defaultClosingDate();
  }
  if (LOAN_PROGRAMS[revived.programId] != null) return revived;
  return { ...revived, programId: DEFAULT_STATE.programId };
}

/**
 * Homeowners insurance is written against dwelling coverage, typically about
 * 78% of purchase price, not the full listing price.
 *
 * The rate itself depends on wind exposure and is set per location from
 * `HOMEOWNERS_RATE_PER_THOUSAND` in windstorm.ts, because a policy that
 * excludes wind and hail is a narrower policy and costs less. This constant is
 * only the starting value for the default location.
 *
 * Verify with an actual quote. The spread between carriers on this coast is
 * wider than almost anywhere in the country.
 */
export const DEFAULT_INSURANCE_RATE_PER_THOUSAND =
  HOMEOWNERS_RATE_PER_THOUSAND.designated;

/** Typical dwelling coverage as a fraction of purchase price. */
export const DWELLING_COVERAGE_FRACTION = 0.78;

export function estimateHomeownersInsurance(
  purchasePrice: number,
  ratePerThousand: number,
): number {
  return roundCents(
    ((purchasePrice * DWELLING_COVERAGE_FRACTION) / 1_000) * ratePerThousand,
  );
}

/** Typical monthly utility-district water/sewer bill when a parcel is in one. */
export const DEFAULT_MUD_UTILITY_MONTHLY = 95;

/**
 * Freddie Mac Primary Mortgage Market Survey, published December 10, 2026:
 * 30-year fixed averaged 7.23%, 15-year fixed averaged 6.51%.
 * https://www.freddiemac.com/pmms/pmms_archives
 */
export const PMMS_30_YEAR = 0.0723;
export const PMMS_15_YEAR = 0.0651;
export const PMMS_AS_OF = "December 10, 2026";

/**
 * Local YYYY-MM-DD helpers, so a closing near midnight never drifts a day
 * the way an ISO/UTC round trip does.
 */
function localDateIso(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function localTodayIso(): string {
  return localDateIso(new Date());
}

/**
 * Texas contracts typically close 30–45 days out; assistance and government
 * loans run the long end of that. Forty-five days also keeps the assumed
 * closing in a different tax situation than "today", which keeps the prepaid
 * lines honest instead of coincidentally matching today's calendar.
 */
export function defaultClosingDate(): string {
  const date = new Date();
  date.setDate(date.getDate() + 45);
  return localDateIso(date);
}

export const DEFAULT_STATE: CalculatorState = {
  addressQuery: "",
  resolvedParcel: null,
  lookupStatus: "idle",
  lookupError: null,
  purchasePrice: 400_000,
  locationId: "league-city",
  utilityDistrictId: "none",
  manualUtilityRatePer100: null,
  unknownRateOverrides: {},
  claimHomestead: true,
  hoaCertainty: "unknown",
  annualHoaDues: 0,
  insuranceRatePerThousand: DEFAULT_INSURANCE_RATE_PER_THOUSAND,
  windstormRatePerThousand: DEFAULT_WINDSTORM_RATE_PER_THOUSAND,
  // The default location is League City, which is in the designated area.
  separateWindstormPolicy: true,
  windstormUncertain: false,
  inFloodZone: false,
  annualFloodInsurance: 0,
  isNewConstruction: false,
  taxAppraisedValueOverride: null,
  taxOnPurchasePrice: false,
  pidAnnualAssessment: 0,
  monthlyMudUtility: 0,

  livingSqFt: DEFAULT_LIVING_SQFT,
  electricityRatePerKwh: DEFAULT_ELECTRICITY_RATE_PER_KWH,
  // Most homes in this district are all-electric, so gas is off until said.
  hasNaturalGas: false,
  gasCcfPerMonth: DEFAULT_GAS_CCF_PER_MONTH,
  gasPgaPerCcf: DEFAULT_PGA_PER_CCF,
  monthlyInternet: DEFAULT_INTERNET_MONTHLY,

  annualIncome: 110_000,
  annualHouseholdIncome: 110_000,
  householdSize: 2,
  creditScore: 740,
  monthlyDebtPayments: 550,
  cashAvailable: 30_000,
  firstTimeBuyer: true,
  isVeteran: false,
  vaFundingFeeExempt: false,
  vaHasUsedLoanBefore: false,
  vaHasFullEntitlement: true,
  texasHeroProfession: false,

  programId: "conv-97",
  interestRate: PMMS_30_YEAR,
  termYears: 30,
  downPaymentFraction: 0.03,
  mortgageInsuranceRateOverride: null,
  discountPoints: 0,
  extraMonthlyPrincipal: 0,

  selectedAssistanceIds: [],
  confirmedAssistanceIds: [],
  sellerConcessions: 0,
  lenderCredit: 0,
  giftFunds: 0,
  manualOverride: false,

  annualAppreciationRate: 0.03,
  annualExpenseGrowthRate: 0.04,
  horizonYears: 7,
  closingDateIso: defaultClosingDate(),
  areaMedianIncome: CLEAR_CREEK_GSE_AMI_2026,
  areaMedianIncomeConfirmed: false,
  usdaAdjustedAnnualIncome: null,
  usdaAddressConfirmed: null,
  marginalTaxRate: 0.22,
};
