import {
  Baby, Banknote, BookOpen, Briefcase, Car, CircleDollarSign, Coffee, Dumbbell, Gift, GraduationCap, HeartPulse, House, Pizza, Plane, ShoppingBag,
  ShoppingCart, Smartphone, Sparkles, Tag, Utensils, Wifi, Wrench, Zap, type LucideIcon
} from 'lucide-react';

/** Lucide icons a money category can use (stored by name inside the encrypted category). */
export const MONEY_ICONS: Record<string, LucideIcon> = {
  utensils: Utensils, car: Car, zap: Zap, 'shopping-bag': ShoppingBag, 'heart-pulse': HeartPulse, sparkles: Sparkles, banknote: Banknote,
  'circle-dollar-sign': CircleDollarSign, coffee: Coffee, pizza: Pizza, 'shopping-cart': ShoppingCart, house: House, wifi: Wifi, smartphone: Smartphone,
  plane: Plane, gift: Gift, 'graduation-cap': GraduationCap, 'book-open': BookOpen, dumbbell: Dumbbell, baby: Baby, briefcase: Briefcase, wrench: Wrench, tag: Tag
};

export const moneyIcon = (name: string | undefined): LucideIcon => (name && MONEY_ICONS[name]) || Tag;
