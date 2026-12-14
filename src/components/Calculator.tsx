"use client";

import { useDeferredValue, useMemo } from "react";
import {
  buildCalculatorInputs,
  buildScenarioOptions,
  resolveStateTaxUnits,
} from "@/lib/buildFromState";
import { calculateAffordability } from "@/lib/affordability";
import {
  DEFAULT_STATE,
  STORAGE_KEY,
  reviveState,
  estimateHomeownersInsurance,
  type CalculatorState,
} from "@/lib/defaults";
import {
  LOAN_PROGRAM_ORDER,
  LOAN_PROGRAMS,
  checkEligibility,
  type EligibilityFinding,
} from "@/lib/loanPrograms";
import { formatUSD } from "@/lib/money";
import {
  enumerateAssistanceStacks,
  rankPaths,
  type RankedPath,
} from "@/lib/pathRank";
import { buildScenario, type ScenarioResult } from "@/lib/scenario";
import {
  assessAppraisalGap,
  type AppraisalGapAssessment,
} from "@/lib/appraisalGap";
import { assessWaterService } from "@/lib/waterService";
import { estimateHouseholdUtilities } from "@/lib/householdUtilities";
import {
  TAX_YEAR,
  findLocationPreset,
  presetCombinedRate,
  LOCATION_PRESETS,
} from "@/data/clearCreekTaxRates";
import { ASSISTANCE_PROGRAMS } from "@/data/assistancePrograms";
import type { LoanProgramId } from "@/lib/types";
import { AnswerCards } from "./AnswerCards";
import { InputPanel } from "./InputPanel";
import {
  AssistancePlaybook,
  ProgramComparison,
  SavingsPlaybook,
  type ProgramComparisonRow,
  type SavingsAction,
} from "./Comparison";
import {
  AffordabilityCard,
  CashToCloseCard,
  RisksCard,
  TrueMonthlyCostCard,
  Milestones,
  PaymentSummary,
  TaxBreakdown,
} from "./Results";
import { Card, Disclosure, Field, Select, usePersistentState } from "./ui";

