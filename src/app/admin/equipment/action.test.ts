import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockGetClaims,
  mockRedirect,
  mockCreateAdminClient,
  mockFrom,
  mockInsert,
  mockSelect,
  mockMaybeSingle,
  mockUpdate,
  mockEq,
  mockRevalidatePath,
  mockStorageFrom,
  mockStorageUpload,
  mockStorageGetPublicUrl,
  mockServerFrom,
  mockServerSelect,
  mockServerEq,
  mockServerMaybeSingle,
} = vi.hoisted(() => ({
  mockGetClaims: vi.fn(),
  mockRedirect: vi.fn(),
  mockCreateAdminClient: vi.fn(),
  mockFrom: vi.fn(),
  mockInsert: vi.fn(),
  mockSelect: vi.fn(),
  mockMaybeSingle: vi.fn(),
  mockUpdate: vi.fn(),
  mockEq: vi.fn(),
  mockRevalidatePath: vi.fn(),
  mockStorageFrom: vi.fn(),
  mockStorageUpload: vi.fn(),
  mockStorageGetPublicUrl: vi.fn(),
  mockServerFrom: vi.fn(),
  mockServerSelect: vi.fn(),
  mockServerEq: vi.fn(),
  mockServerMaybeSingle: vi.fn(),
}));

vi.mock("next/navigation", () => ({ redirect: mockRedirect }));
vi.mock("next/cache", () => ({ revalidatePath: mockRevalidatePath }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getClaims: mockGetClaims },
    from: mockServerFrom,
  }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: mockCreateAdminClient,
}));

import {
  createCategory,
  updateCategory,
  archiveCategory,
  restoreCategory,
  createEquipment,
  updateEquipment,
  archiveEquipment,
  restoreEquipment,
  type CategoryState,
  type EquipmentState,
} from "@/app/admin/equipment/action";

const ADMIN_ID = "11111111-1111-1111-1111-111111111111";
const CATEGORY_ID = "22222222-2222-2222-2222-222222222222";
const EQUIPMENT_ID = "33333333-3333-3333-3333-333333333333";

function claimsFor(role: string) {
  return {
    data: {
      claims: {
        sub: ADMIN_ID,
        email: "admin@example.com",
        app_metadata: { role },
        user_metadata: { full_name: "Ada Admin" },
      },
    },
    error: null,
  };
}

function toCategoryFormData(name: string): FormData {
  const fd = new FormData();
  fd.set("name", name);
  return fd;
}

function toEquipmentFormData(overrides: Record<string, string> = {}): FormData {
  const fd = new FormData();
  fd.set("name", "Test Camera");
  fd.set("categoryId", CATEGORY_ID);
  fd.set("pricePerDay", "1500");
  fd.set("deprecatedValue", "500");
  for (const [key, value] of Object.entries(overrides)) {
    fd.set(key, value);
  }
  return fd;
}

function mockAdminClient() {
  const service = {
    from: mockFrom,
    storage: {
      from: mockStorageFrom,
    },
  };
  mockCreateAdminClient.mockReturnValue(service);
  return service;
}

function mockCategoryChain(result: { data: unknown; error: unknown }) {
  mockFrom.mockReturnValue({ insert: mockInsert });
  mockInsert.mockReturnValue({ select: mockSelect });
  mockSelect.mockReturnValue({ maybeSingle: mockMaybeSingle });
  mockMaybeSingle.mockResolvedValue(result);
}

function mockEquipmentChain(result: { data: unknown; error: unknown }) {
  mockFrom.mockReturnValue({ insert: mockInsert });
  mockInsert.mockReturnValue({ select: mockSelect });
  mockSelect.mockReturnValue({ maybeSingle: mockMaybeSingle });
  mockMaybeSingle.mockResolvedValue(result);
}

