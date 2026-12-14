import { describe, expect, it } from "vitest";
import {
  DEFAULT_STATE,
  reviveState,
  type CalculatorState,
} from "@/lib/defaults";
import { buildCalculatorInputs, buildScenarioOptions } from "@/lib/buildFromState";
import { buildScenario } from "@/lib/scenario";
import {
  LOAN_PROGRAMS,
  checkEligibility,
  resolveUpfrontFeeRate,
} from "@/lib/loanPrograms";
import { usdaModerateIncomeLimit } from "@/data/incomeLimits";
import { parseAddressQuery } from "@/lib/lookups/addressParse";
import type { LoanProgramId } from "@/lib/types";

function stateWith(overrides: Partial<CalculatorState> = {}): CalculatorState {
  return {
    ...DEFAULT_STATE,
    annualIncome: 90_000,
    annualHouseholdIncome: 90_000,
    ...overrides,
  };
}

function scenarioFor(state: CalculatorState, programId?: LoanProgramId) {
  return buildScenario(
    buildCalculatorInputs(state, programId),
    buildScenarioOptions(state),
  );
}

function eligibilityFor(state: CalculatorState, programId: LoanProgramId) {
  const inputs = buildCalculatorInputs(state, programId);
  const scenario = buildScenario(inputs, buildScenarioOptions(state));
  return checkEligibility({
    program: scenario.program,
    buyer: inputs.buyer,
    property: inputs.property,
    areaMedianIncome: state.areaMedianIncomeConfirmed
      ? state.areaMedianIncome
      : null,
    usdaAdjustedAnnualIncome: state.usdaAdjustedAnnualIncome,
    usdaAddressConfirmed: state.usdaAddressConfirmed,
    loanAmount: scenario.baseLoanAmount,
  });
}

describe("GSE income screening", () => {
  it("uses borrower income rather than unrelated household members", () => {
    const state = stateWith({
      annualIncome: 80_000,
      annualHouseholdIncome: 180_000,
      areaMedianIncomeConfirmed: true,
    });
    expect(eligibilityFor(state, "homeready").status).not.toBe("ineligible");
    expect(
      eligibilityFor({ ...state, annualIncome: 90_000 }, "home-possible")
        .status,
    ).toBe("ineligible");
  });

  it("requires property-tract AMI confirmation for a final response", () => {
    const finding = eligibilityFor(
      stateWith({ areaMedianIncomeConfirmed: false }),
      "homeready",
    );
    expect(finding.status).toBe("needs-check");
    expect(finding.checks.join(" ")).toMatch(/80% of area median income/i);
  });
});

describe("USDA FY2026 screening", () => {
  it("uses the published household-size table, including above eight", () => {
    expect(usdaModerateIncomeLimit(1)).toBe(122_800);
    expect(usdaModerateIncomeLimit(4)).toBe(122_800);
    expect(usdaModerateIncomeLimit(5)).toBe(162_100);
    expect(usdaModerateIncomeLimit(8)).toBe(162_100);
    expect(usdaModerateIncomeLimit(9)).toBe(171_924);
    expect(usdaModerateIncomeLimit(0)).toBeNull();
  });

  it("does not treat gross household income as adjusted income", () => {
    const finding = eligibilityFor(
      stateWith({
        usdaAddressConfirmed: true,
        usdaAdjustedAnnualIncome: null,
        annualHouseholdIncome: 150_000,
      }),
      "usda",
    );
    expect(finding.status).toBe("needs-check");
    expect(finding.checks.join(" ")).toMatch(/adjusted annual household income/i);
    expect(finding.checks.join(" ")).toContain("$122,800");
  });

  it("accepts confirmed adjusted income within the limit", () => {
    expect(
      eligibilityFor(
        stateWith({
          usdaAddressConfirmed: true,
          usdaAdjustedAnnualIncome: 122_800,
        }),
        "usda",
      ).status,
    ).toBe("eligible");
  });

  it("rejects adjusted income above the household-size limit", () => {
    expect(
      eligibilityFor(
        stateWith({
          usdaAddressConfirmed: true,
          usdaAdjustedAnnualIncome: 122_801,
        }),
        "usda",
      ).status,
    ).toBe("ineligible");
  });

  it("uses the standard 41% affordability guideline, not 46%", () => {
    expect(
      scenarioFor(stateWith({ programId: "usda" })).dti.guidelineMax,
    ).toBe(0.41);
  });
});

