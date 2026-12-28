import { useGameStore } from '../../../store/useGameStore';
import { EVENT_DEFS, type ExpeditionEventId } from '../../../data/tables/events.table';
import { evaluateEventOptions } from '../../../modules/expedition/EventResolver';

/** 秘境奇遇抉择弹窗：无关闭按钮，必须从选项列表择一应对（刷新后按 activeEventId 恢复） */
export function EventModal(): JSX.Element | null {
  const save = useGameStore((state) => state.save);
  const chooseEventOption = useGameStore((state) => state.chooseEventOption);
  const activeEventId = save?.activeExpedition?.activeEventId ?? null;
  if (!save || !activeEventId) return null;
  const def = EVENT_DEFS[activeEventId as ExpeditionEventId];
  if (!def) return null;
  const options = evaluateEventOptions(save, def.id);

  return (
    <div className="ink-modal-mask event-modal-mask">
      <div className="ink-modal event-modal">
        <header className="ink-modal-head event-modal-head">
          <span className="event-modal-title">奇遇 · {def.title}</span>
        </header>
        <div className="ink-modal-body event-modal-body">
          <p className="event-modal-desc">{def.description}</p>
          <div className="event-modal-options">
            {options.map((option) => (
              <button
                key={option.id}
                type="button"
                data-event-option={option.id}
                className={`event-option-card${option.enabled ? '' : ' is-disabled'}`}
                disabled={!option.enabled}
                onClick={() => chooseEventOption(option.id)}
              >
                <span className="event-option-title">{option.label}</span>
                {!option.enabled && option.disabledReason && (
                  <span className="event-option-reason">{option.disabledReason}</span>
                )}
              </button>
            ))}
          </div>
          <div className="event-modal-note">奇遇当前，须择一应对，不可回避</div>
        </div>
      </div>
    </div>
  );
}
