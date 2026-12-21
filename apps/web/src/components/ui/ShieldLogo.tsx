export function ShieldLogo({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M20 3L6 9.2V19.6C6 28.4 11.98 36.48 20 38.6C28.02 36.48 34 28.4 34 19.6V9.2L20 3Z"
        fill="url(#ic-shield-grad)"
      />
      <path
        d="M15.5 20.5L18.5 23.5L25.5 16.5"
        stroke="#FFFFFF"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <defs>
        <linearGradient id="ic-shield-grad" x1="6" y1="3" x2="34" y2="38.6" gradientUnits="userSpaceOnUse">
          <stop stopColor="#2563EB" />
          <stop offset="1" stopColor="#059669" />
        </linearGradient>
      </defs>
    </svg>
  );
}
