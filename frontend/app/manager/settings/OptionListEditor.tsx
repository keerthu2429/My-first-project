"use client";

import { useState } from "react";

export type EditableItem = {
  id: number | string;
  name: string;
  isActive: boolean;
  system?: boolean;
};

type Props<T extends EditableItem> = {
  items: T[];
  onChange: (items: T[]) => void;
  /** Builds a new entry from the typed name; omit to hide "Add". */
  createItem?: (name: string, items: T[]) => T;
  /** Allow deleting entries (system entries never). */
  allowDelete?: boolean;
  /** Placeholder for the add box, e.g. "New skill". */
  addPlaceholder?: string;
  /** Why system entries are locked. */
  systemNote?: string;
  /** Shows a search box for long lists. */
  searchable?: boolean;
  /** Entry cannot be renamed or deleted, with the reason (e.g. "Used by 3 work items"). */
  lockReason?: (item: T) => string | undefined;
  /** Entries that must stay switched on. */
  isToggleLocked?: (item: T) => boolean;
  /** Extra controls per row (e.g. a category select). */
  renderExtra?: (item: T, update: (changes: Partial<T>) => void) => React.ReactNode;
};

// Editable list: rename, switch on/off, add and delete. Changes stay in the
// page draft until the Manager clicks Save Changes.
export default function OptionListEditor<T extends EditableItem>({
  items,
  onChange,
  createItem,
  allowDelete = true,
  addPlaceholder = "New item",
  systemNote,
  searchable = false,
  lockReason,
  isToggleLocked,
  renderExtra,
}: Props<T>) {
  const [newName, setNewName] = useState("");
  const [search, setSearch] = useState("");
  const [addError, setAddError] = useState("");

  const update = (id: T["id"], changes: Partial<T>) =>
    onChange(items.map((item) => (item.id === id ? { ...item, ...changes } : item)));

  function add() {
    const name = newName.trim().replace(/\s+/g, " ");
    if (!name || !createItem) return;
    if (items.some((item) => item.name.trim().toLowerCase() === name.toLowerCase())) {
      setAddError(`"${name}" is already in the list.`);
      return;
    }
    onChange([...items, createItem(name, items)]);
    setNewName("");
    setAddError("");
  }

  const query = search.trim().toLowerCase();
  const visible = query ? items.filter((item) => item.name.toLowerCase().includes(query)) : items;
  const activeCount = items.filter((item) => item.isActive).length;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-gray-500">
          {activeCount} active of {items.length}
          {systemNote && <span className="ml-1">· {systemNote}</span>}
        </p>
        {searchable && (
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search..."
            aria-label="Search list"
            className="w-full rounded-lg border border-gray-300 px-3 py-1.5 text-sm outline-none focus:border-[#68438A] sm:w-56"
          />
        )}
      </div>

      <ul className="divide-y divide-gray-100 rounded-lg border border-gray-200">
        {visible.map((item) => {
          const locked = item.system ? "Required by the app" : lockReason?.(item);
          const toggleLocked = isToggleLocked?.(item) ?? false;
          return (
            <li key={item.id} className="flex flex-wrap items-center gap-3 px-3 py-2">
              <input
                type="text"
                value={item.name}
                disabled={!!locked}
                aria-label={`Name of ${item.name || "item"}`}
                onChange={(e) => update(item.id, { name: e.target.value } as Partial<T>)}
                className={`min-w-[160px] flex-1 rounded-md border px-2.5 py-1.5 text-sm outline-none focus:border-[#68438A] ${
                  locked ? "border-transparent bg-transparent text-[#38234F]" : "border-gray-200"
                } ${item.isActive ? "" : "text-gray-400 line-through"}`}
              />

              {renderExtra?.(item, (changes) => update(item.id, changes))}

              {locked && (
                <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-semibold text-gray-500">
                  {locked}
                </span>
              )}

              <Toggle
                checked={item.isActive}
                disabled={toggleLocked}
                label={`${item.isActive ? "Deactivate" : "Activate"} ${item.name}`}
                onChange={(checked) => update(item.id, { isActive: checked } as Partial<T>)}
              />

              {allowDelete && (
                <button
                  type="button"
                  disabled={!!locked}
                  onClick={() => onChange(items.filter((entry) => entry.id !== item.id))}
                  aria-label={`Delete ${item.name}`}
                  title={locked ? `Cannot delete: ${locked}` : "Delete"}
                  className="rounded-md px-2 py-1 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:text-gray-300 disabled:hover:bg-transparent"
                >
                  Delete
                </button>
              )}
            </li>
          );
        })}
        {visible.length === 0 && (
          <li className="px-3 py-6 text-center text-sm text-gray-500">
            {query ? "Nothing matches your search." : "The list is empty."}
          </li>
        )}
      </ul>

      {createItem && (
        <div>
          <div className="flex gap-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => {
                setNewName(e.target.value);
                setAddError("");
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  add();
                }
              }}
              placeholder={addPlaceholder}
              aria-label={addPlaceholder}
              className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-[#68438A]"
            />
            <button
              type="button"
              onClick={add}
              disabled={!newName.trim()}
              className="rounded-lg bg-[#68438A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#55346F] disabled:opacity-50"
            >
              + Add
            </button>
          </div>
          {addError && <p className="mt-1 text-xs text-red-600">{addError}</p>}
        </div>
      )}
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  disabled = false,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-5 w-9 shrink-0 rounded-full transition disabled:cursor-not-allowed disabled:opacity-60 ${
        checked ? "bg-green-500" : "bg-gray-300"
      }`}
    >
      <span
        className={`absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${
          checked ? "translate-x-4" : ""
        }`}
      />
    </button>
  );
}
