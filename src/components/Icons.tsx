import type { SVGProps } from "react";

type Props = SVGProps<SVGSVGElement> & { size?: number };

function Svg({ size = 16, children, ...props }: Props) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

export const IconInbox = (props: Props) => (
  <Svg {...props}>
    <path d="M4 13.5V18a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4.5" />
    <path d="M4 13.5h4.4l1.5 2.5h4.2l1.5-2.5H20" />
    <path d="M6.5 5h11A2.5 2.5 0 0 1 20 7.5v6" />
  </Svg>
);

export const IconEye = (props: Props) => (
  <Svg {...props}>
    <path d="M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" />
    <circle cx="12" cy="12" r="2.6" />
  </Svg>
);

export const IconMerge = (props: Props) => (
  <Svg {...props}>
    <circle cx="6" cy="6" r="2.2" />
    <circle cx="6" cy="18" r="2.2" />
    <circle cx="18" cy="12" r="2.2" />
    <path d="M6 8.2v7.6" />
    <path d="M8.2 6H13a5 5 0 0 1 5 5v.8" />
  </Svg>
);

export const IconGitPull = (props: Props) => (
  <Svg {...props}>
    <circle cx="6.5" cy="18" r="2.2" />
    <circle cx="6.5" cy="6" r="2.2" />
    <path d="M6.5 8.2v7.6" />
    <circle cx="17.5" cy="6" r="2.2" />
    <path d="M17.5 8.2v3.3a4 4 0 0 1-4 4H9.5" />
    <path d="m11.4 13.6-2 1.9 2 1.9" />
  </Svg>
);

export const IconAt = (props: Props) => (
  <Svg {...props}>
    <circle cx="12" cy="12" r="4" />
    <path d="M16 8v4.8a2.2 2.2 0 0 0 4.4 0V12a8.4 8.4 0 1 0-3.3 6.7" />
  </Svg>
);

export const IconBell = (props: Props) => (
  <Svg {...props}>
    <path d="M6.5 9.5a5.5 5.5 0 0 1 11 0c0 5 2 6 2 6h-15s2-1 2-6Z" />
    <path d="M10 19a2.2 2.2 0 0 0 4 0" />
  </Svg>
);

export const IconRefresh = (props: Props) => (
  <Svg {...props}>
    <path d="M20 11.5A8 8 0 0 0 6.2 6.2L4 8.4" />
    <path d="M4 4.5v4h4" />
    <path d="M4 12.5a8 8 0 0 0 13.8 5.3L20 15.6" />
    <path d="M20 19.5v-4h-4" />
  </Svg>
);

export const IconSearch = (props: Props) => (
  <Svg {...props}>
    <circle cx="10.8" cy="10.8" r="6.3" />
    <path d="m15.6 15.6 4 4" />
  </Svg>
);

export const IconSettings = (props: Props) => (
  <Svg {...props}>
    <path d="M4 7h9" />
    <path d="M17 7h3" />
    <circle cx="15" cy="7" r="2" />
    <path d="M4 17h3" />
    <path d="M11 17h9" />
    <circle cx="9" cy="17" r="2" />
    <path d="M4 12h5" />
    <path d="M13 12h7" />
    <circle cx="11" cy="12" r="2" />
  </Svg>
);

export const IconSun = (props: Props) => (
  <Svg {...props}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2.8v2M12 19.2v2M2.8 12h2M19.2 12h2M5.5 5.5l1.4 1.4M17.1 17.1l1.4 1.4M18.5 5.5l-1.4 1.4M6.9 17.1l-1.4 1.4" />
  </Svg>
);

export const IconMoon = (props: Props) => (
  <Svg {...props}>
    <path d="M20 14.2A8.2 8.2 0 0 1 9.8 4 8.3 8.3 0 1 0 20 14.2Z" />
  </Svg>
);

export const IconArrowUpRight = (props: Props) => (
  <Svg {...props}>
    <path d="M7 17 17 7" />
    <path d="M8 7h9v9" />
  </Svg>
);

export const IconMessage = (props: Props) => (
  <Svg {...props}>
    <path d="M20 15.5a2 2 0 0 1-2 2H8.5L4 21V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v9.5Z" />
  </Svg>
);

export const IconCheck = (props: Props) => (
  <Svg {...props}>
    <path d="m5 12.5 4.2 4.2L19 7" />
  </Svg>
);

export const IconX = (props: Props) => (
  <Svg {...props}>
    <path d="m6 6 12 12M18 6 6 18" />
  </Svg>
);

export const IconClock = (props: Props) => (
  <Svg {...props}>
    <circle cx="12" cy="12" r="8.2" />
    <path d="M12 7.5V12l3 2" />
  </Svg>
);

export const IconFolder = (props: Props) => (
  <Svg {...props}>
    <path d="M3.5 7.5A1.5 1.5 0 0 1 5 6h4l2 2h8a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 19 19H5a1.5 1.5 0 0 1-1.5-1.5v-10Z" />
  </Svg>
);

export const IconTerminal = (props: Props) => (
  <Svg {...props}>
    <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
    <path d="m7.5 9 3 3-3 3" />
    <path d="M13 15h3.5" />
  </Svg>
);

