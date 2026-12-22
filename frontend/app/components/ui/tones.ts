/** Badge colours per work type; unknown types fall back to purple. */
export const WORK_TYPE_TONES: Record<string, string> = {
  Project: "bg-[#F1EAF7] text-[#68438A]",
  Support: "bg-teal-50 text-teal-700",
  POC: "bg-sky-50 text-sky-700",
  "Pre-Sales": "bg-amber-50 text-amber-700",
  "R&D": "bg-indigo-50 text-indigo-700",
  Learning: "bg-emerald-50 text-emerald-700",
  Bench: "bg-blue-50 text-blue-700",
};

export const workTypeTone = (type: string) => WORK_TYPE_TONES[type] ?? "bg-[#F1EAF7] text-[#68438A]";

/** "Keerthana Alagar" → "KA". */
export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}
