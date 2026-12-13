import { useState } from 'react';
import { useGameStore } from '../../store/useGameStore';
import { selectRoster, selectRosterCap } from '../../store/selectors';
import type { BuildingId } from '../../data/tables/buildings.table';
import { resolveAsset } from '../../data/manifests/assetRegistry';
import { InkAssetImage } from '../../ui/primitives/InkAssetImage';
import { VermilionSealButton } from '../../ui/primitives/VermilionSealButton';
import { DiscipleCard } from '../../ui/widgets/DiscipleCard';
import { DisciplePanel } from './DisciplePanel';
import { CourtyardPanel } from './panels/CourtyardPanel';
import { MeditationPanel } from './panels/MeditationPanel';
import { DisciplinePanel } from './panels/DisciplinePanel';
import { ForgePanel } from './panels/ForgePanel';
import { LibraryPanel } from './panels/LibraryPanel';
import { VaultDrawer } from './panels/VaultDrawer';
import { SCENE_IDS } from '../../core/constants/scene.constants';

type Point2D = readonly [number, number];

interface BuildingRegion {
  id: BuildingId;
  label: string;
  contour: readonly Point2D[];
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  labelX: number;
  labelY: number;
}

/** 将控制点转为平滑闭合二次贝塞尔路径，作为自然交互命中与羽化范围 */
function toSmoothClosedPath(points: readonly Point2D[]): string {
  const len = points.length;
  if (len < 3) return '';
  const mid = (a: Point2D, b: Point2D): Point2D => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const firstMid = mid(points[len - 1], points[0]);
  const cmds: string[] = [`M ${firstMid[0].toFixed(1)} ${firstMid[1].toFixed(1)}`];
  for (let index = 0; index < len; index += 1) {
    const curr = points[index];
    const next = points[(index + 1) % len];
    const nextMid = mid(curr, next);
    cmds.push(`Q ${curr[0]} ${curr[1]} ${nextMid[0].toFixed(1)} ${nextMid[1].toFixed(1)}`);
  }
  cmds.push('Z');
  return cmds.join(' ');
}

const RAW_BUILDING_REGIONS: readonly BuildingRegion[] = [
  {
    id: 'meditation',
    label: '静心观',
    contour: [[154, 274], [242, 232], [322, 266], [360, 244], [422, 306], [408, 372], [296, 382], [164, 342]],
    cx: 286,
    cy: 312,
    rx: 148,
    ry: 92,
    labelX: 286,
    labelY: 204,
  },
  {
    id: 'discipline',
    label: '戒律院',
    contour: [[134, 520], [264, 426], [386, 412], [532, 450], [660, 508], [660, 564], [512, 620], [344, 618], [134, 554]],
    cx: 394,
    cy: 524,
    rx: 260,
    ry: 118,
    labelX: 394,
    labelY: 386,
  },
  {
    id: 'library',
    label: '藏经阁',
    contour: [[824, 198], [920, 174], [1014, 202], [1034, 280], [1038, 354], [912, 398], [776, 406], [806, 334], [806, 274]],
    cx: 916,
    cy: 294,
    rx: 150,
    ry: 122,
    labelX: 916,
    labelY: 148,
  },
  {
    id: 'forge',
    label: '炼器坊',
    contour: [[1094, 622], [1224, 540], [1290, 512], [1428, 526], [1482, 598], [1482, 690], [1408, 732], [1222, 696], [1094, 658]],
    cx: 1298,
    cy: 628,
    rx: 200,
    ry: 118,
    labelX: 1298,
    labelY: 484,
  },
  {
    id: 'courtyard',
    label: '弟子前院',
    contour: [[790, 620], [920, 558], [1004, 636], [1246, 742], [1298, 776], [1162, 876], [840, 858], [696, 730], [784, 692]],
    cx: 958,
    cy: 742,
    rx: 285,
    ry: 142,
    labelX: 944,
    labelY: 536,
  },
];

const BUILDING_REGIONS: readonly (BuildingRegion & { pathD: string })[] = RAW_BUILDING_REGIONS.map((region) => ({
  ...region,
  pathD: toSmoothClosedPath(region.contour),
}));

