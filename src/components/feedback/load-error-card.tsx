/** Shared load-failure card for public catalogue and detail pages. */
export function LoadErrorCard({
  title,
  message,
  headingLevel = "h2",
}: {
  title: string;
  message: string;
  headingLevel?: "h1" | "h2";
}) {
  const Heading = headingLevel;

  return (
    <div
      role="alert"
      className="rounded-xl border border-destructive/40 bg-destructive/10 px-6 py-12 text-center"
    >
      <Heading className="font-display text-xl font-semibold uppercase">
        {title}
      </Heading>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
        {message}
      </p>
    </div>
  );
}
