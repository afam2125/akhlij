import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import type { Translations } from '@/lib/i18n';

interface OfflineIndicatorProps {
  t: Translations;
}

export const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({ t }) => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="no-print fixed bottom-20 lg:bottom-4 start-4 z-50 flex items-center gap-2 rounded-xl border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] backdrop-blur-md px-3.5 py-2.5 text-sm font-bold text-[var(--accent-amber)] shadow-lg">
      <WifiOff className="h-4 w-4 shrink-0" />
      <span>{t.common.offlineBadge}</span>
    </div>
  );
};
