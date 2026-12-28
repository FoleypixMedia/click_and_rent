"use server";

/**
 * Admin media service package management.
 *
 * All actions are guarded by `requireAdmin` and write through the
 * service-role client's atomic RPCs, so package headers and ordered child
 * rows change together. Validation returns `fieldErrors` for the modal form,
 * matching the equipment admin actions.
 */
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  validateServicePackageDraft,
  type ServicePackageDraft,
} from "@/lib/packages/validation";

export type PackageState =
  | {
      error: null;
      data: { id: string; name: string; active: boolean };
      fieldErrors?: Record<string, string>;
    }
  | {
      error: string;
      data: null;
      fieldErrors?: Record<string, string>;
    };

const VALIDATION_ERROR = "Please fix the fields marked below and try again.";
const UNAVAILABLE_ERROR =
  "Service packages are temporarily unavailable. Please try again.";
const PACKAGE_REQUIRED = "Service package is required.";
const ACTIVE_REQUIRED = "Active state is required.";
const NAME_TAKEN = "A service package with that name already exists.";
const PACKAGE_NOT_FOUND = "That service package no longer exists.";
const EQUIPMENT_UNAVAILABLE =
  "One or more selected equipment models are unavailable or archived. Replace or remove them and try again.";
const EQUIPMENT_ARCHIVED_ON_ACTIVATE =
  "Included equipment is archived. Replace or remove it before activating this package.";

type RpcPackage = {
  id: string;
  name: string;
  active: boolean;
};

const FIELD_ERROR_MESSAGES: Array<[string, string]> = [
  ["Name is required.", "name"],
  ["Name must be 100 characters or fewer.", "name"],
  ["Price is required.", "price"],
  ["Price must be 0 or greater.", "price"],
  ["Price must have at most 2 decimal places.", "price"],
  ["Price is too large.", "price"],
  ["Included services must be a JSON array.", "services"],
  ["Include at least one service.", "services"],
  ["Each included service needs a title.", "services"],
  ["Service title is required.", "services"],
  ["Service title must be 100 characters or fewer.", "services"],
  ["Service description must be 500 characters or fewer.", "services"],
  ["Equipment requirements must be a JSON array.", "equipment"],
  ["Include at least one equipment requirement.", "equipment"],
  [
    "Each equipment requirement needs an equipment id and quantity.",
    "equipment",
  ],
  ["Each equipment requirement needs a valid equipment id.", "equipment"],
  [
    "Each equipment model can appear only once in a service package.",
    "equipment",
  ],
  [
    "Each equipment quantity must be a whole number of at least 1.",
    "equipment",
  ],
];

function formString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function formStrings(formData: FormData, key: string): string[] {
  return formData
    .getAll(key)
    .map((value) => (typeof value === "string" ? value : ""));
}

function draftFromFormData(formData: FormData): ServicePackageDraft {
  const titles = formStrings(formData, "serviceTitle");
  const descriptions = formStrings(formData, "serviceDescription");
  const equipmentIds = formStrings(formData, "equipmentId");
  const quantities = formStrings(formData, "equipmentQuantity");
  const activeValue = formData.get("active");

  return {
    name: formString(formData, "name"),
    price: formString(formData, "price"),
    active: activeValue === "true" || activeValue === "on",
    services: titles.map((title, index) => ({
      title,
      description: descriptions[index] ?? "",
    })),
    equipment: equipmentIds.map((equipmentId, index) => ({
      equipmentId,
      quantity: quantities[index] ?? "",
    })),
  };
}

function rpcErrorCode(error: unknown): string {
  if (error && typeof error === "object" && "code" in error) {
    return String((error as { code?: unknown }).code ?? "");
  }
  return "";
}

function rpcErrorMessage(error: unknown): string {
  if (error && typeof error === "object" && "message" in error) {
    return String((error as { message?: unknown }).message ?? "");
  }
  return "";
}

function parseRpcPackage(data: unknown): RpcPackage | null {
  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    return null;
  }
  const row = data as Record<string, unknown>;
  if (
    typeof row.id !== "string" ||
    typeof row.name !== "string" ||
    typeof row.active !== "boolean"
  ) {
    return null;
  }
  return { id: row.id, name: row.name, active: row.active };
}

