import { useState } from 'react';
import { MegaMenu } from '../../components/layout/MegaMenu';
import { ThemedSvgIcon } from '../../components/media/ThemedSvgIcon';
import './notifications-page.css';

type NotificationSection = 'treasury' | 'miner';

/** First-class Notifications route with shared category controls. */
export function NotificationsPage() {
  const [section, setSection] = useState<NotificationSection>('treasury');
  const sectionLabel = section === 'treasury' ? 'Treasury' : 'Miner';

  return (
    <section className="route-view notifications-page" aria-label="Notifications">
      <MegaMenu
        label="Notification categories"
        activeId={section}
        onSelect={(id) => setSection(id as NotificationSection)}
        items={[
          { id: 'treasury', label: 'Treasury' },
          { id: 'miner', label: 'Miner' },
        ]}
      />

      <section className="notifications-page__empty" role="status" aria-live="polite">
        <span className="notifications-page__empty-icon" aria-hidden="true">
          <ThemedSvgIcon className="notifications-page__icon" src="/css/images/nav/nav-notifications.svg" />
        </span>
        <div className="notifications-page__empty-copy">
          <h2>No {sectionLabel.toLocaleLowerCase()} notifications yet</h2>
          <p>{section === 'treasury'
            ? 'Treasury deposits and balance updates will appear here when notification events are connected.'
            : 'Expedition milestones, rare mineral finds and personal records will appear here when notification events are connected.'}</p>
        </div>
      </section>
    </section>
  );
}
