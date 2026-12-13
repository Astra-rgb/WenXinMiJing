import { useGameStore } from '../../store/useGameStore';

/** 顶部/底部宣纸提示条：由 store.toasts 驱动，自动淡出 */
export function ToastBanner(): JSX.Element | null {
  const toasts = useGameStore((state) => state.toasts);
  const dismissToast = useGameStore((state) => state.dismissToast);
  if (toasts.length === 0) return null;
  return (
    <div className="ink-toast-stack" aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className={`ink-toast ${toast.tone}`} onClick={() => dismissToast(toast.id)}>
          {toast.text}
        </div>
      ))}
    </div>
  );
}
