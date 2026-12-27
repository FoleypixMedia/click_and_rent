import {
  bookingEventActorLabel,
  bookingEventDescription,
  type BookingStatusEvent,
  type TimelineViewer,
} from "@/lib/bookings/status";
import { formatDateTime } from "@/lib/equipment/format";

/**
 * Chronological status history for a rental booking. Every creation and
 * transition is recorded by the database as an append-only event.
 */
export function StatusTimeline({
  events,
  viewer,
}: {
  events: ReadonlyArray<BookingStatusEvent>;
  viewer: TimelineViewer;
}) {
  if (events.length === 0) {
    return (
      <p className="mt-4 rounded-xl border border-dashed border-border bg-card px-6 py-8 text-center text-sm text-muted-foreground">
        No status history recorded for this booking.
      </p>
    );
  }

  return (
    <ol className="mt-4 space-y-0">
      {events.map((event, index) => {
        const isLast = index === events.length - 1;
        return (
          <li key={event.id} className="relative flex gap-4 pb-6 last:pb-0">
            <div className="flex flex-col items-center">
              <span
                aria-hidden="true"
                className={`mt-1.5 size-2.5 shrink-0 rounded-full border-2 ${
                  isLast
                    ? "border-primary bg-primary"
                    : "border-border bg-card"
                }`}
              />
              {!isLast ? (
                <span
                  aria-hidden="true"
                  className="mt-1 w-px flex-1 bg-border"
                />
              ) : null}
            </div>
            <div className="min-w-0 flex-1 rounded-xl border border-border bg-card px-4 py-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-sm font-semibold text-foreground">
                  {bookingEventDescription(event)}
                </p>
                <time
                  dateTime={event.createdAt}
                  className="text-[11px] text-muted-foreground"
                >
                  {formatDateTime(event.createdAt)}
                </time>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                By {bookingEventActorLabel(event.actorRole, viewer)}
              </p>
              {event.note ? (
                <p className="mt-2 rounded-lg border border-border bg-background/60 px-3 py-2 text-xs whitespace-pre-wrap text-foreground">
                  {event.note}
                </p>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
