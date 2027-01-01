import { useEffect, useState } from 'react';
import { Wifi, WifiOff } from 'lucide-react';

export function OfflineIndicator() {
  const [online, setOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [showReconnected, setShowReconnected] = useState(false);

  useEffect(() => {
    const handleOffline = () => {
      setOnline(false);
      setShowReconnected(false);
    };
    const handleOnline = () => {
      setOnline(true);
      setShowReconnected(true);
      window.setTimeout(() => setShowReconnected(false), 3500);
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  if (online && !showReconnected) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`sticky top-0 z-40 px-4 py-2 text-xs flex items-center justify-center gap-2 border-b ${
        online
          ? 'bg-[var(--accent-olive-soft)] border-[var(--accent-olive)]/25 text-[var(--accent-olive)]'
          : 'bg-[var(--accent-rust-soft)] border-[var(--accent-rust)]/25 text-[var(--accent-rust)]'
      }`}
    >
      {online ? (
        <>
          <Wifi className="w-3.5 h-3.5 shrink-0" />
          <span>Back online — syncing with your notebook.</span>
        </>
      ) : (
        <>
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span>
            You are offline. The app shell stays open, but Firebase saving/sync and AI features require an internet connection.
          </span>
        </>
      )}
    </div>
  );
}