describe("VA funding fee and entitlement", () => {
  function fee(
    downPaymentFraction: number,
    subsequentUse: boolean,
    exempt = false,
  ) {
    const buyer = buildCalculatorInputs(
      stateWith({
        isVeteran: true,
        vaHasUsedLoanBefore: subsequentUse,
        vaFundingFeeExempt: exempt,
      }),
    ).buyer;
    return resolveUpfrontFeeRate(LOAN_PROGRAMS.va, {
      buyer,
      downPaymentFraction,
    });
  }

  it("prices first and subsequent use below 5% down", () => {
    expect(fee(0, false)).toBe(0.0215);
    expect(fee(0, true)).toBe(0.033);
    expect(fee(0.0499, true)).toBe(0.033);
  });

  it("uses the official 5% and 10% tiers for either use", () => {
    expect(fee(0.05, false)).toBe(0.015);
    expect(fee(0.05, true)).toBe(0.015);
    expect(fee(0.1, false)).toBe(0.0125);
    expect(fee(0.1, true)).toBe(0.0125);
  });

  it("waives the fee only for an explicit exemption", () => {
    expect(fee(0, true, true)).toBe(0);
  });

  it("does not invent a VA minimum credit score", () => {
    const finding = eligibilityFor(
      stateWith({ isVeteran: true, creditScore: 500 }),
      "va",
    );
    expect(finding.status).toBe("needs-check");
    expect(finding.reasons.join(" ")).not.toMatch(/credit score/i);
  });

  it("flags remaining entitlement for lender calculation", () => {
    const finding = eligibilityFor(
      stateWith({ isVeteran: true, vaHasFullEntitlement: false }),
      "va",
    );
    expect(finding.status).toBe("needs-check");
    expect(finding.checks.join(" ")).toMatch(/remaining entitlement/i);
  });
});

describe("assistance verification and income basis", () => {
  it("does not count unverified SETH funding until the buyer confirms it", () => {
    const selected = stateWith({
      selectedAssistanceIds: ["seth-5-star"],
      programId: "fha",
    });
    const unconfirmed = scenarioFor(selected);
    expect(unconfirmed.assistance.totalFundsAtClosing).toBe(0);
    expect(
      unconfirmed.assistance.evaluations.find(
        (evaluation) => evaluation.program.id === "seth-5-star",
      )?.blockers.join(" "),
    ).toMatch(/unconfirmed/i);

    const confirmed = scenarioFor(
      stateWith({
        ...selected,
        confirmedAssistanceIds: ["seth-5-star"],
      }),
    );
    expect(confirmed.assistance.totalFundsAtClosing).toBeGreaterThan(0);
  });

  it("keeps closed Houston HAP and waitlisted Harris DAP out of awards", () => {
    for (const id of ["houston-hap", "harris-county-dap"]) {
      const scenario = scenarioFor(
        stateWith({
          selectedAssistanceIds: [id],
          programId: "fha",
          confirmedAssistanceIds: [id],
        }),
      );
      expect(scenario.assistance.totalFundsAtClosing).toBe(0);
    }
  });

  it("screens the HomeReady credit on borrower income and a confirmed tract", () => {
    const selected: Partial<CalculatorState> = {
      firstTimeBuyer: true,
      annualIncome: 50_000,
      annualHouseholdIncome: 180_000,
      selectedAssistanceIds: ["homeready-very-low-income-credit"],
      programId: "homeready" as const,
    };
    const confirmed = scenarioFor(
      stateWith({ ...selected, areaMedianIncomeConfirmed: true }),
    );
    expect(confirmed.assistance.totalFundsAtClosing).toBe(2_500);

    const unconfirmed = scenarioFor(stateWith(selected));
    expect(unconfirmed.assistance.totalFundsAtClosing).toBe(0);

    const tooMuchBorrowerIncome = scenarioFor(
      stateWith({ ...selected, annualIncome: 60_000, areaMedianIncomeConfirmed: true }),
    );
    expect(tooMuchBorrowerIncome.assistance.totalFundsAtClosing).toBe(0);
  });

  it("keeps current TSAHC assistance on government loans only", () => {
    const government = scenarioFor(
      stateWith({
        selectedAssistanceIds: ["tsahc-home-sweet-texas"],
        programId: "fha",
      }),
    );
    expect(government.assistance.totalFundsAtClosing).toBeGreaterThan(0);

    const conventional = scenarioFor(
      stateWith({
        selectedAssistanceIds: ["tsahc-home-sweet-texas"],
        programId: "conv-97",
      }),
    );
    expect(conventional.assistance.totalFundsAtClosing).toBe(0);
  });
});

