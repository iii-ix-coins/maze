import { useEffect, useRef, useState } from 'react';
import { usePathname } from '../../app/navigation';
import { ThemedSvgIcon } from '../media/ThemedSvgIcon';

/** The single notification entry point hosted by the persistent site dock. */
export function NotificationCenter() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return undefined;
    const handlePointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="nav-notifications-menu" data-notification-center>
      <button
        ref={triggerRef}
        type="button"
        className={`nav-link nav-dock-link nav-notifications-trigger${open ? ' active' : ''}`}
        aria-label="Notifications"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls="maze-notifications-panel"
        onClick={() => setOpen((value) => !value)}
      >
        <span className="nav-dock-icon">
          <ThemedSvgIcon className="nav-dock-image" src="/css/images/nav/nav-notifications.svg" />
        </span>
      </button>
      <section
        className="nav-notifications-panel"
        id="maze-notifications-panel"
        role="dialog"
        aria-label="Notifications"
        hidden={!open}
      >
        <div className="nav-notifications-heading">Notifications</div>
        <div className="nav-notifications-empty" role="status" aria-live="polite">
          <span className="nav-notifications-empty-icon" aria-hidden="true">
            <ThemedSvgIcon className="nav-dock-image" src="/css/images/nav/nav-notifications.svg" />
          </span>
          <strong>No notifications yet</strong>
          <p>Updates about your account and races will appear here.</p>
        </div>
      </section>
    </div>
  );
}
