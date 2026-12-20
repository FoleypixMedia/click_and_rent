/**
 * Equipment specifications: an ordered list of `{ label, value }` pairs shown
 * on the detail page's Specifications tab.
 *
 * Admin forms edit them as plain text, one pair per line (`Label: Value`).
 * The database stores the parsed array in `equipment.specifications` (jsonb).
 */

export type EquipmentSpecification = {
  label: string;
  value: string;
};

/** Parse the admin textarea format (`Label: Value` per line) into pairs. */
export function parseSpecificationsText(
  input: string,
): EquipmentSpecification[] {
  const specs: EquipmentSpecification[] = [];

  for (const rawLine of input.split("\n")) {
    const line = rawLine.trim();
    if (!line) continue;

    const colon = line.indexOf(":");
    const label = (colon === -1 ? line : line.slice(0, colon)).trim();
    const value = (colon === -1 ? "" : line.slice(colon + 1)).trim();

    if (label) specs.push({ label, value });
  }

  return specs;
}

/** Serialize stored specs back into the admin textarea format. */
export function serializeSpecifications(
  specs: EquipmentSpecification[] | null | undefined,
): string {
  return (specs ?? [])
    .map((spec) => `${spec.label}: ${spec.value}`)
    .join("\n");
}

/**
 * Coerce stored JSONB into a well-formed spec list, dropping malformed
 * entries. Keeps the detail page resilient to hand-edited rows.
 */
export function parseStoredSpecifications(
  value: unknown,
): EquipmentSpecification[] {
  if (!Array.isArray(value)) return [];

  const specs: EquipmentSpecification[] = [];

  for (const entry of value) {
    if (!entry || typeof entry !== "object") continue;

    const { label, value: rawValue } = entry as {
      label?: unknown;
      value?: unknown;
    };

    if (typeof label !== "string" || !label.trim()) continue;

    specs.push({
      label: label.trim(),
      value: typeof rawValue === "string" ? rawValue : "",
    });
  }

  return specs;
}
