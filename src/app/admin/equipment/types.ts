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
  serial_number: string;
  price_per_day: number;
  deprecated_value: number;
  stock: number;
  image_url: string | null;
  archived: boolean;
  category_id: string;
  equipment_categories: { name: string } | null;
  created_at: string;
  updated_at: string;
};
