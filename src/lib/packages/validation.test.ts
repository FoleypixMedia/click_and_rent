import { describe, expect, it } from "vitest";
import {
  equipmentFieldErrorKey,
  serviceFieldErrorKey,
  validateServicePackageDraft,
  type ServicePackageDraft,
} from "@/lib/packages/validation";

const EQUIPMENT_A = "5e000000-0000-4000-8000-000000000001";
const EQUIPMENT_B = "5e000000-0000-4000-8000-000000000002";

function draft(overrides: Partial<ServicePackageDraft> = {}): ServicePackageDraft {
  return {
    name: "Wedding Coverage",
    price: "1500.50",
    active: true,
    services: [
      { title: "Photography coverage", description: "Six hours, two shooters" },
      { title: "Highlight reel", description: "   " },
    ],
    equipment: [
      { equipmentId: EQUIPMENT_A, quantity: "1" },
      { equipmentId: EQUIPMENT_B, quantity: "2" },
    ],
    ...overrides,
  };
}

describe("validateServicePackageDraft", () => {
  it("trims text, normalizes blank descriptions, and parses numbers", () => {
    const result = validateServicePackageDraft(
      draft({
        name: "  Wedding Coverage  ",
        price: " 1500.5 ",
        services: [
          { title: "  Photography coverage  ", description: "   " },
        ],
        equipment: [{ equipmentId: ` ${EQUIPMENT_A} `, quantity: " 2 " }],
      }),
    );

    expect(result).toEqual({
      ok: true,
      fieldErrors: {},
      data: {
        name: "Wedding Coverage",
        price: 1500.5,
        active: true,
        services: [{ title: "Photography coverage", description: null }],
        equipment: [{ equipment_id: EQUIPMENT_A, quantity: 2 }],
      },
    });
  });

  it("allows a zero price and an inactive package", () => {
    const result = validateServicePackageDraft(
      draft({ price: "0", active: false }),
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.price).toBe(0);
      expect(result.data.active).toBe(false);
    }
  });

  it("rejects missing, long, and malformed prices", () => {
    expect(validateServicePackageDraft(draft({ price: "  " })).fieldErrors.price)
      .toBe("Price is required.");
    expect(validateServicePackageDraft(draft({ price: "abc" })).fieldErrors.price)
      .toBe("Enter a valid price.");
    expect(validateServicePackageDraft(draft({ price: "-0.01" })).fieldErrors.price)
      .toBe("Price must be 0 or greater.");
    expect(validateServicePackageDraft(draft({ price: "10.123" })).fieldErrors.price)
      .toBe("Price must have at most 2 decimal places.");
    expect(
      validateServicePackageDraft(draft({ price: "10000000000" })).fieldErrors
        .price,
    ).toBe("Price is too large.");
  });

  it("rejects a missing or overlong package name", () => {
    expect(validateServicePackageDraft(draft({ name: "   " })).fieldErrors.name)
      .toBe("Name is required.");
    expect(
      validateServicePackageDraft(draft({ name: "N".repeat(101) })).fieldErrors
        .name,
    ).toBe("Name must be 100 characters or fewer.");
  });

  it("requires at least one service and validates each service line", () => {
    const empty = validateServicePackageDraft(draft({ services: [] }));
    expect(empty.ok).toBe(false);
    expect(empty.fieldErrors.services).toBe("Include at least one service.");

    const invalid = validateServicePackageDraft(
      draft({
        services: [
          { title: "   ", description: "" },
          {
            title: "S".repeat(101),
            description: "D".repeat(501),
          },
        ],
      }),
    );
    expect(invalid.fieldErrors).toEqual({
      [serviceFieldErrorKey(0, "title")]: "Service title is required.",
      [serviceFieldErrorKey(1, "title")]:
        "Service title must be 100 characters or fewer.",
      [serviceFieldErrorKey(1, "description")]:
        "Service description must be 500 characters or fewer.",
    });
  });

  it("requires at least one equipment requirement and validates each row", () => {
    const empty = validateServicePackageDraft(draft({ equipment: [] }));
    expect(empty.ok).toBe(false);
    expect(empty.fieldErrors.equipment).toBe(
      "Include at least one equipment requirement.",
    );

    const invalid = validateServicePackageDraft(
      draft({
        equipment: [
          { equipmentId: "not-a-uuid", quantity: "1" },
          { equipmentId: EQUIPMENT_A, quantity: "0" },
          { equipmentId: EQUIPMENT_A, quantity: "1.5" },
          { equipmentId: EQUIPMENT_A, quantity: "1" },
        ],
      }),
    );
    expect(invalid.fieldErrors).toEqual({
      [equipmentFieldErrorKey(0, "equipmentId")]:
        "Each equipment requirement needs a valid equipment id.",
      [equipmentFieldErrorKey(1, "quantity")]:
        "Each equipment quantity must be a whole number of at least 1.",
      [equipmentFieldErrorKey(2, "equipmentId")]:
        "Each equipment model can appear only once in a service package.",
      [equipmentFieldErrorKey(2, "quantity")]:
        "Each equipment quantity must be a whole number of at least 1.",
      [equipmentFieldErrorKey(3, "equipmentId")]:
        "Each equipment model can appear only once in a service package.",
    });
  });

  it("rejects duplicate equipment ids ignoring UUID case", () => {
    const result = validateServicePackageDraft(
      draft({
        equipment: [
          { equipmentId: EQUIPMENT_A, quantity: "1" },
          { equipmentId: EQUIPMENT_A.toUpperCase(), quantity: "2" },
        ],
      }),
    );

    expect(result.ok).toBe(false);
    expect(result.fieldErrors[equipmentFieldErrorKey(1, "equipmentId")]).toBe(
      "Each equipment model can appear only once in a service package.",
    );
  });
});
