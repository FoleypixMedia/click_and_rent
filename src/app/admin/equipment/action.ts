"use server";

/**
 * Admin equipment management: categories and equipment CRUD.
 *
 * All actions are guarded by `requireAdmin` and write through the
 * service-role client so RLS never blocks an admin. Validation returns
 * `fieldErrors` so the UI can mark individual inputs (consistent with
 * Scrum 21's per-field error pattern).
 *
 * Image uploads go to the `equipment-images` Supabase Storage bucket and
 * the resulting public URL is stored on `equipment.image_url`.
 */
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseSpecificationsText } from "@/lib/equipment/specifications";

type CategoryState =
  | {
      error: null;
      data: { id: string; name: string };
      fieldErrors?: Record<string, string>;
    }
  | {
      error: string;
      data: null;
      fieldErrors?: Record<string, string>;
    };

type EquipmentState =
  | {
      error: null;
      data: {
        id: string;
        name: string;
        categoryId: string;
      };
      fieldErrors?: Record<string, string>;
    }
  | {
      error: string;
      data: null;
      fieldErrors?: Record<string, string>;
    };

const NAME_REQUIRED = "Name is required.";
const NAME_TOO_LONG = "Name must be 100 characters or fewer.";
const PRICE_REQUIRED = "Price per day is required.";
const PRICE_NEGATIVE = "Price per day must be 0 or greater.";
const DEPRECATED_NEGATIVE = "Deprecated value must be 0 or greater.";
const CATEGORY_REQUIRED = "Choose a category.";
const DESCRIPTION_TOO_LONG = "Description must be 1000 characters or fewer.";
const BRAND_TOO_LONG = "Brand must be 100 characters or fewer.";
const SPECIFICATIONS_TOO_LONG =
  "Specifications must be 2000 characters or fewer.";
const IMAGE_URL_INVALID = "Image URL must start with http:// or https://.";

/* ------------------------------------------------------------------ helpers */

function validateCategory(name: string): Record<string, string> {
  const errors: Record<string, string> = {};

  if (!name.trim()) {
    errors.name = NAME_REQUIRED;
  } else if (name.trim().length > 100) {
    errors.name = NAME_TOO_LONG;
  }

  return errors;
}

function validateEquipment(fields: {
  name: string;
  categoryId: string;
  pricePerDay: string;
  deprecatedValue: string;
  description: string;
  brand: string;
  specifications: string;
  imageUrl: string;
}): Record<string, string> {
  const errors: Record<string, string> = {};

  if (!fields.name.trim()) {
    errors.name = NAME_REQUIRED;
  } else if (fields.name.trim().length > 100) {
    errors.name = NAME_TOO_LONG;
  }

  if (!fields.categoryId) {
    errors.categoryId = CATEGORY_REQUIRED;
  }

  const price = Number(fields.pricePerDay);
  if (fields.pricePerDay.trim() === "" || Number.isNaN(price)) {
    errors.pricePerDay = PRICE_REQUIRED;
  } else if (price < 0) {
    errors.pricePerDay = PRICE_NEGATIVE;
  }

  const deprecated = Number(fields.deprecatedValue);
  if (fields.deprecatedValue.trim() === "" || Number.isNaN(deprecated)) {
    errors.deprecatedValue = DEPRECATED_NEGATIVE;
  } else if (deprecated < 0) {
    errors.deprecatedValue = DEPRECATED_NEGATIVE;
  }

  if (fields.description.length > 1000) {
    errors.description = DESCRIPTION_TOO_LONG;
  }

  if (fields.brand.length > 100) {
    errors.brand = BRAND_TOO_LONG;
  }

  if (fields.specifications.length > 2000) {
    errors.specifications = SPECIFICATIONS_TOO_LONG;
  }

  if (fields.imageUrl && !/^https?:\/\//i.test(fields.imageUrl)) {
    errors.imageUrl = IMAGE_URL_INVALID;
  }

  return errors;
}

function parseSpecifications(input: string) {
  const specs = parseSpecificationsText(input);
  return specs.length > 0 ? specs : null;
}

