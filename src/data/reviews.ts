export interface ClientReview {
  quote: string;
  attribution: string;
}

export const FEATURED_REVIEW: ClientReview = {
  quote:
    '“You did it super well again, you nailed it! No comments or edits, ten out of ten!”',
  attribution: 'Mainstage Event Producer · Belgium · Repeat Client',
};

export const SUPPORTING_REVIEWS: ClientReview[] = [
  {
    quote:
      '“Showcased a true understanding of the project at hand and knew exactly how to tone the voice-over... Whenever I need this deep voice again, I know where to go.”',
    attribution: 'Brand Campaign Producer · Sweden',
  },
  {
    quote: '“High pristine, crisp sound and open to working with every small detail.”',
    attribution: 'Live Event Producer · Netherlands',
  },
  {
    quote:
      '“Always a pleasure to work with. Solid communication and a strong voice delivered on schedule every time.”',
    attribution: 'Commercial Producer · United Kingdom',
  },
  {
    quote:
      '“Great working with Vellex — deep vocal tone sat right inside our documentary cut.”',
    attribution: 'Documentary Filmmaker · United States',
  },
];
