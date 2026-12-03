export function VoicePresence() {
  return (
    <section
      id="voice"
      aria-labelledby="voice-heading"
      className="overflow-x-clip border-b cinema-rule bg-[#050506] py-16 sm:py-28"
    >
      <div className="mx-auto grid max-w-[1200px] grid-cols-1 items-center gap-10 px-4 sm:gap-14 sm:px-8 lg:grid-cols-12">
        {/* Authentic Vellex Crimson Studio Photograph with Scroll-Driven Aperture Parallax */}
        <div className="lg:col-span-5">
          <div className="relative mx-auto aspect-square w-full max-w-[440px] overflow-hidden border cinema-rule bg-[#0A0304]">
            <img
              src="/brand/vellex-highlights.jpg"
              alt="Vellex portrait under crimson studio lighting"
              width={768}
              height={768}
              decoding="async"
              className="h-full w-full object-cover object-top will-change-transform"
              style={{
                transform:
                  'scale(calc(1.11 - var(--voice-p, 0.5) * 0.11)) translate3d(0, calc((var(--voice-p, 0.5) - 0.5) * -14px), 0)',
              }}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050506] via-transparent to-transparent opacity-60"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 w-[2px] origin-bottom bg-[#E61919] will-change-transform"
              style={{
                transform: 'scaleY(var(--voice-in, 1))',
              }}
            />
          </div>
        </div>

        {/* Full-Spectrum Voiceover Capabilities & Brand Narrative */}
        <div className="lg:col-span-6 lg:col-start-7">
          <div
            className="will-change-transform"
            style={{
              opacity: 'calc(0.45 + var(--voice-in, 1) * 0.55)',
              transform: 'translate3d(0, calc((1 - var(--voice-in, 1)) * 20px), 0)',
            }}
          >
            <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#A89E9E]">
              02 &nbsp;·&nbsp; STUDIO &amp; STANDARDS &nbsp;·&nbsp; VELLEX
            </p>

            <h2
              id="voice-heading"
              className="font-display mt-3 font-medium tracking-tight text-[#F4F1EE]"
              style={{ fontSize: 'clamp(1.9rem, 3.8vw, 3.25rem)', lineHeight: 1.05 }}
            >
              One Voice. Broadcast Precision.
              <span className="mt-1 block font-normal italic text-[#A89E9E]">
                From Commercial Spots to Mainstage Roars.
              </span>
            </h2>
          </div>

          {/* Scroll-Driven Scarlet Rule Drawing */}
          <div
            aria-hidden="true"
            className="mt-5 h-[1px] w-full origin-left bg-[#E61919] will-change-transform"
            style={{
              transform: 'scaleX(calc(0.18 + var(--voice-p, 0.5) * 0.82))',
            }}
          />

          <p className="mt-6 text-sm leading-relaxed text-[#A89E9E] sm:text-base">
            Vellex delivers deep, commanding English male voiceovers from an acoustically isolated
            studio booth — crafted for brand commercials, documentary narration, and live festival
            stages worldwide.
          </p>

          {/* Staggered Vertical Scroll-Driven Studio Specs & Commercial Rules */}
          <dl className="mt-8 border-t cinema-rule">
            {[
              [
                'Core Specialties',
                'Ads & Commercials · Festival Intros & Artist Drops · Documentary Narration',
              ],
              [
                'Studio Signal Chain',
                'Treated vocal isolation room · Lossless 48kHz / 24-bit Dry & Mastered WAV stems',
              ],
              [
                'Turnaround & Pickups',
                '24–48h standard delivery (24h express option) · 2 tone/pacing pickup rounds free',
              ],
              [
                'Rights & AI Clause',
                'Transparent Commercial & Broadcast tiers · Strictly excluded from AI cloning',
              ],
            ].map(([term, val], idx) => (
              <div
                key={term}
                className="flex flex-col justify-between gap-1 border-b cinema-rule py-3.5 will-change-transform sm:flex-row sm:items-center"
                style={{
                  transform: `translate3d(0, calc((1 - var(--voice-in, 1)) * ${(idx + 1) * 5}px), 0)`,
                  opacity: 'calc(0.55 + var(--voice-in, 1) * 0.45)',
                }}
              >
                <dt className="text-xs font-medium uppercase tracking-[0.14em] text-[#F4F1EE]">
                  {term}
                </dt>
                <dd className="text-xs text-[#A89E9E] sm:text-right">{val}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}
