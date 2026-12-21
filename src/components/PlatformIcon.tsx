import React from 'react';
import {
  Anchor,
  Ban,
  Bike,
  Building2,
  Bus,
  Calendar,
  Car,
  CheckCircle,
  CircleDot,
  Clock,
  Compass,
  Dumbbell,
  FileCheck,
  Flower2,
  GraduationCap,
  Home,
  Info,
  KeyRound,
  Layers,
  MapPin,
  MessageSquare,
  ParkingSquare,
  PawPrint,
  Plane,
  PlaneLanding,
  Scale,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Stethoscope,
  TrainFront,
  Users,
  Utensils,
  VolumeX,
  Wallet,
  Waves,
  Wifi,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import {
  resolveIconSpec,
  type CanonicalIconName,
  type IconCategory,
} from '../domain/platformIcons';

const LUCIDE_ICON_COMPONENTS: Record<CanonicalIconName, LucideIcon> = {
  Waves,
  Plane,
  GraduationCap,
  ShoppingBag,
  Stethoscope,
  Utensils,
  TrainFront,
  Anchor,
  MapPin,
  Clock,
  Calendar,
  PawPrint,
  Ban,
  VolumeX,
  ShieldCheck,
  KeyRound,
  Wallet,
  FileCheck,
  Scale,
  Users,
  Car,
  Building2,
  Home,
  Compass,
  Sparkles,
  Zap,
  MessageSquare,
  Wifi,
  Dumbbell,
  ParkingSquare,
  Bus,
  Layers,
  CheckCircle,
  Info,
  CircleDot,
  Flower2,
  Bike,
  PlaneLanding,
};

const SIZE_CLASSES: Record<'xs' | 'sm' | 'md' | 'lg', string> = {
  xs: 'w-3.5 h-3.5',
  sm: 'w-4 h-4',
  md: 'w-5 h-5',
  lg: 'w-6 h-6',
};

export interface PlatformIconProps {
  iconKey?: string | null;
  category?: IconCategory;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
  useTone?: boolean;
  label?: string;
  strokeWidth?: number;
}

/**
 * Centralized Lucide icon component with deterministic 3-tier fallback:
 * Exact iconKey -> category default -> neutral CircleDot glyph.
 * Zero layout shift via explicit shrink-0 square sizing and clean accessibility defaults.
 */
export function PlatformIcon({
  iconKey,
  category = 'generic',
  size = 'sm',
  className = '',
  useTone = false,
  label,
  strokeWidth = 1.75,
}: PlatformIconProps) {
  const spec = resolveIconSpec(iconKey, category);
  const IconComponent = LUCIDE_ICON_COMPONENTS[spec.icon] || CircleDot;
  const sizeClass = SIZE_CLASSES[size];
  const toneClass = useTone ? spec.toneClass : '';
  const mergedClass = `${sizeClass} shrink-0 ${toneClass} ${className}`.trim();

  if (label) {
    return (
      <IconComponent
        className={mergedClass}
        strokeWidth={strokeWidth}
        role="img"
        aria-label={label}
      />
    );
  }

  return (
    <IconComponent
      className={mergedClass}
      strokeWidth={strokeWidth}
      aria-hidden="true"
    />
  );
}

export default PlatformIcon;
