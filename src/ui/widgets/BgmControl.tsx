import { useEffect, useRef, useState } from 'react';
import { useGameStore } from '../../store/useGameStore';
import { audioManager } from '../../services/AudioManager';

export interface BgmControlProps {
  buttonClassName?: string;
  dataUiId?: string;
  popoverPlacement?: 'top' | 'bottom';
}

/** 快捷 BGM 控件：静音开关 + 弹出式音量滑块（与设置面板共享 settings.bgmEnabled / bgmVolume） */
export function BgmControl({ buttonClassName, dataUiId, popoverPlacement = 'bottom' }: BgmControlProps): JSX.Element {
  const settings = useGameStore((state) => state.settings);
  const updateSettings = useGameStore((state) => state.updateSettings);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return undefined;
    const handlePointerDown = (event: PointerEvent): void => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const baseClassName = buttonClassName ?? 'ink-btn';
  const toggleBgm = (): void => {
    const bgmEnabled = !settings.bgmEnabled;
    updateSettings({ bgmEnabled });
    audioManager.setVolumes({ bgmEnabled });
  };
  const applyVolume = (bgmVolume: number): void => {
    if (bgmVolume > 0) {
      updateSettings({ bgmVolume, bgmEnabled: true });
      audioManager.setVolumes({ bgmVolume, bgmEnabled: true });
    } else {
      updateSettings({ bgmVolume: 0 });
      audioManager.setVolumes({ bgmVolume: 0 });
    }
  };

  return (
    <span className="bgm-quick-control" ref={rootRef}>
      <button
        type="button"
        className={baseClassName}
        data-ui-id={dataUiId}
        aria-pressed={settings.bgmEnabled}
        title={settings.bgmEnabled ? '点击关闭背景音乐' : '点击开启背景音乐'}
        onClick={toggleBgm}
      >
        {settings.bgmEnabled ? '音乐' : '静音'}
      </button>
      <button
        type="button"
        className={`${baseClassName} bgm-vol-trigger`}
        aria-expanded={open}
        title="调节背景音乐音量"
        onClick={() => setOpen((prev) => !prev)}
      >
        {settings.bgmEnabled ? Math.round(settings.bgmVolume * 100) : 0}%
      </button>
      {open && (
        <div className={`bgm-volume-popover ${popoverPlacement === 'top' ? 'is-top' : 'is-bottom'}`}>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={settings.bgmVolume}
            aria-label="背景音乐音量"
            onChange={(event) => applyVolume(Number(event.target.value))}
          />
          <span>{Math.round(settings.bgmVolume * 100)}%</span>
        </div>
      )}
    </span>
  );
}