export function Calculator() {
  const [state, setState] = usePersistentState<CalculatorState>(
    STORAGE_KEY,
    DEFAULT_STATE,
    reviveState,
  );

  const update = <K extends keyof CalculatorState>(
    key: K,
    value: CalculatorState[K],
  ) => {
    setState((previous) => ({ ...previous, [key]: value }));
  };

  // Deriving every number is expensive (nine scenarios plus a binary search
  // for affordability), so it runs on a deferred copy of the state. Inputs
  // stay responsive while the results catch up a beat later.
  const deferredState = useDeferredValue(state);

  const {
    ranking,
    detailScenario,
    comparisonRows,
    affordability,
    savingsActions,
    water,
    utilities,
    appraisalGap,
  } = useMemo(() => derive(deferredState), [deferredState]);

  const selectPath = (path: RankedPath) => {
    const auto = ranking.bestCombined;
    const isAutoPick =
      auto != null &&
      auto.programId === path.programId &&
      [...auto.assistanceIds].sort().join(",") ===
        [...path.assistanceIds].sort().join(",");
    update("manualOverride", !isAutoPick);
    update("programId", path.programId);
    update("downPaymentFraction", LOAN_PROGRAMS[path.programId].defaultDownPaymentFraction);
    update("selectedAssistanceIds", path.assistanceIds);
  };

  return (
    <div className="mx-auto max-w-[100rem] pb-[calc(5.75rem+env(safe-area-inset-bottom,0px))] pl-[max(1rem,env(safe-area-inset-left,0px))] pr-[max(1rem,env(safe-area-inset-right,0px))] pt-[max(1.25rem,env(safe-area-inset-top,0px))] sm:pl-6 sm:pr-6 lg:pl-8 lg:pr-8 xl:pb-24">
      <a
        href="#results"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-white focus:px-3 focus:py-2 focus:shadow-sm"
      >
        Skip to estimate
      </a>

      <Header state={state} />

      <div className="mt-6 grid gap-6 xl:grid-cols-[24rem_minmax(0,1fr)]">
        <div className="min-w-0 space-y-6 xl:col-span-2">
          <AnswerCards
            scenario={detailScenario}
            ranking={ranking}
            state={state}
            utilities={utilities}
            onSelectPath={selectPath}
            onAutoPick={() => update("manualOverride", false)}
          />
          {ranking.bestCombined && (
            <PathPicker
              scenario={detailScenario}
              comparisonRows={comparisonRows}
              manualOverride={state.manualOverride}
              onPickLoan={(id) => {
                update("manualOverride", true);
                update("programId", id);
                // The down payment must follow the new program, not the old
                // one's value: USDA is zero-down, and carrying a conventional
                // 3% here priced USDA with a down payment it does not require.
                update(
                  "downPaymentFraction",
                  LOAN_PROGRAMS[id].defaultDownPaymentFraction,
                );
                // The ranked assistance is display-only until picked, so
                // switching the loan would silently drop it. Carry it over:
                // the engine rejects whatever the new loan cannot take and
                // keeps the rest.
                update(
                  "selectedAssistanceIds",
                  detailScenario.assistance.accepted.map((a) => a.program.id),
                );
              }}
              onPickAssistance={(ids) => {
                update("manualOverride", true);
                update("selectedAssistanceIds", ids);
              }}
              onAutoPick={() => update("manualOverride", false)}
            />
          )}
        </div>

        <div
          id="inputs"
          className="scroll-mt-4 scroll-mb-28 pb-24 xl:pb-0 xl:sticky xl:top-6 xl:max-h-[calc(100vh-3rem)] xl:overflow-y-auto xl:overscroll-contain xl:pr-1"
        >
          <InputPanel
            state={state}
            update={update}
            onReset={() => setState(DEFAULT_STATE)}
          />
        </div>

        <div
          id="results"
          className="min-w-0 space-y-6 scroll-mt-4 scroll-mb-28"
        >
          {/*
            Ordered for someone who already has a listing and wants to know
            what owning it costs: the payment, the cash, the all-in monthly,
            then what could move any of them. Affordability is a ceiling rather
            than an answer to that question, so it sits under More details.
          */}
          <PaymentSummary
            scenario={detailScenario}
            water={water}
            cashAvailable={state.cashAvailable}
          />
          <CashToCloseCard
            scenario={detailScenario}
            cashAvailable={state.cashAvailable}
          />
          <TrueMonthlyCostCard
            utilities={utilities}
            scenario={detailScenario}
          />
          <RisksCard
            scenario={detailScenario}
            state={state}
            update={update}
            gap={appraisalGap}
          />

          <Card title="More details">
            <div className="space-y-2">
              <Disclosure summary="The most a lender would approve">
                <div className="pt-2">
                  <AffordabilityCard
                    affordability={affordability}
                    state={state}
                  />
                </div>
              </Disclosure>
              <Disclosure summary="Ways to save more">
                <div className="pt-2">
                  <SavingsPlaybook actions={savingsActions} />
                </div>
              </Disclosure>
              <Disclosure summary="Every loan program, side by side">
                <div className="pt-2">
                  <ProgramComparison
                    rows={comparisonRows}
                    selectedId={
                      state.manualOverride
                        ? state.programId
                        : detailScenario.program.id
                    }
                    onSelect={(id) => {
                      update("manualOverride", true);
                      update("programId", id);
                      update(
                        "downPaymentFraction",
                        LOAN_PROGRAMS[id].defaultDownPaymentFraction,
                      );
                    }}
                    state={state}
                  />
                </div>
              </Disclosure>
              <Disclosure summary="Tax districts on this bill">
                <div className="pt-2">
                  <TaxBreakdown scenario={detailScenario} />
                </div>
              </Disclosure>
              <Disclosure summary="Assistance applied on this path">
                <div className="pt-2">
                  <AssistancePlaybook
                    scenario={detailScenario}
                    county={state.resolvedParcel?.ref.county ?? null}
                  />
                </div>
              </Disclosure>
              <Disclosure summary="Cost and equity over time">
                <div className="pt-2">
                  <Milestones scenario={detailScenario} state={state} />
                </div>
              </Disclosure>
              <Disclosure summary="Where these numbers come from">
                <div className="pt-2">
                  <Sources />
                </div>
              </Disclosure>
            </div>
          </Card>
        </div>
      </div>

      <MobileSummaryBar scenario={detailScenario} />
    </div>
  );
}

