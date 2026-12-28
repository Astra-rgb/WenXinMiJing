import type { DragEvent } from 'react';
import type { Disciple } from '../../core/types/common.types';
import type { AssetKey } from '../../core/types/asset.types';
import { InkAssetImage } from '../primitives/InkAssetImage';
import { BrushProgressBar } from '../primitives/BrushProgressBar';
import { SpiritRootBadge } from '../primitives/SpiritRootBadge';
import { Tooltip } from '../primitives/Tooltip';
import { spiritRootTierOf } from '../../store/selectors';
import { getDiscipleExpProgress } from '../../modules/sect/SettlementService';
import { DAO_HEART_MAX, DAO_HEART_MIN } from '../../core/constants/combat.constants';
import { getDaoHeartPhase } from '../../modules/disciples/DaoHeartSystem';
import { formatRealmName, isBreakthroughReady } from '../../modules/disciples/RealmSystem';

const STATUS_LABEL: Record<Disciple['status'], string> = {
  idle: '',
  meditating: '静心疗养中',
  disciplining: '戒律受戒中',
  dead: '已阵亡',
};

const DAO_HEART_PHASE_LABELS: Record<ReturnType<typeof getDaoHeartPhase>, string> = {
  enlightened: '通明',
  clear: '澄澈',
  dusty: '蒙尘',
  broken: '破碎',
};

function daoHeartPhaseName(value: number): string {
  return DAO_HEART_PHASE_LABELS[getDaoHeartPhase(value)];
}

export interface DiscipleCardProps {
  disciple: Disciple;
  onClick?: () => void;
  active?: boolean;
  illegal?: boolean;
  /** 仅在空闲弟子可拖入静心观蒲团；显式传 false 时附加 .is-non-draggable */
  draggable?: boolean;
  onDragStart?: (event: DragEvent<HTMLButtonElement>) => void;
  onDragEnd?: (event: DragEvent<HTMLButtonElement>) => void;
}

function portraitKey(disciple: Disciple): AssetKey {
  return `disciple.${disciple.element}.portrait` as AssetKey;
}

/** 弟子名册卡片：左头像、中（姓名/灵根/道心）、右（等级+竖状经验条） */
export function DiscipleCard({ disciple, onClick, active, illegal, draggable, onDragStart, onDragEnd }: DiscipleCardProps): JSX.Element {
  const tier = spiritRootTierOf(disciple);
  const expProg = getDiscipleExpProgress(disciple.level, disciple.exp);
  const daoHeartRatioValue = disciple.daoHeart - DAO_HEART_MIN;
  const daoHeartRatioMax = DAO_HEART_MAX - DAO_HEART_MIN;
  const daoText = disciple.daoHeart > 0 ? `+${disciple.daoHeart}` : `${disciple.daoHeart}`;
  const statusHint = STATUS_LABEL[disciple.status];
  const canDrag = draggable === true;
  const realmName = formatRealmName(disciple.level);
  const breakthroughReady = disciple.status !== 'dead' && isBreakthroughReady(disciple);

  return (
    <button
      type="button"
      className={`ink-card el-${disciple.element}${active ? ' active' : ''}${draggable === false ? ' is-non-draggable' : ''}`}
      onClick={onClick}
      draggable={canDrag}
      onDragStart={canDrag ? onDragStart : undefined}
      onDragEnd={canDrag ? onDragEnd : undefined}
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
          {breakthroughReady && <span className="ink-card-breakthrough" title="经验已满瓶颈，可返宗闭关破境">可破境</span>}
        </span>
        <span className="ink-card-root">
          <SpiritRootBadge element={disciple.element} tier={tier} />
        </span>
        <span className="ink-card-daoheart">
          <span className="ink-card-dao-text">
            道心 {daoText}（{daoHeartPhaseName(disciple.daoHeart)}）
          </span>
          <BrushProgressBar
            value={daoHeartRatioValue}
            max={daoHeartRatioMax}
            tone="daoheart"
            centerMark
            height={11}
          />
        </span>
      </span>

      <Tooltip
        placement="left"
        title={`${realmName} 经验`}
        content={expProg.isMax ? '已达当前最高境界（元婴期满境）' : `当前阶段经验 ${expProg.current} / ${expProg.max}`}
      >
        <span className="ink-card-exp-col">
          <span className="ink-card-lv">{realmName}</span>
          <BrushProgressBar
            orientation="vertical"
            value={expProg.current}
            max={expProg.max}
            tone="exp"
            width={13}
            height={68}
          />
        </span>
      </Tooltip>
    </button>
  );
}
