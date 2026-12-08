"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getSessionUser } from "../../lib/auth";
import {
  notificationsService,
  type AppNotification,
} from "../../lib/api/services";

type NotificationBellProps = {
  role: AppNotification["recipientRole"];
};

// Bell icon with unread badge and dropdown, shared by the Manager and Team Leader headers.
export default function NotificationBell({ role }: NotificationBellProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  // Manager notifications are addressed to "manager"; Team Leader ones to their email.
  const recipientEmail = useCallback(
    () => (role === "Manager" ? "manager" : getSessionUser()?.email ?? ""),
    [role]
  );

  const load = useCallback(() => {
    notificationsService
      .list(role, recipientEmail())
      .then(setNotifications)
      .catch((error) => console.error("Unable to load notifications:", error));
  }, [role, recipientEmail]);

  useEffect(() => {
    load();

    window.addEventListener("storage", load);
    window.addEventListener("focus", load);
    window.addEventListener("notificationsUpdated", load);

    return () => {
      window.removeEventListener("storage", load);
      window.removeEventListener("focus", load);
      window.removeEventListener("notificationsUpdated", load);
    };
  }, [load]);

  const unreadCount = notifications.filter((item) => !item.isRead).length;

  const handleClick = (notification: AppNotification) => {
    setOpen(false);
    notificationsService
      .markRead(notification.id)
      .then(load)
      .catch((error) => console.error("Unable to update notification:", error));
    router.push(notification.link);
  };

  const handleMarkAllRead = () => {
    const email = recipientEmail();
    if (!email) return;

    notificationsService
      .markAllRead(role, email)
      .then(load)
      .catch((error) => console.error("Unable to update notifications:", error));
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((previous) => !previous);
          load();
        }}
        className="relative text-[#68438A] hover:text-[#38234F]"
        aria-label={`Notifications, ${unreadCount} unread`}
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="23"
          height="23"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
          <path d="M10 21h4" />
        </svg>

        {unreadCount > 0 && (
          <span className="absolute -top-2 -right-2 min-w-5 h-5 px-1 bg-red-600 text-white text-xs rounded-full flex items-center justify-center font-bold">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed left-3 right-3 top-[76px] sm:absolute sm:left-auto sm:right-0 sm:top-10 z-50 sm:w-80 max-h-96 overflow-y-auto bg-white border border-gray-200 rounded-lg shadow-xl">
          <div className="flex items-center justify-between p-4 border-b">
            <h3 className="font-semibold text-sm text-[#38234F]">
              Notifications
            </h3>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="text-xs text-[#68438A] font-semibold hover:underline"
              >
                Mark all as read
              </button>
            )}
          </div>

          {notifications.length === 0 ? (
            <p className="p-5 text-sm text-gray-500 text-center">
              No notifications yet.
            </p>
          ) : (
            <div>
              {notifications.map((notification) => (
                <button
                  key={notification.id}
                  type="button"
                  onClick={() => handleClick(notification)}
                  className={`w-full text-left p-4 border-b last:border-b-0 hover:bg-purple-50 ${
                    !notification.isRead ? "bg-purple-50/70" : "bg-white"
                  }`}
                >
                  <div className="flex items-start gap-2">
                    {!notification.isRead && (
                      <span className="w-2 h-2 mt-1.5 rounded-full bg-red-600 shrink-0" />
                    )}

                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-gray-800">
                        {notification.title}
                      </p>
                      <p className="text-xs text-gray-600 mt-1">
                        {notification.message}
                      </p>
                      <p className="text-[11px] text-gray-400 mt-2">
                        {new Date(notification.createdAt).toLocaleString()}
                      </p>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
