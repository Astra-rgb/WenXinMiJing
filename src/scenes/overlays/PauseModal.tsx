import { useGameStore } from '../../store/useGameStore';
import { audioManager } from '../../services/AudioManager';
import { XuanPanel } from '../../ui/primitives/XuanPanel';
import { VermilionSealButton } from '../../ui/primitives/VermilionSealButton';
import { SCENE_IDS } from '../../core/constants/scene.constants';

/** ESC 暂停菜单：音量、战斗倍速、Cut-in 精简开关、返回主菜单（进度一律本地自动保存） */
export function PauseModal(): JSX.Element | null {
  const paused = useGameStore((state) => state.paused);
  const settings = useGameStore((state) => state.settings);
  const setPaused = useGameStore((state) => state.setPaused);
  const updateSettings = useGameStore((state) => state.updateSettings);
  const requestConfirm = useGameStore((state) => state.requestConfirm);
  const setScene = useGameStore((state) => state.setScene);
  const persist = useGameStore((state) => state.persist);

  if (!paused) return null;

  const applyVolume = (patch: { bgmVolume?: number; sfxVolume?: number }): void => {
    updateSettings(patch);
    audioManager.setVolumes(patch);
  };

  return (
    <div className="ink-modal-mask">
      <div className="ink-modal narrow">
        <header className="ink-modal-head">
          <span>暂停 · 设置</span>
          <button type="button" className="ink-close" onClick={() => setPaused(false)} aria-label="关闭">
            ×
          </button>
        </header>
        <div className="ink-modal-body ink-col">
          <XuanPanel title="音量">
            <label className="ink-row" style={{ justifyContent: 'space-between' }}>
              <span className="ink-muted">背景音</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.bgmVolume}
                onChange={(event) => applyVolume({ bgmVolume: Number(event.target.value) })}
                style={{ width: 200 }}
              />
            </label>
            <label className="ink-row" style={{ justifyContent: 'space-between', marginTop: 8 }}>
              <span className="ink-muted">音效</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.sfxVolume}
                onChange={(event) => applyVolume({ sfxVolume: Number(event.target.value) })}
                style={{ width: 200 }}
              />
            </label>
          </XuanPanel>

          <XuanPanel title="战斗倍速">
            <div className="ink-row" style={{ gap: 6 }}>
              {([1, 1.5, 2] as const).map((speed) => (
                <button
                  key={speed}
                  type="button"
                  className={`ink-btn${settings.battleSpeed === speed ? ' active' : ''}`}
                  onClick={() => updateSettings({ battleSpeed: speed })}
                >
                  {speed}x
                </button>
              ))}
            </div>
          </XuanPanel>

          <XuanPanel title="演出">
            <label className="ink-row" style={{ justifyContent: 'space-between' }}>
              <span className="ink-muted">Cut-in 精简（仅保留朱砂印）</span>
              <button
                type="button"
                className={`ink-btn${settings.cutInSimple ? ' active' : ''}`}
                onClick={() => updateSettings({ cutInSimple: !settings.cutInSimple })}
              >
                {settings.cutInSimple ? '已开启' : '关闭'}
              </button>
            </label>
          </XuanPanel>

          <div className="ink-row" style={{ justifyContent: 'space-between' }}>
            <VermilionSealButton
              ghost
              onClick={() =>
                requestConfirm({
                  title: '返回主菜单',
                  body: '当前进度已自动保存，返回主菜单后可继续问心。',
                  confirmLabel: '返回主菜单',
                  cancelLabel: '继续游戏',
                  onConfirm: () => {
                    persist();
                    setPaused(false);
                    setScene(SCENE_IDS.title);
                  },
                })
              }
            >
              返回主菜单
            </VermilionSealButton>
            <VermilionSealButton onClick={() => setPaused(false)}>继续游戏</VermilionSealButton>
          </div>
        </div>
      </div>
    </div>
  );
}
