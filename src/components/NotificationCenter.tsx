import { useState } from 'react';
import { Bell, X } from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase.ts';
import type { AppView, NotificationItem, UserProfile } from '../lib/types.ts';

interface NotificationCenterProps {
  open: boolean;
  onClose: () => void;
  notifications: NotificationItem[];
  unreadCount: number;
  user: UserProfile | null;
  onMarkAllRead: () => void;
  onSelectNotification: (n: NotificationItem) => void;
}

export function NotificationCenter({
  open,
  onClose,
  notifications,
  unreadCount,
  user,
  onMarkAllRead,
  onSelectNotification,
}: NotificationCenterProps) {
  const [pushStatus, setPushStatus] = useState<string>(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );
  const [pushNote, setPushNote] = useState('');

  if (!open) return null;

  const handleEnableBrowserAlerts = async () => {
    setPushNote('');
    if (typeof Notification === 'undefined') {
      setPushNote('Browser notifications are not supported on this device. In-app alerts remain active.');
      return;
    }
    try {
      const permission = await Notification.requestPermission();
      setPushStatus(permission);
      if (permission === 'granted' && user) {
        // Register device preference entry cleanly; real FCM VAPID push requires VITE_FIREBASE_VAPID_KEY
        const tokenId = `dev-${user.uid.slice(0, 8)}-${navigator.userAgent.length}`;
        const hasVapid = Boolean(import.meta.env.VITE_FIREBASE_VAPID_KEY);
        await setDoc(
          doc(db, 'deviceTokens', tokenId),
          {
            id: tokenId,
            userId: user.uid,
            token: hasVapid ? 'pending-fcm-registration' : 'in-app-browser-permission-granted',
            platform: 'web',
            userAgent: navigator.userAgent.slice(0, 120),
            enabled: true,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
        setPushNote(
          hasVapid
            ? 'Device permission recorded for FCM delivery.'
            : 'Browser alert permission granted. Background FCM web push activates once VITE_FIREBASE_VAPID_KEY is configured; in-app notifications are active now.'
        );
      } else {
        setPushNote('Notification permission was not granted. In-app notifications remain active.');
      }
    } catch {
      setPushNote('Could not update notification permission.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-forest-950/40 flex justify-end">
      <div className="w-full max-w-sm bg-white h-full border-l border-cream-200 flex flex-col">
        <div className="p-4 border-b border-cream-200 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-forest-950">Notifications ({unreadCount} unread)</h3>
          <div className="flex items-center gap-2">
            {unreadCount > 0 && (
              <button type="button" onClick={onMarkAllRead} className="text-xs text-forest-800 hover:underline cursor-pointer">
                Mark all read
              </button>
            )}
            <button type="button" onClick={onClose} className="p-1 text-ink-500 cursor-pointer" aria-label="Close notifications">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4 bg-cream-50 border-b border-cream-200 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-medium text-forest-950">
              <Bell className="w-3.5 h-3.5 text-forest-700" />
              Web Push Status: {pushStatus}
            </span>
            <button
              type="button"
              onClick={handleEnableBrowserAlerts}
              className="px-2.5 py-1 bg-forest-800 text-cream-50 rounded font-medium cursor-pointer"
            >
              Enable Alerts
            </button>
          </div>
          {pushNote && <p className="text-[11px] text-ink-500 leading-relaxed">{pushNote}</p>}
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-cream-200">
          {notifications.length === 0 ? (
            <div className="p-6 text-sm text-ink-500 text-center">No notifications yet.</div>
          ) : (
            notifications.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => onSelectNotification(n)}
                className={`w-full text-left p-4 hover:bg-cream-50 cursor-pointer ${!n.read ? 'bg-forest-50/50' : ''}`}
              >
                <div className="text-sm font-medium text-forest-950">{n.title}</div>
                <div className="text-xs text-ink-500 mt-1">{n.body}</div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
export type { AppView };
