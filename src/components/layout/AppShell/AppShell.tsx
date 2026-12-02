import type { ReactNode } from 'react';
import { List, Map as MapIcon } from 'lucide-react';
import './AppShell.css';

export type MobilePane = 'panel' | 'map';

export interface AppShellProps {
  topBar: ReactNode;
  sidebar: ReactNode;
  stage: ReactNode;
  mobilePane: MobilePane;
  onChangeMobilePane: (pane: MobilePane) => void;
  venueCount: number;
}

export function AppShell({
  topBar,
  sidebar,
  stage,
  mobilePane,
  onChangeMobilePane,
  venueCount,
}: AppShellProps) {
  return (
    <div className="app-shell">
      {topBar}

      <div className="app-shell__workspace">
        <aside
          className={`app-shell__sidebar ${
            mobilePane === 'panel' ? 'app-shell__sidebar--mobile-visible' : ''
          }`}
        >
          <div className="app-shell__sidebar-scroll">{sidebar}</div>
        </aside>

        <main
          className={`app-shell__stage ${
            mobilePane === 'map' ? 'app-shell__stage--mobile-visible' : ''
          }`}
        >
          {stage}
        </main>
      </div>

      <nav className="app-shell__mobile-nav" aria-label="Chuyển đổi khung xem">
        <button
          type="button"
          className={`app-shell__mobile-tab ${
            mobilePane === 'panel' ? 'app-shell__mobile-tab--active' : ''
          }`}
          onClick={() => onChangeMobilePane('panel')}
        >
          <List size={16} strokeWidth={2.2} />
          <span>Danh sách{venueCount > 0 ? ` (${venueCount})` : ''}</span>
        </button>
        <button
          type="button"
          className={`app-shell__mobile-tab ${
            mobilePane === 'map' ? 'app-shell__mobile-tab--active' : ''
          }`}
          onClick={() => onChangeMobilePane('map')}
        >
          <MapIcon size={16} strokeWidth={2.2} />
          <span>Bản đồ</span>
        </button>
      </nav>
    </div>
  );
}
