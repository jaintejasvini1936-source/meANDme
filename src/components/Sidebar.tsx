import {
  BarChart3,
  BookLock,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  HeartPulse,
  Moon,
  NotebookPen,
  Palette,
  Pill,
  Settings,
  Smile,
  Sparkles,
  Sun,
  Target,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { NAV_ITEMS, type NavSectionId } from '../types/notebook';
import { PWAInstallButton } from './pwa/PWAInstallButton';

const SECTION_ICONS: Record<NavSectionId, LucideIcon> = {
  'my-day': NotebookPen,
  'my-goals': Target,
  'my-health': HeartPulse,
  'my-medications': Pill,
  'my-skincare': Sparkles,
  'my-emotions': Smile,
  'my-diary': BookLock,
  'my-calendar': CalendarDays,
  'my-progress': BarChart3,
  'month-in-colours': Palette,
  settings: Settings,
};

interface SidebarProps {
  activeSection: NavSectionId;
  onSelectSection: (section: NavSectionId) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  pendingTodayCount: number;
}

export function Sidebar({
  activeSection,
  onSelectSection,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  pendingTodayCount,
}: SidebarProps) {
  const { profile, user, theme, setTheme } = useAuth();

  const handleSelect = (id: NavSectionId) => {
    onSelectSection(id);
    onCloseMobile();
  };

  const displayName = profile?.displayName || user?.displayName || 'Notebook';
  const email = profile?.email || user?.email || '';

  const renderNavContent = (isCompact: boolean) => (
    <div className="flex flex-col h-full">
      {/* Notebook spine brand */}
      <div
        className={`flex items-center border-b border-[var(--border-subtle)] ${
          isCompact ? 'justify-center px-2 py-5' : 'justify-between px-5 py-5'
        }`}
      >
        {!isCompact ? (
          <button
            type="button"
            onClick={() => handleSelect('my-day')}
            className="text-left cursor-pointer whitespace-nowrap shrink-0"
          >
            <span className="font-serif-display text-2xl font-medium tracking-tight text-[var(--ink-primary)] block leading-none">
              meandme.
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => handleSelect('my-day')}
            aria-label="Go to My Day"
            className="font-serif-display text-xl font-medium text-[var(--ink-primary)] cursor-pointer"
          >
            m.
          </button>
        )}

        {/* Desktop collapse button */}
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden lg:inline-flex items-center justify-center w-8 h-8 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-paper-subtle)] transition-colors cursor-pointer shrink-0"
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>

        {/* Mobile close button */}
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-paper-subtle)] transition-colors cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Notebook index tabs */}
      <nav aria-label="Notebook sections" className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = SECTION_ICONS[item.id];
          const isActive = activeSection === item.id;
          const isSettingsDivider = item.id === 'settings';

          return (
            <div key={item.id}>
              {isSettingsDivider && (
                <div className="my-3 border-t border-[var(--border-subtle)]" role="separator" />
              )}
              <button
                type="button"
                onClick={() => handleSelect(item.id)}
                title={isCompact ? item.label : undefined}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full flex items-center rounded-lg text-sm transition-colors cursor-pointer min-h-[42px] ${
                  isCompact ? 'justify-center px-2' : 'justify-between px-3'
                } ${
                  isActive
                    ? 'bg-[var(--accent-coffee-soft)] text-[var(--ink-primary)] font-medium'
                    : item.isLive
                    ? 'text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)]/70 hover:text-[var(--ink-primary)]'
                    : 'text-[var(--ink-muted)] hover:bg-[var(--bg-paper-subtle)]/50 hover:text-[var(--ink-secondary)]'
                }`}
              >
                <span className={`flex items-center min-w-0 ${isCompact ? '' : 'gap-3'}`}>
                  <Icon
                    className={`w-[18px] h-[18px] shrink-0 ${
                      isActive ? 'text-[var(--accent-coffee)]' : ''
                    }`}
                  />
                  {!isCompact && (
                    <span className="truncate whitespace-nowrap">{item.label}</span>
                  )}
                </span>

                {!isCompact && item.id === 'my-day' && pendingTodayCount > 0 && (
                  <span className="font-mono-data text-xs text-[var(--ink-secondary)] tabular-nums shrink-0">
                    {pendingTodayCount}
                  </span>
                )}

                {!isCompact && !item.isLive && (
                  <span className="font-mono-data text-[11px] text-[var(--ink-muted)]/80 shrink-0">
                    P{item.phase}
                  </span>
                )}
              </button>
            </div>
          );
        })}
      </nav>

      {/* Bottom account & theme footer */}
      <div className={`border-t border-[var(--border-subtle)] ${isCompact ? 'p-2.5' : 'p-4'} space-y-2.5`}>
        <PWAInstallButton variant="sidebar" compact={isCompact} />
        <button
          type="button"
          onClick={() => void setTheme(theme === 'light' ? 'dark' : 'light')}
          aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
          className={`w-full flex items-center rounded-lg text-xs font-medium text-[var(--ink-secondary)] border border-[var(--border-beige)] hover:bg-[var(--bg-paper-subtle)] transition-colors cursor-pointer min-h-[38px] ${
            isCompact ? 'justify-center px-2' : 'justify-between px-3'
          }`}
        >
          <span className="flex items-center gap-2 whitespace-nowrap">
            {theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
            {!isCompact && <span>{theme === 'light' ? 'Dark cover' : 'Paper theme'}</span>}
          </span>
        </button>

        {!isCompact && (
          <div className="px-1">
            <p className="text-xs font-medium text-[var(--ink-primary)] truncate">{displayName}</p>
            {email && (
              <p className="text-[11px] text-[var(--ink-muted)] truncate">{email}</p>
            )}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop collapsible sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 bg-[var(--bg-paper)] border-r border-[var(--border-beige)] sticky top-0 h-screen transition-[width] duration-200 ${
          collapsed ? 'w-[72px]' : 'w-[252px]'
        }`}
      >
        {renderNavContent(collapsed)}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-[#1A1411]/45 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[272px] max-w-[85vw] h-full bg-[var(--bg-paper)] border-r border-[var(--border-beige)] shadow-xl flex flex-col">
            {renderNavContent(false)}
          </aside>
        </div>
      )}
    </>
  );
}