function mapRpcError(error: unknown, fallback: string): PackageState {
  const code = rpcErrorCode(error);
  const message = rpcErrorMessage(error);

  if (
    code === "23505" ||
    message.includes("A service package with that name already exists.") ||
    message.includes("service_packages_name_lower_key")
  ) {
    return {
      error: NAME_TAKEN,
      data: null,
      fieldErrors: { name: NAME_TAKEN },
    };
  }

  if (message.includes("Equipment not found or archived.")) {
    return {
      error: EQUIPMENT_UNAVAILABLE,
      data: null,
      fieldErrors: { equipment: EQUIPMENT_UNAVAILABLE },
    };
  }

  if (message.includes("Included equipment is archived.")) {
    return {
      error: EQUIPMENT_ARCHIVED_ON_ACTIVATE,
      data: null,
      fieldErrors: { equipment: EQUIPMENT_ARCHIVED_ON_ACTIVATE },
    };
  }

  if (message.includes("Service package not found.")) {
    return { error: PACKAGE_NOT_FOUND, data: null };
  }

  if (message.includes("Service package is required.")) {
    return { error: PACKAGE_REQUIRED, data: null };
  }

  if (message.includes("Active state is required.")) {
    return { error: ACTIVE_REQUIRED, data: null };
  }

  for (const [snippet, field] of FIELD_ERROR_MESSAGES) {
    if (message.includes(snippet)) {
      return {
        error: snippet,
        data: null,
        fieldErrors: { [field]: snippet },
      };
    }
  }

  return { error: fallback, data: null };
}

export async function createPackage(
  _prevState: PackageState | null,
  formData: FormData,
): Promise<PackageState> {
  await requireAdmin();

  const validation = validateServicePackageDraft(draftFromFormData(formData));
  if (!validation.ok) {
    return {
      error: VALIDATION_ERROR,
      data: null,
      fieldErrors: validation.fieldErrors,
    };
  }

  let service;
  try {
    service = createAdminClient();
  } catch {
    return { error: UNAVAILABLE_ERROR, data: null };
  }

  const { data, error } = await service.rpc("create_service_package", {
    p_name: validation.data.name,
    p_price: validation.data.price,
    p_active: validation.data.active,
    p_services: validation.data.services,
    p_equipment: validation.data.equipment,
  });

  if (error || !data) {
    return mapRpcError(
      error,
      "Unable to create the service package. Please try again.",
    );
  }

  const row = parseRpcPackage(data);
  if (!row) {
    return {
      error: "Unable to create the service package. Please try again.",
      data: null,
    };
  }

  revalidatePath("/admin/packages");

  return { error: null, data: row };
}

export async function updatePackage(
  _prevState: PackageState | null,
  formData: FormData,
): Promise<PackageState> {
  await requireAdmin();

  const id = formString(formData, "id").trim();
  if (!id) {
    return { error: PACKAGE_REQUIRED, data: null };
  }

  const validation = validateServicePackageDraft(draftFromFormData(formData));
  if (!validation.ok) {
    return {
      error: VALIDATION_ERROR,
      data: null,
      fieldErrors: validation.fieldErrors,
    };
  }

  let service;
  try {
    service = createAdminClient();
  } catch {
    return { error: UNAVAILABLE_ERROR, data: null };
  }

  const { data, error } = await service.rpc("update_service_package", {
    p_package_id: id,
    p_name: validation.data.name,
    p_price: validation.data.price,
    p_active: validation.data.active,
    p_services: validation.data.services,
    p_equipment: validation.data.equipment,
  });

  if (error || !data) {
    return mapRpcError(
      error,
      "Unable to update the service package. Please try again.",
    );
  }

  const row = parseRpcPackage(data);
  if (!row) {
    return {
      error: "Unable to update the service package. Please try again.",
      data: null,
    };
  }

  revalidatePath("/admin/packages");

  return { error: null, data: row };
}

export async function setPackageActive(
  _prevState: PackageState | null,
  formData: FormData,
): Promise<PackageState> {
  await requireAdmin();

  const id = formString(formData, "id").trim();
  if (!id) {
    return { error: PACKAGE_REQUIRED, data: null };
  }

  const activeValue = formData.get("active");
  const active =
    activeValue === "true" ? true : activeValue === "false" ? false : null;
  if (active === null) {
    return { error: ACTIVE_REQUIRED, data: null };
  }

  let service;
  try {
    service = createAdminClient();
  } catch {
    return { error: UNAVAILABLE_ERROR, data: null };
  }

  const { data, error } = await service.rpc("set_service_package_active", {
    p_package_id: id,
    p_active: active,
  });

  if (error || !data) {
    return mapRpcError(
      error,
      "Unable to update the service package status. Please try again.",
    );
  }

  const row = parseRpcPackage(data);
  if (!row) {
    return {
      error: "Unable to update the service package status. Please try again.",
      data: null,
    };
  }

  revalidatePath("/admin/packages");

  return { error: null, data: row };
}
