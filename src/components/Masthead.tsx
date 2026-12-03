import type { NavSectionId } from '../hooks/useScrollDrivers';

interface MastheadProps {
  activeSection: NavSectionId;
}

const NAV_ITEMS: { id: NavSectionId; label: string; href: string }[] = [
  { id: 'work', label: 'VOICE', href: '#work' },
  { id: 'voice', label: 'ARTIST', href: '#voice' },
  { id: 'reviews', label: 'REVIEWS', href: '#reviews' },
  { id: 'order', label: 'ORDER', href: '#order' },
  { id: 'project', label: 'CONTACT', href: '#project' },
];

export function Masthead({ activeSection }: MastheadProps) {
  return (
    <header
      id="masthead-bar"
      className="sticky top-0 z-40 bg-[#050506]/90 backdrop-blur-md"
    >
      {/* Header bottom hairline broken cleanly across the docked S horizontal footprint so zero 1px seam cuts across S */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 h-[1px] bg-[#F4F1EE]/[0.09]"
        style={{ width: 'max(0px, calc(var(--dock-left-px, 1120px) - 10px))' }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 h-[1px] bg-[#F4F1EE]/[0.09]"
        style={{
          left: 'max(0px, calc(var(--dock-left-px, 1120px) - 10px))',
          width: 'max(0px, calc(var(--dock-right-px, 1172px) - var(--dock-left-px, 1120px) + 22px))',
          opacity: 'calc(1 - min(1, var(--dock-p, 0) * 2.2))',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 right-0 h-[1px] bg-[#F4F1EE]/[0.09]"
        style={{ left: 'calc(var(--dock-right-px, 1172px) + 12px)' }}
      />
      <div
        id="masthead-inner"
        className="relative mx-auto flex h-14 max-w-[1200px] items-center justify-between gap-1.5 px-2.5 min-[380px]:px-3.5 sm:gap-4 sm:px-8"
      >
        {/* Left Logo + Wordmark visible on ALL screens -> dissolves cleanly when Hero S docks */}
        <a
          id="masthead-brand"
          href="#top"
          className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded pb-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D4D] will-change-transform sm:gap-2.5 sm:pb-1"
          style={{
            opacity: 'calc(1 - var(--nav-dissolve, 0))',
            transform:
              'translate3d(calc(var(--nav-dissolve, 0) * -14px), 0, 0) scale(calc(1 - var(--nav-dissolve, 0) * 0.08))',
            filter: 'blur(calc(var(--nav-dissolve, 0) * 5px))',
          }}
        >
          <img
            src="/brand/scripten-s-mark.png"
            alt="Scripten 3D Crimson Emblem"
            width={18}
            height={28}
            className="h-[22px] w-auto object-contain sm:h-7"
          />
          <span className="masthead-wordmark hidden min-[400px]:inline-block font-semibold uppercase text-[#F4F1EE]">
            SCRIPTEN
          </span>
        </a>

        {/* Clean Bold ALL CAPS Editorial Nav Tabs sized cleanly for 320px..4K screens with Moving Crimson Gleam */}
        <nav
          id="masthead-nav"
          aria-label="Primary sections"
          className="masthead-nav no-scrollbar flex items-center overflow-visible will-change-transform"
          style={{
            transform: 'translate3d(calc(var(--nav-swipe, 0) * var(--nav-swipe-px, -400px)), 0, 0)',
          }}
        >
          {NAV_ITEMS.map(({ id, label, href }) => {
            const active = activeSection === id;
            return (
              <a
                key={id}
                href={href}
                aria-current={active ? 'location' : undefined}
                className={`masthead-tab relative inline-flex min-h-[44px] shrink-0 origin-center items-center justify-center whitespace-nowrap pb-0.5 uppercase transition-all duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D4D] sm:pb-1 ${
                  active
                    ? 'scale-[1.06] font-bold'
                    : 'font-semibold text-[#A89E9E] hover:text-white'
                }`}
              >
                <span
                  className={`nav-tab-label inline-block leading-none ${
                    active ? 'nav-tab-active-text' : ''
                  }`}
                >
                  {label}
                </span>
              </a>
            );
          })}
        </nav>
      </div>

      {/* Horizontal Clean Scarlet Scroll Laser: meets docked S & springs back on collision refusal */}
      <div
        aria-hidden="true"
        className="cinema-tab-line pointer-events-none absolute bottom-0 left-0 h-[2px] will-change-transform"
        style={{
          width: 'calc(var(--bar-max-px, 1120px) * var(--page-p, 0))',
          transform: 'translate3d(calc(var(--refuse-p, 0) * -12px), 0, 0)',
        }}
      />
    </header>
  );
}