export const IconChevronRight = (props: Props) => (
  <Svg {...props}>
    <path d="m9.5 6 6 6-6 6" />
  </Svg>
);

export const IconChevronDown = (props: Props) => (
  <Svg {...props}>
    <path d="m6 9.5 6 6 6-6" />
  </Svg>
);

export const IconPlus = (props: Props) => (
  <Svg {...props}>
    <path d="M12 5v14M5 12h14" />
  </Svg>
);

export const IconLinear = (props: Props) => (
  <Svg {...props}>
    <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
    <path d="M7.2 15.2 15.2 7.2" />
    <path d="M10.4 17.6 17.6 10.4" />
  </Svg>
);

export const IconPower = (props: Props) => (
  <Svg {...props}>
    <path d="M12 3.5v8" />
    <path d="M7.2 6.3a7.5 7.5 0 1 0 9.6 0" />
  </Svg>
);

export const IconAlert = (props: Props) => (
  <Svg {...props}>
    <path d="M12 4 21 20H3L12 4Z" />
    <path d="M12 9.5v4.2" />
    <path d="M12 17h.01" />
  </Svg>
);

export const IconLoader = (props: Props) => (
  <Svg {...props}>
    <path d="M12 3.5a8.5 8.5 0 1 0 8.5 8.5" />
  </Svg>
);

export const IconCopy = (props: Props) => (
  <Svg {...props}>
    <rect x="9" y="9" width="10.5" height="10.5" rx="1.5" />
    <path d="M6.5 15H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v1.5" />
  </Svg>
);

export const IconSend = (props: Props) => (
  <Svg {...props}>
    <path d="m4.5 11.5 15-6-6 15-2.4-6.6-6.6-2.4Z" />
    <path d="m11.1 12.9 3.5-3.5" />
  </Svg>
);

export const IconGitBranch = (props: Props) => (
  <Svg {...props}>
    <circle cx="7" cy="5.5" r="2" />
    <circle cx="7" cy="18.5" r="2" />
    <circle cx="17" cy="8.5" r="2" />
    <path d="M7 7.5v9" />
    <path d="M17 10.5c0 3-2.5 4.5-5.5 4.5H9" />
  </Svg>
);

export const IconFilter = (props: Props) => (
  <Svg {...props}>
    <path d="M4 6h16" />
    <path d="M7 12h10" />
    <path d="M10 18h4" />
  </Svg>
);

export const IconLayers = (props: Props) => (
  <Svg {...props}>
    <path d="m12 3.8 8 4.3-8 4.3-8-4.3 8-4.3Z" />
    <path d="m4 12.5 8 4.3 8-4.3" />
    <path d="m4 16.9 8 4.3 8-4.3" />
  </Svg>
);

export const IconImage = (props: Props) => (
  <Svg {...props}>
    <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
    <circle cx="8.5" cy="9.3" r="1.4" />
    <path d="m5.2 16.8 4.2-4.2 2.8 2.8 3.3-3.3 3.3 3.3" />
  </Svg>
);

export const IconActivity = (props: Props) => (
  <Svg {...props}>
    <rect x="3.2" y="3.2" width="4.4" height="4.4" rx="1" />
    <rect x="9.8" y="3.2" width="4.4" height="4.4" rx="1" />
    <rect x="16.4" y="3.2" width="4.4" height="4.4" rx="1" />
    <rect x="3.2" y="9.8" width="4.4" height="4.4" rx="1" />
    <rect x="9.8" y="9.8" width="4.4" height="4.4" rx="1" />
    <rect x="16.4" y="9.8" width="4.4" height="4.4" rx="1" />
    <rect x="3.2" y="16.4" width="4.4" height="4.4" rx="1" />
    <rect x="9.8" y="16.4" width="4.4" height="4.4" rx="1" />
    <rect x="16.4" y="16.4" width="4.4" height="4.4" rx="1" />
  </Svg>
);

export const IconKeyboard = (props: Props) => (
  <Svg {...props}>
    <rect x="2.8" y="6.2" width="18.4" height="11.6" rx="2" />
    <path d="M6 9.8h.01M9 9.8h.01M12 9.8h.01M15 9.8h.01M18 9.8h.01" />
    <path d="M6 13h.01M9 13h.01M12 13h.01M15 13h.01M18 13h.01" />
    <path d="M8 15.8h8" />
  </Svg>
);

export const IconCode = (props: Props) => (
  <Svg {...props}>
    <path d="m8.5 8-4 4 4 4" />
    <path d="m15.5 8 4 4-4 4" />
  </Svg>
);

export const IconStop = (props: Props) => (
  <Svg {...props}>
    <rect x="7" y="7" width="10" height="10" rx="1.5" />
  </Svg>
);

export const IconUser = (props: Props) => (
  <Svg {...props}>
    <circle cx="12" cy="8.5" r="3.5" />
    <path d="M5 20c.6-3.4 3.3-5.3 7-5.3s6.4 1.9 7 5.3" />
  </Svg>
);

export const IconDot = ({ size = 8, ...props }: Props) => (
  <svg
    viewBox="0 0 8 8"
    width={size}
    height={size}
    aria-hidden="true"
    {...props}
  >
    <circle cx="4" cy="4" r="3" fill="currentColor" />
  </svg>
);

