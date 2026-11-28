import { useRef, type CSSProperties, type KeyboardEvent } from 'react';

export type MegaMenuItem = {
  id: string;
  label: string;
  count?: number;
  disabled?: boolean;
  title?: string;
  controls?: string;
  domId?: string;
};

type MegaMenuProps = {
  items: readonly MegaMenuItem[];
  activeId: string;
  onSelect: (id: string) => void;
  label: string;
  className?: string;
  id?: string;
  mode?: 'buttons' | 'tabs';
};

/**
 * One sticky, borderless command strip shared by every authenticated feature.
 * The buttons intentionally reuse the header balance chip's 24px geometry,
 * surface, foreground and chamfer instead of introducing another visual style.
 */
export function MegaMenu({
  items,
  activeId,
  onSelect,
  label,
  className = '',
  id,
  mode = 'buttons',
}: MegaMenuProps) {
  const menuRef = useRef<HTMLElement | null>(null);

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();

    let nextIndex = index;
    if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = items.length - 1;
    else {
      const delta = event.key === 'ArrowRight' ? 1 : -1;
      nextIndex = (index + delta + items.length) % items.length;
    }

    const nextItem = items[nextIndex];
    if (!nextItem || nextItem.disabled) return;
    menuRef.current?.querySelector<HTMLButtonElement>(`[data-mega-menu-index="${nextIndex}"]`)?.focus();
    onSelect(nextItem.id);
  }

  if (items.length === 0) return null;

  return (
    <nav
      ref={menuRef}
      id={id}
      className={`site-mega-menu${className ? ` ${className}` : ''}`}
      aria-label={label}
      role={mode === 'tabs' ? 'tablist' : undefined}
      aria-orientation={mode === 'tabs' ? 'horizontal' : undefined}
      style={{ '--site-mega-menu-count': items.length } as CSSProperties}
    >
      {items.map((item, index) => {
        const active = item.id === activeId;
        return (
          <button
            key={item.id}
            type="button"
            id={item.domId ?? `site-mega-menu-${item.id}`}
            className="site-mega-menu__item"
            data-mega-menu-index={index}
            role={mode === 'tabs' ? 'tab' : undefined}
            aria-pressed={mode === 'tabs' ? undefined : active}
            aria-selected={mode === 'tabs' ? active : undefined}
            tabIndex={mode === 'tabs' ? (active ? 0 : -1) : undefined}
            aria-label={item.label}
            aria-current={mode === 'tabs' ? undefined : active ? 'page' : undefined}
            aria-controls={item.controls}
            title={item.title}
            disabled={item.disabled}
            onClick={() => onSelect(item.id)}
            onKeyDown={(event) => handleKeyDown(event, index)}
          >
            <span className="site-mega-menu__label">{item.label}</span>
            {typeof item.count === 'number' && item.count > 0 ? (
              <span className="site-mega-menu__count" aria-label={`${item.count} items`}>
                {item.count > 99 ? '99+' : item.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </nav>
  );
}