/* -------------------------------------------------------------- categories */

export async function createCategory(
  _prevState: CategoryState | null,
  formData: FormData,
): Promise<CategoryState> {
  await requireAdmin();

  const name = ((formData.get("name") as string) ?? "").trim();
  const errors = validateCategory(name);

  if (Object.keys(errors).length > 0) {
    return {
      error: "Please fix the fields marked below and try again.",
      data: null,
      fieldErrors: errors,
    };
  }

  let service;
  try {
    service = createAdminClient();
  } catch {
    return {
      error: "Categories are temporarily unavailable. Please try again.",
      data: null,
    };
  }

  const { data, error } = await service
    .from("equipment_categories")
    .insert({ name })
    .select("id, name")
    .maybeSingle();

  if (error || !data) {
    if (
      typeof error === "object" &&
      error !== null &&
      "message" in error &&
      String((error as { message?: unknown }).message).includes("unique")
    ) {
      return {
        error: "That category already exists.",
        data: null,
        fieldErrors: { name: "That category already exists." },
      };
    }
    return {
      error: "Unable to create the category. Please try again.",
      data: null,
    };
  }

  revalidatePath("/admin/equipment");

  return { error: null, data: { id: data.id, name: data.name } };
}

export async function updateCategory(
  _prevState: CategoryState | null,
  formData: FormData,
): Promise<CategoryState> {
  await requireAdmin();

  const id = ((formData.get("id") as string) ?? "").trim();
  const name = ((formData.get("name") as string) ?? "").trim();
  const errors = validateCategory(name);

  if (Object.keys(errors).length > 0) {
    return {
      error: "Please fix the fields marked below and try again.",
      data: null,
      fieldErrors: errors,
    };
  }

  let service;
  try {
    service = createAdminClient();
  } catch {
    return {
      error: "Categories are temporarily unavailable. Please try again.",
      data: null,
    };
  }

  const { data, error } = await service
    .from("equipment_categories")
    .update({ name })
    .eq("id", id)
    .select("id, name")
    .maybeSingle();

  if (error || !data) {
    if (
      typeof error === "object" &&
      error !== null &&
      "message" in error &&
      String((error as { message?: unknown }).message).includes("unique")
    ) {
      return {
        error: "That category already exists.",
        data: null,
        fieldErrors: { name: "That category already exists." },
      };
    }
    return {
      error: "Unable to update the category. Please try again.",
      data: null,
    };
  }

  revalidatePath("/admin/equipment");

  return { error: null, data: { id: data.id, name: data.name } };
}

export async function archiveCategory(
  _prevState: CategoryState | null,
  formData: FormData,
): Promise<CategoryState> {
  await requireAdmin();

  const id = ((formData.get("id") as string) ?? "").trim();

  let service;
  try {
    service = createAdminClient();
  } catch {
    return {
      error: "Categories are temporarily unavailable. Please try again.",
      data: null,
    };
  }

  const { error } = await service
    .from("equipment_categories")
    .update({ archived: true })
    .eq("id", id);

  if (error) {
    return {
      error: "Unable to archive the category. Please try again.",
      data: null,
    };
  }

  revalidatePath("/admin/equipment");

  return { error: null, data: { id, name: "" } };
}

export async function restoreCategory(
  _prevState: CategoryState | null,
  formData: FormData,
): Promise<CategoryState> {
  await requireAdmin();

  const id = ((formData.get("id") as string) ?? "").trim();

  let service;
  try {
    service = createAdminClient();
  } catch {
    return {
      error: "Categories are temporarily unavailable. Please try again.",
      data: null,
    };
  }

  const { error } = await service
    .from("equipment_categories")
    .update({ archived: false })
    .eq("id", id);

  if (error) {
    return {
      error: "Unable to restore the category. Please try again.",
      data: null,
    };
  }

  revalidatePath("/admin/equipment");

  return { error: null, data: { id, name: "" } };
}

/* ---------------------------------------------------------------- equipment */

