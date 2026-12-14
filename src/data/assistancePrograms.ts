import type { AssistanceProgram } from "@/lib/assistance";

/**
 * Down payment assistance, tax credits and grants available to a first-time
 * buyer in Clear Creek ISD.
 *
 * The district spans two counties and a dozen cities, and local assistance is
 * scoped to whichever of those actually administers it. `eligibleLocationIds`
 * is what enforces that: a City of Houston award cannot be claimed on a League
 * City address, and the Harris County programme does not reach Galveston
 * County at all.
 *
 * Every figure carries a `confidence` marker. "verified" means the number was
 * read off the administering agency's own current published document.
 * "needs-verification" means the program exists but its current funding status
 * or exact award could not be confirmed from a primary source, and you must call
 * the agency. Assistance programs run out of money mid-year and reopen without
 * announcement, so treat anything not marked verified as a lead rather than a
 * plan.
 */

const GOVERNMENT_LOANS: AssistanceProgram["eligibility"]["compatibleLoanPrograms"] =
  ["fha", "usda", "va"];

/**
 * The HFA conventional products TSAHC and SETH assistance run on. Plain
 * Conventional 97 is a different product and stays excluded: TSAHC permits
 * conventional first mortgages only in this HFA form, at a 640 minimum score.
 */
const HFA_CONVENTIONAL: AssistanceProgram["eligibility"]["compatibleLoanPrograms"] =
  ["hfa-preferred", "hfa-advantage"];

const CONVENTIONAL_AND_GOVERNMENT: AssistanceProgram["eligibility"]["compatibleLoanPrograms"] =
  ["conv-97", "homeready", "home-possible", "conv-5", "conv-10", "conv-20", "fha", "usda", "va"];

const LENDER_GRANT_LOANS: AssistanceProgram["eligibility"]["compatibleLoanPrograms"] =
  ["conv-97", "homeready", "home-possible", "conv-5", "conv-10", "conv-20", "fha", "va"];

