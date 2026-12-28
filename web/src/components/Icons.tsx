import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement> & { size?: number };

function base({ size = 18, ...props }: P) {
  return {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.7,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    ...props,
  };
}

export function IconCommand(props: P) {
  return (
    <svg {...base(props)}>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.2" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.2" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.2" />
      <path d="M14 17h6M17 14v6" />
    </svg>
  );
}

export function IconDraft(props: P) {
  return (
    <svg {...base(props)}>
      <path d="M4 5.5h7v13H4zM13 5.5h7v13h-7z" />
      <path d="M5.8 8.5h3.4M5.8 11.5h3.4M14.8 8.5h3.4M14.8 11.5h3.4M11 9.5h2" />
    </svg>
  );
}

export function IconScout(props: P) {
  return (
    <svg {...base(props)}>
      <path d="M5 3.8h9l4 4V20H5z" />
      <path d="M14 3.8V8h4M8 12h7M8 15.5h5" />
    </svg>
  );
}

export function IconMacro(props: P) {
  return (
    <svg {...base(props)}>
      <path d="M3.5 18.5h17M5 15l4-5 3.4 3 5.2-7 1.7 1.4" />
      <circle cx="9" cy="10" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="12.4" cy="13" r="1.2" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconMethod(props: P) {
  return (
    <svg {...base(props)}>
      <path d="M9 3.5h6M10 3.5v5.2L5.4 17a2.4 2.4 0 0 0 2.1 3.5h9a2.4 2.4 0 0 0 2.1-3.5L14 8.7V3.5" />
      <path d="M7.6 14.5h8.8" />
    </svg>
  );
}

export function IconSearch(props: P) {
  return (
    <svg {...base(props)}>
      <circle cx="10.8" cy="10.8" r="6.3" />
      <path d="m15.5 15.5 4.2 4.2" />
    </svg>
  );
}

export function IconUndo(props: P) {
  return (
    <svg {...base(props)}>
      <path d="M8 7 4 11l4 4" />
      <path d="M4 11h9.5a5.5 5.5 0 0 1 0 11H12" />
    </svg>
  );
}

export function IconReset(props: P) {
  return (
    <svg {...base(props)}>
      <path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3" />
      <path d="M4.5 4.5v4.2h4.2" />
    </svg>
  );
}

export function IconArrow(props: P) {
  return (
    <svg {...base(props)}>
      <path d="M4 12h15M13 6l6 6-6 6" />
    </svg>
  );
}

export function IconLock(props: P) {
  return (
    <svg {...base(props)}>
      <rect x="5" y="10.5" width="14" height="9.5" rx="1.8" />
      <path d="M8 10.5V7.8a4 4 0 0 1 8 0v2.7" />
    </svg>
  );
}

export function IconSpark(props: P) {
  return (
    <svg {...base(props)}>
      <path d="M12 3.5 13.8 9l5.7 1.8-5.7 1.8L12 18.5l-1.8-5.9-5.7-1.8L10.2 9z" />
    </svg>
  );
}

export function IconCheck(props: P) {
  return (
    <svg {...base(props)}>
      <path d="m4.5 12.5 4.6 4.6L19.5 6.8" />
    </svg>
  );
}

export function IconExternal(props: P) {
  return (
    <svg {...base(props)}>
      <path d="M13.5 4.5h6v6M19.5 4.5 11 13" />
      <path d="M9 6.5H5.5v12h12V15" />
    </svg>
  );
}


export function IconInfo(props: P) {
  return (
    <svg {...base(props)}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11v5M12 7.7v.4" />
    </svg>
  );
}


export function IconChevron(props: P) {
  return (
    <svg {...base(props)}>
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

export function IconBolt(props: P) {
  return (
    <svg {...base(props)}>
      <path d="M13 2.8 5.5 13H11l-1 8.2L18.5 11H13z" />
    </svg>
  );
}
