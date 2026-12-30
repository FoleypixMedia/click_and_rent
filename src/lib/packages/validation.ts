/**
 * Pure validation and normalization for admin service package forms.
 *
 * Mirrors the database RPC rules so the modal can flag fields before a write
 * and keeps the submitted FormData shape out of the server action.
 */

export const SERVICE_PACKAGE_NAME_MAX = 100;
export const SERVICE_PACKAGE_SERVICE_TITLE_MAX = 100;
export const SERVICE_PACKAGE_SERVICE_DESCRIPTION_MAX = 500;
export const SERVICE_PACKAGE_PRICE_MAX = 9999999999.99;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PRICE_PATTERN = /^-?(?:\d+(?:\.\d*)?|\.\d+)$/;
const QUANTITY_PATTERN = /^[1-9][0-9]{0,8}$/;

export type ServicePackageServiceDraft = {
  title: string;
  description: string;
};

export type ServicePackageEquipmentDraft = {
  equipmentId: string;
  quantity: string;
};

export type ServicePackageDraft = {
  name: string;
  price: string;
  active: boolean;
  services: ServicePackageServiceDraft[];
  equipment: ServicePackageEquipmentDraft[];
};

export type ServicePackageInput = {
  name: string;
  price: number;
  active: boolean;
  services: Array<{ title: string; description: string | null }>;
  equipment: Array<{ equipment_id: string; quantity: number }>;
};

export type ServicePackageValidation =
  | {
      ok: true;
      data: ServicePackageInput;
      fieldErrors: Record<string, string>;
    }
  | {
      ok: false;
      data: null;
      fieldErrors: Record<string, string>;
    };

/** Field-error keys used by the shared add/edit package form. */
export function serviceFieldErrorKey(
  index: number,
  field: "title" | "description",
): string {
  return `services.${index}.${field}`;
}

export function equipmentFieldErrorKey(
  index: number,
  field: "equipmentId" | "quantity",
): string {
  return `equipment.${index}.${field}`;
}

export function validateServicePackageDraft(
  draft: ServicePackageDraft,
): ServicePackageValidation {
  const fieldErrors: Record<string, string> = {};

  const name = draft.name.trim();
  if (!name) {
    fieldErrors.name = "Name is required.";
  } else if (name.length > SERVICE_PACKAGE_NAME_MAX) {
    fieldErrors.name = "Name must be 100 characters or fewer.";
  }

  let price: number | null = null;
  const rawPrice = draft.price.trim();
  if (!rawPrice) {
    fieldErrors.price = "Price is required.";
  } else if (!PRICE_PATTERN.test(rawPrice)) {
    fieldErrors.price = "Enter a valid price.";
  } else {
    const parsed = Number(rawPrice);
    const decimalPlaces = rawPrice.split(".")[1]?.length ?? 0;
    if (parsed < 0) {
      fieldErrors.price = "Price must be 0 or greater.";
    } else if (!Number.isFinite(parsed)) {
      fieldErrors.price = "Price is too large.";
    } else if (decimalPlaces > 2) {
      fieldErrors.price = "Price must have at most 2 decimal places.";
    } else if (parsed > SERVICE_PACKAGE_PRICE_MAX) {
      fieldErrors.price = "Price is too large.";
    } else {
      price = parsed;
    }
  }

  if (draft.services.length < 1) {
    fieldErrors.services = "Include at least one service.";
  }

  const services: ServicePackageInput["services"] = [];
  draft.services.forEach((service, index) => {
    const title = service.title.trim();
    if (!title) {
      fieldErrors[serviceFieldErrorKey(index, "title")] =
        "Service title is required.";
    } else if (title.length > SERVICE_PACKAGE_SERVICE_TITLE_MAX) {
      fieldErrors[serviceFieldErrorKey(index, "title")] =
        "Service title must be 100 characters or fewer.";
    }

    const description = service.description.trim();
    if (description.length > SERVICE_PACKAGE_SERVICE_DESCRIPTION_MAX) {
      fieldErrors[serviceFieldErrorKey(index, "description")] =
        "Service description must be 500 characters or fewer.";
    }

    services.push({ title, description: description || null });
  });

  if (draft.equipment.length < 1) {
    fieldErrors.equipment = "Include at least one equipment requirement.";
  }

  const equipment: ServicePackageInput["equipment"] = [];
  const seenEquipment = new Set<string>();
  draft.equipment.forEach((requirement, index) => {
    const equipmentId = requirement.equipmentId.trim();
    const validId = UUID_PATTERN.test(equipmentId);

    if (!validId) {
      fieldErrors[equipmentFieldErrorKey(index, "equipmentId")] =
        "Each equipment requirement needs a valid equipment id.";
    } else if (seenEquipment.has(equipmentId.toLowerCase())) {
      fieldErrors[equipmentFieldErrorKey(index, "equipmentId")] =
        "Each equipment model can appear only once in a service package.";
    } else {
      seenEquipment.add(equipmentId.toLowerCase());
    }

    const rawQuantity = requirement.quantity.trim();
    let quantity: number | null = null;
    if (!QUANTITY_PATTERN.test(rawQuantity)) {
      fieldErrors[equipmentFieldErrorKey(index, "quantity")] =
        "Each equipment quantity must be a whole number of at least 1.";
    } else {
      quantity = Number(rawQuantity);
    }

    if (validId && quantity !== null) {
      equipment.push({ equipment_id: equipmentId, quantity });
    }
  });

  if (Object.keys(fieldErrors).length > 0 || price === null) {
    return { ok: false, data: null, fieldErrors };
  }

  return {
    ok: true,
    data: {
      name,
      price,
      active: draft.active,
      services,
      equipment,
    },
    fieldErrors: {},
  };
}