describe("two-county address parsing", () => {
  it("matches collapsed compound names as alternatives", () => {
    const parsed = parseAddressQuery("18100 Upper Bay Rd, Nassau Bay TX 77058");
    expect(parsed.streetTokens).toEqual(["UPPER", "BAY"]);
    expect(parsed.streetPatterns).toEqual(["UPPER BAY", "UPPERBAY"]);
  });

  it("still keeps city words that belong to the street", () => {
    expect(
      parseAddressQuery("16000 Clear Lake City Blvd, Houston TX 77062")
        .streetPatterns,
    ).toContain("CLEAR LAKE CITY");
  });
});

describe("2026 Clear Creek tax data", () => {
  it("uses the adopted Galveston County rate", () => {
    const inputs = buildCalculatorInputs(stateWith({ locationId: "league-city" }));
    const county = inputs.property.taxingUnits.find(
      (unit) => unit.code === "GGA",
    );
    expect(county?.taxYear).toBe(2026);
    expect(county?.ratePer100).toBe(0.32106);
  });

  it("repairs newer persisted state fields", () => {
    const stored = {
      ...DEFAULT_STATE,
      confirmedAssistanceIds: undefined,
      vaHasUsedLoanBefore: undefined,
      vaHasFullEntitlement: undefined,
      areaMedianIncomeConfirmed: undefined,
    } as unknown as CalculatorState;
    expect(stored.confirmedAssistanceIds).toBeUndefined();

    const revived = reviveState(stored);
    const inputs = buildCalculatorInputs(revived);
    expect(revived.confirmedAssistanceIds).toEqual([]);
    expect(inputs.assistance.confirmedProgramIds).toEqual([]);
    expect(inputs.buyer.vaHasUsedLoanBefore).toBe(false);
    expect(inputs.buyer.vaHasFullEntitlement).toBe(true);
    expect(() =>
      buildScenario(inputs, buildScenarioOptions(revived)),
    ).not.toThrow();
  });
});

describe("HFA conventional products", () => {
  it("pairs TSAHC assistance with HFA loans but never Conventional 97", () => {
    const state = stateWith({
      firstTimeBuyer: false,
      selectedAssistanceIds: ["tsahc-home-sweet-texas"],
    });

    expect(
      scenarioFor(state, "hfa-preferred").assistance.totalFundsAtClosing,
    ).toBeGreaterThan(0);
    expect(
      scenarioFor(state, "hfa-advantage").assistance.totalFundsAtClosing,
    ).toBeGreaterThan(0);
    expect(
      scenarioFor(state, "conv-97").assistance.totalFundsAtClosing,
    ).toBe(0);
  });

  it("routes the TSAHC rate spread by first-mortgage type", () => {
    const state = stateWith({
      firstTimeBuyer: false,
      selectedAssistanceIds: ["tsahc-home-sweet-texas"],
      interestRate: 7.23,
    });

    const government = scenarioFor(state, "fha");
    const hfa = scenarioFor(state, "hfa-preferred");
    expect(hfa.dpaRatePremium).toBeCloseTo(0.0075, 8);
    expect(government.dpaRatePremium).toBeCloseTo(0.005, 8);
    expect(hfa.interestRate).toBeCloseTo(7.23 + 0.0075, 8);
    expect(government.interestRate).toBeCloseTo(7.23 + 0.005, 8);
  });

  it("keeps the 640 HFA score floor and the no-first-time rule", () => {
    const state = stateWith({ firstTimeBuyer: false });

    // Only the homebuyer-education check is pending, not a disqualifier.
    const qualifying = eligibilityFor(state, "hfa-preferred");
    expect(qualifying.status).toBe("needs-check");
    expect(qualifying.reasons).toEqual([]);
    expect(
      eligibilityFor({ ...state, creditScore: 620 }, "hfa-preferred").status,
    ).toBe("ineligible");
    // Conventional 97 stays first-time-only: that distinction is the point.
    expect(eligibilityFor(state, "conv-97").status).toBe("ineligible");
  });
});
