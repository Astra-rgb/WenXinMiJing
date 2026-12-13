import { useState, type ReactNode } from 'react';

export interface TooltipProps {
  content: ReactNode;
  title?: ReactNode;
  children: ReactNode;
  placement?: 'bottom' | 'top' | 'left';
}

/** 宣纸富文本悬停提示：迷障词条、法宝词条、性格详情统一使用 */
export function Tooltip({ content, title, children, placement = 'bottom' }: TooltipProps): JSX.Element {
  const [open, setOpen] = useState(false);
  const posStyle =
    placement === 'top'
      ? { top: 'auto', bottom: 'calc(100% + 8px)' }
      : placement === 'left'
        ? { top: '50%', left: 'auto', right: 'calc(100% + 10px)', transform: 'translateY(-50%)' }
        : undefined;
  return (
    <span
      className="ink-tooltip-anchor"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      {children}
      {open && (
        <span className="ink-tooltip" role="tooltip" style={posStyle}>
          {title && <div className="ink-tooltip-title">{title}</div>}
          <div className="ink-tooltip-line">{content}</div>
        </span>
      )}
    </span>
  );
}
