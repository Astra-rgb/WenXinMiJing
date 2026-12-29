import { useRef, useState } from 'react';
import type { DragEvent as ReactDragEvent, PointerEvent as ReactPointerEvent } from 'react';
import { useGameStore } from '../../store/useGameStore';
import { selectRoster, selectRosterCap } from '../../store/selectors';
import type { BuildingId } from '../../data/tables/buildings.table';
import { resolveAsset } from '../../data/manifests/assetRegistry';
import { useLayoutConfigStore } from '../../data/layoutConfigStore';
import type { Point2D } from '../../data/layoutConfigStore';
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
import { MemorialDrawer } from './panels/MemorialDrawer';
import { QuestDrawer } from './panels/QuestDrawer';
import { hasPendingMemorialAction } from '../../modules/sect/MemorialService';
import { hasQuestBadge } from '../../modules/quest/QuestSystem';
import { SCENE_IDS } from '../../core/constants/scene.constants';
import { BgmControl } from '../../ui/widgets/BgmControl';
import { getUnlockedBuildings } from '../../modules/tutorial/TutorialSystem';

const BUILDING_ORDER: readonly BuildingId[] = ['meditation', 'discipline', 'library', 'forge', 'courtyard'];

const DEV = import.meta.env.DEV;

/** 热区多边形：直线闭合轮廓，无描边 */
function contourPathD(contour: readonly Point2D[]): string {
  if (contour.length < 3) return '';
  const [first, ...rest] = contour;
  const cmds = [`M ${first[0]} ${first[1]}`, ...rest.map((point) => `L ${point[0]} ${point[1]}`)];
  cmds.push('Z');
  return cmds.join(' ');
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

interface DragState {
  kind: 'sprite' | 'label' | 'vertex';
  index: number;
  last: Point2D;
}

function BuildingModal({ buildingId }: { buildingId: BuildingId }): JSX.Element {
  const openBuildingPanel = useGameStore((state) => state.openBuildingPanel);
  const spiritStones = useGameStore((state) => state.save?.spiritStones ?? 0);
  const titles: Record<BuildingId, string> = {
    courtyard: '弟子前院',
    meditation: '静心观',
    discipline: '戒律院',
    forge: '炼器坊',
    library: '藏经阁',
  };
  return (
    <div className="sect-map-modal-mask" onClick={() => openBuildingPanel(null)}>
      <div className="sect-map-modal" role="dialog" aria-modal="true" aria-label={titles[buildingId]} onClick={(event) => event.stopPropagation()}>
        <header className="ink-modal-head">
          <span>{titles[buildingId]}</span>
          <span className="ink-row" style={{ gap: 12 }}>
            <span className="ink-modal-stones">
              灵石 <strong>{spiritStones.toLocaleString()}</strong>
            </span>
            <button type="button" className="ink-close" onClick={() => openBuildingPanel(null)} aria-label="关闭">
              ×
            </button>
          </span>
        </header>
        <div className="ink-modal-body sect-map-modal-body">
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

/** 宗门长卷：悬停仅保留当前建筑原地柔和轮廓高亮，其余区域不变暗，5 座建筑名牌常驻显示 */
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
  const memorialOpen = useGameStore((state) => state.memorialOpen);
  const setMemorialOpen = useGameStore((state) => state.setMemorialOpen);
  const questOpen = useGameStore((state) => state.questOpen);
  const setQuestOpen = useGameStore((state) => state.setQuestOpen);
  const setPaused = useGameStore((state) => state.setPaused);
  const setGlossaryOpen = useGameStore((state) => state.setGlossaryOpen);
  const setDebugOpen = useGameStore((state) => state.setDebugOpen);
  const setScene = useGameStore((state) => state.setScene);
  const advanceTutorial = useGameStore((state) => state.advanceTutorial);

  const sect = useLayoutConfigStore((state) => state.config.sect);
  const editorOpen = useLayoutConfigStore((state) => state.editorOpen);
  const showHandles = useLayoutConfigStore((state) => state.showHandles);
  const previewHover = useLayoutConfigStore((state) => state.previewHover);
  const editingBuildingId = useLayoutConfigStore((state) => state.editingBuildingId);
  const patchBuilding = useLayoutConfigStore((state) => state.patchBuilding);
  const updateBuildingContourPoint = useLayoutConfigStore((state) => state.updateBuildingContourPoint);

  const [hoveredId, setHoveredId] = useState<BuildingId | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<DragState | null>(null);

  if (!save) {
    return (
      <div className="wxmj-scene" style={{ display: 'grid', placeItems: 'center' }}>
        <div className="ink-col ink-center">
          <div className="ink-title-sub">尚未开宗</div>
          <VermilionSealButton onClick={() => setScene(SCENE_IDS.title)}>退回卷首</VermilionSealButton>
        </div>
      </div>
    );
  }

  const sectSrc = resolveAsset('scene.sect_main').src;
  const emptyCount = Math.max(0, cap - roster.length);
  const unlockedBuildings = getUnlockedBuildings(save);
  const visibleBuildings = BUILDING_ORDER.filter((id) => unlockedBuildings.includes(id));
  const devPreviewId = DEV && editorOpen && previewHover ? editingBuildingId : null;
  const activeHighlightId = hoveredId ?? devPreviewId;
  const handlesOn = DEV && editorOpen && showHandles;
  const editingCfg = sect.buildings[editingBuildingId];

  const handleBuildingOpen = (id: BuildingId): void => {
    if (id === 'courtyard' && save.tutorial?.step === 'sect_open_courtyard') {
      advanceTutorial('sect_open_courtyard');
    }
    openBuildingPanel(id);
  };

  /** 指针坐标 → 1600x900 viewBox 坐标（getScreenCTM 自动兼容等比缩放舞台） */
  const toViewBox = (clientX: number, clientY: number): Point2D | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const ctm = svg.getScreenCTM();
    if (!ctm) return null;
    const point = svg.createSVGPoint();
    point.x = clientX;
    point.y = clientY;
    const mapped = point.matrixTransform(ctm.inverse());
    return [mapped.x, mapped.y];
  };

  const beginDrag = (event: ReactPointerEvent, kind: DragState['kind'], index = -1): void => {
    if (!handlesOn) return;
    event.stopPropagation();
    event.preventDefault();
    const point = toViewBox(event.clientX, event.clientY);
    if (!point) return;
    dragRef.current = { kind, index, last: point };
    try {
      svgRef.current?.setPointerCapture(event.pointerId);
    } catch {
      /* 合成事件或已释放的指针无法捕获，退化为 svg 内普通拖拽 */
    }
  };

  const handlePointerMove = (event: ReactPointerEvent<SVGSVGElement>): void => {
    const drag = dragRef.current;
    if (!drag || !handlesOn) return;
    const point = toViewBox(event.clientX, event.clientY);
    if (!point) return;

    if (drag.kind === 'vertex') {
      updateBuildingContourPoint(editingBuildingId, drag.index, [round2(point[0]), round2(point[1])]);
      return;
    }

    const dx = point[0] - drag.last[0];
    const dy = point[1] - drag.last[1];
    drag.last = point;
    const cfg = useLayoutConfigStore.getState().config.sect.buildings[editingBuildingId];

    if (drag.kind === 'label') {
      patchBuilding(editingBuildingId, { labelX: round2(cfg.labelX + dx), labelY: round2(cfg.labelY + dy) });
      return;
    }

    if (event.shiftKey) {
      patchBuilding(editingBuildingId, { spriteX: round2(cfg.spriteX + dx), spriteY: round2(cfg.spriteY + dy) });
      return;
    }
    patchBuilding(editingBuildingId, {
      spriteX: round2(cfg.spriteX + dx),
      spriteY: round2(cfg.spriteY + dy),
      anchorX: round2(cfg.anchorX + dx),
      anchorY: round2(cfg.anchorY + dy),
    });
  };

  const endDrag = (): void => {
    dragRef.current = null;
  };

  /** 名册 → 静心观蒲团：仅空闲弟子可拖拽，两路 MIME 保证兼容 */
  const handleRosterDragStart = (event: ReactDragEvent<HTMLButtonElement>, discipleId: string): void => {
    event.dataTransfer.setData('application/x-wxmj-disciple', discipleId);
    event.dataTransfer.setData('text/plain', discipleId);
    event.dataTransfer.effectAllowed = 'move';
  };

  return (
    <div className="wxmj-scene sect-scene">
      <div className="sect-main">
        <main className="sect-map-stage">
          {sectSrc ? (
            <svg
              ref={svgRef}
              className="sect-map-svg"
              viewBox="0 0 1600 900"
              preserveAspectRatio="xMidYMid meet"
              role="img"
              aria-label="宗门山水长卷"
              onPointerMove={handlesOn ? handlePointerMove : undefined}
              onPointerUp={endDrag}
              onPointerLeave={endDrag}
            >
              <defs>
                <linearGradient id="sect-top-sky-feather" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#f5f0e3" stopOpacity="1" />
                  <stop offset="100%" stopColor="#f5f0e3" stopOpacity="0" />
                </linearGradient>
                {activeHighlightId && visibleBuildings.includes(activeHighlightId) && (
                  <>
                    <filter id="sect-contour-feather" filterUnits="userSpaceOnUse" x="0" y="0" width="1600" height="900">
                      <feGaussianBlur stdDeviation="12" />
                    </filter>
                    <mask
                      id={`sect-highlight-mask-${activeHighlightId}`}
                      maskUnits="userSpaceOnUse"
                      x="0"
                      y="0"
                      width="1600"
                      height="900"
                    >
                      <rect x="0" y="0" width="1600" height="900" fill="black" />
                      <path
                        d={contourPathD(sect.buildings[activeHighlightId].contour)}
                        fill="white"
                        filter="url(#sect-contour-feather)"
                      />
                    </mask>
                  </>
                )}
              </defs>

              <image href={sectSrc} x="0" y="0" width="1600" height="900" preserveAspectRatio="none" />
              <rect x="0" y="0" width="1600" height="44" fill="url(#sect-top-sky-feather)" pointerEvents="none" />

              <g className="sect-building-highlights" pointerEvents="none">
                {activeHighlightId && visibleBuildings.includes(activeHighlightId) && (
                  <g
                    key={`highlight-${activeHighlightId}`}
                    className="sect-building-highlight is-hovered"
                  >
                    <image
                      href={sectSrc}
                      x="0"
                      y="0"
                      width="1600"
                      height="900"
                      preserveAspectRatio="none"
                      mask={`url(#sect-highlight-mask-${activeHighlightId})`}
                    />
                  </g>
                )}
              </g>

              {visibleBuildings.map((id) => {
                const cfg = sect.buildings[id];
                const isHovered = activeHighlightId === id;
                return (
                  <g
                    key={id}
                    className={`sect-building-group${isHovered ? ' is-hovered' : ''}${handlesOn && editingBuildingId === id ? ' is-editing' : ''}`}
                    role="button"
                    tabIndex={0}
                    aria-label={`进入${cfg.label}`}
                    onMouseEnter={() => setHoveredId(id)}
                    onMouseLeave={() => setHoveredId((prev) => (prev === id ? null : prev))}
                    onFocus={() => setHoveredId(id)}
                    onBlur={() => setHoveredId((prev) => (prev === id ? null : prev))}
                    onClick={() => {
                      if (handlesOn) return;
                      handleBuildingOpen(id);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        handleBuildingOpen(id);
                      }
                    }}
                  >
                    <path className="sect-building-hit" d={contourPathD(cfg.contour)} />

                    <g transform={`translate(${cfg.labelX}, ${cfg.labelY})`}>
                      <g className="sect-building-plaque" data-ui-id={`sect.plaque-${id}`}>
                        <rect x="-66" y="-22" width="132" height="40" rx="4" className="sect-plaque-bg" />
                        <rect x="-62" y="-18" width="124" height="32" rx="2" className="sect-plaque-border" />
                        <text x="0" y="5" textAnchor="middle" className="sect-plaque-title">
                          {cfg.label}
                        </text>
                      </g>
                    </g>
                  </g>
                );
              })}

              {handlesOn && editingCfg && (
                <g className="wxmj-dev-handles">
                  <path className="wxmj-dev-contour" d={contourPathD(editingCfg.contour)} />
                  <rect
                    className="wxmj-dev-sprite-box"
                    x={editingCfg.spriteX}
                    y={editingCfg.spriteY}
                    width={editingCfg.spriteW}
                    height={editingCfg.spriteH}
                    onPointerDown={(event) => beginDrag(event, 'sprite')}
                  />
                  <g
                    className="wxmj-dev-handle wxmj-dev-handle-move"
                    transform={`translate(${editingCfg.spriteX + editingCfg.spriteW / 2}, ${editingCfg.spriteY + editingCfg.spriteH / 2})`}
                    onPointerDown={(event) => beginDrag(event, 'sprite')}
                  >
                    <circle r="11" />
                    <path d="M -8 0 H 8 M 0 -8 V 8" />
                  </g>
                  <g
                    className="wxmj-dev-handle wxmj-dev-handle-label"
                    transform={`translate(${editingCfg.labelX}, ${editingCfg.labelY})`}
                    onPointerDown={(event) => beginDrag(event, 'label')}
                  >
                    <circle r="9" />
                    <path d="M -5 0 H 5 M 0 -5 V 5" />
                  </g>
                  {editingCfg.contour.map((point, index) => (
                    <circle
                      key={`vertex-${index}`}
                      className="wxmj-dev-vertex"
                      cx={point[0]}
                      cy={point[1]}
                      r="6"
                      onPointerDown={(event) => beginDrag(event, 'vertex', index)}
                    />
                  ))}
                </g>
              )}
            </svg>
          ) : (
            <div className="sect-map-fallback">
              <InkAssetImage assetKey="scene.sect_main" className="ink-multiply" hideLabel />
            </div>
          )}

          {/* 顶部留白与长卷天际自然融为一体，操作与秘境出征统一落入底部栏 */}
          <div className="sect-bottom-bar">
            <div className="sect-bottom-left">
              {!selectedBuilding && (
                <span className="ink-btn ink-btn-bar sect-float-stat" data-ui-id="sect.stat-stones">
                  灵石 <strong>{save.spiritStones.toLocaleString()}</strong>
                </span>
              )}
              <button
                type="button"
                className={`ink-btn ink-btn-bar sect-quest-btn${questOpen ? ' active' : ''}`}
                data-ui-id="sect.btn-quest"
                onClick={() => setQuestOpen(!questOpen)}
              >
                卷宗
                {hasQuestBadge(save) && <span className="quest-badge-dot" aria-label="卷宗有可领赏或未阅新卷" />}
              </button>
              <button
                type="button"
                className={`ink-btn ink-btn-bar sect-memorial-btn${memorialOpen ? ' active' : ''}`}
                data-ui-id="sect.btn-memorial"
                onClick={() => setMemorialOpen(!memorialOpen)}
              >
                英灵碑
                {hasPendingMemorialAction(save) && <span className="sect-memorial-dot" aria-label="有未领传承" />}
              </button>
              <button type="button" className="ink-btn ink-btn-bar" data-ui-id="sect.btn-glossary" onClick={() => setGlossaryOpen(true)}>
                词典
              </button>
              {DEV && (
                <button type="button" className="ink-btn ink-btn-bar" data-ui-id="sect.btn-debug" onClick={() => setDebugOpen(true)}>
                  调试
                </button>
              )}
            </div>
            <div className="sect-bottom-center" data-ui-id="sect.expedition-cta">
              <VermilionSealButton
                onClick={() => {
                  setScene(SCENE_IDS.expeditionPrep);
                }}
              >
                秘境出征
              </VermilionSealButton>
            </div>
            <div className="sect-bottom-right">
              <button
                type="button"
                className={`ink-btn ink-btn-bar${vaultOpen ? ' active' : ''}`}
                data-ui-id="sect.btn-vault"
                onClick={() => setVaultOpen(!vaultOpen)}
              >
                宝库
              </button>
              <button type="button" className="ink-btn ink-btn-bar" data-ui-id="sect.btn-settings" onClick={() => setPaused(true)}>
                设置
              </button>
              <BgmControl buttonClassName="ink-btn ink-btn-bar" dataUiId="sect.btn-bgm" popoverPlacement="top" />
            </div>
          </div>

          {/* 建筑弹窗与单个浮层约束在地图区内；弟子面板与宝库同时打开时由全舞台并排容器接管 */}
          {selectedBuilding && <BuildingModal buildingId={selectedBuilding} />}
          {memorialOpen && <MemorialDrawer onClose={() => setMemorialOpen(false)} />}
          {questOpen && <QuestDrawer onClose={() => setQuestOpen(false)} />}
          {!(selectedDiscipleId && vaultOpen) && (
            <>
              {selectedDiscipleId && <DisciplePanel discipleId={selectedDiscipleId} embedded />}
              {vaultOpen && <VaultDrawer embedded onClose={() => setVaultOpen(false)} />}
            </>
          )}
        </main>

        <aside className="sect-roster-col sect-roster-rail">
          <div className="ink-panel sect-roster-panel" data-ui-id="sect.roster-panel">
            <header className="ink-panel-head" data-ui-id="sect.roster-head">
              <span>内门弟子名册 ({roster.length}/{cap})</span>
            </header>
            <div className="sect-roster-body">
              <div className="sect-roster-list" data-ui-id="sect.roster-list">
                {roster.map((disciple) => (
                  <DiscipleCard
                    key={disciple.id}
                    disciple={disciple}
                    onClick={() => openDisciplePanel(disciple.id)}
                    active={selectedDiscipleId === disciple.id}
                    draggable={disciple.status === 'idle'}
                    onDragStart={(event) => handleRosterDragStart(event, disciple.id)}
                  />
                ))}
                {emptyCount > 0 && (
                  <button
                    type="button"
                    className="sect-roster-empty-slot"
                    onClick={() => openBuildingPanel('courtyard')}
                  >
                    <span className="sect-empty-title">+ 前院招募（空 {emptyCount} 席）</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </aside>

        {selectedDiscipleId && vaultOpen && (
          <div className="sect-disciple-vault-mask" data-ui-id="sect.disciple-vault-pair">
            <div className="sect-disciple-vault-pair">
              <DisciplePanel discipleId={selectedDiscipleId} inline />
              <VaultDrawer inline onClose={() => setVaultOpen(false)} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
