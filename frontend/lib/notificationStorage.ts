
export type AppNotification = {
  id: string;
  recipientRole: "Manager" | "TeamLeader";
  recipientEmail: string;
  title: string;
  message: string;
  link: string;
  isRead: boolean;
  createdAt: string;
};

const STORAGE_KEY = "appNotifications";

function notifyUI() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("notificationsUpdated"));
  }
}

export function getNotifications(): AppNotification[] {
  if (typeof window === "undefined") return [];

  try {
    return JSON.parse(
      localStorage.getItem(STORAGE_KEY) || "[]"
    ) as AppNotification[];
  } catch (error) {
    console.error("Unable to load notifications:", error);
    return [];
  }
}

export function addNotification(
  notification: Omit<AppNotification, "id" | "isRead" | "createdAt">
): AppNotification {
  const newNotification: AppNotification = {
    ...notification,
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
    isRead: false,
    createdAt: new Date().toISOString(),
  };

  const notifications = getNotifications();

  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify([newNotification, ...notifications])
  );

  notifyUI();

  return newNotification;
}

export function markNotificationAsRead(
  notificationId: string
): void {
  const notifications = getNotifications();

  const updated = notifications.map((notification) =>
    notification.id === notificationId
      ? { ...notification, isRead: true }
      : notification
  );

  localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  notifyUI();
}

export function markAllNotificationsAsRead(
  recipientRole: "Manager" | "TeamLeader",
  recipientEmail: string
): void {
  const normalizedEmail = recipientEmail.trim().toLowerCase();

  const updated = getNotifications().map((notification) => {
    const sameRole = notification.recipientRole === recipientRole;
    const sameEmail =
      notification.recipientEmail.trim().toLowerCase() ===
      normalizedEmail;

    return sameRole && sameEmail
      ? { ...notification, isRead: true }
      : notification;
  });

  localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  notifyUI();
}
