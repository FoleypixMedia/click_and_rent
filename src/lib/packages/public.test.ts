import { describe, expect, it } from "vitest";
import {
  parsePublicPackage,
  parsePublicPackages,
} from "@/lib/packages/public";

const PACKAGE_ID = "7f000000-0000-4000-8000-000000000001";
const SERVICE_ID = "7f000000-0000-4000-8000-000000000002";
const EQUIPMENT_ID = "7f000000-0000-4000-8000-000000000003";

const validPackage = {
  id: PACKAGE_ID,
  name: "Wedding Coverage",
  price: 2499.99,
  services: [
    {
      id: SERVICE_ID,
      title: "Full-day coverage",
      description: "Ten hours with second shooter",
    },
    { id: "7f000000-0000-4000-8000-000000000004", title: "Same-day edit", description: null },
  ],
  equipment: [
    {
      equipment_id: EQUIPMENT_ID,
      name: "FX3 Cinema Camera",
      quantity: 2,
      archived: false,
    },
    {
      equipment_id: "7f000000-0000-4000-8000-000000000005",
      name: "Light Kit",
      quantity: 1,
      archived: true,
    },
  ],
};

describe("parsePublicPackage", () => {
  it("parses a package with its ordered services and equipment requirements", () => {
    expect(parsePublicPackage(validPackage)).toEqual({
      id: PACKAGE_ID,
      name: "Wedding Coverage",
      price: 2499.99,
      services: [
        {
          id: SERVICE_ID,
          title: "Full-day coverage",
          description: "Ten hours with second shooter",
        },
        {
          id: "7f000000-0000-4000-8000-000000000004",
          title: "Same-day edit",
          description: null,
        },
      ],
      equipment: [
        {
          equipmentId: EQUIPMENT_ID,
          name: "FX3 Cinema Camera",
          quantity: 2,
          archived: false,
        },
        {
          equipmentId: "7f000000-0000-4000-8000-000000000005",
          name: "Light Kit",
          quantity: 1,
          archived: true,
        },
      ],
    });
  });

  it("rejects malformed package payloads", () => {
    expect(parsePublicPackage(null)).toBeNull();
    expect(parsePublicPackage([])).toBeNull();
    expect(parsePublicPackage({ ...validPackage, id: "not-a-uuid" })).toBeNull();
    expect(parsePublicPackage({ ...validPackage, name: "   " })).toBeNull();
    expect(parsePublicPackage({ ...validPackage, price: -1 })).toBeNull();
    expect(parsePublicPackage({ ...validPackage, price: "2499.99" })).toBeNull();
    expect(parsePublicPackage({ ...validPackage, services: "none" })).toBeNull();
    expect(parsePublicPackage({ ...validPackage, equipment: null })).toBeNull();
    expect(
      parsePublicPackage({
        ...validPackage,
        services: [{ ...validPackage.services[0], id: "bad" }],
      }),
    ).toBeNull();
    expect(
      parsePublicPackage({
        ...validPackage,
        equipment: [{ ...validPackage.equipment[0], quantity: 0 }],
      }),
    ).toBeNull();
    expect(
      parsePublicPackage({
        ...validPackage,
        equipment: [{ ...validPackage.equipment[0], archived: "no" }],
      }),
    ).toBeNull();
  });
});

describe("parsePublicPackages", () => {
  it("parses every package in a valid list in order", () => {
    expect(
      parsePublicPackages([
        validPackage,
        { ...validPackage, name: "Podcast Studio", price: 0 },
      ]),
    ).toEqual([
      expect.objectContaining({ id: PACKAGE_ID, name: "Wedding Coverage" }),
      expect.objectContaining({ name: "Podcast Studio", price: 0 }),
    ]);
  });

  it("returns an empty list for an empty payload", () => {
    expect(parsePublicPackages([])).toEqual([]);
  });

  it("rejects non-array payloads and any malformed package", () => {
    expect(parsePublicPackages(null)).toBeNull();
    expect(parsePublicPackages({})).toBeNull();
    expect(parsePublicPackages("[]")).toBeNull();
    expect(
      parsePublicPackages([validPackage, { ...validPackage, id: "bad" }]),
    ).toBeNull();
    expect(parsePublicPackages([validPackage, null])).toBeNull();
  });
});
