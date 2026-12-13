import { useGameStore } from '../../store/useGameStore';
import { VermilionSealButton } from '../../ui/primitives/VermilionSealButton';
import { InkAssetImage } from '../../ui/primitives/InkAssetImage';
import { InkCanvasLayer } from '../../vfx/InkCanvasLayer';

/** 主菜单：仅「继续问心 / 新开宗门 / 设置」三枚主按钮，进度一律本地自动保存 */
export function TitleScene(): JSX.Element {
  const hasLocalSave = useGameStore((state) => state.canResume());
  const continueGame = useGameStore((state) => state.continueGame);
  const startNewGame = useGameStore((state) => state.startNewGame);
  const startLoading = useGameStore((state) => state.startLoading);
  const requestConfirm = useGameStore((state) => state.requestConfirm);
  const setPaused = useGameStore((state) => state.setPaused);
  const pushToast = useGameStore((state) => state.pushToast);

  const handleContinue = (): void => {
    if (!continueGame()) {
      pushToast('未找到可用存档', 'warn');
      return;
    }
    startLoading('sect');
  };

  const handleNewGame = (): void => {
    if (hasLocalSave) {
      requestConfirm({
        title: '新开宗门',
        body: '本地已有存档，新开宗门将覆盖当前进度，此操作不可撤销。',
        confirmLabel: '覆盖并新开',
        cancelLabel: '取消',
        onConfirm: () => {
          startNewGame();
          startLoading('sect');
        },
      });
      return;
    }
    startNewGame();
    startLoading('sect');
  };

  return (
    <div className="wxmj-scene">
      <div className="wxmj-scene-bg">
        <InkAssetImage assetKey="scene.title" className="ink-multiply" hideLabel />
      </div>
      <InkCanvasLayer opacity={0.5} />
      <div className="wxmj-scene-body" style={{ justifyContent: 'center', alignItems: 'flex-end', paddingRight: '12vw' }}>
        <div className="ink-col" style={{ gap: 16, zIndex: 1 }}>
          <div className="ink-title-script" style={{ textAlign: 'right' }}>
            问心秘境
          </div>
          <div className="ink-title-sub" style={{ textAlign: 'right' }}>
            一念问心 · 秘境自开
          </div>
          <div className="ink-divider" style={{ width: 260, marginLeft: 'auto' }} />
          <div className="ink-col" style={{ gap: 10, width: 220, marginLeft: 'auto' }}>
            <VermilionSealButton onClick={handleContinue} disabled={!hasLocalSave} title={hasLocalSave ? '按存档续玩' : '暂无存档'}>
              继续问心
            </VermilionSealButton>
            <VermilionSealButton onClick={handleNewGame} ghost>
              新开宗门
            </VermilionSealButton>
            <VermilionSealButton onClick={() => setPaused(true)} ghost>
              设置
            </VermilionSealButton>
          </div>
          {!hasLocalSave && <div className="ink-muted" style={{ textAlign: 'right' }}>尚无本地存档，请先新开宗门</div>}
        </div>
      </div>
    </div>
  );
}
