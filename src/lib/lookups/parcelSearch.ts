import { parseAddressQuery } from "./addressParse";
import { HARRIS_VINTAGE, searchHarrisParcels } from "./hcad";
import {
  getParcelRows,
  searchGalvestonParcels,
  searchHarrisFootprint,
} from "./parcelStore";
import { resolveUnitsFromCodes } from "./resolveCodes";
import type { AddressCandidate } from "./types";

/**
 * One address search across both of Clear Creek ISD's appraisal districts.
 *
 * The two halves are fetched by completely different means — Harris live from
 * HCAD, Galveston from the stored GCAD drop — and merged here so that typing
 * an address behaves the same either side of the county line. A buyer does not
 * know which appraisal district their house is in, and should not have to.
 *
 * Harris needs a second step. Its parcel layer carries no taxing units, so
 * every candidate's codes are fetched from the stored footprint in one batch.
 * An account with no stored row is a real parcel that Clear Creek ISD does not
 * bill, which is reported rather than hidden.
 */
export async function searchParcels(query: string): Promise<
  | {
      ok: true;
      candidates: AddressCandidate[];
      /** Set when one county answered and the other failed. */
      partial: string | null;
    }
  | { ok: false; error: string }
> {
  const parsed = parseAddressQuery(query);
  if (!parsed.houseNumber && parsed.streetTokens.length === 0) {
    return { ok: false, error: "Enter a street number and street name." };
  }

  const [harris, galveston] = await Promise.all([
    searchHarrisParcels(parsed),
    searchGalvestonParcels({
      houseNumber: parsed.houseNumber,
      streetPatterns: parsed.streetPatterns,
    }),
  ]);

  // A failure on one side is not a failure of the search. Say which side went
  // missing rather than pretending the other county's answer is complete.
  //
  // Harris's live service is a single county server that fails more often
  // than the rest of the pipeline combined. When it does, the stored
  // footprint answers instead: every row carries the site address from
  // HCAD's own account file and the taxing units from the certified
  // jurisdiction file, so membership resolves without the live lookup.
  let harrisPartial: string | null = null;
  let harrisCandidates: AddressCandidate[] = [];
  if (harris.ok) {
    harrisCandidates = harris.candidates;
  } else {
    const stored = await searchHarrisFootprint({
      houseNumber: parsed.houseNumber,
      streetPatterns: parsed.streetPatterns,
    });
    if (stored.ok && stored.rows.length > 0) {
      for (const row of stored.rows) {
        const resolved = resolveUnitsFromCodes("harris", row.entity_codes);
        harrisCandidates.push({
          ref: { county: "harris", id: row.parcel_id },
          situs: row.situs ?? "",
          taxUnitCodes: row.entity_codes,
          totalValue: row.total_value,
          yearBuilt: null,
          livingSqFt: null,
          vintage: `HCAD footprint, site addresses from the account file; units ${row.source_vintage}`,
          inDistrict: resolved.isClearCreekIsd,
          schoolName: resolved.schoolNames[0] ?? null,
        });
      }
      // Codes come from the stored row itself, so membership is known.
      harrisPartial = `HCAD's live parcel service is down (${harris.error}). Results come from the stored Harris footprint; values are as of its certified drop.`;
    } else if (stored.ok) {
      harrisPartial = `HCAD's live parcel service is down (${harris.error}), and no Harris footprint row carries this address.`;
    } else {
      harrisPartial = `Harris County parcels could not be searched (${harris.error}), and the stored footprint could not be read (${stored.error}).`;
    }
  }

  // Nothing was searchable: live Harris down, stored footprint answered
  // nothing, and Galveston failed too. Zero candidates here would read as
  // "no such parcels" when the truth is that neither district could answer.
  if (!harris.ok && !galveston.ok && harrisCandidates.length === 0) {
    return {
      ok: false,
      error: `Harris: ${harrisPartial} Galveston: ${galveston.error}`,
    };
  }
  const partial = !harris.ok
    ? !galveston.ok
      ? `${harrisPartial} Galveston County parcels could not be searched (${galveston.error}).`
      : harrisPartial
    : !galveston.ok
      ? `Galveston County parcels could not be searched (${galveston.error}). Only Harris County results are shown.`
      : null;

  const candidates: AddressCandidate[] = [];

  if (galveston.ok) {
    for (const row of galveston.rows) {
      const resolved = resolveUnitsFromCodes("galveston", row.entity_codes);
      candidates.push({
        ref: { county: "galveston", id: row.parcel_id },
        situs: row.situs ?? "",
        taxUnitCodes: row.entity_codes,
        totalValue: row.total_value,
        yearBuilt: null,
        livingSqFt: null,
        vintage: row.source_vintage,
        inDistrict: resolved.isClearCreekIsd,
        schoolName: resolved.schoolNames[0] ?? null,
      });
    }
  }

  let harrisUnitsFailed: string | null = null;

  if (!harris.ok && harrisCandidates.length > 0) {
    // Stored-fallback candidates already carry their taxing units; push them
    // through untouched. The live path below is the only one that needs a
    // second query to learn each account's districts.
    candidates.push(...harrisCandidates);
  } else if (harris.ok && harrisCandidates.length > 0) {
    const stored = await getParcelRows(
      "harris",
      harrisCandidates.map((c) => c.ref.id),
    );

    /*
     * A failure here is not evidence about any parcel. Harris candidates carry
     * no taxing units of their own, so without the stored footprint there is
     * nothing to test membership against — and answering "false" would tell a
     * buyer inside the district that their house is outside it because a
     * database was unreachable. Membership stays unknown and the caller says so.
     */
    if (!stored.ok) harrisUnitsFailed = stored.error;

    for (const candidate of harrisCandidates) {
      const row = stored.ok ? stored.rows.get(candidate.ref.id) : undefined;
      const codes = row?.entity_codes ?? [];
      const resolved = resolveUnitsFromCodes("harris", codes);
      candidates.push({
        ...candidate,
        taxUnitCodes: codes,
        vintage: row
          ? `${HARRIS_VINTAGE}; units ${row.source_vintage}`
          : HARRIS_VINTAGE,
        inDistrict: stored.ok ? resolved.isClearCreekIsd : null,
        schoolName: stored.ok ? resolved.schoolNames[0] ?? null : null,
      });
    }
  }

  // In-district first, then unknown, then known-outside — so the common case
  // leads and a definite "this is not Clear Creek" is not buried.
  const rank = (value: boolean | null) => (value === true ? 0 : value === null ? 1 : 2);
  candidates.sort((a, b) => {
    const byDistrict = rank(a.inDistrict) - rank(b.inDistrict);
    if (byDistrict !== 0) return byDistrict;
    return a.situs.localeCompare(b.situs);
  });

  const notes = [partial, harrisUnitsFailed
    ? `Harris County taxing units could not be read (${harrisUnitsFailed}), so whether those parcels are in Clear Creek ISD is unknown rather than no.`
    : null,
  ].filter(Boolean);

  return { ok: true, candidates, partial: notes.length ? notes.join(" ") : null };
}