export async function createEquipment(
  _prevState: EquipmentState | null,
  formData: FormData,
): Promise<EquipmentState> {
  await requireAdmin();

  const name = ((formData.get("name") as string) ?? "").trim();
  const categoryId = ((formData.get("categoryId") as string) ?? "").trim();
  const pricePerDay = ((formData.get("pricePerDay") as string) ?? "").trim();
  const deprecatedValue = (
    (formData.get("deprecatedValue") as string) ?? ""
  ).trim();
  const description = ((formData.get("description") as string) ?? "").trim();
  const brand = ((formData.get("brand") as string) ?? "").trim();
  const specificationsInput = (
    (formData.get("specifications") as string) ?? ""
  ).trim();
  const imageUrlInput = ((formData.get("imageUrl") as string) ?? "").trim();

  const errors = validateEquipment({
    name,
    categoryId,
    pricePerDay,
    deprecatedValue,
    description,
    brand,
    specifications: specificationsInput,
    imageUrl: imageUrlInput,
  });

  if (Object.keys(errors).length > 0) {
    return {
      error: "Please fix the fields marked below and try again.",
      data: null,
      fieldErrors: errors,
    };
  }

  // A pasted URL is used unless a file is uploaded (the file wins).
  let imageUrl: string | null = imageUrlInput || null;
  const file = formData.get("image");
  if (file instanceof File && file.size > 0) {
    let service;
    try {
      service = createAdminClient();
    } catch {
      return {
        error: "Equipment uploads are temporarily unavailable. Please try again.",
        data: null,
      };
    }

    const fileExt = file.name.split(".").pop() ?? "bin";
    const fileName = `${crypto.randomUUID()}.${fileExt}`;
    const arrayBuffer = await file.arrayBuffer();

    const { error: uploadError } = await service.storage
      .from("equipment-images")
      .upload(fileName, arrayBuffer, {
        contentType: file.type,
        upsert: false,
      });

    if (uploadError) {
      return {
        error: "Unable to upload the image. Please try again.",
        data: null,
      };
    }

    const { data: urlData } = service.storage
      .from("equipment-images")
      .getPublicUrl(fileName);

    imageUrl = urlData.publicUrl;
  }

  let service;
  try {
    service = createAdminClient();
  } catch {
    return {
      error: "Equipment is temporarily unavailable. Please try again.",
      data: null,
    };
  }

  const { data, error } = await service
    .from("equipment")
    .insert({
      category_id: categoryId,
      name,
      description: description || null,
      brand: brand || null,
      specifications: parseSpecifications(specificationsInput),
      price_per_day: Number(pricePerDay),
      deprecated_value: Number(deprecatedValue),
      // Stock is derived from registered units and starts empty.
      stock: 0,
      image_url: imageUrl,
    })
    .select("id, name, category_id")
    .maybeSingle();

  if (error || !data) {
    return {
      error: "Unable to create the equipment. Please try again.",
      data: null,
    };
  }

  revalidatePath("/admin/equipment");

  return {
    error: null,
    data: {
      id: data.id,
      name: data.name,
      categoryId: data.category_id,
    },
  };
}

