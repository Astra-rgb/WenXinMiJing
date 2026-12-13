import { describe, expect, it } from 'vitest';
import { calculateSpiritRoot, formatSpiritRootLabel } from '../../src/modules/stats/SpiritRootCalculator';
import { createDisciple } from '../../src/modules/disciples/DiscipleFactory';
import { getTrait } from '../../src/data/tables/traits.table';
import { SKILL_LIST, getSkillAtLevel } from '../../src/data/tables/skills.table';
import { SPIRIT_ROOT_RANGES } from '../../src/core/constants/taxonomy.constants';

describe('矩阵1：灵根与性格生成', () => {
  it('R=1/35/65/88/100 命中连续公式与四级映射', () => {
    const samples = [
      { r: 1, tier: 'huang', bonus: 0, mult: 0.85 },
      { r: 35, tier: 'huang', bonus: 11, mult: 1.03 },
      { r: 65, tier: 'xuan', bonus: 23, mult: 1.26 },
      { r: 88, tier: 'di', bonus: 34, mult: 1.45 },
      { r: 100, tier: 'tian', bonus: 40, mult: 1.55 },
    ];
    for (const sample of samples) {
      const result = calculateSpiritRoot(sample.r);
      expect(result.tier).toBe(sample.tier);
      expect(result.attrBonusPct).toBe(sample.bonus);
      expect(result.skillMultiplier).toBeCloseTo(sample.mult, 2);
    }
    expect(calculateSpiritRoot(36).tier).toBe('xuan');
    expect(calculateSpiritRoot(89).tier).toBe('tian');
  });

  it('展示标签隐藏具体灵根数值 R', () => {
    for (const value of [1, 35, 50, 88, 100]) {
      const label = formatSpiritRootLabel('metal', value);
      expect(label).not.toMatch(/\d/);
      expect(['金·黄级', '金·玄级', '金·地级', '金·天级']).toContain(label);
    }
    expect(formatSpiritRootLabel('metal', 50)).toBe('金·玄级');
  });

  it('10,000 次抽取的四档分布接近 45/33/16/6', () => {
    const counts = { huang: 0, xuan: 0, di: 0, tian: 0 };
    for (let index = 0; index < 10000; index += 1) {
      const created = createDisciple('metal', index + 1);
      const tier = (Object.keys(counts) as (keyof typeof counts)[]).find((key) => {
        const range = SPIRIT_ROOT_RANGES[key];
        return created.nextState.spiritRootValue >= range.min && created.nextState.spiritRootValue <= range.max;
      })!;
      counts[tier] += 1;
    }
    expect(counts.huang / 10000).toBeCloseTo(0.45, 1);
    expect(counts.xuan / 10000).toBeCloseTo(0.33, 1);
    expect(counts.di / 10000).toBeCloseTo(0.16, 1);
    expect(counts.tian / 10000).toBeCloseTo(0.06, 1);
  });

  it('收入内门初始性格仅一/二阶，且一阶约 65%', () => {
    let firstTier = 0;
    let secondTier = 0;
    let invalid = 0;
    for (let index = 0; index < 1500; index += 1) {
      const disciple = createDisciple('wood', 20000 + index).nextState;
      for (const slot of [...disciple.positiveTraits, ...disciple.negativeTraits]) {
        const tier = getTrait(slot.id)?.tier;
        if (tier === 1) firstTier += 1;
        else if (tier === 2) secondTier += 1;
        else invalid += 1;
      }
    }
    expect(invalid).toBe(0);
    expect(firstTier / (firstTier + secondTier)).toBeGreaterThan(0.55);
    expect(firstTier / (firstTier + secondTier)).toBeLessThan(0.75);
  });

  it('全部 30 个技能的 CD ≥ 1，高阶升级不会把 AP/CD 降到 1 以下', () => {
    expect(SKILL_LIST).toHaveLength(30);
    for (const skill of SKILL_LIST) {
      expect(skill.cd).toBeGreaterThanOrEqual(1);
      for (const level of [1, 3, 5]) {
        const effective = getSkillAtLevel(skill, level);
        expect(effective.ap).toBeGreaterThanOrEqual(1);
        expect(effective.cd).toBeGreaterThanOrEqual(1);
      }
    }
  });
});
