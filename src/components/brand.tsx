import Image from "next/image";
import Link from "next/link";

/**
 * The FoleyPix brand mark.
 *
 * The source artwork is a white "FP" monogram on a black tile, so it reads
 * correctly on both themes: the tile disappears into the dark background and
 * shows as a black square in light mode.
 */
export function BrandMark({ className = "size-9" }: { className?: string }) {
  return (
    <Image
      src="/brand/logo.png"
      alt=""
      width={34}
      height={34}
      priority
      className={`${className} shrink-0 rounded-[3px] object-cover`}
    />
  );
}

export function BrandLockup({
  href = "/",
  className = "",
}: {
  href?: string;
  className?: string;
}) {
  return (
    <Link
      href={href}
      aria-label="FoleyPix Media home"
      className={`flex items-center gap-3 ${className}`}
    >
      <BrandMark />
      <span className="font-display text-[17px] leading-none font-semibold tracking-[0.14em] text-foreground uppercase">
        FoleyPix Media
      </span>
    </Link>
  );
}
