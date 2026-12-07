import {
  Apple, Bike, BookOpen, Brush, Briefcase, Camera, Check, Droplets, Dumbbell, Footprints, HeartPulse, House, Moon, Music, PenLine, Pill,
  Plane, Sun, Tag, User, Utensils, Wallet, Wrench, Zap
} from 'lucide-react';
import type { Icon } from './ui';

/** Lucide icons that user records can pick by name (category and habit icons). */
const BY_NAME: Record<string, Icon> = {
  briefcase: Briefcase, plane: Plane, utensils: Utensils, user: User, 'heart-pulse': HeartPulse, 'book-open': BookOpen, house: House,
  wallet: Wallet, sun: Sun, wrench: Wrench, camera: Camera, zap: Zap, footprints: Footprints, droplets: Droplets, dumbbell: Dumbbell,
  moon: Moon, pill: Pill, apple: Apple, bike: Bike, music: Music, 'pen-line': PenLine, brush: Brush, tag: Tag, check: Check
};

export const iconByName = (name: string | undefined): Icon => (name && BY_NAME[name]) || Tag;