describe("equipment server actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetClaims.mockResolvedValue(claimsFor("admin"));
    mockRedirect.mockImplementation(() => {
      throw new Error("NEXT_REDIRECT");
    });
    mockRevalidatePath.mockImplementation(() => {});
    vi.stubGlobal("crypto", {
      randomUUID: () => "test-uuid-1234",
    });

    // Server client used by requireAdmin
    mockServerFrom.mockReturnValue({ select: mockServerSelect });
    mockServerSelect.mockReturnValue({ eq: mockServerEq });
    mockServerEq.mockReturnValue({ maybeSingle: mockServerMaybeSingle });
    mockServerMaybeSingle.mockResolvedValue({
      data: { role: "admin" },
      error: null,
    });
  });

  describe("createCategory", () => {
    it("denies anonymous callers", async () => {
      mockGetClaims.mockResolvedValue({ data: { claims: null }, error: null });

      await expect(
        createCategory(null, toCategoryFormData("Cameras")),
      ).rejects.toThrow("NEXT_REDIRECT");

      expect(mockRedirect).toHaveBeenCalledWith("/auth/sign-in");
      expect(mockCreateAdminClient).not.toHaveBeenCalled();
    });

    it("denies customers", async () => {
      mockGetClaims.mockResolvedValue(claimsFor("customer"));

      await expect(
        createCategory(null, toCategoryFormData("Cameras")),
      ).rejects.toThrow("NEXT_REDIRECT");

      expect(mockRedirect).toHaveBeenCalledWith("/");
    });

    it("rejects an empty name", async () => {
      const result = await createCategory(null, toCategoryFormData("   "));

      expect(result.data).toBeNull();
      expect(result.error).toContain("fix the fields");
      expect((result as CategoryState).fieldErrors).toEqual({
        name: "Name is required.",
      });
      expect(mockCreateAdminClient).not.toHaveBeenCalled();
    });

    it("rejects a name over 100 characters", async () => {
      const result = await createCategory(
        null,
        toCategoryFormData("A".repeat(101)),
      );

      expect(result.data).toBeNull();
      expect((result as CategoryState).fieldErrors).toEqual({
        name: "Name must be 100 characters or fewer.",
      });
    });

    it("creates a category and revalidates", async () => {
      mockAdminClient();
      mockCategoryChain({
        data: { id: CATEGORY_ID, name: "Cameras" },
        error: null,
      });

      const result = await createCategory(null, toCategoryFormData("Cameras"));

      expect(mockFrom).toHaveBeenCalledWith("equipment_categories");
      expect(mockInsert).toHaveBeenCalledWith({ name: "Cameras" });
      expect(mockRevalidatePath).toHaveBeenCalledWith("/admin/equipment");
      expect(result).toEqual({
        error: null,
        data: { id: CATEGORY_ID, name: "Cameras" },
      });
    });

    it("reports a duplicate category name", async () => {
      mockAdminClient();
      mockFrom.mockReturnValue({ insert: mockInsert });
      mockInsert.mockReturnValue({ select: mockSelect });
      mockSelect.mockReturnValue({ maybeSingle: mockMaybeSingle });
      mockMaybeSingle.mockResolvedValue({
        data: null,
        error: { message: 'duplicate key violates unique constraint "equipment_categories_name_key"' },
      });

      const result = await createCategory(null, toCategoryFormData("Cameras"));

      expect(result.data).toBeNull();
      expect(result.error).toBe("That category already exists.");
      expect((result as CategoryState).fieldErrors).toEqual({
        name: "That category already exists.",
      });
    });
  });

  describe("updateCategory", () => {
    it("rejects an empty name", async () => {
      const fd = new FormData();
      fd.set("id", CATEGORY_ID);
      fd.set("name", "   ");

      const result = await updateCategory(null, fd);

      expect(result.data).toBeNull();
      expect((result as CategoryState).fieldErrors).toEqual({
        name: "Name is required.",
      });
    });

    it("updates a category and revalidates", async () => {
      mockAdminClient();
      mockFrom.mockReturnValue({ update: mockUpdate });
      mockUpdate.mockReturnValue({ eq: mockEq });
      mockEq.mockReturnValue({ select: mockSelect });
      mockSelect.mockReturnValue({ maybeSingle: mockMaybeSingle });
      mockMaybeSingle.mockResolvedValue({
        data: { id: CATEGORY_ID, name: "Lighting" },
        error: null,
      });

      const fd = new FormData();
      fd.set("id", CATEGORY_ID);
      fd.set("name", "Lighting");

      const result = await updateCategory(null, fd);

      expect(mockFrom).toHaveBeenCalledWith("equipment_categories");
      expect(mockUpdate).toHaveBeenCalledWith({ name: "Lighting" });
      expect(mockEq).toHaveBeenCalledWith("id", CATEGORY_ID);
      expect(mockRevalidatePath).toHaveBeenCalledWith("/admin/equipment");
      expect(result).toEqual({
        error: null,
        data: { id: CATEGORY_ID, name: "Lighting" },
      });
    });
  });

  describe("archiveCategory / restoreCategory", () => {
    it("archives a category", async () => {
      mockAdminClient();
      mockFrom.mockReturnValue({ update: mockUpdate });
      mockUpdate.mockReturnValue({ eq: mockEq });
      mockEq.mockReturnValue({ select: mockSelect });
      mockSelect.mockReturnValue({ maybeSingle: mockMaybeSingle });
      mockMaybeSingle.mockResolvedValue({ data: null, error: null });

      const fd = new FormData();
      fd.set("id", CATEGORY_ID);

      const result = await archiveCategory(null, fd);

      expect(mockUpdate).toHaveBeenCalledWith({ archived: true });
      expect(mockEq).toHaveBeenCalledWith("id", CATEGORY_ID);
      expect(mockRevalidatePath).toHaveBeenCalledWith("/admin/equipment");
      expect(result.error).toBeNull();
    });

    it("restores a category", async () => {
      mockAdminClient();
      mockFrom.mockReturnValue({ update: mockUpdate });
      mockUpdate.mockReturnValue({ eq: mockEq });
      mockEq.mockReturnValue({ select: mockSelect });
      mockSelect.mockReturnValue({ maybeSingle: mockMaybeSingle });
      mockMaybeSingle.mockResolvedValue({ data: null, error: null });

      const fd = new FormData();
      fd.set("id", CATEGORY_ID);

      const result = await restoreCategory(null, fd);

      expect(mockUpdate).toHaveBeenCalledWith({ archived: false });
      expect(result.error).toBeNull();
    });
  });

  describe("createEquipment", () => {
    it("rejects validation errors", async () => {
      const result = await createEquipment(
        null,
        toEquipmentFormData({
          name: "",
          pricePerDay: "-100",
        }),
      );

      expect(result.data).toBeNull();
      expect(result.error).toContain("fix the fields");
      const fe = (result as EquipmentState).fieldErrors;
      expect(fe?.name).toBe("Name is required.");
      expect(fe?.pricePerDay).toBe("Price per day must be 0 or greater.");
    });

    it("creates equipment without an image and starts with zero stock", async () => {
      mockAdminClient();
      mockEquipmentChain({
        data: {
          id: EQUIPMENT_ID,
          name: "Test Camera",
          category_id: CATEGORY_ID,
        },
        error: null,
      });

      const result = await createEquipment(null, toEquipmentFormData());

      expect(mockFrom).toHaveBeenCalledWith("equipment");
      expect(mockInsert).toHaveBeenCalledWith({
        category_id: CATEGORY_ID,
        name: "Test Camera",
        description: null,
        brand: null,
        specifications: null,
        price_per_day: 1500,
        deprecated_value: 500,
        stock: 0,
        image_url: null,
      });
      expect(mockRevalidatePath).toHaveBeenCalledWith("/admin/equipment");
      expect(result).toEqual({
        error: null,
        data: {
          id: EQUIPMENT_ID,
          name: "Test Camera",
          categoryId: CATEGORY_ID,
        },
      });
    });

    it("ignores submitted serial and stock inputs on create", async () => {
      mockAdminClient();
      mockEquipmentChain({
        data: {
          id: EQUIPMENT_ID,
          name: "Test Camera",
          category_id: CATEGORY_ID,
        },
        error: null,
      });

      const result = await createEquipment(
        null,
        toEquipmentFormData({
          serialNumber: "SN-12345",
          stock: "7",
        }),
      );

      expect(result.error).toBeNull();
      const payload = mockInsert.mock.calls[0][0] as Record<string, unknown>;
      expect(payload).not.toHaveProperty("serial_number");
      expect(payload.stock).toBe(0);
    });

    it("rejects a description over 1000 characters", async () => {
      const result = await createEquipment(
        null,
        toEquipmentFormData({ description: "A".repeat(1001) }),
      );

      expect(result.data).toBeNull();
      expect((result as EquipmentState).fieldErrors).toEqual({
        description: "Description must be 1000 characters or fewer.",
      });
    });

    it("rejects an image URL that is not http(s)", async () => {
      const result = await createEquipment(
        null,
        toEquipmentFormData({ imageUrl: "ftp://example.com/image.png" }),
      );

      expect(result.data).toBeNull();
      expect((result as EquipmentState).fieldErrors).toEqual({
        imageUrl: "Image URL must start with http:// or https://.",
      });
    });

    it("persists the description and a pasted image URL", async () => {
      mockAdminClient();
      mockEquipmentChain({
        data: {
          id: EQUIPMENT_ID,
          name: "Test Camera",
          category_id: CATEGORY_ID,
        },
        error: null,
      });

      const result = await createEquipment(
        null,
        toEquipmentFormData({
          description: "  Cinema camera body.  ",
          imageUrl: "https://example.com/camera.png",
        }),
      );

      expect(mockInsert).toHaveBeenCalledWith(
        expect.objectContaining({
          description: "Cinema camera body.",
          image_url: "https://example.com/camera.png",
        }),
      );
      expect(result.error).toBeNull();
    });

    it("rejects a brand over 100 characters and specifications over 2000 characters", async () => {
      const brandResult = await createEquipment(
        null,
        toEquipmentFormData({ brand: "B".repeat(101) }),
      );

      expect((brandResult as EquipmentState).fieldErrors).toEqual({
        brand: "Brand must be 100 characters or fewer.",
      });

      const specResult = await createEquipment(
        null,
        toEquipmentFormData({ specifications: "S".repeat(2001) }),
      );

      expect((specResult as EquipmentState).fieldErrors).toEqual({
        specifications: "Specifications must be 2000 characters or fewer.",
      });
    });

    it("persists brand and parsed specifications", async () => {
      mockAdminClient();
      mockEquipmentChain({
        data: {
          id: EQUIPMENT_ID,
          name: "Test Camera",
          category_id: CATEGORY_ID,
        },
        error: null,
      });

      const result = await createEquipment(
        null,
        toEquipmentFormData({
          brand: "  Benro  ",
          specifications: "Weight: 1.6 kg\nMax height: 165 cm\n\n",
        }),
      );

      expect(mockInsert).toHaveBeenCalledWith(
        expect.objectContaining({
          brand: "Benro",
          specifications: [
            { label: "Weight", value: "1.6 kg" },
            { label: "Max height", value: "165 cm" },
          ],
        }),
      );
      expect(result.error).toBeNull();
    });

    it("creates equipment with an image upload", async () => {
      mockAdminClient();
      mockStorageFrom.mockReturnValue({
        upload: mockStorageUpload,
        getPublicUrl: mockStorageGetPublicUrl,
      });
      mockStorageUpload.mockResolvedValue({ error: null });
      mockStorageGetPublicUrl.mockReturnValue({
        data: { publicUrl: "https://example.com/equipment/test-uuid-1234.png" },
      });
      mockEquipmentChain({
        data: {
          id: EQUIPMENT_ID,
          name: "Test Camera",
          category_id: CATEGORY_ID,
        },
        error: null,
      });

      const fd = toEquipmentFormData();
      const file = new File(["fake"], "camera.png", { type: "image/png" });
      fd.set("image", file);

      const result = await createEquipment(null, fd);

      expect(mockStorageFrom).toHaveBeenCalledWith("equipment-images");
      expect(mockStorageUpload).toHaveBeenCalledWith(
        "test-uuid-1234.png",
        expect.any(ArrayBuffer),
        { contentType: "image/png", upsert: false },
      );
      expect(mockStorageGetPublicUrl).toHaveBeenCalledWith(
        "test-uuid-1234.png",
      );
      expect(result.error).toBeNull();
    });
  });

  describe("updateEquipment", () => {
    it("rejects validation errors", async () => {
      const fd = new FormData();
      fd.set("id", EQUIPMENT_ID);
      fd.set("name", "");
      fd.set("categoryId", CATEGORY_ID);
      fd.set("pricePerDay", "1500");
      fd.set("deprecatedValue", "500");

      const result = await updateEquipment(null, fd);

      expect(result.data).toBeNull();
      expect((result as EquipmentState).fieldErrors).toEqual({
        name: "Name is required.",
      });
    });

    it("updates equipment and revalidates", async () => {
      mockAdminClient();
      mockFrom.mockReturnValue({ update: mockUpdate });
      mockUpdate.mockReturnValue({ eq: mockEq });
      mockEq.mockReturnValue({ select: mockSelect });
      mockSelect.mockReturnValue({ maybeSingle: mockMaybeSingle });
      mockMaybeSingle.mockResolvedValue({
        data: {
          id: EQUIPMENT_ID,
          name: "Updated Camera",
          category_id: CATEGORY_ID,
        },
        error: null,
      });

      const fd = new FormData();
      fd.set("id", EQUIPMENT_ID);
      fd.set("name", "Updated Camera");
      fd.set("categoryId", CATEGORY_ID);
      fd.set("pricePerDay", "2000");
      fd.set("deprecatedValue", "600");

      const result = await updateEquipment(null, fd);

      expect(mockFrom).toHaveBeenCalledWith("equipment");
      expect(mockUpdate).toHaveBeenCalledWith({
        category_id: CATEGORY_ID,
        name: "Updated Camera",
        description: null,
        brand: null,
        specifications: null,
        price_per_day: 2000,
        deprecated_value: 600,
      });
      expect(mockEq).toHaveBeenCalledWith("id", EQUIPMENT_ID);
      expect(mockRevalidatePath).toHaveBeenCalledWith("/admin/equipment");
      expect(result).toEqual({
        error: null,
        data: {
          id: EQUIPMENT_ID,
          name: "Updated Camera",
          categoryId: CATEGORY_ID,
        },
      });
    });

    it("ignores submitted stock and serial fields on update", async () => {
      mockAdminClient();
      mockFrom.mockReturnValue({ update: mockUpdate });
      mockUpdate.mockReturnValue({ eq: mockEq });
      mockEq.mockReturnValue({ select: mockSelect });
      mockSelect.mockReturnValue({ maybeSingle: mockMaybeSingle });
      mockMaybeSingle.mockResolvedValue({
        data: {
          id: EQUIPMENT_ID,
          name: "Updated Camera",
          category_id: CATEGORY_ID,
        },
        error: null,
      });

      const fd = new FormData();
      fd.set("id", EQUIPMENT_ID);
      fd.set("name", "Updated Camera");
      fd.set("categoryId", CATEGORY_ID);
      fd.set("pricePerDay", "2000");
      fd.set("deprecatedValue", "600");
      fd.set("stock", "99");
      fd.set("serialNumber", "SN-12345");

      const result = await updateEquipment(null, fd);

      const payload = mockUpdate.mock.calls[0][0] as Record<string, unknown>;
      expect(payload).not.toHaveProperty("stock");
      expect(payload).not.toHaveProperty("serial_number");
      expect(result.error).toBeNull();
    });

    it("updates the description and clears the image when the URL is empty", async () => {
      mockAdminClient();
      mockFrom.mockReturnValue({ update: mockUpdate });
      mockUpdate.mockReturnValue({ eq: mockEq });
      mockEq.mockReturnValue({ select: mockSelect });
      mockSelect.mockReturnValue({ maybeSingle: mockMaybeSingle });
      mockMaybeSingle.mockResolvedValue({
        data: {
          id: EQUIPMENT_ID,
          name: "Updated Camera",
          category_id: CATEGORY_ID,
        },
        error: null,
      });

      const fd = new FormData();
      fd.set("id", EQUIPMENT_ID);
      fd.set("name", "Updated Camera");
      fd.set("categoryId", CATEGORY_ID);
      fd.set("pricePerDay", "2000");
      fd.set("deprecatedValue", "600");
      fd.set("description", "Updated copy");
      fd.set("imageUrl", "");

      const result = await updateEquipment(null, fd);

      expect(mockUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          description: "Updated copy",
          image_url: null,
        }),
      );
      expect(result.error).toBeNull();
    });

    it("persists brand and parses specifications on update", async () => {
      mockAdminClient();
      mockFrom.mockReturnValue({ update: mockUpdate });
      mockUpdate.mockReturnValue({ eq: mockEq });
      mockEq.mockReturnValue({ select: mockSelect });
      mockSelect.mockReturnValue({ maybeSingle: mockMaybeSingle });
      mockMaybeSingle.mockResolvedValue({
        data: {
          id: EQUIPMENT_ID,
          name: "Updated Camera",
          category_id: CATEGORY_ID,
        },
        error: null,
      });

      const fd = new FormData();
      fd.set("id", EQUIPMENT_ID);
      fd.set("name", "Updated Camera");
      fd.set("categoryId", CATEGORY_ID);
      fd.set("pricePerDay", "2000");
      fd.set("deprecatedValue", "600");
      fd.set("brand", "Sony");
      fd.set("specifications", "Sensor: Full-frame\nMount: E-mount");

      const result = await updateEquipment(null, fd);

      expect(mockUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          brand: "Sony",
          specifications: [
            { label: "Sensor", value: "Full-frame" },
            { label: "Mount", value: "E-mount" },
          ],
        }),
      );
      expect(result.error).toBeNull();
    });

    it("rejects an invalid image URL on update", async () => {
      const fd = new FormData();
      fd.set("id", EQUIPMENT_ID);
      fd.set("name", "Updated Camera");
      fd.set("categoryId", CATEGORY_ID);
      fd.set("pricePerDay", "2000");
      fd.set("deprecatedValue", "600");
      fd.set("imageUrl", "javascript:alert(1)");

      const result = await updateEquipment(null, fd);

      expect(result.data).toBeNull();
      expect((result as EquipmentState).fieldErrors).toEqual({
        imageUrl: "Image URL must start with http:// or https://.",
      });
    });
  });

  describe("archiveEquipment / restoreEquipment", () => {
    it("archives equipment", async () => {
      mockAdminClient();
      mockFrom.mockReturnValue({ update: mockUpdate });
      mockUpdate.mockReturnValue({ eq: mockEq });
      mockEq.mockReturnValue({ select: mockSelect });
      mockSelect.mockReturnValue({ maybeSingle: mockMaybeSingle });
      mockMaybeSingle.mockResolvedValue({ data: null, error: null });

      const fd = new FormData();
      fd.set("id", EQUIPMENT_ID);

      const result = await archiveEquipment(null, fd);

      expect(mockUpdate).toHaveBeenCalledWith({ archived: true });
      expect(mockEq).toHaveBeenCalledWith("id", EQUIPMENT_ID);
      expect(mockRevalidatePath).toHaveBeenCalledWith("/admin/equipment");
      expect(result.error).toBeNull();
    });

    it("restores equipment", async () => {
      mockAdminClient();
      mockFrom.mockReturnValue({ update: mockUpdate });
      mockUpdate.mockReturnValue({ eq: mockEq });
      mockEq.mockReturnValue({ select: mockSelect });
      mockSelect.mockReturnValue({ maybeSingle: mockMaybeSingle });
      mockMaybeSingle.mockResolvedValue({ data: null, error: null });

      const fd = new FormData();
      fd.set("id", EQUIPMENT_ID);

      const result = await restoreEquipment(null, fd);

      expect(mockUpdate).toHaveBeenCalledWith({ archived: false });
      expect(result.error).toBeNull();
    });
  });
});
