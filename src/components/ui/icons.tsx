import type { SVGProps } from "react";
const I = (p: SVGProps<SVGSVGElement>) => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden {...p} />;
export const SearchIcon = (p: SVGProps<SVGSVGElement>) => <I {...p}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></I>;
export const UserIcon = (p: SVGProps<SVGSVGElement>) => <I {...p}><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></I>;
export const BagIcon = (p: SVGProps<SVGSVGElement>) => <I {...p}><path d="M5 8h14l-1 13H6L5 8Z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></I>;
export const MenuIcon = (p: SVGProps<SVGSVGElement>) => <I {...p}><path d="M4 8h16M4 16h16" /></I>;
export const CloseIcon = (p: SVGProps<SVGSVGElement>) => <I {...p}><path d="M6 6l12 12M18 6 6 18" /></I>;
export const LockIcon = (p: SVGProps<SVGSVGElement>) => <I {...p}><rect x="5" y="11" width="14" height="10" rx="1.5" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></I>;
export const ArrowIcon = (p: SVGProps<SVGSVGElement>) => <I {...p}><path d="M5 12h14M13 6l6 6-6 6" /></I>;
export const ChevronIcon = (p: SVGProps<SVGSVGElement>) => <I {...p}><path d="m9 6 6 6-6 6" /></I>;
export const ChatIcon = (p: SVGProps<SVGSVGElement>) => <I {...p}><path d="M4 5h16v11H9l-5 4V5Z" /><path d="M8 10.5h.01M12 10.5h.01M16 10.5h.01" /></I>;
export const PhoneIcon = (p: SVGProps<SVGSVGElement>) => <I {...p}><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z" /></I>;
export const MailIcon = (p: SVGProps<SVGSVGElement>) => <I {...p}><rect x="3" y="5" width="18" height="14" rx="1.5" /><path d="m4 7 8 6 8-6" /></I>;
export const ClockIcon = (p: SVGProps<SVGSVGElement>) => <I {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></I>;
/** conversa (para o WhatsApp) — ícone genérico, sem logotipo de terceiros */
export const WhatsIcon = (p: SVGProps<SVGSVGElement>) => <I {...p}><path d="M4.5 19.5l1.2-3.6A8 8 0 1 1 8.6 18.6L4.5 19.5Z" /><path d="M9.2 8.6c0 3 2.3 5.6 5.4 6l1-1.3-1.7-1-1 .8c-1-.4-1.8-1.2-2.2-2.2l.8-1-1-1.7-1.3 1Z" /></I>;
/** câmera (para o Instagram) — ícone genérico, sem logotipo de terceiros */
export const CameraIcon = (p: SVGProps<SVGSVGElement>) => <I {...p}><rect x="4" y="4" width="16" height="16" rx="4.5" /><circle cx="12" cy="12" r="3.6" /><path d="M16.8 7.2h.01" /></I>;
export const GridIcon = (p: SVGProps<SVGSVGElement>) => <I {...p}><path d="M4 6h16M4 12h16M4 18h16" /></I>;
