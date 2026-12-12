"use client";

import { useId, useLayoutEffect, useRef } from "react";

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  /** "alertdialog" for destructive confirmations: screen readers announce it as urgent. */
  role?: "dialog" | "alertdialog";
  children: React.ReactNode;
}

/**
 * Native <dialog> opened with showModal(): focus trap, Escape to close and the
 * inert background come from the browser, not from code we maintain.
 */
export function Dialog({ open, onClose, title, description, role = "dialog", children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  // Layout effect: showModal() runs before paint, so the dialog never flashes in
  // as an inline element for one frame.
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      role={role}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onClose={onClose}
      // Click on the backdrop (the dialog element itself, outside the panel) closes it.
      onClick={(e) => e.target === e.currentTarget && onClose()}
      data-lenis-prevent
      className="m-auto w-[min(100%-32px,440px)] rounded-lg border border-line bg-paper p-0 text-text backdrop:bg-jet/40 open:animate-ticket-in"
    >
      <div className="flex flex-col gap-6 p-6">
        <div>
          <h2 id={titleId} className="type-heading">
            {title}
          </h2>
          {description && (
            <p id={descriptionId} className="mt-2 type-meta">
              {description}
            </p>
          )}
        </div>
        {children}
      </div>
    </dialog>
  );
}
