import type { StatusInstance } from '../core/types/common.types';
import { InkAssetImage } from '../ui/primitives/InkAssetImage';
import { CombatEffectLayer } from './CombatEffectLayer';
import type { ActionClashState, ActionClashTarget, UnitEffectInstance } from './VfxDirector';

export interface ActionClashOverlayProps {
  clash: ActionClashState | null;
  usePixiVfx?: boolean;
}

const STATUS_PILL_LABELS: Record<StatusInstance['kind'], string> = {
  regen: '回春',
  crit_up: '锐意',
  resist_up: '全抗↑',
  taunt: '嘲讽',
  guard: '护持',
  pierce: '破甲',
  atk_up: '灵盛',
  hit_up: '凝神',
  evasion_up: '轻身',
  stun_resist: '抗晕',
  shield_thorns: '反震',
  next_damage_up: '蓄势',
  burn: '灼烧',
  slow: '迟缓',
  root: '定身',
  stun: '眩晕',
  resist_down: '破抗',
  atk_down: '灵衰',
  evasion_down: '沉滞',
  damage_taken_up: '易伤',
};

/** 每个受增益目标仅保留 1 条精炼效果胶囊：优先具体数值，其次取首个状态名 */
function supportCapsuleText(valueText?: string, statusKinds?: StatusInstance['kind'][]): string | undefined {
  if (valueText) return valueText;
  const firstKind = statusKinds?.[0];
  return firstKind ? STATUS_PILL_LABELS[firstKind] : undefined;
}