export const ASSISTANCE_PROGRAMS: AssistanceProgram[] = [
  // -------------------------------------------------------------------------
  // Texas State Affordable Housing Corporation
  // -------------------------------------------------------------------------
  {
    id: "tsahc-home-sweet-texas",
    name: "Home Sweet Texas — 3% deferred second",
    administrator: "Texas State Affordable Housing Corporation (TSAHC)",
    url: "https://www.tsahc.org/home-buyer-programs",
    kind: "forgivable-second",
    benefitBasis: "percent-of-loan-amount",
    benefitValue: 0.03,
    maxBenefit: null,
    forgivenessYears: 3,
    secondLienRate: 0,
    secondLienTermMonths: null,
    taxCreditRate: null,
    taxCreditAnnualCap: null,
    ratePremium: { government: 0.005, conventional: 0.0075 },
    eligibility: {
      maxHouseholdIncome: 156_000,
      incomeBasis: "borrower",
      maxPurchasePrice: null,
      minCreditScore: 620,
      maxDti: null,
      requiresFirstTimeBuyer: false,
      requiresTexasHeroProfession: false,
      requiresVeteran: false,
      requiresHomebuyerEducation: true,
      compatibleLoanPrograms: [...GOVERNMENT_LOANS, ...HFA_CONVENTIONAL],
      eligibleLocationIds: null,
      manualChecks: [
        "Use a TSAHC-approved lender and complete the required education and second-lien videos before closing.",
        "The modeled December 2026 government offering is 3% as a three-year deferred second, 0.50 point above the no-DPA rate. Confirm today's offering rather than treating the premium as a quote.",
        "AUS determines DTI. Manually underwritten FHA has a 45% cap with at least a 640 score.",
        "On HFA Preferred or HFA Advantage (640 minimum score, now modeled as loan programs), the same 3% second prices at 7.875%, 0.75 point above the 7.125% no-DPA conventional rate. At or below 80% of area median family income the whole conventional sheet drops to 6.875%/7.375%/7.750% and a 4% second appears.",
      ],
    },
    stackable: false,
    excludes: ["tsahc-texas-heroes", "tdhca-my-first-texas-home", "seth-5-star"],
    status: "active",
    summary:
      "A 3% zero-interest deferred second lien, forgiven after three years, on a government first mortgage through TSAHC.",
    notes: [
      "This replaces the previously modeled 5% grant, which is not the current program structure on the government side.",
      "Non-bond DPA without an MCC has no first-time-buyer requirement and uses borrower qualifying income. MCC and bond options have different income, price, and first-time rules.",
    ],
    confidence: "verified",
  },

  {
    id: "tsahc-texas-heroes",
    name: "Homes for Texas Heroes — 3% deferred second",
    administrator: "Texas State Affordable Housing Corporation (TSAHC)",
    url: "https://www.tsahc.org/home-buyer-programs",
    kind: "forgivable-second",
    benefitBasis: "percent-of-loan-amount",
    benefitValue: 0.03,
    maxBenefit: null,
    forgivenessYears: 3,
    secondLienRate: 0,
    secondLienTermMonths: null,
    taxCreditRate: null,
    taxCreditAnnualCap: null,
    ratePremium: 0.005,
    eligibility: {
      maxHouseholdIncome: 176_800,
      incomeBasis: "borrower",
      maxPurchasePrice: null,
      minCreditScore: 620,
      maxDti: null,
      requiresFirstTimeBuyer: false,
      requiresTexasHeroProfession: true,
      requiresVeteran: false,
      requiresHomebuyerEducation: true,
      compatibleLoanPrograms: GOVERNMENT_LOANS,
      eligibleLocationIds: null,
      manualChecks: [
        "Confirm the borrower's job is on TSAHC's current eligible-profession list and use an approved lender.",
        "Confirm today's rate and structure; the modeled 3% deferred second is 0.50 point above no-DPA.",
        "A Mortgage Credit Certificate is free for Texas Heroes, so ask for it explicitly.",
        "Conventional assistance runs on HFA Preferred or HFA Advantage (now modeled as loan programs): the 3% second prices 0.75 point above the conventional no-DPA rate.",
      ],
    },
    stackable: false,
    excludes: [
      "tsahc-home-sweet-texas",
      "tdhca-my-first-texas-home",
      "seth-5-star",
    ],
    status: "active",
    summary:
      "The same current 3% deferred-second structure as Home Sweet Texas, with a higher income ceiling for eligible Texas Hero professions.",
    notes: [
      "Eligible professions include education, public-safety, corrections, allied-health and nursing-faculty roles, and veterans.",
      "An eligible Heroes MCC waives the standard $400 issuance fee.",
      "Clear Creek ISD employs around 5,000 people and NASA Johnson Space Center anchors the area, so a household with a teacher, school employee, or first responder in it should always check this first.",
    ],
    confidence: "verified",
  },

  {
    id: "tsahc-mcc",
    name: "Texas Mortgage Credit Certificate",
    administrator: "Texas State Affordable Housing Corporation (TSAHC)",
    url: "https://www.tsahc.org/home-buyer-programs/mortgage-credit-certificates",
    kind: "tax-credit",
    benefitBasis: "fixed-amount",
    benefitValue: 0,
    maxBenefit: null,
    forgivenessYears: null,
    secondLienRate: null,
    secondLienTermMonths: null,
    taxCreditRate: 0.15,
    taxCreditAnnualCap: null,
    ratePremium: 0,
    eligibility: {
      maxHouseholdIncome: 104_000,
      maxPurchasePrice: 566_354,
      minCreditScore: null,
      maxDti: null,
      requiresFirstTimeBuyer: true,
      requiresTexasHeroProfession: false,
      requiresVeteran: false,
      requiresHomebuyerEducation: true,
      compatibleLoanPrograms: [...GOVERNMENT_LOANS, ...HFA_CONVENTIONAL],
      eligibleLocationIds: null,
      manualChecks: [
        "The stand-alone MCC is no longer offered. It must be taken together with TSAHC down payment assistance or TSAHC's No-DPA option, on a government or HFA-conventional first mortgage.",
        "Income limits are by household size: the figure modeled here is the 1-to-2-person limit. Households of three or more get a higher limit, so check the current table.",
        "Ask your lender to count the credit as income when computing your debt-to-income ratio. Doing so raises how much house you qualify for.",
        "Understand the federal recapture tax: selling at a gain within nine years while your income has risen substantially can claw back part of the benefit. In practice it rarely triggers.",
      ],
    },
    stackable: true,
    excludes: [],
    status: "active",
    summary:
      "A federal income tax credit worth 15% of the mortgage interest you pay every year, for as long as you keep the loan and live in the home. At the current 15% credit rate the $2,000 IRC cap does not apply.",
    notes: [
      "This is a credit, not a deduction. It comes straight off the tax you owe.",
      "It repeats every year for the life of the loan. Over ten years that is real money, and unlike a grant it does not raise your interest rate.",
      "Free for Texas Heroes; otherwise there is an issuance fee.",
      "The credit rate is currently 15%. The $2,000 annual cap in IRC 25(a)(2)(A) only applies when the credit rate exceeds 20%, so it is not modeled here.",
    ],
    confidence: "verified",
  },

  // -------------------------------------------------------------------------
  // Texas Department of Housing and Community Affairs
  // -------------------------------------------------------------------------
  {
    id: "tdhca-my-first-texas-home",
    name: "My First Texas Home",
    administrator:
      "Texas Department of Housing and Community Affairs (The Texas Homebuyer Program)",
    url: "https://thetexashomebuyerprogram.com/",
    kind: "deferred-second",
    benefitBasis: "percent-of-loan-amount",
    benefitValue: 0.05,
    maxBenefit: null,
    forgivenessYears: null,
    secondLienRate: 0,
    secondLienTermMonths: 360,
    taxCreditRate: null,
    taxCreditAnnualCap: null,
    ratePremium: 0.005,
    eligibility: {
      maxHouseholdIncome: 104_000,
      maxHouseholdIncomeHouseholdsOf3OrMore: 119_600,
      maxPurchasePrice: 566_354,
      minCreditScore: 620,
      maxDti: null,
      requiresFirstTimeBuyer: true,
      firstTimeBuyerWaivedForVeteran: true,
      requiresTexasHeroProfession: false,
      requiresVeteran: false,
      requiresHomebuyerEducation: true,
      compatibleLoanPrograms: GOVERNMENT_LOANS,
      eligibleLocationIds: null,
      manualChecks: [
        "Confirm funds are still available; reservations are first-come, first-served.",
        "The modeled December 2026 government-only offering is 5% at 6.875%, 0.50 point above no-DPA, with a 30-year 0% non-amortizing repayable second. Confirm today's rate and structure.",
        "Every borrower must complete HUD-certified pre-purchase education. AUS determines DTI; manual underwriting has a 45% maximum.",
        "Qualified veterans and targeted-area purchases have first-time exceptions. Current conventional offerings belong to different TDHCA programs and are not modeled here.",
      ],
    },
    stackable: false,
    excludes: ["tsahc-home-sweet-texas", "tsahc-texas-heroes", "seth-5-star"],
    status: "unverified",
    summary:
      "A 5% zero-interest, non-amortizing second lien repaid on sale, refinance, or maturity, alongside a government first mortgage.",
    notes: [
      "The published terms are current, but remaining funds are not; the calculator will not count this award until you confirm availability.",
      "Quote TSAHC and SETH too: the better rate and assistance structure can change month to month.",
    ],
    confidence: "verified",
  },

  // -------------------------------------------------------------------------
  // Local government
  // -------------------------------------------------------------------------
  {
    id: "houston-hap",
    name: "Houston Homebuyer Assistance Program",
    administrator: "City of Houston Housing and Community Development",
    url: "https://houstontx.gov/housing/hap.html",
    kind: "forgivable-second",
    benefitBasis: "fixed-amount",
    benefitValue: 75_000,
    maxBenefit: 75_000,
    forgivenessYears: 8,
    secondLienRate: 0,
    secondLienTermMonths: null,
    taxCreditRate: null,
    taxCreditAnnualCap: null,
    ratePremium: 0,
    eligibility: {
      maxHouseholdIncome: null,
      maxHouseholdIncomeBySize: {
        1: 58_250,
        2: 66_600,
        3: 74_900,
        4: 83_200,
        5: 89_900,
        6: 96_550,
        7: 103_200,
        8: 109_850,
      },
      maxPurchasePrice: null,
      minCreditScore: null,
      maxDti: 0.45,
      maxFrontEndDti: 0.33,
      requiresFirstTimeBuyer: true,
      requiresTexasHeroProfession: false,
      requiresVeteran: false,
      requiresHomebuyerEducation: true,
      compatibleLoanPrograms: CONVENTIONAL_AND_GOVERNMENT,
      eligibleLocationIds: ["houston-clear-lake"],
      manualChecks: [
        "CLOSED: Houston stopped accepting and processing new applications because available funds are exhausted.",
        "Awards are based on documented need and subsidy layering, not an automatic $75,000. Up to $50,000 has a five-year affordability period; $50,000.01–$75,000 has eight years.",
        "Buyer and co-applicant must complete eight hours of HUD-approved education before applying and provide at least $350 of buyer cash.",
        "The modeled income table is the 2026 CDBG 80% AMI schedule. HAP has no minimum credit score, but the first lender does.",
      ],
    },
    stackable: false,
    excludes: [],
    status: "closed",
    summary:
      "Temporarily closed to new applications due to exhausted funds. Up to $75,000 based on documented need when funding reopens.",
    notes: [
      "About two in five Harris County parcels in this district are inside Houston city limits — Clear Lake City, Bay Oaks and nearby neighborhoods — but the award was based on need, not automatic.",
      "The official page says the lien is released after the residency period; its FAQ currently mixes five- and eight-year language. Verify the current affordability period before relying on a pre-approval.",
    ],
    confidence: "verified",
  },

  {
    id: "harris-county-dap",
    name: "Harris County DAP — regular waitlist; Beryl/Derecho intake",
    administrator: "Harris County Housing and Community Development",
    url: "https://hcd.harriscountytx.gov/Residents/Homeownership-Programs/Down-Payment-Assistance",
    kind: "forgivable-second",
    benefitBasis: "fixed-amount",
    benefitValue: 40_000,
    maxBenefit: 40_000,
    forgivenessYears: 10,
    secondLienRate: 0,
    secondLienTermMonths: null,
    taxCreditRate: null,
    taxCreditAnnualCap: null,
    ratePremium: 0,
    eligibility: {
      maxHouseholdIncome: 84_080,
      maxPurchasePrice: 285_000,
      minCreditScore: 580,
      maxDti: 0.42,
      maxFrontEndDti: 0.39,
      requiresFirstTimeBuyer: true,
      requiresTexasHeroProfession: false,
      requiresVeteran: false,
      requiresHomebuyerEducation: true,
      compatibleLoanPrograms: CONVENTIONAL_AND_GOVERNMENT,
      // Harris County only, and county programmes normally exclude cities that
      // run their own. Houston does, so a Clear Lake address goes to the city
      // programme above instead of this one.
      eligibleLocationIds: ["unincorporated-harris", "unincorporated-harris-mud"],
      manualChecks: [
        "The regular DAP has reached capacity. Only buyers affected by Hurricane Beryl or the derecho are being accepted now.",
        "Homes must be in unincorporated Harris County, in a qualified census tract, and outside a flood hazard area. The city programs exclude county DAP.",
        "The maximum is $40,000 including incentives; the base award for down payment, prepaid items, and additional closing costs is up to $27,100.",
        "New-construction price eligibility is $296,000, versus $285,000 for an existing home. Confirm the tract and exact award with a participating lender.",
      ],
    },
    stackable: false,
    excludes: [],
    status: "waitlist",
    summary:
      "Regular intake is full. Disaster-affected buyers may still qualify; the published maximum is $40,000 as a silent second with 5- or 10-year affordability terms.",
    notes: [
      "The calculator blocks this award until the county confirms a currently open track for the buyer.",
      "Awards below $25,000 have a five-year affordability period; awards from $25,000 through $40,000 have ten years.",
    ],
    confidence: "verified",
  },

  /**
   * There is deliberately no Galveston County entry.
   *
   * No countywide down payment assistance programme could be confirmed for
   * Galveston County from a primary source, and the City of Galveston's
   * programme covers only addresses inside that city, which is not in this
   * school district. Since roughly 44% of Clear Creek ISD is in Galveston
   * County, that is a real gap rather than an oversight: a League City,
   * Kemah or Clear Lake Shores buyer is limited to the statewide programmes
   * above. Inventing a placeholder here would be worse than leaving the gap
   * visible, so the README says so instead. If a Galveston County or League
   * City programme is confirmed, it belongs here.
   */

  {
    id: "seth-5-star",
    name: "SETH 5 Star — up to 6% second lien",
    administrator: "Southeast Texas Housing Finance Corporation (SETH)",
    url: "https://www.sethfc.com/homebuyer-programs/",
    kind: "forgivable-second",
    benefitBasis: "percent-of-loan-amount",
    benefitValue: 0.05,
    maxBenefit: null,
    forgivenessYears: 3,
    secondLienRate: 0,
    secondLienTermMonths: null,
    taxCreditRate: null,
    taxCreditAnnualCap: null,
    ratePremium: null,
    eligibility: {
      maxHouseholdIncome: 183_925,
      incomeBasis: "borrower",
      maxPurchasePrice: null,
      minCreditScore: 620,
      maxDti: null,
      requiresFirstTimeBuyer: false,
      requiresTexasHeroProfession: false,
      requiresVeteran: false,
      requiresHomebuyerEducation: true,
      compatibleLoanPrograms: GOVERNMENT_LOANS,
      eligibleLocationIds: null,
      manualChecks: [
        "Confirm the daily assistance tier, first-mortgage rate, second-lien structure, and minimum score through a SETH lender. Current public pages conflict, so no fixed premium or universal 640 minimum is assumed.",
        "The modeled Standard FHA/VA income ceiling is $183,925 for Harris and Galveston. Charter and USDA options have different limits.",
        "Government DTI is 45% at 640–679 and 50% at 680+.",
        "Conventional options run on HFA Preferred or HFA Advantage (now modeled as loan programs), and SETH's conventional income limits differ from the modeled government ceiling.",
        "The modeled structure is a 0% three-year deferred forgivable second. An enhanced 30-year repayable second also exists. One borrower must complete SETH's course.",
      ],
    },
    stackable: false,
    excludes: [
      "tsahc-home-sweet-texas",
      "tsahc-texas-heroes",
      "tdhca-my-first-texas-home",
    ],
    status: "unverified",
    summary:
      "Up to 6% as a second lien for Clear Creek buyers; daily pricing and final terms must be confirmed before the award counts.",
    notes: [
      "SETH expressly permits MCC stacking, but stacking two first-mortgage DPA programs is not assumed.",
      "No first-time buyer requirement.",
    ],
    confidence: "needs-verification",
  },

  // -------------------------------------------------------------------------
  // Lender and agency credits
  // -------------------------------------------------------------------------
  {
    id: "homeready-very-low-income-credit",
    name: "HomeReady Very Low Income Purchase credit",
    administrator: "Fannie Mae, applied by the lender",
    url: "https://singlefamily.fanniemae.com/originating-underwriting/mortgage-products/homeready-mortgage",
    kind: "closing-credit",
    benefitBasis: "fixed-amount",
    benefitValue: 2_500,
    maxBenefit: 2_500,
    forgivenessYears: null,
    secondLienRate: null,
    secondLienTermMonths: null,
    taxCreditRate: null,
    taxCreditAnnualCap: null,
    ratePremium: 0,
    eligibility: {
      maxHouseholdIncome: 52_550,
      incomeBasis: "borrower",
      requiresPropertyAmiConfirmation: true,
      maxPurchasePrice: null,
      minCreditScore: 620,
      maxDti: null,
      requiresFirstTimeBuyer: true,
      requiresTexasHeroProfession: false,
      requiresVeteran: false,
      requiresHomebuyerEducation: true,
      compatibleLoanPrograms: ["homeready"],
      eligibleLocationIds: null,
      manualChecks: [
        "At least one borrower must be first-time and total qualifying borrower income must be at or below 50% of the property-location AMI. The $52,550 figure is only the 2026 Harris/Galveston county baseline.",
        "The December 10, 2026 update covers whole-loan purchases through February 29, 2028 and MBS issue dates through February 1, 2028.",
        "Education is conditional: generally required when all occupying borrowers are first-time buyers or when an accompanying assistance program requires it.",
      ],
    },
    stackable: true,
    excludes: [],
    status: "active",
    summary:
      "A $2,500 lender-provided credit for very-low-income first-time buyers using HomeReady, after property-AMI confirmation.",
    notes: [
      "Small, but it stacks with state assistance and costs nothing to ask for.",
      "Only available on a HomeReady loan, which is another reason to prefer HomeReady over Conventional 97 when your income qualifies.",
    ],
    confidence: "verified",
  },

  {
    id: "chase-homebuyer-grant",
    name: "Chase Homebuyer Grant",
    administrator: "Chase",
    url: "https://www.chase.com/personal/mortgage/education/financing-a-home/chase-homebuyer-grant",
    kind: "grant",
    benefitBasis: "fixed-amount",
    benefitValue: 5_000,
    maxBenefit: 5_000,
    forgivenessYears: null,
    secondLienRate: null,
    secondLienTermMonths: null,
    taxCreditRate: null,
    taxCreditAnnualCap: null,
    ratePremium: 0,
    eligibility: {
      maxHouseholdIncome: null,
      maxPurchasePrice: null,
      minCreditScore: null,
      maxDti: null,
      requiresFirstTimeBuyer: false,
      requiresTexasHeroProfession: false,
      requiresVeteran: false,
      requiresHomebuyerEducation: false,
      compatibleLoanPrograms: LENDER_GRANT_LOANS,
      eligibleLocationIds: null,
      manualChecks: [
        "The current grant is $2,500 or $5,000 depending on the eligible census tract. Ask Chase to run the exact address; the maximum is not guaranteed.",
        "Eligible products are DreaMaker, Standard Agency, FHA, and VA. USDA is excluded.",
        "Funds apply first to rate reduction and Chase/other fees, then down payment on applicable products. External-DPA stacking requires lender confirmation.",
      ],
    },
    stackable: false,
    excludes: [],
    status: "unverified",
    summary:
      "A $2,500 or $5,000 address-based grant for a primary-residence purchase with an eligible Chase loan.",
    notes: [
      "No first-time requirement applies to the grant itself; education can be required by the underlying DreaMaker loan.",
    ],
    confidence: "needs-verification",
  },
  {
    id: "bofa-americas-home-grant",
    name: "Bank of America America's Home Grant",
    administrator: "Bank of America",
    url: "https://www.bankofamerica.com/info-home-loans/americas-home-grant",
    kind: "closing-credit",
    benefitBasis: "fixed-amount",
    benefitValue: 7_500,
    maxBenefit: 7_500,
    forgivenessYears: null,
    secondLienRate: null,
    secondLienTermMonths: null,
    taxCreditRate: null,
    taxCreditAnnualCap: null,
    ratePremium: 0,
    eligibility: {
      maxHouseholdIncome: 84_080,
      maxPurchasePrice: null,
      minCreditScore: null,
      maxDti: null,
      requiresFirstTimeBuyer: false,
      requiresTexasHeroProfession: false,
      requiresVeteran: false,
      requiresHomebuyerEducation: false,
      compatibleLoanPrograms: LENDER_GRANT_LOANS,
      eligibleLocationIds: null,
      manualChecks: [
        "Up to $7,500 covers nonrecurring closing costs or sometimes a permanent rate buydown—not down payment, prepaids, recurring taxes/insurance, or cash back.",
        "The modeled $84,080 Houston-metro limit is for other areas; eligible low-/moderate-income areas have a $157,650 limit. Confirm the address, income, CLTV, loan amount, and product with Bank of America.",
      ],
    },
    stackable: false,
    excludes: [],
    status: "unverified",
    summary:
      "Up to $7,500 of lender credit for eligible nonrecurring closing costs on a Bank of America mortgage.",
    notes: [
      "No first-time requirement is stated for this particular grant.",
    ],
    confidence: "needs-verification",
  },
  {
    id: "bofa-down-payment-grant",
    name: "Bank of America Down Payment Grant",
    administrator: "Bank of America",
    url: "https://www.bankofamerica.com/mortgage/affordable-housing-programs/",
    kind: "grant",
    benefitBasis: "percent-of-purchase-price",
    benefitValue: 0.03,
    maxBenefit: 10_000,
    forgivenessYears: null,
    secondLienRate: null,
    secondLienTermMonths: null,
    taxCreditRate: null,
    taxCreditAnnualCap: null,
    ratePremium: 0,
    eligibility: {
      maxHouseholdIncome: null,
      maxPurchasePrice: null,
      minCreditScore: null,
      maxDti: null,
      requiresFirstTimeBuyer: true,
      requiresTexasHeroProfession: false,
      requiresVeteran: false,
      requiresHomebuyerEducation: true,
      compatibleLoanPrograms: LENDER_GRANT_LOANS,
      eligibleLocationIds: null,
      manualChecks: [
        "The lesser of 3% of price or $10,000, for down payment only. Confirm current availability for the exact property; it is offered only in select markets.",
        "Requires first-time status, homebuyer education, owner occupancy, eligible geography, income/loan limits, and at least 80% CLTV.",
        "May be combined with other offers, but Bank of America must confirm the final stack. The grant may be reported as taxable income.",
      ],
    },
    stackable: false,
    excludes: [],
    status: "unverified",
    summary:
      "A first-time-buyer grant of the lesser of 3% of purchase price or $10,000, subject to market and property confirmation.",
    notes: [
      "The nationally advertised combined $17,500 is not treated as an automatic Clear Creek entitlement.",
    ],
    confidence: "needs-verification",
  },
];

