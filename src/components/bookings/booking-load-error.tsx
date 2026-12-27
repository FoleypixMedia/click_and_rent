export function BookingLoadError() {
  return (
    <div
      role="alert"
      className="mt-10 rounded-xl border border-destructive/40 bg-destructive/10 px-5 py-4 text-sm text-destructive"
    >
      <p className="font-semibold">Unable to load bookings</p>
      <p className="mt-1">
        Booking history is temporarily unavailable. Please try again later.
      </p>
    </div>
  );
}
