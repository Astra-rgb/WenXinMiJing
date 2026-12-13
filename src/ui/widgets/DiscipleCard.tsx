import type { Disciple } from '../../core/types/common.types';
import type { AssetKey } from '../../core/types/asset.types';
import { InkAssetImage } from '../primitives/InkAssetImage';
import { BrushProgressBar } from '../primitives/BrushProgressBar';
import { TierBadge } from '../primitives/TierBadge';
import { Tooltip } from '../primitives/Tooltip';
import { spiritRootLabelOf, spiritRootTierOf } from '../../store/selectors';
import { getDiscipleExpProgress } from '../../modules/sect/SettlementService';
import { DAO_HEART_MAX, DAO_HEART_MIN } from '../../core/constants/combat.constants';

const STATUS_LABEL: Record<Disciple['status'], string> = {
  idle: '',
  meditating: '静心疗养中',
  disciplining: '戒律受戒中',
  dead: '已阵亡',
};

function daoHeartPhaseName(value: number): string {
  if (value >= 100) return '通明';
  if (value <= -200) return '魔化';
  if (value <= -100) return '入魔';
  return '澄澈';
}

export interface DiscipleCardProps {
  disciple: Disciple;
  onClick?: () => void;
  active?: boolean;
  illegal?: boolean;
}

function portraitKey(disciple: Disciple): AssetKey {
  return `disciple.${disciple.element}.portrait` as AssetKey;
}

/** 弟子名册卡片：左头像、中（姓名/灵根/道心）、右（等级+竖状经验条） */
export function DiscipleCard({ disciple, onClick, active, illegal }: DiscipleCardProps): JSX.Element {
  const tier = spiritRootTierOf(disciple);
  const expProg = getDiscipleExpProgress(disciple.level, disciple.exp);
  const daoHeartRatioValue = disciple.daoHeart - DAO_HEART_MIN;
  const daoHeartRatioMax = DAO_HEART_MAX - DAO_HEART_MIN;
  const daoText = disciple.daoHeart > 0 ? `+${disciple.daoHeart}` : `${disciple.daoHeart}`;
  const statusHint = STATUS_LABEL[disciple.status];

  return (
    <button
      type="button"
      className={`ink-card${active ? ' active' : ''}`}
      onClick={onClick}
      style={illegal ? { borderColor: '#b64a3f' } : undefined}
      title={illegal ? '等级超出该秘境适用范围' : undefined}
    >
      <span className="ink-card-art">
        <InkAssetImage assetKey={portraitKey(disciple)} className="ink-desaturate" hideLabel />
      </span>

      <span className="ink-card-meta">
        <span className="ink-card-head">
          <span className="ink-card-name">{disciple.name}</span>
          {statusHint && <span className="ink-card-status">{statusHint}</span>}
        </span>
        <span className="ink-card-root">
          <TierBadge tier={tier} label={spiritRootLabelOf(disciple)} />
        </span>
        <span className="ink-card-daoheart">
          <span className="ink-card-dao-text">
            道心 {daoText}（{daoHeartPhaseName(disciple.daoHeart)}）
          </span>
          <BrushProgressBar
            value={daoHeartRatioValue}
            max={daoHeartRatioMax}
            tone={disciple.daoHeart <= -100 ? 'cinnabar' : 'ink'}
            height={7}
          />
        </span>
      </span>

      <Tooltip
        placement="left"
        title={`Lv.${disciple.level} 经验`}
        content={expProg.isMax ? '已达当前最高境界（Lv.6 满级）' : `当前阶段经验 ${expProg.current} / ${expProg.max}`}
      >
        <span className="ink-card-exp-col">
          <span className="ink-card-lv">Lv.{disciple.level}</span>
          <BrushProgressBar
            orientation="vertical"
            value={expProg.current}
            max={expProg.max}
            tone="ink"
            width={12}
            height={66}
          />
        </span>
      </Tooltip>
    </button>
  );
}