/** 暗黑地牢式原生舞台三拍交锋演出：半透明轻暗角 + 顶部极简横幅 + 贴脸交锋慢滑惯性 */
export function ActionClashOverlay({ clash, usePixiVfx = false }: ActionClashOverlayProps): JSX.Element | null {
  if (!clash) return null;

  const isAttack = clash.kind === 'attack';
  const reverse = isAttack && clash.attackerFaction === 'enemy';
  const targets = clash.targets ?? [];
  const guardInterceptor = isAttack ? clash.guardInterceptor : undefined;
  const isMultiTarget = targets.length > 1 && !guardInterceptor;
  const supportLayer = (unitId: string, base: number): UnitEffectInstance[] => [
    { id: base, unitId, kind: clash.effectKind },
    { id: base + 1, unitId, kind: clash.effectKind === 'buff_surge' ? 'cast_aura' : 'buff_surge' },
  ];

  const subEffectsOf = (target: ActionClashTarget, index: number): UnitEffectInstance[] => {
    const base = clash.id * 100 + index * 10;
    if (isAttack) {
      if (target.missed) {
        return [{ id: base + 1, unitId: target.unitId, kind: 'evade_whoosh' }];
      }
      const effects: UnitEffectInstance[] = [
        { id: base + 1, unitId: target.unitId, kind: clash.effectKind },
        { id: base + 2, unitId: target.unitId, kind: 'impact_ring' },
        { id: base + 3, unitId: target.unitId, kind: clash.isCrit ? 'crit_burst' : 'hit_burst' },
      ];
      if (target.debuffed) {
        effects.push({ id: base + 4, unitId: target.unitId, kind: 'debuff_hex' });
      }
      return effects;
    }
    return supportLayer(target.unitId, base + 1);
  };

  const renderHitFloats = (target?: ActionClashTarget, isCrit?: boolean): JSX.Element | null => {
    if (!target) return null;
    if (target.missed) {
      return (
        <span className="action-clash-hit-floats" aria-hidden="true">
          <span className="action-clash-hit-float is-miss">闪避</span>
        </span>
      );
    }
    if (!target.valueText && !target.daoHeartText) return null;
    return (
      <span className="action-clash-hit-floats" aria-hidden="true">
        {isCrit && <span className="action-clash-hit-float is-crit-tag">暴击</span>}
        {target.valueText && (
          <span className={`action-clash-hit-float is-hp${isCrit ? ' is-crit' : ''}`}>{target.valueText}</span>
        )}
        {target.daoHeartText && <span className="action-clash-hit-float is-dao">{target.daoHeartText}</span>}
      </span>
    );
  };

  if (!isAttack) {
    const firstTarget = targets[0];
    const singleFaction = firstTarget?.faction ?? clash.targetFaction ?? 'player';
    const singleArtKey = firstTarget?.artKey ?? clash.targetArtKey;
    const singleEffects = supportLayer(
      firstTarget?.unitId ?? clash.targetId ?? clash.attackerId,
      clash.id * 10 + 2,
    );
    const singleStatusKinds = firstTarget?.statusKinds
      ?? (targets.length === 0 ? clash.supportStatusKinds : undefined);
    const singleCapsule = supportCapsuleText(
      firstTarget?.valueText ?? clash.supportText,
      singleStatusKinds,
    );

    return (
      <div
        key={clash.id}
        className={`action-clash-overlay is-support${isMultiTarget ? ' is-multi-target' : ''}${usePixiVfx ? ' has-pixi-vfx' : ''}`}
        aria-hidden="true"
      >
        <div className="action-clash-veil" />
        <div className="action-clash-banner is-support">{clash.skillName}</div>
        <div className="action-clash-stage">
          {!usePixiVfx && <span className="action-clash-support-flash" />}

          {isMultiTarget ? (
            <div className={`action-clash-target-group action-clash-support-group target-count-${Math.min(4, targets.length)}`}>
              {targets.map((target, index) => {
                const capsule = supportCapsuleText(target.valueText, target.statusKinds);
                return (
                  <div
                    key={target.unitId}
                    className={`action-clash-sub-target faction-${target.faction}${target.berserk ? ' is-berserk-unit' : ''}${target.isHeartDemonProjection ? ' is-heart-demon-projection' : ''}`}
                    style={{ ['--fx-delay' as string]: `${index * 60}ms` }}
                  >
                    <span className="action-clash-sub-art" data-clash-unit-id={target.unitId}>
                      <InkAssetImage assetKey={target.artKey} transparent hideLabel />
                      {!usePixiVfx && <CombatEffectLayer effects={subEffectsOf(target, index)} />}
                      {capsule && (
                        <span className="action-clash-hit-floats" aria-hidden="true">
                          <span className="action-clash-hit-float is-support">{capsule}</span>
                        </span>
                      )}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className={`action-clash-support-single faction-${singleFaction}${(firstTarget?.berserk ?? clash.targetBerserk) ? ' is-berserk-unit' : ''}${(firstTarget?.isHeartDemonProjection ?? clash.targetIsHeartDemonProjection) ? ' is-heart-demon-projection' : ''}`}>
              <span className="action-clash-sub-art" data-clash-unit-id={firstTarget?.unitId ?? clash.targetId ?? clash.attackerId}>
                {singleArtKey && <InkAssetImage assetKey={singleArtKey} transparent hideLabel />}
                {!usePixiVfx && <CombatEffectLayer effects={singleEffects} />}
                {singleCapsule && (
                  <span className="action-clash-hit-floats" aria-hidden="true">
                    <span className="action-clash-hit-float is-support">{singleCapsule}</span>
                  </span>
                )}
              </span>
            </div>
          )}
        </div>
      </div>
    );
  }

  const isSelfSupport = clash.targetId === clash.attackerId;
  const firstTarget = targets[0];
  const targetEffects: UnitEffectInstance[] = firstTarget?.missed
    ? [{ id: clash.id * 10 + 3, unitId: clash.targetId ?? '', kind: 'evade_whoosh' }]
    : [
        { id: clash.id * 10 + 3, unitId: clash.targetId ?? '', kind: clash.effectKind },
        { id: clash.id * 10 + 4, unitId: clash.targetId ?? '', kind: 'impact_ring' },
        { id: clash.id * 10 + 5, unitId: clash.targetId ?? '', kind: clash.isCrit ? 'crit_burst' : 'hit_burst' },
        ...(firstTarget?.debuffed
          ? [{ id: clash.id * 10 + 6, unitId: clash.targetId ?? '', kind: 'debuff_hex' as const }]
          : []),
      ];
  const guardEffects: UnitEffectInstance[] = guardInterceptor
    ? [
        { id: clash.id * 10 + 7, unitId: guardInterceptor.unitId, kind: 'shield_ward' },
        { id: clash.id * 10 + 8, unitId: guardInterceptor.unitId, kind: 'impact_ring' },
      ]
    : [];

  return (
    <div
      key={clash.id}
      className={`action-clash-overlay is-${clash.kind}${clash.isCrit ? ' is-crit-clash' : ''}${reverse ? ' is-enemy-lead' : ''}${isMultiTarget ? ' is-multi-target' : ''}${usePixiVfx ? ' has-pixi-vfx' : ''}`}
      aria-hidden="true"
    >
      <div className="action-clash-veil" />
      <div className="action-clash-banner">{clash.skillName}</div>
      <div className="action-clash-stage">
        {!usePixiVfx && <span className="action-clash-impact-flash" />}
        <div className={`action-clash-fighter is-attacker faction-${clash.attackerFaction}${clash.attackerBerserk ? ' is-berserk-unit' : ''}${clash.attackerIsHeartDemonProjection ? ' is-heart-demon-projection' : ''}`}>
          <span className="action-clash-art" data-clash-unit-id={clash.attackerId}>
            {!usePixiVfx && <span className="action-clash-caster-halo" aria-hidden="true" />}
            <InkAssetImage assetKey={clash.attackerArtKey} transparent hideLabel />
          </span>
        </div>

        {guardInterceptor ? (
          <div className="action-clash-guard-pair">
            <div className={`action-clash-guard-behind faction-${clash.targetFaction ?? 'player'}${clash.targetBerserk ? ' is-berserk-unit' : ''}${(firstTarget?.isHeartDemonProjection ?? clash.targetIsHeartDemonProjection) ? ' is-heart-demon-projection' : ''}`}>
              <span className="action-clash-art" data-clash-unit-id={clash.targetId}>
                {clash.targetArtKey && <InkAssetImage assetKey={clash.targetArtKey} transparent hideLabel />}
                {!usePixiVfx && <CombatEffectLayer effects={targetEffects} />}
                {renderHitFloats(firstTarget, clash.isCrit)}
              </span>
            </div>
            <div className={`action-clash-guard-front faction-${guardInterceptor.faction}${guardInterceptor.berserk ? ' is-berserk-unit' : ''}${guardInterceptor.isHeartDemonProjection ? ' is-heart-demon-projection' : ''}`}>
              <span className="action-clash-art" data-clash-unit-id={guardInterceptor.unitId}>
                <InkAssetImage assetKey={guardInterceptor.artKey} transparent hideLabel />
                {!usePixiVfx && <CombatEffectLayer effects={guardEffects} />}
                <span className="action-clash-hit-floats" aria-hidden="true">
                  {guardInterceptor.guardLabel && (
                    <span className="action-clash-hit-float is-guard-tag">{guardInterceptor.guardLabel}</span>
                  )}
                  {guardInterceptor.valueText && (
                    <span className="action-clash-hit-float is-guard-share">{guardInterceptor.valueText}</span>
                  )}
                </span>
              </span>
            </div>
          </div>
        ) : isMultiTarget ? (
          <div className={`action-clash-target-group target-count-${Math.min(4, targets.length)}`}>
            {targets.map((target, index) => (
              <div
                key={target.unitId}
                className={`action-clash-sub-target faction-${target.faction}${target.missed ? ' is-missed' : ''}${target.berserk ? ' is-berserk-unit' : ''}${target.isHeartDemonProjection ? ' is-heart-demon-projection' : ''}`}
                style={{ ['--fx-delay' as string]: `${index * 60}ms` }}
              >
                <span className="action-clash-sub-art" data-clash-unit-id={target.unitId}>
                  <InkAssetImage assetKey={target.artKey} transparent hideLabel />
                  {!usePixiVfx && <CombatEffectLayer effects={subEffectsOf(target, index)} />}
                  {renderHitFloats(target, clash.isCrit)}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <>
            {!isSelfSupport && clash.targetArtKey && (
              <div className={`action-clash-fighter is-target faction-${clash.targetFaction ?? 'enemy'} is-struck${firstTarget?.missed ? ' is-missed' : ''}${clash.targetBerserk ? ' is-berserk-unit' : ''}${(firstTarget?.isHeartDemonProjection ?? clash.targetIsHeartDemonProjection) ? ' is-heart-demon-projection' : ''}`}>
                <span className="action-clash-art" data-clash-unit-id={clash.targetId}>
                  <InkAssetImage assetKey={clash.targetArtKey} transparent hideLabel />
                  {!usePixiVfx && <CombatEffectLayer effects={targetEffects} />}
                  {renderHitFloats(firstTarget, clash.isCrit)}
                </span>
              </div>
            )}
            {isSelfSupport && (
              <span className="action-clash-self-aura">
                {!usePixiVfx && <CombatEffectLayer effects={targetEffects} />}
              </span>
            )}
          </>
        )}
      </div>
    </div>
  );
}
