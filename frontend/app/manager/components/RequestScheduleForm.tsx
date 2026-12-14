"use client";

import {
  DEFAULT_SCHEDULES,
  FREQUENCIES,
  WEEKDAYS,
  maxDeadlineDays,
  sortDays,
  type RequestFrequency,
  type RequestSchedule,
  type Weekday,
} from "../../../lib/weeklyRequests";

type Props = {
  value: RequestSchedule;
  /** The saved schedule: switching back to its frequency restores its days. */
  saved?: RequestSchedule;
  onChange: (schedule: RequestSchedule) => void;
};

const short = (day: Weekday) => day.slice(0, 3);

// Frequency, send day(s) and deadline for automatic requests. Used on the
// Requests screen and in Settings.
export default function RequestScheduleForm({ value, saved, onChange }: Props) {
  const max = maxDeadlineDays(value);

  const update = (next: Partial<RequestSchedule>) => {
    const merged = { ...value, ...next };
    onChange({ ...merged, deadlineDays: Math.min(merged.deadlineDays, maxDeadlineDays(merged)) });
  };

  function chooseFrequency(frequency: RequestFrequency) {
    if (frequency === value.frequency) return;
    onChange(saved && saved.frequency === frequency ? saved : DEFAULT_SCHEDULES[frequency]);
  }

  function chooseDay(slot: number, day: Weekday) {
    const days = [...value.sendDays];
    days[slot] = day;
    update({ sendDays: sortDays(days).length === days.length ? sortDays(days) : days });
  }

  function toggleDailyDay(day: Weekday) {
    const days = value.sendDays.includes(day)
      ? value.sendDays.filter((item) => item !== day)
      : [...value.sendDays, day];
    update({ sendDays: sortDays(days) });
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <div>
        <span className="mb-1.5 block text-xs font-semibold text-gray-600">Frequency</span>
        <div className="grid grid-cols-2 gap-1 rounded-lg border border-gray-300 bg-white p-1 sm:grid-cols-4 lg:grid-cols-2">
          {FREQUENCIES.map((frequency) => (
            <button
              key={frequency}
              type="button"
              onClick={() => chooseFrequency(frequency)}
              aria-pressed={value.frequency === frequency}
              className={`rounded-md px-2 py-1.5 text-sm font-semibold ${
                value.frequency === frequency
                  ? "bg-[#68438A] text-white"
                  : "text-gray-600 hover:bg-gray-50"
              }`}
            >
              {frequency}
            </button>
          ))}
        </div>
      </div>

      <div>
        <span className="mb-1.5 block text-xs font-semibold text-gray-600">Send on</span>
        {value.frequency === "Monthly" ? (
          <select
            aria-label="Day of the month"
            value={value.monthDay}
            onChange={(e) => update({ monthDay: Number(e.target.value) })}
            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#68438A]"
          >
            {Array.from({ length: 28 }, (_, i) => i + 1).map((day) => (
              <option key={day} value={day}>
                Day {day} of every month
              </option>
            ))}
          </select>
        ) : value.frequency === "Daily" ? (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Daily send days">
            {WEEKDAYS.map((day) => {
              const on = value.sendDays.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggleDailyDay(day)}
                  className={`rounded-md border px-2.5 py-1.5 text-xs font-semibold ${
                    on
                      ? "border-[#68438A] bg-[#F1EAF7] text-[#68438A]"
                      : "border-gray-300 bg-white text-gray-500 hover:bg-gray-50"
                  }`}
                >
                  {short(day)}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="flex gap-2">
            {value.sendDays.map((day, slot) => (
              <select
                key={slot}
                aria-label={`Send day ${slot + 1}`}
                value={day}
                onChange={(e) => chooseDay(slot, e.target.value as Weekday)}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#68438A]"
              >
                {WEEKDAYS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            ))}
          </div>
        )}
      </div>

      <div>
        <label htmlFor="deadline-days" className="mb-1.5 block text-xs font-semibold text-gray-600">
          Submission deadline
        </label>
        <select
          id="deadline-days"
          value={value.deadlineDays}
          onChange={(e) => update({ deadlineDays: Number(e.target.value) })}
          className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#68438A]"
        >
          {Array.from({ length: max + 1 }, (_, days) => (
            <option key={days} value={days}>
              {days === 0 ? "Same day (end of day)" : `${days} day${days > 1 ? "s" : ""} after sending`}
            </option>
          ))}
        </select>
        <p className="mt-1 text-xs text-gray-400">{deadlineHint(value)}</p>
      </div>
    </div>
  );
}

/** "Sent Mon → due Wed" style hint. */
function deadlineHint(schedule: RequestSchedule) {
  if (schedule.frequency === "Monthly") {
    return schedule.deadlineDays === 0
      ? `Sent on day ${schedule.monthDay} → due the same day.`
      : `Sent on day ${schedule.monthDay} → due ${schedule.deadlineDays} day${schedule.deadlineDays > 1 ? "s" : ""} later.`;
  }
  if (schedule.sendDays.length === 0) return "Choose at least one day.";
  if (schedule.frequency === "Daily") {
    return schedule.deadlineDays === 0
      ? "Each request is due by the end of the day it is sent."
      : `Each request is due ${schedule.deadlineDays} day${schedule.deadlineDays > 1 ? "s" : ""} after it is sent.`;
  }
  return schedule.sendDays
    .map((day) => {
      const due = WEEKDAYS[(WEEKDAYS.indexOf(day) + schedule.deadlineDays) % 7];
      return `Sent ${short(day)} → due ${short(due)}`;
    })
    .join(" · ");
}
