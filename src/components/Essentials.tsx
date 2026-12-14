"use client";

import { useEffect, useState } from "react";
import { findLocationPreset, typicalHoaForLocation } from "@/data/clearCreekTaxRates";
import {
  type CalculatorState,
  type UpdateState,
  localTodayIso,
} from "@/lib/defaults";
import { formatUSD } from "@/lib/money";
import { AddressLookup } from "./AddressLookup";
import {
  Callout,
  Card,
  CurrencyInput,
  Field,
  NumberInput,
  Select,
  Toggle,
} from "./ui";

export function Essentials({
  state,
  update,
  onReset,
}: {
  state: CalculatorState;
  update: UpdateState;
  onReset: () => void;
}) {
  const typicalHoa = typicalHoaForLocation(state.locationId);

  return (
    <div className="space-y-4">
      <Card
        title="The house"
        subtitle="Address and listing price. Everything else about the property is looked up."
        action={<ResetButton onReset={onReset} />}
      >
        <div className="space-y-4">
          <AddressLookup state={state} update={update} />
          <Field label="Listing price" htmlFor="price">
            <CurrencyInput
              id="price"
              value={state.purchasePrice}
              onChange={(value) => update("purchasePrice", value)}
              min={0}
              max={5_000_000}
            />
          </Field>
          <Field
            label="Anticipated closing date"
            htmlFor="closing-date"
            hint="From the contract. Prepaid interest and the tax escrow deposit move with this date — it is the one closing cost your calendar controls."
          >
            <input
              id="closing-date"
              className="text-input"
              type="date"
              min={localTodayIso()}
              value={state.closingDateIso}
              onChange={(event) => {
                if (event.target.value) update("closingDateIso", event.target.value);
              }}
            />
          </Field>
          <Field
            label="HOA dues"
            htmlFor="hoa-certainty"
            hint="HOA is not on the appraisal record. It has to come from the listing, the seller, or the HOA itself."
          >
            <Select
              id="hoa-certainty"
              value={state.hoaCertainty}
              onChange={(value) => {
                update("hoaCertainty", value);
                if (value === "known" && state.annualHoaDues === 0) {
                  update("annualHoaDues", typicalHoa.midpoint);
                }
              }}
              options={[
                { value: "unknown", label: "I don't know yet" },
                { value: "none", label: "There is no HOA" },
                { value: "known", label: "I know the amount" },
              ]}
            />
          </Field>
          {state.hoaCertainty === "unknown" && (
            <Callout tone="neutral">
              Using <strong>{formatUSD(typicalHoa.midpoint, 0)} a year</strong> (
              {formatUSD(typicalHoa.low, 0)}–{formatUSD(typicalHoa.high, 0)} is
              typical for {findLocationPreset(state.locationId).name}). Confirm it
              on the listing before you offer.
            </Callout>
          )}
          {state.hoaCertainty === "known" && (
            <Field label="HOA dues per year" htmlFor="hoa-dues">
              <CurrencyInput
                id="hoa-dues"
                value={state.annualHoaDues}
                onChange={(value) => update("annualHoaDues", value)}
                max={20_000}
              />
            </Field>
          )}
        </div>
      </Card>

      <Card
        title="You"
        subtitle="These decide which loan and assistance stack wins — the calculator picks the cheapest path from them."
      >
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Qualifying borrower income"
              htmlFor="borrower-income"
              hint="Gross annual income the lender can use for repayment and debt-to-income. Do not include adults who are not on the loan."
            >
              <CurrencyInput
                id="borrower-income"
                value={state.annualIncome}
                onChange={(value) => update("annualIncome", value)}
                max={2_000_000}
              />
            </Field>
            <Field
              label="Total household income"
              htmlFor="household-income"
              hint="Everyone in the home, including adults not on the loan. Used only for USDA and assistance-program limits."
            >
              <CurrencyInput
                id="household-income"
                value={state.annualHouseholdIncome}
                onChange={(value) => update("annualHouseholdIncome", value)}
                max={2_000_000}
              />
            </Field>
            <Field label="People in the household" htmlFor="household-size">
              <NumberInput
                id="household-size"
                value={state.householdSize}
                onChange={(value) => update("householdSize", value)}
                min={1}
                max={12}
              />
            </Field>
            <Field label="Credit score" htmlFor="credit-score">
              <NumberInput
                id="credit-score"
                value={state.creditScore}
                onChange={(value) => update("creditScore", value)}
                min={500}
                max={850}
              />
            </Field>
            <Field
              label="Other monthly debt payments"
              htmlFor="monthly-debt"
              hint="Car notes, student loans, credit card minimums, child support."
            >
              <CurrencyInput
                id="monthly-debt"
                value={state.monthlyDebtPayments}
                onChange={(value) => update("monthlyDebtPayments", value)}
                max={50_000}
              />
            </Field>
          </div>

          <div className="space-y-3 border-t border-ink-200 pt-4">
            <Toggle
              checked={state.firstTimeBuyer}
              onChange={(checked) => update("firstTimeBuyer", checked)}
              label="First-time homebuyer"
              hint="Counts if you have not owned a principal residence in the last three years."
            />
            <Toggle
              checked={state.texasHeroProfession}
              onChange={(checked) => update("texasHeroProfession", checked)}
              label="Someone on the loan is a teacher, school employee, police officer, firefighter, EMS, corrections officer, or veteran"
              hint="Unlocks Homes for Texas Heroes and a free mortgage credit certificate."
            />
            <Toggle
              checked={state.isVeteran}
              onChange={(checked) => update("isVeteran", checked)}
              label="Eligible for a VA loan"
              hint="Zero down, no mortgage insurance ever."
            />
            {state.isVeteran && (
              <div className="space-y-3 pl-7">
                <Toggle
                  checked={state.vaFundingFeeExempt}
                  onChange={(checked) => update("vaFundingFeeExempt", checked)}
                  label="Exempt from the VA funding fee"
                  hint="Usually because you receive VA disability compensation, are eligible due to a Purple Heart, or qualify as a surviving spouse. Confirm on your Certificate of Eligibility."
                />
                <Toggle
                  checked={state.vaHasUsedLoanBefore}
                  onChange={(checked) => update("vaHasUsedLoanBefore", checked)}
                  label="I have used a VA-backed home loan before"
                  hint="Subsequent use raises the funding fee to 3.3% when putting less than 5% down."
                />
                <Toggle
                  checked={state.vaHasFullEntitlement}
                  onChange={(checked) => update("vaHasFullEntitlement", checked)}
                  label="I have full VA entitlement"
                  hint="Turn this off if an existing VA loan or prior claim leaves only remaining entitlement; your lender must calculate the zero-down limit."
                />
              </div>
            )}
          </div>
        </div>
      </Card>
    </div>
  );
}

/**
 * Two-step reset. A confirm() dialog would block the main thread for as long
 * as the user reads it, which performance tools report as a multi-second
 * interaction; arming the button for a few seconds confirms without blocking.
 */
function ResetButton({ onReset }: { onReset: () => void }) {
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!confirming) return;
    const handle = window.setTimeout(() => setConfirming(false), 4000);
    return () => window.clearTimeout(handle);
  }, [confirming]);

  return (
    <button
      type="button"
      onClick={() => {
        if (confirming) {
          setConfirming(false);
          onReset();
        } else {
          setConfirming(true);
        }
      }}
      className={`-mx-2 inline-flex min-h-11 items-center px-2 text-sm font-medium underline underline-offset-2 ${
        confirming
          ? "text-alert-700 decoration-alert-100"
          : "text-ink-500 decoration-ink-300 hover:text-ink-800"
      }`}
    >
      {confirming ? "Click again to reset everything" : "Reset all"}
    </button>
  );
}
