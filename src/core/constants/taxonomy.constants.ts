import type { ElementType, QualityTier } from '../types/common.types';

export const ELEMENT_LABELS: Record<ElementType, string> = {
  metal: '金',
  wood: '木',
  water: '水',
  fire: '火',
  earth: '土',
};

export const TIER_LABELS: Record<QualityTier, string> = {
  huang: '黄级',
  xuan: '玄级',
  di: '地级',
  tian: '天级',
};

export const SPIRIT_ROOT_RANGES: Record<QualityTier, { min: number; max: number }> = {
  huang: { min: 1, max: 35 },
  xuan: { min: 36, max: 65 },
  di: { min: 66, max: 88 },
  tian: { min: 89, max: 100 },
};

export const SPIRIT_ROOT_WEIGHTS: Record<QualityTier, number> = {
  huang: 45,
  xuan: 33,
  di: 16,
  tian: 6,
};

export const SPIRIT_ROOT_BOUNDS = { min: 1, max: 100 } as const;

export const TRAIT_TIER_WEIGHTS_RECRUIT: readonly number[] = [65, 35, 0, 0];
export const TRAIT_TIER_WEIGHTS_RETURN: readonly number[] = [48, 30, 16, 6];

export const TRAIT_TIER_COLORS_POSITIVE: readonly string[] = ['#A8D8B9', '#34D399', '#3B82F6', '#F59E0B'];
export const TRAIT_TIER_COLORS_NEGATIVE: readonly string[] = ['#9CA3AF', '#D97706', '#DC2626', '#9333EA'];
export const TRAIT_TIER_DESATURATION = 0.15;
export const INK_COLOR = '#1F2328';