function Header({ state }: { state: CalculatorState }) {
  const preset = findLocationPreset(state.locationId);

  return (
    <header className="border-b border-ink-200 pb-5">
      <div className="min-w-0">
        <h1 className="text-pretty text-lg font-semibold tracking-tight text-ink-900 sm:text-2xl">
          Clear Creek ISD mortgage &amp; affordability calculator
        </h1>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-pretty text-ink-500">
          {state.resolvedParcel && !state.resolvedParcel.isClearCreekIsd
            ? `This parcel is billed by ${state.resolvedParcel.schoolNames[0] ?? "another school district"}, not Clear Creek ISD. Treat every number here as a warning, not a quote.`
            : `Built for a first-time buyer in ${preset?.name ?? "Clear Creek ISD"}. Enter the house and your income — the calculator picks the cheapest loan and assistance stack.`}
        </p>
      </div>
    </header>
  );
}

function Sources() {
  return (
    <section>
      <p className="text-sm leading-relaxed text-ink-500">
        Everything here is traceable. Tax rates are the adopted {TAX_YEAR} rates,
        which are the ones you will actually be billed for a {TAX_YEAR + 1}{" "}
        purchase until the new rates are set each September.
      </p>
      <ul className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
        {[
          [
            "Harris County Truth-in-Taxation rates by jurisdiction",
            "https://www.hctax.net/Property/JurisdictionTaxRates",
          ],
          [
            "Galveston County 2025 tax rates and exemptions",
            "https://galvestoncad.org/wp-content/uploads/2025/11/2025_Galveston_Tax_Rates.pdf",
          ],
          [
            "Harris Central Appraisal District (exemptions, protests)",
            "https://hcad.org/",
          ],
          [
            "Galveston Central Appraisal District",
            "https://galvestoncad.org/",
          ],
          [
            "Clear Creek ISD tax office and homestead exemptions",
            "https://www.ccisd.net/tax/homestead-exemptions",
          ],
          [
            "Clear Creek ISD school finder (which district an address is in)",
            "https://www.ccisd.net/district-map",
          ],
          [
            "Texas Windstorm Insurance Association coverage and eligibility",
            "https://www.twia.org/coverage-eligibility/",
          ],
          [
            "FHFA 2026 conforming loan limits",
            "https://www.fhfa.gov/news/news-release/fhfa-announces-conforming-loan-limit-values-for-2026",
          ],
          [
            "FHA loan limit lookup",
            "https://entp.hud.gov/idapp/html/hicostlook.cfm",
          ],
          [
            "USDA property eligibility map",
            "https://eligibility.sc.egov.usda.gov/eligibility/welcomeAction.do",
          ],
          [
            "TDHCA My First Texas Home / My Choice Texas Home",
            "https://www.tdhca.texas.gov/homeownership-programs",
          ],
          [
            "TSAHC Homes for Texas Heroes / Home Sweet Texas",
            "https://www.tsahc.org/homebuyers/loans-down-payment-assistance",
          ],
          [
            "Freddie Mac Primary Mortgage Market Survey",
            "https://www.freddiemac.com/pmms",
          ],
          [
            "Texas Department of Insurance rate comparison",
            "https://www.tdi.texas.gov/consumer/homeowners-insurance.html",
          ],
        ].map(([label, url]) => (
          <li key={url}>
            <a
              href={url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 items-center py-1 text-brand-600 underline decoration-brand-200 underline-offset-2 hover:decoration-brand-600"
            >
              {label}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

function MobileSummaryBar({ scenario }: { scenario: ScenarioResult }) {
  const monthly =
    scenario.monthly.totalAfterTaxCredit < scenario.monthly.total
      ? scenario.monthly.totalAfterTaxCredit
      : scenario.monthly.total;

  return (
    <nav
      aria-label="Key numbers"
      className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-ink-200 bg-white/95 backdrop-blur-md xl:hidden"
      style={{ paddingBottom: "max(0.5rem, env(safe-area-inset-bottom, 0px))" }}
    >
      <div className="mx-auto flex max-w-[100rem] items-center gap-3 py-2 pl-[max(1rem,env(safe-area-inset-left,0px))] pr-[max(1rem,env(safe-area-inset-right,0px))]">
        <a href="#results" className="min-w-0 flex-1">
          <div className="field-label !mb-0">Monthly</div>
          <div
            aria-live="polite"
            className="tnum truncate text-base font-semibold text-ink-900"
          >
            {formatUSD(monthly)}
          </div>
        </a>
        <a href="#results" className="min-w-0 flex-1">
          <div className="field-label !mb-0">Cash to close</div>
          <div
            aria-live="polite"
            className="tnum truncate text-base font-semibold text-ink-900"
          >
            {formatUSD(scenario.cashToClose.netCashDue)}
          </div>
        </a>
        <a
          href="#inputs"
          className="inline-flex min-h-11 shrink-0 items-center rounded-md border border-ink-300 px-3 text-sm font-medium text-ink-700 hover:bg-ink-50"
        >
          Edit
        </a>
      </div>
    </nav>
  );
}

/**
 * Loan and assistance dropdowns over the active scenario. The assistance
 * dropdown lists only the legal stacks for the chosen loan, so an invalid
 * combination cannot be selected. Picking anything turns on the manual
 * override; the "back to the auto pick" button hands control to the ranker.
 */
function PathPicker({
  scenario,
  comparisonRows,
  manualOverride,
  onPickLoan,
  onPickAssistance,
  onAutoPick,
}: {
  scenario: ScenarioResult;
  comparisonRows: ProgramComparisonRow[];
  manualOverride: boolean;
  onPickLoan: (id: LoanProgramId) => void;
  onPickAssistance: (ids: string[]) => void;
  onAutoPick: () => void;
}) {
  const stackValue = (ids: string[]) => [...ids].sort().join(",");
  const namesFor = (ids: string[]) =>
    ids.length === 0
      ? "No assistance"
      : ids
          .map(
            (id) =>
              ASSISTANCE_PROGRAMS.find((program) => program.id === id)?.name ??
              id,
          )
          .join(" + ");

  const stackOptions = enumerateAssistanceStacks(
    scenario.assistance.evaluations,
  ).map((ids) => ({ value: stackValue(ids), label: namesFor(ids) }));

  const acceptedIds = scenario.assistance.accepted.map((ev) => ev.program.id);
  const currentValue = stackValue(acceptedIds);
  if (!stackOptions.some((option) => option.value === currentValue)) {
    stackOptions.push({ value: currentValue, label: namesFor(acceptedIds) });
  }

  const eligibilityById = new Map<string, EligibilityFinding["status"]>(
    comparisonRows.map((row) => [
      row.scenario.program.id,
      row.eligibility.status,
    ]),
  );

  return (
    <Card
      title="Adjust the pick"
      subtitle="Switch the loan or the assistance and everything below re-prices."
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Loan program" htmlFor="pick-loan">
          <Select
            id="pick-loan"
            value={scenario.program.id}
            onChange={(value) => onPickLoan(value as LoanProgramId)}
            options={LOAN_PROGRAM_ORDER.map((id) => ({
              value: id,
              label:
                eligibilityById.get(id) === "ineligible"
                  ? `${LOAN_PROGRAMS[id].shortName} — not eligible`
                  : LOAN_PROGRAMS[id].shortName,
            }))}
          />
        </Field>
        <Field label="Assistance" htmlFor="pick-assistance">
          <Select
            id="pick-assistance"
            value={currentValue}
            onChange={(value) =>
              onPickAssistance(value === "" ? [] : value.split(","))
            }
            options={stackOptions}
          />
        </Field>
      </div>
      {manualOverride && (
        <button
          type="button"
          onClick={onAutoPick}
          className="mt-4 inline-flex min-h-11 items-center rounded-md border border-ink-300 px-3 text-sm font-medium text-ink-700 hover:bg-ink-50"
        >
          Back to the auto pick
        </button>
      )}
    </Card>
  );
}

function derive(state: CalculatorState) {
  const options = buildScenarioOptions(state);
  const ranking = rankPaths(state);
  const selected = ranking.bestCombined;

  const detailState: CalculatorState = state.manualOverride
    ? state
    : selected
      ? {
          ...state,
          programId: selected.programId,
          // The displayed path must be priced like the ranked one: with the
          // picked program's own down payment, not whatever the state happened
          // to carry (USDA is zero-down even when the default was 3%).
          downPaymentFraction:
            LOAN_PROGRAMS[selected.programId].defaultDownPaymentFraction,
          selectedAssistanceIds: selected.assistanceIds,
        }
      : state;

  const inputs = buildCalculatorInputs(detailState);
  const detailScenario = buildScenario(inputs, options);

  const comparisonRows: ProgramComparisonRow[] = LOAN_PROGRAM_ORDER.map(
    (programId) => {
      const programInputs = buildCalculatorInputs(
        { ...state, selectedAssistanceIds: [] },
        programId,
      );
      const programScenario = buildScenario(programInputs, options);

      return {
        scenario: programScenario,
        eligibility: checkEligibility({
          program: programScenario.program,
          buyer: programInputs.buyer,
          property: programInputs.property,
          areaMedianIncome: state.areaMedianIncomeConfirmed
            ? state.areaMedianIncome
            : null,
          usdaAdjustedAnnualIncome: state.usdaAdjustedAnnualIncome,
          usdaAddressConfirmed: state.usdaAddressConfirmed,
          loanAmount: programScenario.baseLoanAmount,
        }),
      };
    },
  );

  const affordability = calculateAffordability(inputs, options);

  // Derived once and shared, so the water card and the utilities card cannot
  // disagree about who supplies the water.
  const water = assessWaterService({
    propertyTax: detailScenario.propertyTax,
    monthlyWaterBill: detailScenario.monthly.mudUtility,
    hasParcel: state.resolvedParcel != null,
    // The engine's current view, not the parcel's snapshot: the snapshot never
    // shrinks, so once the buyer priced the district the water card carried on
    // calling it unpriced while the tax already billed it.
    unknownRateCodes: resolveStateTaxUnits(state).missingRateCodes,
    upfrontTaxFactor: detailScenario.closingCosts.upfrontTaxFactor,
  });

  const appraisalGap = assessAppraisalGap({
    appraisedValue: detailScenario.propertyTax.appraisedValue,
    purchasePrice: detailScenario.purchasePrice,
    units: detailScenario.propertyTax.lineItems.map((row) => row.unit),
    claimHomestead: detailScenario.propertyTax.homesteadApplied,
    upfrontTaxFactor: detailScenario.closingCosts.upfrontTaxFactor,
  });

  const utilities = estimateHouseholdUtilities({
    service: water.service,
    taxingUnits: detailScenario.propertyTax.lineItems.map((row) => row.unit),
    districts: water.districts,
    livingSqFt: state.livingSqFt,
    electricityRatePerKwh: state.electricityRatePerKwh,
    hasNaturalGas: state.hasNaturalGas,
    gasCcfPerMonth: state.gasCcfPerMonth,
    gasPgaPerCcf: state.gasPgaPerCcf,
    monthlyInternet: state.monthlyInternet,
    districtWaterAlreadyInPayment: detailScenario.monthly.mudUtility,
  });

  return {
    ranking,
    detailScenario,
    comparisonRows,
    affordability,
    water,
    utilities,
    appraisalGap,
    savingsActions: buildSavingsActions({
      state: detailState,
      scenario: detailScenario,
      comparisonRows,
      gap: appraisalGap,
    }),
  };
}

function buildSavingsActions({
  state,
  scenario,
  comparisonRows,
  gap,
}: {
  state: CalculatorState;
  scenario: ScenarioResult;
  comparisonRows: ProgramComparisonRow[];
  gap: AppraisalGapAssessment;
}): SavingsAction[] {
  const actions: SavingsAction[] = [];
  const horizon = state.horizonYears;

  const eligibleAlternatives = comparisonRows.filter(
    (row) =>
      row.eligibility.status !== "ineligible" &&
      row.scenario.program.id !== scenario.program.id,
  );

  const bestAlternative = eligibleAlternatives.reduce<
    ProgramComparisonRow | null
  >(
    (best, row) =>
      best == null ||
      row.scenario.totalCostOverHorizon < best.scenario.totalCostOverHorizon
        ? row
        : best,
    null,
  );

  if (
    bestAlternative &&
    bestAlternative.scenario.totalCostOverHorizon <
      scenario.totalCostOverHorizon - 1_000
  ) {
    const saving =
      scenario.totalCostOverHorizon -
      bestAlternative.scenario.totalCostOverHorizon;
    const monthlyDelta =
      scenario.monthly.total - bestAlternative.scenario.monthly.total;

    actions.push({
      title: `Switch to ${bestAlternative.scenario.program.shortName}`,
      detail: `Over ${horizon} years this is ${formatUSD(saving)} cheaper than ${scenario.program.shortName}, and ${
        monthlyDelta > 0
          ? `${formatUSD(monthlyDelta)} less each month`
          : `${formatUSD(-monthlyDelta)} more each month but far cheaper overall`
      }. ${
        bestAlternative.eligibility.checks.length > 0
          ? `You will need to confirm: ${bestAlternative.eligibility.checks
              .join(" ")
              .toLowerCase()}`
          : ""
      }`,
      value: saving,
      effort: "decision",
    });
  }

  const acceptedIds = new Set(
    scenario.assistance.accepted.map((ev) => ev.program.id),
  );
  const unusedAssistance = scenario.assistance.evaluations
    .filter((ev) => ev.eligible && !acceptedIds.has(ev.program.id))
    .sort(
      (a, b) =>
        b.potentialAward.fundsAtClosing +
        b.potentialAward.annualTaxCredit * horizon -
        (a.potentialAward.fundsAtClosing +
          a.potentialAward.annualTaxCredit * horizon),
    );

  for (const evaluation of unusedAssistance.slice(0, 3)) {
    const { program, potentialAward } = evaluation;
    const value =
      potentialAward.fundsAtClosing +
      potentialAward.annualTaxCredit * horizon;
    if (value < 500) continue;

    actions.push({
      title: `Apply for ${program.name}`,
      detail:
        program.kind === "tax-credit"
          ? `Worth about ${formatUSD(potentialAward.annualTaxCredit)} a year off your federal tax bill for as long as you keep the loan, so roughly ${formatUSD(value)} over ${horizon} years. It has to be applied for before closing; it cannot be added afterward.`
          : `${formatUSD(potentialAward.fundsAtClosing)} toward your down payment and closing costs, ${
              program.kind === "grant"
                ? "never repaid"
                : program.kind === "forgivable-second"
                  ? `forgiven after ${program.forgivenessYears} years in the home`
                  : "repaid when you sell or refinance"
            }. ${program.summary}`,
      value,
      effort: "paperwork",
    });
  }

  if (!state.claimHomestead) {
    const withoutExemption =
      scenario.propertyTax.appraisedValue *
      scenario.propertyTax.combinedNominalRate;
    const saving = withoutExemption - scenario.propertyTax.annualTax;
    actions.push({
      title: "File your homestead exemption",
      detail: `You are not claiming it. Filing with your appraisal district — Harris or Galveston, whichever appraises the parcel — is free, takes one form, and cuts your tax bill permanently. It also caps your appraised value increases at 10% a year, which matters more than the exemption itself over time.`,
      value: saving * horizon,
      valueLabel: `${formatUSD(saving)}/yr`,
      effort: "paperwork",
    });
  }

  const concessionHeadroom =
    scenario.maxSellerConcessionAllowed - scenario.usableSellerConcessions;
  const closingCostsPayableBySeller = Math.min(
    concessionHeadroom,
    scenario.closingCosts.grandTotal,
  );
  if (closingCostsPayableBySeller > 1_000) {
    actions.push({
      title: "Ask the seller to pay your closing costs",
      detail: `${scenario.program.shortName} lets the seller contribute up to ${formatUSD(scenario.maxSellerConcessionAllowed)} on this purchase, and you are currently using ${formatUSD(scenario.usableSellerConcessions)}. In a market with inventory, offering full price with ${formatUSD(closingCostsPayableBySeller)} in seller-paid costs usually nets the seller the same money while cutting your cash at closing dollar for dollar.`,
      value: closingCostsPayableBySeller,
      effort: "negotiate",
    });
  }

  /**
   * When the roll is above what the buyer is paying, the protest is a much
   * better proposition than the generic one and deserves its own item.
   *
   * A recent arm's-length sale below the appraised value is the strongest
   * evidence available to an appraisal review board — far better than
   * comparable sales, because it *is* the comparable. So the saving is
   * computed by actually re-billing every unit at the purchase price rather
   * than by assuming a percentage, and the tax the calculator shows stays on
   * the current roll, which is what will really be billed until the protest
   * succeeds.
   */
  /**
   * Base for the recurring protest tip below. If the value is first corrected
   * down to the sale price, every later protest argues against that lower
   * number, so the two actions must not both be measured against the current
   * roll — the ranked list sums their values and would double-count.
   */
  let recurringProtestBase = scenario.propertyTax.annualTax;

  // Only the roll-above-price direction is a saving. A roll below the price is
  // a risk, and it is raised as a scenario warning rather than smuggled into a
  // list of ways to save money.
  if (gap.direction === "roll-above-price" && gap.annualAtRiskOrSaving < 0) {
    const saving = -gap.annualAtRiskOrSaving;
    recurringProtestBase = gap.annualTaxAtPrice;
    actions.push({
      title: "Protest down to what you actually paid",
      detail: `The appraisal district has this parcel at ${formatUSD(gap.appraisedValue, 0)}, which is ${formatUSD(gap.gap, 0)} above your ${formatUSD(gap.purchasePrice, 0)} price. The payment above bills the roll, because that is what you will be billed until this is fixed. A recent arm's-length sale below the appraised value is the strongest evidence an appraisal review board sees — it is not a comparable sale, it is the sale — so bring your closing statement. Getting the value down to your purchase price is ${formatUSD(saving / 12)} a month, and it takes ${formatUSD(gap.escrowEffect < 0 ? -gap.escrowEffect : gap.escrowEffect)} off the tax escrow at closing too.`,
      value: saving * horizon,
      valueLabel: `${formatUSD(saving)}/yr`,
      effort: "paperwork",
    });
  }

  if (recurringProtestBase > 0) {
    const protestSaving = recurringProtestBase * 0.07;
    actions.push({
      title: "Protest your appraised value every single year",
      detail: `Appraisals in both counties are formula-driven and routinely high. A protest is free, can be filed online through the appraisal district, and a 7% reduction is a common outcome with basic comparable sales.${
        recurringProtestBase < scenario.propertyTax.annualTax
          ? ` This is on top of the correction above, so it is measured against the ${formatUSD(recurringProtestBase)} bill you would have after it, not today's — about ${formatUSD(protestSaving)} a year.`
          : ` On your bill that is about ${formatUSD(protestSaving)} a year.`
      }`,
      value: protestSaving * horizon,
      valueLabel: `${formatUSD(protestSaving)}/yr`,
      effort: "paperwork",
    });
  }

  const rateShoppingSaving = estimateRateShoppingSaving(scenario);
  if (rateShoppingSaving.monthly > 5) {
    actions.push({
      title: "Get quotes from at least three lenders in the same week",
      detail: `A 0.25% lower rate on this loan is ${formatUSD(rateShoppingSaving.monthly)} a month and ${formatUSD(rateShoppingSaving.overHorizon)} over ${horizon} years.`,
      value: rateShoppingSaving.overHorizon,
      effort: "call",
    });
  }

  const insuranceSaving =
    estimateHomeownersInsurance(
      state.purchasePrice,
      state.insuranceRatePerThousand,
    ) * 0.25;
  if (insuranceSaving > 100) {
    actions.push({
      title: "Shop homeowners insurance before you lock, not after",
      detail: `Houston-area premiums vary by more than 50% between carriers for identical coverage. Trimming 25% off the default assumption here is ${formatUSD(insuranceSaving)} a year.`,
      value: insuranceSaving * horizon,
      valueLabel: `${formatUSD(insuranceSaving)}/yr`,
      effort: "call",
    });
  }

  if (!scenario.dti.withinGuidelines && state.monthlyDebtPayments > 0) {
    actions.push({
      title: "Pay off or pay down your smallest monthly obligation",
      detail: `Your back-end debt-to-income is ${(scenario.dti.backEnd * 100).toFixed(1)}% against a ${(scenario.dti.guidelineMax * 100).toFixed(0)}% ceiling. Underwriting looks at the minimum monthly payment, not the balance.`,
      value: null,
      effort: "decision",
    });
  }

  const mudUnit = scenario.propertyTax.lineItems.find((row) =>
    /MUD|LID|utility/i.test(row.unit.name),
  );
  if (mudUnit && mudUnit.annualTax > 1_000) {
    const cheapestRate = Math.min(
      ...LOCATION_PRESETS.map((preset) => presetCombinedRate(preset)),
    );
    const rateDelta =
      scenario.propertyTax.combinedNominalRate - cheapestRate;

    actions.push({
      title: "Know what the MUD is costing you before you fall in love",
      detail: `${mudUnit.unit.name} adds ${formatUSD(mudUnit.annualTax)} a year to this house, which is ${formatUSD(mudUnit.annualTax / 12)} a month of payment that buys you no equity. ${
        rateDelta > 0.001
          ? `Two otherwise identical houses in different districts here can differ by ${formatUSD(state.purchasePrice * rateDelta)} a year in tax.`
          : "MUD rates typically decline as district debt is retired."
      }`,
      value: mudUnit.annualTax * horizon,
      valueLabel: `${formatUSD(mudUnit.annualTax)}/yr`,
      effort: "decision",
    });
  }

  if (
    scenario.pmiRequestMonth != null &&
    scenario.pmiAutomaticMonth != null &&
    scenario.monthly.mortgageInsurance > 0
  ) {
    const saving =
      scenario.monthly.mortgageInsurance *
      (scenario.pmiAutomaticMonth - scenario.pmiRequestMonth);
    if (saving > 200) {
      actions.push({
        title: "Put a calendar reminder to cancel PMI",
        detail: `Your PMI is ${formatUSD(scenario.monthly.mortgageInsurance)} a month and it does not fall off by itself until month ${scenario.pmiAutomaticMonth}. You can request removal in writing at month ${scenario.pmiRequestMonth}.`,
        value: saving,
        effort: "call",
      });
    }
  }

  return actions
    .sort((a, b) => (b.value ?? 0) - (a.value ?? 0))
    .slice(0, 8);
}

function estimateRateShoppingSaving(scenario: ScenarioResult): {
  monthly: number;
  overHorizon: number;
} {
  const { totalLoanAmount, interestRate, termMonths, horizonYears } = scenario;

  const payment = (rate: number) => {
    const monthlyRate = rate / 12;
    if (monthlyRate === 0) return totalLoanAmount / termMonths;
    const growth = Math.pow(1 + monthlyRate, termMonths);
    return (totalLoanAmount * monthlyRate * growth) / (growth - 1);
  };

  const monthly =
    payment(interestRate) - payment(Math.max(0, interestRate - 0.0025));

  return {
    monthly,
    overHorizon: monthly * horizonYears * 12,
  };
}
