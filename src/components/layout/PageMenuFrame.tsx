import type { ReactNode } from 'react';

type PageMenuFrameProps = {
  eyebrow?: string;
  title?: string;
  description?: string;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
  label?: string;
};

/** One shared, theme-aware command frame for authenticated site and game pages. */
export function PageMenuFrame({
  eyebrow,
  title,
  description,
  actions,
  children,
  className = '',
  label,
}: PageMenuFrameProps) {
  const accessibleLabel = label ?? [title, 'page menu'].filter(Boolean).join(' ');

  return (
    <section className={`site-page-menu-frame${className ? ` ${className}` : ''}`} aria-label={accessibleLabel}>
      {(eyebrow || title || description || actions) ? (
        <div className="site-page-menu-frame__header">
          <div className="site-page-menu-frame__copy">
            {eyebrow ? <span className="site-page-menu-frame__eyebrow">{eyebrow}</span> : null}
            {title ? <h1 className="site-page-menu-frame__title">{title}</h1> : null}
            {description ? <p className="site-page-menu-frame__description">{description}</p> : null}
          </div>
          {actions ? <div className="site-page-menu-frame__actions">{actions}</div> : null}
        </div>
      ) : null}
      {children ? <div className="site-page-menu-frame__content">{children}</div> : null}
    </section>
  );
}
