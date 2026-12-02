import { cn } from "@/lib/utils";

export function Logo({
  className,
  logoUrl,
  size = 40,
}: {
  className?: string;
  logoUrl?: string;
  size?: number;
}) {
  if (logoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={logoUrl}
        alt="Logo"
        width={size}
        height={size}
        className={cn("shrink-0 rounded-xl object-contain", className)}
      />
    );
  }
  return <LogoMark className={className} size={size} />;
}

export function LogoMark({ className, size = 40 }: { className?: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("shrink-0", className)}
      aria-hidden="true"
    >
      <rect width="48" height="48" rx="12" fill="url(#qf-logo-bg)" />
      <path
        d="M15 11.5h14.2L35 17.3V35a2.5 2.5 0 0 1-2.5 2.5H15A2.5 2.5 0 0 1 12.5 35V14a2.5 2.5 0 0 1 2.5-2.5Z"
        fill="white"
        fillOpacity="0.96"
      />
      <path d="M29 11.5v6h6" fill="white" fillOpacity="0.6" />
      <path d="M17 22h11M17 26.5h7" stroke="#1e3a8a" strokeOpacity="0.35" strokeWidth="2" strokeLinecap="round" />
      <circle cx="31.5" cy="32" r="6.5" fill="#22c55e" />
      <path d="m28.7 32 1.9 1.9 3.7-3.8" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <defs>
        <linearGradient id="qf-logo-bg" x1="0" y1="0" x2="48" y2="48" gradientUnits="userSpaceOnUse">
          <stop stopColor="#3b82f6" />
          <stop offset="1" stopColor="#4f46e5" />
        </linearGradient>
      </defs>
    </svg>
  );
}
