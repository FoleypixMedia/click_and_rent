/**
 * Public service package read model helpers.
 *
 * Rows arrive from the security-definer public read RPCs as JSON. Parsing at
 * this boundary keeps malformed payloads from crashing the catalogue and
 * preserves the database-defined order of services and equipment.
 */
import { isUuid } from "@/lib/validation";

export type PublicPackageService = {
  id: string;
  title: string;
  description: string | null;
};

export type PublicPackageEquipment = {
  equipmentId: string;
  name: string;
  quantity: number;
  archived: boolean;
};

export type PublicServicePackage = {
  id: string;
  name: string;
  price: number;
  services: PublicPackageService[];
  equipment: PublicPackageEquipment[];
};

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function parseService(value: unknown): PublicPackageService | null {
  const row = asRecord(value);
  if (
    !row ||
    !isUuid(row.id) ||
    !isNonEmptyString(row.title) ||
    (row.description !== null && typeof row.description !== "string")
  ) {
    return null;
  }

  return {
    id: row.id,
    title: row.title,
    description: row.description,
  };
}

function parseEquipment(value: unknown): PublicPackageEquipment | null {
  const row = asRecord(value);
  if (
    !row ||
    !isUuid(row.equipment_id) ||
    !isNonEmptyString(row.name) ||
    typeof row.quantity !== "number" ||
    !Number.isInteger(row.quantity) ||
    row.quantity < 1 ||
    typeof row.archived !== "boolean"
  ) {
    return null;
  }

  return {
    equipmentId: row.equipment_id,
    name: row.name,
    quantity: row.quantity,
    archived: row.archived,
  };
}

export function parsePublicPackage(
  value: unknown,
): PublicServicePackage | null {
  const row = asRecord(value);
  if (
    !row ||
    !isUuid(row.id) ||
    !isNonEmptyString(row.name) ||
    typeof row.price !== "number" ||
    !Number.isFinite(row.price) ||
    row.price < 0 ||
    !Array.isArray(row.services) ||
    !Array.isArray(row.equipment)
  ) {
    return null;
  }

  const services: PublicPackageService[] = [];
  for (const item of row.services) {
    const service = parseService(item);
    if (!service) return null;
    services.push(service);
  }

  const equipment: PublicPackageEquipment[] = [];
  for (const item of row.equipment) {
    const requirement = parseEquipment(item);
    if (!requirement) return null;
    equipment.push(requirement);
  }

  return {
    id: row.id,
    name: row.name,
    price: row.price,
    services,
    equipment,
  };
}

export function parsePublicPackages(
  value: unknown,
): PublicServicePackage[] | null {
  if (!Array.isArray(value)) return null;

  const packages: PublicServicePackage[] = [];
  for (const item of value) {
    const parsed = parsePublicPackage(item);
    if (!parsed) return null;
    packages.push(parsed);
  }
  return packages;
}
