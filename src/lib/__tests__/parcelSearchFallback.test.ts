import { afterEach, describe, expect, it, vi } from "vitest";
import { searchParcels } from "@/lib/lookups/parcelSearch";
import { lookupProperty } from "@/lib/lookups/property";

function routeFetch(
  harrisFootprintBody: unknown,
  galvestonBody: unknown,
  supabaseFailure: { status: number } | null = null,
) {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockImplementation((input: string | URL) => {
      const url = String(input);
      if (url.includes("gis.hctx.net")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              status: "error",
              messages: ["Could not access any server machines."],
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          ),
        );
      }
      if (supabaseFailure) {
        return Promise.resolve(
          new Response("throttled", { status: supabaseFailure.status }),
        );
      }
      // The footprint search filters on county; answer each side its own rows.
      const body = url.includes("county=eq.harris")
        ? harrisFootprintBody
        : galvestonBody;
      return Promise.resolve(
        new Response(JSON.stringify(body), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      );
    }),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("stored Harris footprint fallback", () => {
  it("answers from the footprint when HCAD's live service is down", async () => {
    process.env.SUPABASE_URL = "https://parcel-db.test";
    process.env.SUPABASE_PUBLISHABLE_KEY = "test-key";
    routeFetch(
      [
      {
        county: "harris",
        parcel_id: "1057810000005",
        situs: "16118 BOUGAINVILLA LN FRIENDSWOOD, TX 77546",
        situs_number: "16118",
        situs_zip: "77546",
        entity_codes: ["027", "040", "C30"],
        exemption_codes: null,
        land_value: null,
        improvement_value: null,
        total_value: null,
        land_use: null,
        centroid_lon: null,
        centroid_lat: null,
        source_vintage: "HCAD PDATA 2026 certified",
      },
      ],
      [],
    );

    const result = await searchParcels(
      "16118 Bougainvilla Ln, Friendswood, TX 77546",
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.candidates).toHaveLength(1);
    const candidate = result.candidates[0];
    expect(candidate.ref).toEqual({ county: "harris", id: "1057810000005" });
    // Membership resolves from the stored codes: 027 is Clear Creek ISD.
    expect(candidate.inDistrict).toBe(true);
    expect(candidate.schoolName).toContain("Clear Creek");
    expect(result.partial).toContain("live parcel service is down");
    expect(result.partial).toContain("stored Harris footprint");
  });

  it("reports no match when both sides answer and neither holds the parcel", async () => {
    process.env.SUPABASE_URL = "https://parcel-db.test";
    process.env.SUPABASE_PUBLISHABLE_KEY = "test-key";
    routeFetch([], []);

    const result = await searchParcels(
      "16118 Bougainvilla Ln, Friendswood, TX 77546",
    );
    // The stored footprint answering "no such account" is a finding, not a
    // failure: absence from the certified footprint is how out-of-district
    // parcels are proven.
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.candidates).toHaveLength(0);
    expect(result.partial).toContain("no Harris footprint row");
  });

  it("fails with both reasons when the footprint cannot be read either", async () => {
    process.env.SUPABASE_URL = "https://parcel-db.test";
    process.env.SUPABASE_PUBLISHABLE_KEY = "test-key";
    routeFetch([], [], { status: 500 });

    const result = await searchParcels(
      "16118 Bougainvilla Ln, Friendswood, TX 77546",
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toContain("Harris:");
    expect(result.error).toContain("stored footprint");
    expect(result.error).toContain("Galveston:");
  });

  it("resolves a picked Harris parcel from the footprint when HCAD is down", async () => {
    process.env.SUPABASE_URL = "https://parcel-db.test";
    process.env.SUPABASE_PUBLISHABLE_KEY = "test-key";
    routeFetch(
      [
        {
          county: "harris",
          parcel_id: "1057810000005",
          situs: "16118 BOUGAINVILLA LN",
          situs_number: "16118",
          situs_zip: "77546",
          entity_codes: ["027", "040", "041", "042", "043", "044", "058"],
          exemption_codes: null,
          land_value: 67948,
          improvement_value: 128025,
          total_value: 195973,
          land_use: "A1",
          yr_built: 1973,
          living_sqft: 1640,
          centroid_lon: null,
          centroid_lat: null,
          source_vintage: "HCAD PDATA 2026 certified",
        },
      ],
      [],
    );

    const result = await lookupProperty({
      county: "harris",
      id: "1057810000005",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const parcel = result.parcel;
    expect(parcel.situs).toBe("16118 BOUGAINVILLA LN");
    expect(parcel.totalValue).toBe(195973);
    expect(parcel.yearBuilt).toBe(1973);
    expect(parcel.livingSqFt).toBe(1640);
    expect(parcel.isClearCreekIsd).toBe(true);
    // No centroid in the footprint, so flood and USDA must stay unknown,
    // never guessed.
    expect(parcel.centroid).toBeNull();
    expect(parcel.flood).toBeNull();
    expect(parcel.usdaEligible).toBeNull();
    expect(parcel.vintage).toContain("unavailable");
  });
});
