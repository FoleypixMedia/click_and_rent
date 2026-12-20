import { describe, expect, it } from "vitest";
import {
  parseSpecificationsText,
  parseStoredSpecifications,
  serializeSpecifications,
} from "@/lib/equipment/specifications";

describe("parseSpecificationsText", () => {
  it("parses one Label: Value pair per line and ignores blank lines", () => {
    expect(
      parseSpecificationsText(
        "  Weight: 1.6 kg \n\nMax height: 165 cm\nMaterial: Aluminum\n",
      ),
    ).toEqual([
      { label: "Weight", value: "1.6 kg" },
      { label: "Max height", value: "165 cm" },
      { label: "Material", value: "Aluminum" },
    ]);
  });

  it("keeps colons inside the value", () => {
    expect(parseSpecificationsText("Ports: USB-C: 1, HDMI: 1")).toEqual([
      { label: "Ports", value: "USB-C: 1, HDMI: 1" },
    ]);
  });

  it("treats a line without a colon as a label with an empty value", () => {
    expect(parseSpecificationsText("Water resistant")).toEqual([
      { label: "Water resistant", value: "" },
    ]);
  });

  it("returns an empty list for blank input", () => {
    expect(parseSpecificationsText("   \n  ")).toEqual([]);
  });
});

describe("serializeSpecifications", () => {
  it("joins specs back into one Label: Value per line", () => {
    expect(
      serializeSpecifications([
        { label: "Weight", value: "1.6 kg" },
        { label: "Material", value: "Aluminum" },
      ]),
    ).toBe("Weight: 1.6 kg\nMaterial: Aluminum");
  });

  it("returns an empty string for null or undefined", () => {
    expect(serializeSpecifications(null)).toBe("");
    expect(serializeSpecifications(undefined)).toBe("");
  });
});

describe("parseStoredSpecifications", () => {
  it("keeps well-formed entries and drops malformed ones", () => {
    expect(
      parseStoredSpecifications([
        { label: "Weight", value: "1.6 kg" },
        null,
        { label: "", value: "ignored" },
        { label: "Ports", value: 4 },
        "not-an-object",
      ]),
    ).toEqual([
      { label: "Weight", value: "1.6 kg" },
      { label: "Ports", value: "" },
    ]);
  });

  it("returns an empty list for non-array values", () => {
    expect(parseStoredSpecifications(null)).toEqual([]);
    expect(parseStoredSpecifications({ label: "Weight" })).toEqual([]);
  });
});
