import { PageMenuFrame } from '../../components/layout/PageMenuFrame';
import { ThemedSvgIcon } from '../../components/media/ThemedSvgIcon';
import './notifications-page.css';

/** First-class Notifications route; future notification data can populate this page without changing navigation. */
export function NotificationsPage() {
  return (
    <section className="route-view notifications-page" aria-label="Notifications">
      <PageMenuFrame
        eyebrow="Your activity"
        title="Notifications"
        description="Updates about your account, rooms and races in one place."
      />

      <section className="notifications-page__empty" role="status" aria-live="polite">
        <span className="notifications-page__empty-icon" aria-hidden="true">
          <ThemedSvgIcon className="notifications-page__icon" src="/css/images/nav/nav-notifications.svg" />
        </span>
        <div className="notifications-page__empty-copy">
          <h2>No notifications yet</h2>
          <p>When there are updates about your account, rooms or races, they will appear here.</p>
        </div>
      </section>
    </section>
  );
}
