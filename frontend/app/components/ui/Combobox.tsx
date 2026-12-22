"use client";

import { useId, useRef, useState } from "react";
import { CheckCircleIcon, ChevronDownIcon } from "./Icons";

type ComboboxProps = {
  id: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  /** Suggestions. Any other value can still be typed. */
  options: string[];
  placeholder?: string;
  autoFocus?: boolean;
  invalid?: boolean;
  describedBy?: string;
  /** Classes for the text box (border, colours, focus ring). */
  inputClassName: string;
};

/**
 * Text box with a styled suggestion list that opens right under it.
 * Replaces the browser's own <datalist> popup, which cannot be styled or placed.
 */
export default function Combobox({
  id,
  value,
  onChange,
  onBlur,
  options,
  placeholder,
  autoFocus,
  invalid,
  describedBy,
  inputClassName,
}: ComboboxProps) {
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  // Show every option until the user types; then filter by what they typed.
  const [filtering, setFiltering] = useState(false);
  const [active, setActive] = useState(-1);

  const query = value.trim().toLowerCase();
  const shown =
    filtering && query ? options.filter((option) => option.toLowerCase().includes(query)) : options;

  const openList = () => {
    setOpen(true);
    setFiltering(false);
    setActive(Math.max(0, options.findIndex((option) => option === value)));
  };

  const choose = (option: string) => {
    onChange(option);
    setOpen(false);
    setFiltering(false);
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) return openList();
      if (shown.length === 0) return;
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((current) => (current + step + shown.length) % shown.length);
    } else if (event.key === "Enter" && open && shown[active]) {
      event.preventDefault(); // pick the option instead of submitting the form
      choose(shown[active]);
    } else if (event.key === "Escape" && open) {
      event.stopPropagation(); // close only the list, not the whole form
      setOpen(false);
    }
  };

  const activeId = open && shown[active] ? `${listId}-${active}` : undefined;

  return (
    <div className="relative">
      <input
        ref={inputRef}
        id={id}
        type="text"
        role="combobox"
        autoComplete="off"
        autoFocus={autoFocus}
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={activeId}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        value={value}
        placeholder={placeholder}
        onFocus={openList}
        onClick={() => !open && openList()}
        onChange={(event) => {
          onChange(event.target.value);
          setOpen(true);
          setFiltering(true);
          setActive(0);
        }}
        onBlur={() => {
          setOpen(false);
          onBlur?.();
        }}
        onKeyDown={onKeyDown}
        className={`${inputClassName} pr-9`}
      />

      <button
        type="button"
        tabIndex={-1}
        aria-label={open ? "Hide suggestions" : "Show suggestions"}
        onMouseDown={(event) => {
          event.preventDefault(); // keep focus in the text box
          if (open) setOpen(false);
          else {
            inputRef.current?.focus();
            openList();
          }
        }}
        className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-gray-400 hover:bg-[#F5F0F9] hover:text-[#68438A]"
      >
        <ChevronDownIcon className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <ul
          id={listId}
          role="listbox"
          className="absolute left-0 right-0 top-full z-30 mt-1 max-h-56 overflow-y-auto overscroll-contain rounded-lg border border-[#E8E1ED] bg-white py-1 shadow-lg"
        >
          {shown.length === 0 ? (
            <li className="px-3 py-2 text-sm text-gray-500">
              No match. &quot;{value.trim()}&quot; will be used as typed.
            </li>
          ) : (
            shown.map((option, index) => {
              const selected = option === value;
              return (
                <li
                  key={option}
                  id={`${listId}-${index}`}
                  role="option"
                  aria-selected={selected}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    choose(option);
                  }}
                  onMouseEnter={() => setActive(index)}
                  ref={(node) => {
                    if (node && index === active) node.scrollIntoView({ block: "nearest" });
                  }}
                  className={`flex cursor-pointer items-center justify-between gap-2 px-3 py-2 text-sm ${
                    index === active ? "bg-[#F5F0F9] text-[#38234F]" : "text-gray-700"
                  } ${selected ? "font-semibold text-[#68438A]" : ""}`}
                >
                  <span className="truncate">{option}</span>
                  {selected && <CheckCircleIcon className="h-4 w-4 shrink-0 text-[#68438A]" />}
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}
