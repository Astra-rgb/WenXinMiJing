import type { CSSProperties, ReactNode } from 'react';

export interface XuanPanelProps {
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  style?: CSSProperties;
}

/** 宣纸双墨框面板：外粗内细，四角留白 */
export function XuanPanel({ title, subtitle, actions, children, className, bodyClassName, style }: XuanPanelProps): JSX.Element {
  return (
    <section className={`ink-panel${className ? ` ${className}` : ''}`} style={style}>
      {(title || actions) && (
        <header className="ink-panel-head">
          <span>
            {title}
            {subtitle && <span className="ink-panel-sub" style={{ marginLeft: 10 }}>{subtitle}</span>}
          </span>
          {actions && <span className="ink-row tight">{actions}</span>}
        </header>
      )}
      <div className={`ink-panel-body${bodyClassName ? ` ${bodyClassName}` : ''}`}>{children}</div>
    </section>
  );
}
