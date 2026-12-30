/**
 * Shared admin service package types.
 *
 * The page, client shell, package tables, and modals all read the same shapes;
 * child rows arrive ordered by `sort_order`.
 */

export type AdminPackageService = {
  id: string;
  title: string;
  description: string | null;
  sort_order: number;
};

export type AdminPackageEquipmentLink = {
  equipment_id: string;
  quantity: number;
  sort_order: number;
  equipment: {
    id: string;
    name: string;
    archived: boolean;
  } | null;
};

export type AdminServicePackage = {
  id: string;
  name: string;
  price: number;
  active: boolean;
  created_at: string;
  updated_at: string;
  service_package_services: AdminPackageService[];
  service_package_equipment: AdminPackageEquipmentLink[];
};

export type PackageEquipmentOption = {
  id: string;
  name: string;
  archived: boolean;
};
