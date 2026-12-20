import type { UnitStatus } from "@/lib/equipment/units";
import type { EquipmentSpecification } from "@/lib/equipment/specifications";

/**
 * Shared admin equipment types.
 *
 * The page server component, the client shell, the tabs and the modals all
 * need the same shapes; keeping one definition stops them drifting apart.
 */
export type AdminCategory = {
  id: string;
  name: string;
  archived: boolean;
};

export type AdminEquipment = {
  id: string;
  name: string;
  description: string | null;
  brand: string | null;
  specifications: EquipmentSpecification[] | null;
  price_per_day: number;
  deprecated_value: number;
  /** Derived: number of units whose status is `available`. */
  stock: number;
  image_url: string | null;
  archived: boolean;
  category_id: string;
  equipment_categories: { name: string } | null;
  created_at: string;
  updated_at: string;
};

export type AdminEquipmentUnit = {
  id: string;
  equipment_id: string;
  serial_number: string;
  status: UnitStatus;
  created_at: string;
  updated_at: string;
};

export type AdminUnitEvent = {
  id: string;
  unit_id: string;
  from_status: UnitStatus | null;
  to_status: UnitStatus;
  note: string | null;
  actor_id: string | null;
  actor_name: string;
  created_at: string;
  /** Joined unit + equipment for the cross-equipment lifecycle feed. */
  equipment_units: {
    serial_number: string;
    equipment_id: string;
    equipment: { name: string } | null;
  } | null;
};
