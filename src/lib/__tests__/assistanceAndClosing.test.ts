import { describe, expect, it } from "vitest";
import { ASSISTANCE_PROGRAMS } from "@/data/assistancePrograms";
import { computeAward } from "@/lib/assistance";
import {
  buildCalculatorInputs,
  buildScenarioOptions,
} from "@/lib/buildFromState";
import { buildScenario } from "@/lib/scenario";
import { DEFAULT_STATE } from "@/lib/defaults";
import {
  DEFAULT_CLOSING_COST_ASSUMPTIONS,
  buyerShareOfCurrentYearTaxes,
  initialTaxEscrowDeposit,
  texasOwnersTitlePremium,
} from "@/lib/closingCosts";
import { estimateHomeownersInsurance } from "@/lib/defaults";

describe("Mortgage Credit Certificate", () => {
  it("does not clip a 15% Texas MCC at the $2,000 IRC cap", () => {
    const mcc = ASSISTANCE_PROGRAMS.find((program) => program.id === "tsahc-mcc");
    expect(mcc).toBeDefined();
    expect(mcc!.taxCreditRate).toBe(0.15);
    expect(mcc!.taxCreditAnnualCap).toBeNull();

    const award = computeAward({
      program: mcc!,
      purchasePrice: 400_000,
      loanAmount: 300_000,
      annualInterestAtOrigination: 300_000 * 0.065,
    });

    expect(award.annualTaxCredit).toBeCloseTo(2_925, 0);
    expect(award.annualTaxCredit).toBeGreaterThan(2_000);
  });
});

describe("Texas title premium", () => {
  it("uses the promulgated Basic Rate between $100,000 and $1,000,000", () => {
    expect(texasOwnersTitlePremium(400_000)).toBe(2_262);
  });

  it("prices the simultaneous lender policy at the Rule R-5 $100", () => {
    expect(DEFAULT_CLOSING_COST_ASSUMPTIONS.lendersTitlePolicyFee).toBe(100);
  });
});

describe("seller tax proration and initial escrow deposit", () => {
  const annual = 12_000;
  const monthly = 1_000;

  it("charges the buyer nothing toward last year's bill on a spring closing", () => {
    expect(
      buyerShareOfCurrentYearTaxes(new Date("2027-04-15T12:00:00"), annual),
    ).toBe(0);
  });

  it("credits the seller and charges only owned days on an October–December closing", () => {
    // Nov 28 closing → 33 owned days of a 365-day year.
    expect(
      buyerShareOfCurrentYearTaxes(new Date("2026-11-28T12:00:00"), annual),
    ).toBeCloseTo((annual * 33) / 365, 2);
    // Dec 5 closing → 26 owned days.
    expect(
      buyerShareOfCurrentYearTaxes(new Date("2026-12-05T12:00:00"), annual),
    ).toBeCloseTo((annual * 26) / 365, 2);
  });

  it("sizes the escrow deposit as bill plus cushion minus payments collected by October", () => {
    // Feb closing: first payment Mar, 8 payments through Oct → 12k + 2k − 8k.
    expect(
      initialTaxEscrowDeposit(new Date("2027-02-28T12:00:00"), annual, 2),
    ).toBe(6_000);
    // Jul closing: payments Aug–Oct = 3 → 14k − 3k.
    expect(
      initialTaxEscrowDeposit(new Date("2027-07-15T12:00:00"), annual, 2),
    ).toBe(11_000);
    // Nov closing targets next year's bill: payments Dec–Oct = 11 → 3k.
    expect(
      initialTaxEscrowDeposit(new Date("2026-11-28T12:00:00"), annual, 2),
    ).toBe(3_000);
    // Sep closing: one payment (Oct) → nearly the whole bill.
    expect(
      initialTaxEscrowDeposit(new Date("2027-09-20T12:00:00"), annual, 2),
    ).toBe(13_000);
  });

  it("never charges an escrow deposit without a bill to escrow", () => {
    expect(initialTaxEscrowDeposit(new Date("2027-06-01T12:00:00"), 0, 2)).toBe(0);
  });
});

describe("scenario cash uses the new tax lines", () => {
  it("splits the prepaid tax cash into share plus deposit for a late-year closing", () => {
    const state = {
      ...DEFAULT_STATE,
      purchasePrice: 250_000,
      closingDateIso: "2026-11-28",
    };
    const cc = buildScenario(
      buildCalculatorInputs(state),
      buildScenarioOptions(state),
    ).closingCosts;
    expect(cc.buyerCurrentYearTaxShare).toBeGreaterThan(0);
    expect(cc.taxEscrowDeposit).toBeGreaterThan(0);
    expect(cc.upfrontTaxFactor).toBeGreaterThan(0);
    expect(cc.upfrontTaxFactor).toBeLessThan(14 / 12);
  });
});

describe("homeowners insurance default", () => {
  it("is written against dwelling coverage rather than purchase price", () => {
    const dwellingBased = estimateHomeownersInsurance(400_000, 9.5);
    const wholeHouse = ((400_000 / 1_000) * 9.5);
    expect(dwellingBased).toBeCloseTo(2_964, 0);
    expect(dwellingBased).toBeLessThan(wholeHouse);
  });
});

