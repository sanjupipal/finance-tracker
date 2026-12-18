/** The app's single route live region; it exists before the first message. */
export function RouteAnnouncer({ message }: { message: string }) {
  return (
    <div className="sr-only route-announcer" aria-live="polite" data-inert-exempt="">
      {message}
    </div>
  );
}
