"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useCreateEvent, useUpdateEvent, useUploadEventImage } from "../../lib/api/hooks";
import { errorMessage } from "../../lib/api/messages";
import { fieldError, LIMITS, parseCreateEvent, parseEventImage, parseUpdateEvent } from "../../lib/api/schemas";
import { type CreateEventRequest, EVENT_CATEGORIES, type Event, type EventCategory, type FieldError, isFieldErrors, type UpdateEventRequest } from "../../lib/api/types";
import { Select } from "../ui/select";
import { CATEGORY_LABEL } from "../../lib/categories";
import { eventPhoto } from "../../lib/event-photo";
import { Field } from "../auth/field";
import { useToast } from "../toast";

// datetime-local wants "YYYY-MM-DDTHH:mm" in the viewer's zone.
const toLocalInput = (iso: string) => {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

// API field names -> form field names, so server errors land under the right input.
const SERVER_FIELD: Record<string, string> = { ticketPricePaise: "price" };

const CATEGORY_OPTIONS = EVENT_CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABEL[c] }));

export function EventForm({ event }: { event?: Event }) {
  const router = useRouter();
  const notify = useToast();
  const create = useCreateEvent();
  const update = useUpdateEvent();
  const upload = useUploadEventImage();
  const [errors, setErrors] = useState<FieldError[]>([]);
  const [category, setCategory] = useState<EventCategory>(event?.category ?? "concert");
  const [formError, setFormError] = useState<string>();
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const isEdit = event !== undefined;
  const isSaving = create.isPending || update.isPending || upload.isPending;

  // Object URLs hold the file in memory until revoked: the previous one on change, the last on unmount.
  const previewRef = useRef<string | null>(null);
  useEffect(() => () => {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
  }, []);
  const choosePhoto = (file: File | null) => {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = file ? URL.createObjectURL(file) : null;
    setPhoto(file);
    setPreview(previewRef.current);
  };

  const shownPhoto = preview ?? (event ? eventPhoto(event) : null);

  return (
    <form
      noValidate
      className="grid gap-6 md:grid-cols-2"
      onSubmit={async (e) => {
        e.preventDefault();
        setFormError(undefined);
        const values = Object.fromEntries(new FormData(e.currentTarget));
        const parsed = event ? parseUpdateEvent(values, event.version) : parseCreateEvent(values);
        const image = photo ? parseEventImage(photo) : null;
        const clientErrors = [...(parsed.ok ? [] : parsed.errors), ...(image && !image.ok ? image.errors : [])];
        setErrors(clientErrors);
        if (!parsed.ok || clientErrors.length > 0) return;

        // parseUpdateEvent ran when editing, parseCreateEvent otherwise; TS can't link the two ternaries.
        const saved = event
          ? await update.mutate({ id: event.id, input: parsed.value as UpdateEventRequest })
          : await create.mutate(parsed.value as CreateEventRequest);
        if (!saved.ok) {
          const details = isFieldErrors(saved.error.details) ? saved.error.details : [];
          setErrors(details.map((d) => ({ ...d, field: SERVER_FIELD[d.field] ?? d.field })));
          if (saved.error.code === "EVENT_CODE_TAKEN") setErrors([{ field: "eventCode", message: errorMessage(saved.error) }]);
          else setFormError(errorMessage(saved.error, "Couldn't save the event. Check the fields and try again."));
          return;
        }

        const id = saved.data.event.id;
        if (photo) {
          const uploaded = await upload.mutate({ id, file: photo });
          if (!uploaded.ok) {
            // The event is saved; only the photo is missing. Land on edit so it can be retried.
            notify(`Event saved, but the photo didn't upload: ${errorMessage(uploaded.error)}`);
            router.push(`/admin/events/${id}/edit`);
            return;
          }
        }
        notify(isEdit ? "Event updated" : "Event created");
        router.push("/admin/events");
      }}
    >
      <Field label="Event code" name="eventCode" defaultValue={event?.eventCode} error={fieldError(errors, "eventCode")} hint="A short code for this event, like KT-101. Each event needs its own." autoComplete="off" />
      <Field label="Name" name="name" defaultValue={event?.name} error={fieldError(errors, "name")} autoComplete="off" />
      <Field label="Venue" name="venue" defaultValue={event?.venue} error={fieldError(errors, "venue")} autoComplete="off" />
      <Select label="Category" name="category" value={category} options={CATEGORY_OPTIONS} onChange={setCategory} />
      <Field label="Starts at" name="startsAt" type="datetime-local" defaultValue={event ? toLocalInput(event.startsAt) : undefined} error={fieldError(errors, "startsAt")} />
      <Field label="Ticket price (₹)" name="price" type="number" inputMode="decimal" min={0} step="0.01" defaultValue={event ? event.ticketPricePaise / 100 : undefined} error={fieldError(errors, "price")} />
      <Field
        label="Capacity"
        name="capacity"
        type="number"
        inputMode="numeric"
        min={1}
        max={LIMITS.capacityMax}
        defaultValue={event?.capacity}
        error={fieldError(errors, "capacity")}
        hint={isEdit ? "To add seats to a live event, use Add seats on the list." : undefined}
        readOnly={isEdit}
      />
      <Field
        label="Tickets per person"
        name="maxTicketsPerUser"
        type="number"
        inputMode="numeric"
        min={1}
        max={LIMITS.ticketsPerUserMax}
        defaultValue={event?.maxTicketsPerUser ?? 10}
        error={fieldError(errors, "maxTicketsPerUser")}
      />

      <fieldset className="flex flex-col gap-3 md:col-span-2">
        <legend className="text-sm font-semibold">Photo</legend>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-md bg-surface sm:w-56">
            {shownPhoto ? (
              <Image src={shownPhoto} alt="" fill sizes="224px" unoptimized={preview !== null} className="object-cover" />
            ) : (
              <span className="absolute inset-0 flex items-center justify-center text-sm text-text-muted">No photo yet</span>
            )}
          </div>
          <div className="flex flex-col gap-2">
            <label className="btn btn-secondary cursor-pointer self-start has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-jet">
              {photo || event?.imageUrl ? "Change photo" : "Choose photo"}
              <input
                type="file"
                name="image"
                accept={LIMITS.imageTypes.join(",")}
                className="sr-only"
                onChange={(ev) => choosePhoto(ev.target.files?.[0] ?? null)}
              />
            </label>
            <p className="text-sm text-text-muted">JPEG, PNG or WebP, up to 5 MB. Landscape works best.</p>
            {fieldError(errors, "image") && <p role="alert" className="text-sm font-medium text-danger">{fieldError(errors, "image")}</p>}
          </div>
        </div>
      </fieldset>

      {formError && (
        <p role="alert" className="rounded-sm bg-surface px-4 py-3 text-sm font-medium text-danger md:col-span-2">
          {formError}
        </p>
      )}
      <div className="flex gap-2 md:col-span-2">
        <button type="submit" disabled={isSaving} aria-busy={isSaving} className="btn btn-primary">
          {upload.isPending ? "Uploading photo" : isSaving ? "Saving" : isEdit ? "Save changes" : "Create event"}
        </button>
        <button type="button" onClick={() => router.back()} className="btn btn-secondary">Cancel</button>
      </div>
    </form>
  );
}
