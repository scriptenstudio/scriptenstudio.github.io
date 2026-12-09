import { S_FRONT_BEZIER, S_OUTER_BEZIER } from '../data/sLogoVector';

interface FloatingBrandEmblemProps {
  emblemRef: React.RefObject<HTMLDivElement | null>;
  isModalOpen?: boolean;
}

/** Delicate 3D bevel crease connectors bridging front face corners to outer crimson extrusion. */
const CORNER_RIBS: [number, number, number, number][] = [
  [322, 178, 396, 245],
  [274, 35, 319, 60],
  [301, 520, 374, 584],
  [99, 554, 150, 622],
  [27, 482, 76, 552],
];

/**
 * Hero Wireframe -> Semi-Transparent Docked 3D Crimson S Morph Emblem (`z-[45]`, strictly behind `z-[48]` modal blur + GTA waves):
 * - At Hero (`--dock-p: 0`): crisp editorial white & red hairline wireframe at full opacity, gently floating.
 * - While scrolling into Navbar (`--dock-p: 0 -> 1`): morphs cleanly into original 3D crimson S AND softens
 *   to translucent (`0.52` opacity) so underlying headings/cards remain readable underneath.
 */
export function FloatingBrandEmblem({ emblemRef, isModalOpen = false }: FloatingBrandEmblemProps) {
  return (
    <div
      ref={emblemRef}
      aria-hidden="true"
      className={`pointer-events-none fixed left-0 top-0 z-[45] hidden origin-top-left select-none will-change-transform lg:block ${
        isModalOpen ? 'modal-paused' : ''
      }`}
      style={{ mixBlendMode: 'screen', opacity: 'calc(1 - var(--dock-p, 0) * 0.45)' }}
    >
      <div className="relative h-full w-full will-change-transform">
        {/* Original Solid 3D Crimson S (fades seamlessly IN as it reaches the Navbar Dock) */}
        <img
          src="/brand/scripten-s-mark.png"
          alt=""
          width={409}
          height={640}
          className="h-full w-full object-contain will-change-[opacity]"
          style={{ opacity: 'var(--emblem-solid, 0)' }}
        />

        {/* Hero Dual-Tone Hairline Vector Wireframe (White face + Crimson 3D depth rim, fades smoothly OUT on scroll) */}
        <div
          className="pointer-events-none absolute inset-0 will-change-[opacity]"
          style={{ opacity: 'calc(1 - var(--emblem-solid, 0))' }}
        >
          <svg
            viewBox="0 0 409 640"
            fill="none"
            className="hero-wire-drift h-full w-full overflow-visible"
          >
            {/* Outer 3D Extruded Depth Rim in Scarlet matching button borders */}
            <path
              d={S_OUTER_BEZIER}
              fill="rgba(5, 5, 6, 0.18)"
              stroke="#E61919"
              strokeWidth="2.35"
              strokeLinejoin="round"
            />

            {/* Traveling Crimson Energy Signal Pulse around Outer 3D Rim */}
            <path
              d={S_OUTER_BEZIER}
              pathLength={1000}
              stroke="#FF2A2A"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeDasharray="150 850"
              className="hero-wire-pulse opacity-85"
            />

            {/* Subtle 3D Extrusion Edge Ribs */}
            {CORNER_RIBS.map(([x1, y1, x2, y2], idx) => (
              <line
                key={idx}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="#E61919"
                strokeWidth="1.4"
                strokeOpacity="0.58"
              />
            ))}

            {/* Inner Front S Contour in Bone White matching Cormorant Garamond Headline Hairlines */}
            <path
              d={S_FRONT_BEZIER}
              fill="rgba(5, 5, 6, 0.45)"
              stroke="#F4F1EE"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />

            {/* Subtle Counter-Orbiting White Rim Glint along Front Perimeter */}
            <path
              d={S_FRONT_BEZIER}
              pathLength={1000}
              stroke="#FFFFFF"
              strokeWidth="2.75"
              strokeLinecap="round"
              strokeDasharray="110 890"
              className="hero-wire-pulse opacity-75"
              style={{ animationDirection: 'reverse', animationDuration: '7.2s' }}
            />
          </svg>
        </div>
      </div>
    </div>
  );
}