function BuildingModal({ buildingId }: { buildingId: BuildingId }): JSX.Element {
  const openBuildingPanel = useGameStore((state) => state.openBuildingPanel);
  const titles: Record<BuildingId, string> = {
    courtyard: '弟子前院 · 待选名册',
    meditation: '静心观 · 蒲团疗养',
    discipline: '戒律院 · 性格消除与固化',
    forge: '炼器坊 · 属性强化',
    library: '藏经阁 · 技能学习与升级',
  };
  return (
    <div className="ink-modal-mask" onClick={() => openBuildingPanel(null)}>
      <div className="ink-modal" onClick={(event) => event.stopPropagation()}>
        <header className="ink-modal-head">
          <span>{titles[buildingId]}</span>
          <button type="button" className="ink-close" onClick={() => openBuildingPanel(null)} aria-label="关闭">
            ×
          </button>
        </header>
        <div className="ink-modal-body">
          {buildingId === 'courtyard' && <CourtyardPanel />}
          {buildingId === 'meditation' && <MeditationPanel />}
          {buildingId === 'discipline' && <DisciplinePanel />}
          {buildingId === 'forge' && <ForgePanel />}
          {buildingId === 'library' && <LibraryPanel />}
        </div>
      </div>
    </div>
  );
}

/** 宗门长卷：无顶部白框，浮印直落山水；悬停无描边仅羽化放大+只显建筑名；右侧放大全高名册 */
export function SectScene(): JSX.Element {
  const save = useGameStore((state) => state.save);
  const roster = useGameStore(selectRoster);
  const cap = useGameStore(selectRosterCap);
  const openBuildingPanel = useGameStore((state) => state.openBuildingPanel);
  const selectedBuilding = useGameStore((state) => state.selectedBuilding);
  const selectedDiscipleId = useGameStore((state) => state.selectedDiscipleId);
  const openDisciplePanel = useGameStore((state) => state.openDisciplePanel);
  const vaultOpen = useGameStore((state) => state.vaultOpen);
  const setVaultOpen = useGameStore((state) => state.setVaultOpen);
  const setPaused = useGameStore((state) => state.setPaused);
  const setScene = useGameStore((state) => state.setScene);
  const [hoveredId, setHoveredId] = useState<BuildingId | null>(null);

  if (!save) {
    return (
      <div className="wxmj-scene" style={{ display: 'grid', placeItems: 'center' }}>
        <div className="ink-col ink-center">
          <div className="ink-title-sub">尚未开宗</div>
          <VermilionSealButton onClick={() => setScene(SCENE_IDS.title)}>返回主菜单</VermilionSealButton>
        </div>
      </div>
    );
  }

  const sectAsset = resolveAsset('scene.sect_main');
  const emptyCount = Math.max(0, cap - roster.length);
  const hoveredRegion = hoveredId ? BUILDING_REGIONS.find((region) => region.id === hoveredId) ?? null : null;
  const orderedRegions = hoveredId
    ? [...BUILDING_REGIONS.filter((region) => region.id !== hoveredId), ...BUILDING_REGIONS.filter((region) => region.id === hoveredId)]
    : BUILDING_REGIONS;

  return (
    <div className="wxmj-scene sect-scene">
      <div className="sect-main">
        <main className="sect-map-stage">
          {sectAsset.src ? (
            <svg
              className="sect-map-svg"
              viewBox="0 0 1600 900"
              preserveAspectRatio="xMidYMid slice"
              role="img"
              aria-label="宗门山水长卷"
            >
              <defs>
                <filter id="sect-feather-spotlight" x="-40%" y="-40%" width="180%" height="180%">
                  <feGaussianBlur stdDeviation="36" />
                </filter>
                <filter id="sect-feather-zoom" x="-30%" y="-30%" width="160%" height="160%">
                  <feGaussianBlur stdDeviation="26" />
                </filter>

                <mask id="sect-spotlight-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="1600" height="900">
                  <rect x="0" y="0" width="1600" height="900" fill="white" />
                  {hoveredRegion && (
                    <ellipse
                      cx={hoveredRegion.cx}
                      cy={hoveredRegion.cy}
                      rx={hoveredRegion.rx * 1.15}
                      ry={hoveredRegion.ry * 1.18}
                      fill="black"
                      filter="url(#sect-feather-spotlight)"
                    />
                  )}
                </mask>

                {BUILDING_REGIONS.map((region) => (
                  <mask
                    key={`mask-${region.id}`}
                    id={`sect-zoom-mask-${region.id}`}
                    maskUnits="userSpaceOnUse"
                    x="0"
                    y="0"
                    width="1600"
                    height="900"
                  >
                    <rect x="0" y="0" width="1600" height="900" fill="black" />
                    <ellipse
                      cx={region.cx}
                      cy={region.cy}
                      rx={region.rx}
                      ry={region.ry}
                      fill="white"
                      filter="url(#sect-feather-zoom)"
                    />
                  </mask>
                ))}
              </defs>

              <image
                href={sectAsset.src}
                x="0"
                y="0"
                width="1600"
                height="900"
                preserveAspectRatio="none"
              />

              <rect
                x="0"
                y="0"
                width="1600"
                height="900"
                className={`sect-dim-overlay${hoveredRegion ? ' active' : ''}`}
                mask="url(#sect-spotlight-mask)"
                pointerEvents="none"
              />

              {orderedRegions.map((region) => {
                const isHovered = hoveredId === region.id;
                return (
                  <g
                    key={region.id}
                    className={`sect-building-group${isHovered ? ' is-hovered' : ''}`}
                    role="button"
                    tabIndex={0}
                    aria-label={region.label}
                    onMouseEnter={() => setHoveredId(region.id)}
                    onMouseLeave={() => setHoveredId((prev) => (prev === region.id ? null : prev))}
                    onFocus={() => setHoveredId(region.id)}
                    onBlur={() => setHoveredId((prev) => (prev === region.id ? null : prev))}
                    onClick={() => openBuildingPanel(region.id)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        openBuildingPanel(region.id);
                      }
                    }}
                  >
                    <g
                      className="sect-building-zoom"
                      style={{
                        transformBox: 'view-box',
                        transformOrigin: `${region.cx}px ${region.cy}px`,
                      }}
                    >
                      <image
                        href={sectAsset.src!}
                        x="0"
                        y="0"
                        width="1600"
                        height="900"
                        preserveAspectRatio="none"
                        mask={`url(#sect-zoom-mask-${region.id})`}
                        pointerEvents="none"
                      />
                    </g>

                    <path className="sect-building-hit" d={region.pathD} />

                    {isHovered && (
                      <g transform={`translate(${region.labelX}, ${region.labelY})`} pointerEvents="none">
                        <g className="sect-building-plaque">
                          <rect x="-66" y="-22" width="132" height="40" rx="4" className="sect-plaque-bg" />
                          <rect x="-62" y="-18" width="124" height="32" rx="2" className="sect-plaque-border" />
                          <text x="0" y="5" textAnchor="middle" className="sect-plaque-title">
                            {region.label}
                          </text>
                        </g>
                      </g>
                    )}
                  </g>
                );
              })}
            </svg>
          ) : (
            <div className="sect-map-fallback">
              <InkAssetImage assetKey="scene.sect_main" className="ink-multiply" hideLabel />
            </div>
          )}

          {/* 取消顶部白框，操作浮牌直接落在宗门山水地图留白上 */}
          <div className="sect-map-float-tl">
            <span className="ink-btn ink-btn-bar sect-float-stat">
              灵石 <strong>{save.spiritStones.toLocaleString()}</strong>
            </span>
          </div>
          <div className="sect-map-float-tr">
            <button type="button" className="ink-btn ink-btn-bar" onClick={() => setVaultOpen(true)}>
              宝库
            </button>
            <button type="button" className="ink-btn ink-btn-bar" onClick={() => setPaused(true)}>
              设置
            </button>
          </div>

          <div className="sect-expedition-cta">
            <VermilionSealButton onClick={() => setScene(SCENE_IDS.expeditionPrep)}>秘境出征</VermilionSealButton>
          </div>
        </main>

        <aside className="sect-roster-col">
          <div className="ink-panel sect-roster-panel">
            <header className="ink-panel-head">
              <span>内门弟子名册 ({roster.length}/{cap})</span>
              <span className="ink-panel-sub">点选弟子开面板</span>
            </header>
            <div className="sect-roster-body">
              <div className="sect-roster-list">
                {roster.map((disciple) => (
                  <DiscipleCard
                    key={disciple.id}
                    disciple={disciple}
                    onClick={() => openDisciplePanel(disciple.id)}
                    active={selectedDiscipleId === disciple.id}
                  />
                ))}
                {Array.from({ length: emptyCount }, (_, index) => (
                  <button
                    key={`empty-slot-${index}`}
                    type="button"
                    className="sect-roster-empty-slot"
                    onClick={() => openBuildingPanel('courtyard')}
                  >
                    <span className="sect-empty-title">虚位以待</span>
                    <span className="sect-empty-sub">点击前往弟子前院收入内门</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </aside>
      </div>

      {selectedBuilding && <BuildingModal buildingId={selectedBuilding} />}
      {selectedDiscipleId && <DisciplePanel discipleId={selectedDiscipleId} />}
      {vaultOpen && <VaultDrawer onClose={() => setVaultOpen(false)} />}
    </div>
  );
}