describe("2026 assistance facts", () => {
  it("models Houston HAP, Harris County DAP, TDHCA and TSAHC at the refreshed figures", () => {
    const houston = ASSISTANCE_PROGRAMS.find((p) => p.id === "houston-hap")!;
    const county = ASSISTANCE_PROGRAMS.find(
      (p) => p.id === "harris-county-dap",
    )!;
    const tdhca = ASSISTANCE_PROGRAMS.find(
      (p) => p.id === "tdhca-my-first-texas-home",
    )!;
    const tsahc = ASSISTANCE_PROGRAMS.find(
      (p) => p.id === "tsahc-home-sweet-texas",
    )!;
    const seth = ASSISTANCE_PROGRAMS.find((p) => p.id === "seth-5-star")!;

    expect(houston.benefitValue).toBe(75_000);
    expect(houston.status).toBe("closed");
    expect(county.benefitValue).toBe(40_000);
    expect(county.status).toBe("waitlist");
    expect(tdhca.eligibility.maxHouseholdIncome).toBe(104_000);
    expect(tdhca.eligibility.maxHouseholdIncomeHouseholdsOf3OrMore).toBe(119_600);
    expect(tdhca.eligibility.maxPurchasePrice).toBe(566_354);
    expect(tsahc.kind).toBe("forgivable-second");
    expect(tsahc.ratePremium).toEqual({ government: 0.005, conventional: 0.0075 });
    expect(tsahc.eligibility.compatibleLoanPrograms).toContain("hfa-preferred");
    expect(tsahc.eligibility.compatibleLoanPrograms).toContain("hfa-advantage");
    expect(tsahc.eligibility.compatibleLoanPrograms).not.toContain("conv-97");
    expect(seth.kind).toBe("forgivable-second");
    expect(seth.ratePremium).toBeNull();
    expect(
      ASSISTANCE_PROGRAMS.some((program) => /wells fargo/i.test(program.name)),
    ).toBe(false);
  });

  it("scopes local programmes to the government that actually administers them", () => {
    const houston = ASSISTANCE_PROGRAMS.find((p) => p.id === "houston-hap")!;
    const harris = ASSISTANCE_PROGRAMS.find((p) => p.id === "harris-county-dap")!;

    // Houston's award is city-limits only.
    expect(houston.eligibility.eligibleLocationIds).toEqual([
      "houston-clear-lake",
    ]);

    // The official county programme is unincorporated-Harris only, and reaches
    // neither Houston nor the Galveston County side of the district.
    const harrisIds = harris.eligibility.eligibleLocationIds!;
    expect(harrisIds).toEqual([
      "unincorporated-harris",
      "unincorporated-harris-mud",
    ]);
    expect(harrisIds).not.toContain("houston-clear-lake");
    for (const galveston of [
      "league-city",
      "kemah",
      "clear-lake-shores",
      "unincorporated-galveston",
    ]) {
      expect(harrisIds).not.toContain(galveston);
    }
  });

  it("carries no unscoped local programme that would leak across the county line", () => {
    for (const program of ASSISTANCE_PROGRAMS) {
      if (!/city of|county/i.test(program.administrator)) continue;
      // A local government programme with no location scope would be offered
      // on every address in the district, including the other county's.
      expect(program.eligibility.eligibleLocationIds).not.toBeNull();
    }
  });
});

describe("seller concessions and lender credits pay costs only", () => {
  it("never lets an oversized concession reach the down payment", () => {
    const state = {
      ...DEFAULT_STATE,
      purchasePrice: 250_000,
      programId: "fha" as const,
      sellerConcessions: 40_000,
      lenderCredit: 0,
    };
    const scenario = buildScenario(
      buildCalculatorInputs(state),
      buildScenarioOptions(state),
    );
    expect(scenario.cashToClose.sellerConcessions).toBeLessThanOrEqual(
      scenario.closingCosts.grandTotal,
    );
    expect(scenario.cashToClose.netCashDue).toBeGreaterThanOrEqual(
      scenario.cashToClose.downPayment,
    );
    expect(scenario.warnings.join(" ")).toContain("nothing left to cover");
  });

  it("applies the lender credit before the seller concession", () => {
    const state = {
      ...DEFAULT_STATE,
      purchasePrice: 250_000,
      programId: "fha" as const,
      sellerConcessions: 5_000,
      lenderCredit: 50_000,
    };
    const scenario = buildScenario(
      buildCalculatorInputs(state),
      buildScenarioOptions(state),
    );
    expect(scenario.cashToClose.lenderCredit).toBeLessThanOrEqual(
      scenario.closingCosts.grandTotal,
    );
    expect(scenario.cashToClose.sellerConcessions).toBe(0);
    expect(scenario.cashToClose.netCashDue).toBeGreaterThanOrEqual(
      scenario.cashToClose.downPayment,
    );
  });
});
