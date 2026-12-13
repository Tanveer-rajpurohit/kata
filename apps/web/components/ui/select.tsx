"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";

export interface SelectOption<T extends string> {
  value: T;
  label: string;
}

interface SelectProps<T extends string> {
  label: string;
  /** Hide the label visually (it stays the accessible name). */
  isLabelHidden?: boolean;
  value: T;
  options: readonly SelectOption<T>[];
  onChange: (value: T) => void;
  /** Submitted with a surrounding <form> under this name. */
  name?: string;
  className?: string;
}

/**
 * Themed single select: a button that opens a listbox right under it.
 * Keyboard: Enter/Space/ArrowDown opens, arrows move, Home/End jump,
 * Enter picks, Escape or Tab closes. Native <select> can't be styled
 * consistently across browsers, and its open menu ignored the theme.
 */
export function Select<T extends string>({ label, isLabelHidden, value, options, onChange, name, className = "" }: SelectProps<T>) {
  const id = useId();
  const listId = `${id}-list`;
  const [isOpen, setIsOpen] = useState(false);
  const [active, setActive] = useState(() => Math.max(0, options.findIndex((o) => o.value === value)));
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const current = options.find((o) => o.value === value) ?? options[0];

  useEffect(() => {
    if (!isOpen) return;
    const close = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setIsOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [isOpen]);

  const open = () => {
    setActive(Math.max(0, options.findIndex((o) => o.value === value)));
    setIsOpen(true);
  };
  const pick = (i: number) => {
    const option = options[i];
    if (option) onChange(option.value);
    setIsOpen(false);
    buttonRef.current?.focus();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (!isOpen) {
      if (["Enter", " ", "ArrowDown", "ArrowUp"].includes(e.key)) {
        e.preventDefault();
        open();
      }
      return;
    }
    const last = options.length - 1;
    const moves: Record<string, () => void> = {
      ArrowDown: () => setActive((i) => Math.min(last, i + 1)),
      ArrowUp: () => setActive((i) => Math.max(0, i - 1)),
      Home: () => setActive(0),
      End: () => setActive(last),
      Enter: () => pick(active),
      " ": () => pick(active),
      Escape: () => setIsOpen(false),
    };
    const move = moves[e.key];
    if (move) {
      e.preventDefault();
      move();
    } else if (e.key === "Tab") {
      setIsOpen(false);
    }
  };

  return (
    <div ref={rootRef} className={`relative flex flex-col gap-2 ${className}`}>
      <span id={`${id}-label`} className={isLabelHidden ? "sr-only" : "text-sm font-semibold"}>{label}</span>
      {name && <input type="hidden" name={name} value={value} />}
      <button
        ref={buttonRef}
        type="button"
        role="combobox"
        aria-labelledby={`${id}-label`}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={listId}
        aria-activedescendant={isOpen ? `${id}-opt-${active}` : undefined}
        onClick={() => (isOpen ? setIsOpen(false) : open())}
        onKeyDown={onKeyDown}
        className="field flex w-full items-center justify-between gap-3 text-left text-sm font-medium"
      >
        <span className="truncate">{current?.label}</span>
        <svg aria-hidden width="12" height="8" viewBox="0 0 12 8" className={`shrink-0 transition-transform duration-150 ${isOpen ? "rotate-180" : ""}`}>
          <path d="M1 1.5l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {isOpen && (
        <ul
          id={listId}
          role="listbox"
          aria-labelledby={`${id}-label`}
          className="absolute inset-x-0 top-full z-50 mt-1 flex flex-col gap-0.5 rounded-md border border-sage bg-paper p-1 shadow-ticket"
        >
          {options.map((o, i) => {
            const isSelected = o.value === value;
            return (
              <li
                key={o.value}
                id={`${id}-opt-${i}`}
                role="option"
                aria-selected={isSelected}
                onPointerEnter={() => setActive(i)}
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => pick(i)}
                className={`flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-sm px-3 text-sm ${i === active ? "bg-mist" : ""} ${isSelected ? "font-semibold" : ""}`}
              >
                {o.label}
                {isSelected && (
                  <svg aria-hidden width="14" height="10" viewBox="0 0 14 10">
                    <path d="M1 5l4 4 8-8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
