import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockGetClaims,
  mockRedirect,
  mockCreateAdminClient,
  mockRpc,
  mockRevalidatePath,
  mockServerFrom,
  mockServerSelect,
  mockServerEq,
  mockServerMaybeSingle,
} = vi.hoisted(() => ({
  mockGetClaims: vi.fn(),
  mockRedirect: vi.fn(),
  mockCreateAdminClient: vi.fn(),
  mockRpc: vi.fn(),
  mockRevalidatePath: vi.fn(),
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
  createPackage,
  setPackageActive,
  updatePackage,
  type PackageState,
} from "@/app/admin/packages/action";
import {
  equipmentFieldErrorKey,
  serviceFieldErrorKey,
} from "@/lib/packages/validation";

const ADMIN_ID = "11111111-1111-4111-8111-111111111111";
const PACKAGE_ID = "5f000000-0000-4000-8000-000000000001";
const EQUIPMENT_A = "5e000000-0000-4000-8000-000000000001";
const EQUIPMENT_B = "5e000000-0000-4000-8000-000000000002";

const RPC_PACKAGE = {
  id: PACKAGE_ID,
  name: "Wedding Coverage",
  price: 1500.5,
  active: true,
  created_at: "2026-12-28T00:00:00.000Z",
  updated_at: "2026-12-28T00:00:00.000Z",
};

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

function mockAdminService() {
  mockCreateAdminClient.mockReturnValue({ rpc: mockRpc });
}

type PackageFormOverrides = {
  name?: string;
  price?: string;
  active?: string;
  services?: Array<{ title: string; description: string }>;
  equipment?: Array<{ equipmentId: string; quantity: string }>;
};

function toPackageFormData(
  overrides: PackageFormOverrides = {},
): FormData {
  const fd = new FormData();
  fd.set("name", overrides.name ?? "  Wedding Coverage  ");
  fd.set("price", overrides.price ?? "1500.50");
  fd.set("active", overrides.active ?? "true");

  const services = overrides.services ?? [
    { title: "  Photography coverage  ", description: "  Six hours  " },
    { title: "Highlight reel", description: "   " },
  ];
  for (const service of services) {
    fd.append("serviceTitle", service.title);
    fd.append("serviceDescription", service.description);
  }

  const equipment = overrides.equipment ?? [
    { equipmentId: EQUIPMENT_A, quantity: "2" },
    { equipmentId: EQUIPMENT_B, quantity: "1" },
  ];
  for (const requirement of equipment) {
    fd.append("equipmentId", requirement.equipmentId);
    fd.append("equipmentQuantity", requirement.quantity);
  }

  return fd;
}

function toUpdateFormData(
  overrides: PackageFormOverrides & { id?: string } = {},
): FormData {
  const fd = toPackageFormData(overrides);
  if (overrides.id !== "") {
    fd.set("id", overrides.id ?? PACKAGE_ID);
  }
  return fd;
}

describe("service package server actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetClaims.mockResolvedValue(claimsFor("admin"));
    mockRedirect.mockImplementation(() => {
      throw new Error("NEXT_REDIRECT");
    });
    mockRevalidatePath.mockImplementation(() => {});

    mockServerFrom.mockReturnValue({ select: mockServerSelect });
    mockServerSelect.mockReturnValue({ eq: mockServerEq });
    mockServerEq.mockReturnValue({ maybeSingle: mockServerMaybeSingle });
    mockServerMaybeSingle.mockResolvedValue({
      data: { role: "admin" },
      error: null,
    });
  });

  describe("createPackage", () => {
    it("denies anonymous callers", async () => {
      mockGetClaims.mockResolvedValue({ data: { claims: null }, error: null });

      await expect(createPackage(null, toPackageFormData())).rejects.toThrow(
        "NEXT_REDIRECT",
      );

      expect(mockRedirect).toHaveBeenCalledWith("/auth/sign-in");
      expect(mockCreateAdminClient).not.toHaveBeenCalled();
    });

    it("denies customers", async () => {
      mockGetClaims.mockResolvedValue(claimsFor("customer"));

      await expect(createPackage(null, toPackageFormData())).rejects.toThrow(
        "NEXT_REDIRECT",
      );

      expect(mockRedirect).toHaveBeenCalledWith("/");
      expect(mockRpc).not.toHaveBeenCalled();
    });

    it("returns field errors and does not call the RPC for invalid input", async () => {
      const result = await createPackage(
        null,
        toPackageFormData({
          name: "   ",
          price: "-0.01",
          services: [{ title: "   ", description: "" }],
          equipment: [
            { equipmentId: EQUIPMENT_A, quantity: "0" },
            { equipmentId: EQUIPMENT_A, quantity: "1" },
            { equipmentId: "bad-id", quantity: "1" },
          ],
        }),
      );

      expect(result.data).toBeNull();
      expect(result.error).toContain("fix the fields");
      const fieldErrors = (result as Extract<PackageState, { data: null }>)
        .fieldErrors;
      expect(fieldErrors?.name).toBe("Name is required.");
      expect(fieldErrors?.price).toBe("Price must be 0 or greater.");
      expect(fieldErrors?.[serviceFieldErrorKey(0, "title")]).toBe(
        "Service title is required.",
      );
      expect(fieldErrors?.[equipmentFieldErrorKey(0, "quantity")]).toBe(
        "Each equipment quantity must be a whole number of at least 1.",
      );
      expect(fieldErrors?.[equipmentFieldErrorKey(1, "equipmentId")]).toBe(
        "Each equipment model can appear only once in a service package.",
      );
      expect(fieldErrors?.[equipmentFieldErrorKey(2, "equipmentId")]).toBe(
        "Each equipment requirement needs a valid equipment id.",
      );
      expect(mockCreateAdminClient).not.toHaveBeenCalled();
    });

    it("calls create_service_package with normalized ordered rows and revalidates", async () => {
      mockAdminService();
      mockRpc.mockResolvedValue({ data: RPC_PACKAGE, error: null });

      const result = await createPackage(null, toPackageFormData());

      expect(mockRpc).toHaveBeenCalledWith("create_service_package", {
        p_name: "Wedding Coverage",
        p_price: 1500.5,
        p_active: true,
        p_services: [
          { title: "Photography coverage", description: "Six hours" },
          { title: "Highlight reel", description: null },
        ],
        p_equipment: [
          { equipment_id: EQUIPMENT_A, quantity: 2 },
          { equipment_id: EQUIPMENT_B, quantity: 1 },
        ],
      });
      expect(mockRevalidatePath).toHaveBeenCalledWith("/admin/packages");
      expect(result).toEqual({
        error: null,
        data: { id: PACKAGE_ID, name: "Wedding Coverage", active: true },
      });
    });

    it("persists a zero-price inactive package", async () => {
      mockAdminService();
      mockRpc.mockResolvedValue({
        data: { ...RPC_PACKAGE, name: "Podcast Studio", active: false, price: 0 },
        error: null,
      });

      const result = await createPackage(
        null,
        toPackageFormData({
          name: "Podcast Studio",
          price: "0",
          active: "false",
          services: [{ title: "Studio recording", description: "" }],
          equipment: [{ equipmentId: EQUIPMENT_A, quantity: "1" }],
        }),
      );

      expect(mockRpc).toHaveBeenCalledWith("create_service_package", {
        p_name: "Podcast Studio",
        p_price: 0,
        p_active: false,
        p_services: [{ title: "Studio recording", description: null }],
        p_equipment: [{ equipment_id: EQUIPMENT_A, quantity: 1 }],
      });
      expect(result).toEqual({
        error: null,
        data: { id: PACKAGE_ID, name: "Podcast Studio", active: false },
      });
    });

    it("maps a duplicate package name to a name field error", async () => {
      mockAdminService();
      mockRpc.mockResolvedValue({
        data: null,
        error: {
          code: "23505",
          message: 'duplicate key value violates unique constraint "service_packages_name_lower_key"',
        },
      });

      const result = await createPackage(null, toPackageFormData());

      expect(result).toEqual({
        error: "A service package with that name already exists.",
        data: null,
        fieldErrors: {
          name: "A service package with that name already exists.",
        },
      });
      expect(mockRevalidatePath).not.toHaveBeenCalled();
    });

    it("maps archived or missing equipment to an equipment field error", async () => {
      mockAdminService();
      mockRpc.mockResolvedValue({
        data: null,
        error: { code: "P0001", message: "Equipment not found or archived." },
      });

      const result = await createPackage(null, toPackageFormData());

      expect(result).toEqual({
        error:
          "One or more selected equipment models are unavailable or archived. Replace or remove them and try again.",
        data: null,
        fieldErrors: {
          equipment:
            "One or more selected equipment models are unavailable or archived. Replace or remove them and try again.",
        },
      });
    });

    it("returns a generic error when RPC returns an unexpected payload", async () => {
      mockAdminService();
      mockRpc.mockResolvedValue({ data: { ok: true }, error: null });

      const result = await createPackage(null, toPackageFormData());

      expect(result).toEqual({
        error: "Unable to create the service package. Please try again.",
        data: null,
      });
      expect(mockRevalidatePath).not.toHaveBeenCalled();
    });

    it("returns a friendly error when the service client is unavailable", async () => {
      mockCreateAdminClient.mockImplementation(() => {
        throw new Error("missing service key");
      });

      const result = await createPackage(null, toPackageFormData());

      expect(result).toEqual({
        error: "Service packages are temporarily unavailable. Please try again.",
        data: null,
      });
    });
  });

  describe("updatePackage", () => {
    it("requires a package id", async () => {
      const result = await updatePackage(
        null,
        toUpdateFormData({ id: "" }),
      );

      expect(result).toEqual({
        error: "Service package is required.",
        data: null,
      });
      expect(mockCreateAdminClient).not.toHaveBeenCalled();
    });

    it("returns field errors before calling the RPC", async () => {
      const result = await updatePackage(
        null,
        toUpdateFormData({ price: "10.123" }),
      );

      expect(result.data).toBeNull();
      expect(
        (result as Extract<PackageState, { data: null }>).fieldErrors?.price,
      ).toBe("Price must have at most 2 decimal places.");
      expect(mockRpc).not.toHaveBeenCalled();
    });

    it("calls update_service_package with the package id and revalidates", async () => {
      mockAdminService();
      mockRpc.mockResolvedValue({
        data: { ...RPC_PACKAGE, name: "Wedding Coverage Plus" },
        error: null,
      });

      const result = await updatePackage(
        null,
        toUpdateFormData({ name: "  Wedding Coverage Plus  " }),
      );

      expect(mockRpc).toHaveBeenCalledWith("update_service_package", {
        p_package_id: PACKAGE_ID,
        p_name: "Wedding Coverage Plus",
        p_price: 1500.5,
        p_active: true,
        p_services: [
          { title: "Photography coverage", description: "Six hours" },
          { title: "Highlight reel", description: null },
        ],
        p_equipment: [
          { equipment_id: EQUIPMENT_A, quantity: 2 },
          { equipment_id: EQUIPMENT_B, quantity: 1 },
        ],
      });
      expect(mockRevalidatePath).toHaveBeenCalledWith("/admin/packages");
      expect(result).toEqual({
        error: null,
        data: { id: PACKAGE_ID, name: "Wedding Coverage Plus", active: true },
      });
    });

    it("allows saving an inactive package", async () => {
      mockAdminService();
      mockRpc.mockResolvedValue({
        data: { ...RPC_PACKAGE, active: false },
        error: null,
      });

      const result = await updatePackage(
        null,
        toUpdateFormData({ active: "false" }),
      );

      expect(mockRpc).toHaveBeenCalledWith(
        "update_service_package",
        expect.objectContaining({ p_active: false }),
      );
      expect(result.error).toBeNull();
    });

    it("maps duplicate names and missing packages", async () => {
      mockAdminService();
      mockRpc.mockResolvedValue({
        data: null,
        error: {
          code: "P0001",
          message: "A service package with that name already exists.",
        },
      });

      const duplicate = await updatePackage(null, toUpdateFormData());
      expect(duplicate.error).toBe(
        "A service package with that name already exists.",
      );
      expect(
        (duplicate as Extract<PackageState, { data: null }>).fieldErrors,
      ).toEqual({ name: "A service package with that name already exists." });

      mockRpc.mockResolvedValue({
        data: null,
        error: { code: "P0001", message: "Service package not found." },
      });

      const missing = await updatePackage(null, toUpdateFormData());
      expect(missing).toEqual({
        error: "That service package no longer exists.",
        data: null,
      });
    });

    it("rejects an archived equipment link on update", async () => {
      mockAdminService();
      mockRpc.mockResolvedValue({
        data: null,
        error: { code: "P0001", message: "Equipment not found or archived." },
      });

      const result = await updatePackage(null, toUpdateFormData());

      expect(result.error).toContain("unavailable or archived");
      expect(
        (result as Extract<PackageState, { data: null }>).fieldErrors
          ?.equipment,
      ).toContain("unavailable or archived");
      expect(mockRevalidatePath).not.toHaveBeenCalled();
    });
  });

  describe("setPackageActive", () => {
    it("requires an id and a boolean active value", async () => {
      const missingId = new FormData();
      missingId.set("active", "false");
      expect(await setPackageActive(null, missingId)).toEqual({
        error: "Service package is required.",
        data: null,
      });

      const missingActive = new FormData();
      missingActive.set("id", PACKAGE_ID);
      expect(await setPackageActive(null, missingActive)).toEqual({
        error: "Active state is required.",
        data: null,
      });
      expect(mockRpc).not.toHaveBeenCalled();
    });

    it("calls set_service_package_active and revalidates", async () => {
      mockAdminService();
      mockRpc.mockResolvedValue({
        data: { ...RPC_PACKAGE, active: false },
        error: null,
      });

      const fd = new FormData();
      fd.set("id", PACKAGE_ID);
      fd.set("active", "false");

      const result = await setPackageActive(null, fd);

      expect(mockRpc).toHaveBeenCalledWith("set_service_package_active", {
        p_package_id: PACKAGE_ID,
        p_active: false,
      });
      expect(mockRevalidatePath).toHaveBeenCalledWith("/admin/packages");
      expect(result).toEqual({
        error: null,
        data: { id: PACKAGE_ID, name: "Wedding Coverage", active: false },
      });
    });

    it("maps an archived equipment activation failure", async () => {
      mockAdminService();
      mockRpc.mockResolvedValue({
        data: null,
        error: {
          code: "P0001",
          message:
            "Included equipment is archived. Replace or remove it before activating this package.",
        },
      });

      const fd = new FormData();
      fd.set("id", PACKAGE_ID);
      fd.set("active", "true");

      const result = await setPackageActive(null, fd);

      expect(result).toEqual({
        error:
          "Included equipment is archived. Replace or remove it before activating this package.",
        data: null,
        fieldErrors: {
          equipment:
            "Included equipment is archived. Replace or remove it before activating this package.",
        },
      });
      expect(mockRevalidatePath).not.toHaveBeenCalled();
    });

    it("maps a missing package and unavailable client", async () => {
      mockAdminService();
      mockRpc.mockResolvedValue({
        data: null,
        error: { code: "P0001", message: "Service package not found." },
      });

      const fd = new FormData();
      fd.set("id", PACKAGE_ID);
      fd.set("active", "true");

      expect(await setPackageActive(null, fd)).toEqual({
        error: "That service package no longer exists.",
        data: null,
      });

      mockCreateAdminClient.mockImplementation(() => {
        throw new Error("missing service key");
      });
      expect(await setPackageActive(null, fd)).toEqual({
        error: "Service packages are temporarily unavailable. Please try again.",
        data: null,
      });
    });
  });
});
