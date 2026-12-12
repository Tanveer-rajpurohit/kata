"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { EVENT_CATEGORIES, type Event } from "../../lib/api/types";
import { CATEGORY_LABEL } from "../../lib/mock-data";
import { Field } from "../auth/field";
import { useToast } from "../toast";

type Errors = Partial<Record<"eventCode" | "name" | "venue" | "startsAt" | "price" | "capacity", string>>;

// datetime-local wants "YYYY-MM-DDTHH:mm" in the viewer's zone.
const toLocalInput = (iso: string) => {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

/** Mirrors the API's createEventSchema so most errors show before a round trip. */
function validate(form: FormData): Errors {
  const errors: Errors = {};
  const text = (k: string) => String(form.get(k) ?? "").trim();
  if (!/^[A-Za-z0-9-]{2,32}$/.test(text("eventCode"))) errors.eventCode = "Use 2 to 32 letters, numbers or dashes.";
  if (!text("name")) errors.name = "Give the event a name.";
  if (!text("venue")) errors.venue = "Add a venue.";
  const startsAt = Date.parse(text("startsAt"));
  if (Number.isNaN(startsAt)) errors.startsAt = "Pick a date and time.";
  else if (startsAt <= Date.now()) errors.startsAt = "The event must start in the future.";
  const price = Number(text("price"));
  if (!Number.isFinite(price) || price < 0) errors.price = "Enter a price of ₹0 or more.";
  const capacity = Number(text("capacity"));
  if (!Number.isInteger(capacity) || capacity < 1) errors.capacity = "Capacity must be at least 1.";
  return errors;
}

export function EventForm({ event }: { event?: Event }) {
  const router = useRouter();
  const notify = useToast();
  const [errors, setErrors] = useState<Errors>({});
  const [isSaving, setIsSaving] = useState(false);
  const isEdit = event !== undefined;

  return (
    <form
      noValidate
      className="grid gap-6 md:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        const next = validate(new FormData(e.currentTarget));
        setErrors(next);
        if (Object.keys(next).length > 0) return;
        setIsSaving(true);
        setTimeout(() => {
          notify(isEdit ? "Event updated" : "Event created");
          router.push("/admin/events");
        }, 500);
      }}
    >
      <Field label="Event code" name="eventCode" defaultValue={event?.eventCode} error={errors.eventCode} hint="Unique, shown on tickets. KT-101" autoComplete="off" />
      <Field label="Name" name="name" defaultValue={event?.name} error={errors.name} autoComplete="off" />
      <Field label="Venue" name="venue" defaultValue={event?.venue} error={errors.venue} autoComplete="off" />
      <label className="flex flex-col gap-2 text-sm font-semibold">
        Category
        <select name="category" defaultValue={event?.category ?? "concert"} className="field select font-normal">
          {EVENT_CATEGORIES.map((c) => (
            <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>
          ))}
        </select>
      </label>
      <Field label="Starts at" name="startsAt" type="datetime-local" defaultValue={event ? toLocalInput(event.startsAt) : undefined} error={errors.startsAt} />
      <Field label="Ticket price (₹)" name="price" type="number" inputMode="decimal" min={0} step="0.01" defaultValue={event ? event.ticketPricePaise / 100 : undefined} error={errors.price} />
      <Field
        label="Capacity"
        name="capacity"
        type="number"
        inputMode="numeric"
        min={1}
        defaultValue={event?.capacity}
        error={errors.capacity}
        hint={isEdit ? "To add seats to a live event, use Add seats on the list." : undefined}
        readOnly={isEdit}
      />
      <div className="flex gap-2 md:col-span-2">
        <button type="submit" disabled={isSaving} aria-busy={isSaving} className="btn btn-primary">
          {isSaving ? "Saving" : isEdit ? "Save changes" : "Create event"}
        </button>
        <button type="button" onClick={() => router.back()} className="btn btn-secondary">Cancel</button>
      </div>
    </form>
  );
}
