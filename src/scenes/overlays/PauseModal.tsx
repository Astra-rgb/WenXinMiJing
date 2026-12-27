import { useGameStore } from '../../store/useGameStore';
import { audioManager } from '../../services/AudioManager';
import { VermilionSealButton } from '../../ui/primitives/VermilionSealButton';
import { SCENE_IDS } from '../../core/constants/scene.constants';

/** ESC 暂停菜单：音量、战斗倍速、Cut-in 精简开关、返回主菜单（进度一律本地自动保存） */
export function PauseModal(): JSX.Element | null {
  const paused = useGameStore((state) => state.paused);
  const settings = useGameStore((state) => state.settings);
  const setPaused = useGameStore((state) => state.setPaused);
  const setGlossaryOpen = useGameStore((state) => state.setGlossaryOpen);
  const setDebugOpen = useGameStore((state) => state.setDebugOpen);
  const updateSettings = useGameStore((state) => state.updateSettings);
  const requestConfirm = useGameStore((state) => state.requestConfirm);
  const setScene = useGameStore((state) => state.setScene);
  const persist = useGameStore((state) => state.persist);

  if (!paused) return null;

  const applyVolume = (patch: { bgmEnabled?: boolean; bgmVolume?: number; sfxVolume?: number }): void => {
    updateSettings(patch);
    audioManager.setVolumes(patch);
  };

  const toggleBgm = (): void => {
    const bgmEnabled = !settings.bgmEnabled;
    updateSettings({ bgmEnabled });
    audioManager.setVolumes({ bgmEnabled });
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
          <section className="ink-modal-section">
            <h3 className="ink-modal-section-title">音量</h3>
            <div className="ink-row" style={{ justifyContent: 'space-between' }}>
              <span className="ink-muted">背景音</span>
              <span className="ink-row" style={{ gap: 6 }}>
                <button
                  type="button"
                  className={`ink-btn is-sm${settings.bgmEnabled ? ' active' : ''}`}
                  aria-pressed={settings.bgmEnabled}
                  onClick={toggleBgm}
                >
                  {settings.bgmEnabled ? '开启' : '关闭'}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.bgmVolume}
                  aria-label="背景音音量"
                  onChange={(event) => {
                    const bgmVolume = Number(event.target.value);
                    applyVolume(bgmVolume > 0 ? { bgmVolume, bgmEnabled: true } : { bgmVolume });
                  }}
                  style={settings.bgmEnabled ? { width: 200 } : { width: 200, opacity: 0.45 }}
                />
                <span style={{ minWidth: 38, textAlign: 'right', fontFamily: 'var(--font-num)' }}>
                  {Math.round(settings.bgmVolume * 100)}%
                </span>
              </span>
            </div>
            <label className="ink-row" style={{ justifyContent: 'space-between' }}>
              <span className="ink-muted">音效</span>
              <span className="ink-row" style={{ gap: 6 }}>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.sfxVolume}
                  onChange={(event) => applyVolume({ sfxVolume: Number(event.target.value) })}
                  style={{ width: 200 }}
                />
                <span style={{ minWidth: 38, textAlign: 'right', fontFamily: 'var(--font-num)' }}>
                  {Math.round(settings.sfxVolume * 100)}%
                </span>
              </span>
            </label>
          </section>

          <section className="ink-modal-section">
            <h3 className="ink-modal-section-title">战斗倍速</h3>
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
          </section>

          <section className="ink-modal-section">
            <h3 className="ink-modal-section-title">演出</h3>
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
          </section>

          <section className="ink-modal-section">
            <h3 className="ink-modal-section-title">辅助工具</h3>
            <div className="ink-row" style={{ gap: 8 }}>
              <button
                type="button"
                className="ink-btn is-sm"
                onClick={() => {
                  setPaused(false);
                  setGlossaryOpen(true);
                }}
              >
                问心词典
              </button>
              {import.meta.env.DEV && (
                <button
                  type="button"
                  className="ink-btn is-sm"
                  onClick={() => {
                    setPaused(false);
                    setDebugOpen(true);
                  }}
                >
                  调试面板 (F3)
                </button>
              )}
            </div>
          </section>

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
