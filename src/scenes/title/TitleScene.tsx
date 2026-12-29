import { useState } from 'react';
import { useGameStore } from '../../store/useGameStore';
import { VermilionSealButton } from '../../ui/primitives/VermilionSealButton';
import { InkAssetImage } from '../../ui/primitives/InkAssetImage';
import { InkCanvasLayer } from '../../vfx/InkCanvasLayer';
import { resolveAsset } from '../../data/manifests/assetRegistry';
import { loadSave } from '../../services/SaveService';

/** 主菜单：仅「继续问心 / 新开宗门 / 设置」三枚主按钮，进度一律本地自动保存 */
export function TitleScene(): JSX.Element {
  const hasLocalSave = useGameStore((state) => state.canResume());
  const continueGame = useGameStore((state) => state.continueGame);
  const startNewGame = useGameStore((state) => state.startNewGame);
  const startLoading = useGameStore((state) => state.startLoading);
  const requestConfirm = useGameStore((state) => state.requestConfirm);
  const setPaused = useGameStore((state) => state.setPaused);
  const pushToast = useGameStore((state) => state.pushToast);
  const [logoFailed, setLogoFailed] = useState(false);
  const titleLogoSrc = resolveAsset('ui.title_logo').src;
  const localSave = loadSave();

  const handleContinue = (): void => {
    if (!continueGame()) {
      pushToast('未找到可用存档', 'warn');
      return;
    }
    const loaded = useGameStore.getState().save;
    startLoading(loaded?.activeExpedition ? 'expedition_map' : 'sect');
  };

  const handleNewGame = (): void => {
    if (hasLocalSave) {
      requestConfirm({
        title: '新开宗门',
        body: '本地已有存档，新开宗门将覆盖当前进度，此操作不可撤销。',
        confirmLabel: '覆盖并新开',
        cancelLabel: '取消',
        onConfirm: () => {
          startNewGame({ tutorial: true });
          startLoading('expedition_map');
        },
      });
      return;
    }
    startNewGame({ tutorial: true });
    startLoading('expedition_map');
  };

  return (
    <div className="wxmj-scene">
      <div className="wxmj-scene-bg is-title-full">
        <InkAssetImage
          assetKey="scene.title"
          fit="cover"
          transparent
          hideLabel
          style={{ width: '100%', height: '100%', aspectRatio: 'auto' }}
        />
      </div>
      <InkCanvasLayer opacity={0.35} />
      <div className="wxmj-scene-body" style={{ justifyContent: 'center', alignItems: 'flex-end', paddingRight: '160px' }}>
        <div
          className="ink-col"
          style={{
            gap: 18,
            zIndex: 1,
            padding: '24px 12px',
          }}
        >
          {titleLogoSrc && !logoFailed ? (
            <img
              src={titleLogoSrc}
              alt="问心秘境"
              onError={() => setLogoFailed(true)}
              style={{ width: '360px', height: 'auto', display: 'block', marginLeft: 'auto', objectFit: 'contain' }}
            />
          ) : (
            <div className="ink-title-script" style={{ textAlign: 'right' }}>
              问心秘境
            </div>
          )}
          <div className="ink-divider" style={{ width: 280, marginLeft: 'auto' }} />
          <div className="ink-col" style={{ gap: 12, width: 236, marginLeft: 'auto' }}>
            <div className="ink-col" style={{ gap: 6 }}>
              <VermilionSealButton onClick={handleContinue} disabled={!hasLocalSave} title={hasLocalSave ? '按存档续玩' : '暂无存档'}>
                继续问心
              </VermilionSealButton>
              {localSave && (
                <div className="title-save-summary">
                  第 {localSave.turnCount} 轮 · 灵石 {localSave.spiritStones.toLocaleString()} · 弟子 {Object.values(localSave.disciples).filter((disciple) => disciple.status !== 'dead').length} 人 · {localSave.activeExpedition ? '秘境探索中' : '宗门中'}
                </div>
              )}
            </div>
            <VermilionSealButton onClick={handleNewGame} ghost>
              新开宗门
            </VermilionSealButton>
            <VermilionSealButton onClick={() => setPaused(true)} ghost>
              设置
            </VermilionSealButton>
          </div>
        </div>
      </div>
    </div>
  );
}
