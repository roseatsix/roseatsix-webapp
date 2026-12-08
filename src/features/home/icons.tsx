import {
  Apple, Archive, Armchair, Bath, Bed, Beef, BookOpen, Box, Cable, Car, Carrot, CookingPot, Croissant, Cookie, Droplets, Egg, Fish, Funnel, Gamepad2,
  Hammer, Lamp, Laptop, Milk, Package, PawPrint, Pill, Plug, Refrigerator, Shirt, Shovel, Sofa, Sparkles, SprayCan, Warehouse, WashingMachine, Wine, Wrench,
  type LucideIcon
} from 'lucide-react';

/** Lucide icons for items, categories and places (stored by name inside the encrypted record). */
export const HOME_ICONS: Record<string, LucideIcon> = {
  apple: Apple, milk: Milk, egg: Egg, carrot: Carrot, beef: Beef, fish: Fish, croissant: Croissant, cookie: Cookie, wine: Wine, droplets: Droplets,
  'spray-can': SprayCan, sparkles: Sparkles, pill: Pill, shirt: Shirt, plug: Plug, cable: Cable, laptop: Laptop, 'gamepad-2': Gamepad2, 'book-open': BookOpen,
  lamp: Lamp, hammer: Hammer, wrench: Wrench, shovel: Shovel, funnel: Funnel, 'paw-print': PawPrint, car: Car, 'washing-machine': WashingMachine, package: Package,
  box: Box, archive: Archive, 'cooking-pot': CookingPot, refrigerator: Refrigerator, bath: Bath, bed: Bed, sofa: Sofa, armchair: Armchair, warehouse: Warehouse
};
export const ITEM_ICON_CHOICES = ['package', 'apple', 'milk', 'egg', 'carrot', 'beef', 'fish', 'croissant', 'cookie', 'wine', 'droplets', 'spray-can', 'sparkles', 'pill', 'shirt', 'plug', 'cable', 'laptop', 'gamepad-2', 'book-open', 'lamp', 'hammer', 'wrench', 'funnel', 'paw-print', 'washing-machine'];
export const PLACE_ICON_CHOICES = ['cooking-pot', 'refrigerator', 'bath', 'bed', 'sofa', 'armchair', 'warehouse', 'archive', 'box', 'car', 'washing-machine', 'lamp'];

export const homeIcon = (name: string | undefined): LucideIcon => (name && HOME_ICONS[name]) || Package;
