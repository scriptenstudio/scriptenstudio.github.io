/**
 * Monochrome single-ink calligraphic Bezier autograph paths for Scripten Studio sign-off.
 * Rendered in uniform charcoal/black ink across both HTML Visual Invoice Sheet and PDF.
 */
export const VELLEX_SIGN_VIEWBOX = '0 0 210 60';

/** Primary ink strokes forming handwritten slanted "Vellex" script + subtle ink flourish */
export const VELLEX_INK_PATHS = [
  // Expressive V downstroke & high right hook
  'M 12 20 C 17 15, 22 25, 27 42 C 29 47, 32 45, 37 36 C 45 21, 52 11, 58 8 C 60 7, 56 14, 53 20',
  // Flowing e -> l -> l -> e -> x cursive body ribbon
  'M 48 34 C 55 33, 63 29, 62 24 C 61 21, 54 22, 53 29 C 52 36, 59 40, 68 34 C 76 29, 87 12, 84 8 C 81 5, 72 17, 74 32 C 75 39, 83 39, 90 31 C 98 22, 107 10, 103 7 C 100 4, 92 17, 94 32 C 95 39, 103 39, 110 33 C 117 29, 123 25, 122 22 C 120 19, 114 22, 114 30 C 114 37, 121 39, 129 32 C 136 26, 141 23, 147 31 C 151 36, 155 38, 165 34',
  // Diagonal cross-stroke completing cursive x
  'M 155 21 C 148 27, 141 34, 134 39',
  // Unified single-color ink underline whip tail
  'M 20 49 C 58 44, 124 46, 184 42 C 193 41, 199 43, 203 41',
] as const;
