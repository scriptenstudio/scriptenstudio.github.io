import { FEATURED_REVIEW, SUPPORTING_REVIEWS } from '../data/reviews';

export function ReviewsPullQuotes() {
  return (
    <section
      id="reviews"
      aria-labelledby="reviews-heading"
      className="overflow-x-clip border-b cinema-rule bg-[#050506] py-16 sm:py-28"
    >
      <div className="mx-auto max-w-[1200px] px-4 sm:px-8">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#A89E9E]">
            03 &nbsp;·&nbsp; CLIENT FEEDBACK
          </p>
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[#FF4D4D]">
            Repeat Event &amp; Brand Producers &nbsp;·&nbsp; Direct Studio Recordings
          </p>
        </div>
        <h2 id="reviews-heading" className="sr-only">
          Client Reviews &amp; Testimonials
        </h2>

        {/* Featured Editorial Pull-Quote with Scroll-Driven Crimson Left Rule & Vertical Lift */}
        <blockquote
          className="relative mt-7 border-b cinema-rule pl-5 pb-10 will-change-transform sm:mt-10 sm:pl-8 sm:pb-16"
          style={{
            transform: 'translate3d(0, calc((var(--reviews-p, 0.5) - 0.5) * -22px), 0)',
          }}
        >
          <span
            aria-hidden="true"
            className="absolute bottom-10 left-0 top-1 w-[2px] origin-top bg-[#E61919] will-change-transform sm:bottom-16"
            style={{
              transform: 'scaleY(var(--reviews-in, 1))',
            }}
          />
          <p
            className="font-display max-w-4xl font-normal italic text-[#F4F1EE]"
            style={{ fontSize: 'clamp(1.5rem, 3.2vw, 2.7rem)', lineHeight: 1.24 }}
          >
            {FEATURED_REVIEW.quote}
          </p>
          <footer className="mt-5 text-xs font-medium uppercase tracking-[0.16em] text-[#FF4D4D]">
            {FEATURED_REVIEW.attribution}
          </footer>
        </blockquote>

        {/* Supporting Pull-Quotes with Bidirectional Counter-Drift */}
        <div className="grid grid-cols-1 divide-y divide-[rgba(244,241,238,0.09)] md:grid-cols-2 md:divide-y-0">
          {SUPPORTING_REVIEWS.map((item, idx) => {
            const xDir = idx < 2 ? -1 : 1;
            return (
              <blockquote
                key={item.attribution}
                className={`md-quote-drift flex flex-col justify-between py-7 will-change-transform sm:py-10 ${
                  idx % 2 === 0
                    ? 'md:border-r md:border-[rgba(244,241,238,0.09)] md:pr-10'
                    : 'md:pl-10'
                } ${idx < 2 ? 'md:border-b md:border-[rgba(244,241,238,0.09)]' : ''}`}
                style={{
                  transform: `translate3d(calc((var(--reviews-p, 0.5) - 0.5) * ${
                    xDir * 22
                  }px), 0, 0)`,
                }}
              >
                <p className="text-sm leading-relaxed text-[#F4F1EE]/90 sm:text-base">
                  {item.quote}
                </p>
                <footer className="mt-4 text-[11px] font-medium uppercase tracking-[0.16em] text-[#A89E9E]">
                  {item.attribution}
                </footer>
              </blockquote>
            );
          })}
        </div>
      </div>
    </section>
  );
}
