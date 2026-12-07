import type { SVGProps } from 'react';

const base = (size: number): SVGProps<SVGSVGElement> => ({
  width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
  strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true
});

type P = { size?: number };
export const TodayIcon = ({ size = 22 }: P) => (<svg {...base(size)}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5" /></svg>);
export const JournalIcon = ({ size = 22 }: P) => (<svg {...base(size)}><path d="M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3z" /><path d="M9 9h6M9 13h4" /></svg>);
export const MoneyIcon = ({ size = 22 }: P) => (<svg {...base(size)}><rect x="3" y="6" width="18" height="13" rx="3" /><path d="M3 10h18M16 15h2" /></svg>);
export const HomeIcon = ({ size = 22 }: P) => (<svg {...base(size)}><path d="M4 10l8-6 8 6v10H4z" /><path d="M10 20v-6h4v6" /></svg>);
export const ToolsIcon = ({ size = 22 }: P) => (<svg {...base(size)}><rect x="4" y="4" width="7" height="7" rx="2" /><rect x="13" y="4" width="7" height="7" rx="2" /><rect x="4" y="13" width="7" height="7" rx="2" /><rect x="13" y="13" width="7" height="7" rx="2" /></svg>);
export const SettingsIcon = ({ size = 22 }: P) => (<svg {...base(size)}><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" /></svg>);
export const PlusIcon = ({ size = 26 }: P) => (<svg {...base(size)} strokeWidth={2.4}><path d="M12 5v14M5 12h14" /></svg>);
export const BackIcon = ({ size = 20 }: P) => (<svg {...base(size)} strokeWidth={2.2}><path d="M15 5l-7 7 7 7" /></svg>);
export const PenIcon = ({ size = 22 }: P) => (<svg {...base(size)} strokeWidth={2.2}><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="M13 7l4 4" /></svg>);
export const CheckIcon = ({ size = 16 }: P) => (<svg {...base(size)} strokeWidth={3}><path d="M5 12l5 5 9-10" /></svg>);
export const TaskIcon = ({ size = 22 }: P) => (<svg {...base(size)}><rect x="4" y="4" width="16" height="16" rx="5" /><path d="M8.5 12l2.5 2.5 4.5-5" /></svg>);
export const ScanIcon = ({ size = 22 }: P) => (<svg {...base(size)}><path d="M4 8V6a2 2 0 012-2h2M16 4h2a2 2 0 012 2v2M20 16v2a2 2 0 01-2 2h-2M8 20H6a2 2 0 01-2-2v-2M7 9v6M10 9v6M13 9v6M17 9v6" /></svg>);
export const ReceiptIcon = ({ size = 22 }: P) => (<svg {...base(size)}><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6M9 16h3" /></svg>);
export const SyncIcon = ({ size = 20 }: P) => (<svg {...base(size)}><path d="M20 11a8 8 0 00-14.3-4.9L4 8M4 4v4h4M4 13a8 8 0 0014.3 4.9L20 16M20 20v-4h-4" /></svg>);
export const TrashIcon = ({ size = 20 }: P) => (<svg {...base(size)}><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /></svg>);
export const LockIcon = ({ size = 20 }: P) => (<svg {...base(size)}><rect x="5" y="11" width="14" height="9" rx="3" /><path d="M8 11V8a4 4 0 018 0v3" /></svg>);
export const CloseIcon = ({ size = 16 }: P) => (<svg {...base(size)} strokeWidth={2.6}><path d="M6 6l12 12M18 6L6 18" /></svg>);
export const DragIcon = ({ size = 16 }: P) => (<svg {...base(size)} strokeWidth={2.4}><path d="M5 8h14M5 12h14M5 16h14" /></svg>);
export const SearchIcon = ({ size = 18 }: P) => (<svg {...base(size)} strokeWidth={2.2}><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></svg>);
export const MinusIcon = ({ size = 16 }: P) => (<svg {...base(size)} strokeWidth={2.6}><path d="M5 12h14" /></svg>);
export const ChevronIcon = ({ size = 14 }: P) => (<svg {...base(size)} strokeWidth={2.4}><path d="M9 5l7 7-7 7" /></svg>);
export const ChevronLeftIcon = ({ size = 14 }: P) => (<svg {...base(size)} strokeWidth={2.4}><path d="M15 5l-7 7 7 7" /></svg>);
