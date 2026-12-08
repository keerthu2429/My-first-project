// Display helpers shared by the screens.

/** "2026-12-02" -> "02 Dec 2026". Non-ISO values (e.g. "Not updated") pass through. */
export function formatDate(value?: string | null) {
  if (!value) return "-";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;

  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
}