export async function updateEquipment(
  _prevState: EquipmentState | null,
  formData: FormData,
): Promise<EquipmentState> {
  await requireAdmin();

  const id = ((formData.get("id") as string) ?? "").trim();
  const name = ((formData.get("name") as string) ?? "").trim();
  const categoryId = ((formData.get("categoryId") as string) ?? "").trim();
  const pricePerDay = ((formData.get("pricePerDay") as string) ?? "").trim();
  const deprecatedValue = (
    (formData.get("deprecatedValue") as string) ?? ""
  ).trim();
  const description = ((formData.get("description") as string) ?? "").trim();
  const brand = ((formData.get("brand") as string) ?? "").trim();
  const specificationsInput = (
    (formData.get("specifications") as string) ?? ""
  ).trim();
  const imageUrlInput = ((formData.get("imageUrl") as string) ?? "").trim();

  const errors = validateEquipment({
    name,
    categoryId,
    pricePerDay,
    deprecatedValue,
    description,
    brand,
    specifications: specificationsInput,
    imageUrl: imageUrlInput,
  });

  if (Object.keys(errors).length > 0) {
    return {
      error: "Please fix the fields marked below and try again.",
      data: null,
      fieldErrors: errors,
    };
  }

  // A newly uploaded file wins; otherwise a submitted imageUrl (possibly
  // empty, to clear) replaces the stored image. If neither is present the
  // existing image is left untouched.
  let imageUrl: string | null | undefined;
  const file = formData.get("image");
  if (file instanceof File && file.size > 0) {
    let service;
    try {
      service = createAdminClient();
    } catch {
      return {
        error: "Equipment uploads are temporarily unavailable. Please try again.",
        data: null,
      };
    }

    const fileExt = file.name.split(".").pop() ?? "bin";
    const fileName = `${crypto.randomUUID()}.${fileExt}`;
    const arrayBuffer = await file.arrayBuffer();

    const { error: uploadError } = await service.storage
      .from("equipment-images")
      .upload(fileName, arrayBuffer, {
        contentType: file.type,
        upsert: false,
      });

    if (uploadError) {
      return {
        error: "Unable to upload the image. Please try again.",
        data: null,
      };
    }

    const { data: urlData } = service.storage
      .from("equipment-images")
      .getPublicUrl(fileName);

    imageUrl = urlData.publicUrl;
  } else if (formData.has("imageUrl")) {
    imageUrl = imageUrlInput || null;
  }

  let service;
  try {
    service = createAdminClient();
  } catch {
    return {
      error: "Equipment is temporarily unavailable. Please try again.",
      data: null,
    };
  }

  // Stock is derived from unit statuses and intentionally never written here.
  const updateData: Record<string, unknown> = {
    category_id: categoryId,
    name,
    description: description || null,
    brand: brand || null,
    specifications: parseSpecifications(specificationsInput),
    price_per_day: Number(pricePerDay),
    deprecated_value: Number(deprecatedValue),
  };

  if (imageUrl !== undefined) {
    updateData.image_url = imageUrl;
  }

  const { data, error } = await service
    .from("equipment")
    .update(updateData)
    .eq("id", id)
    .select("id, name, category_id")
    .maybeSingle();

  if (error || !data) {
    return {
      error: "Unable to update the equipment. Please try again.",
      data: null,
    };
  }

  revalidatePath("/admin/equipment");

  return {
    error: null,
    data: {
      id: data.id,
      name: data.name,
      categoryId: data.category_id,
    },
  };
}

export async function archiveEquipment(
  _prevState: EquipmentState | null,
  formData: FormData,
): Promise<EquipmentState> {
  await requireAdmin();

  const id = ((formData.get("id") as string) ?? "").trim();

  let service;
  try {
    service = createAdminClient();
  } catch {
    return {
      error: "Equipment is temporarily unavailable. Please try again.",
      data: null,
    };
  }

  const { error } = await service
    .from("equipment")
    .update({ archived: true })
    .eq("id", id);

  if (error) {
    return {
      error: "Unable to archive the equipment. Please try again.",
      data: null,
    };
  }

  revalidatePath("/admin/equipment");

  return { error: null, data: { id, name: "", categoryId: "" } };
}

export async function restoreEquipment(
  _prevState: EquipmentState | null,
  formData: FormData,
): Promise<EquipmentState> {
  await requireAdmin();

  const id = ((formData.get("id") as string) ?? "").trim();

  let service;
  try {
    service = createAdminClient();
  } catch {
    return {
      error: "Equipment is temporarily unavailable. Please try again.",
      data: null,
    };
  }

  const { error } = await service
    .from("equipment")
    .update({ archived: false })
    .eq("id", id);

  if (error) {
    return {
      error: "Unable to restore the equipment. Please try again.",
      data: null,
    };
  }

  revalidatePath("/admin/equipment");

  return { error: null, data: { id, name: "", categoryId: "" } };
}

export type { CategoryState, EquipmentState };
