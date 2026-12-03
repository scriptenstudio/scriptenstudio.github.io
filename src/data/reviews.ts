export interface ClientReview {
  quote: string;
  attribution: string;
}

export const FEATURED_REVIEW: ClientReview = {
  quote:
    '“You did it super well again, you nailed it! No comments or edits, ten out of ten!”',
  attribution: 'Mainstage & Event Producer · Belgium · Repeat Client',
};

export const SUPPORTING_REVIEWS: ClientReview[] = [
  {
    quote:
      '“Showcased a true understanding of the project at hand and knew exactly how to tone the voice-over... Whenever I need this deep-voice again, I know exactly where to go.”',
    attribution: 'Brand & Campaign Producer · Sweden',
  },
  {
    quote: '“High pristine, crisp sounds & open to work with every small detail.”',
    attribution: 'Audio & Event Client · Netherlands',
  },
  {
    quote:
      '“Always a pleasure to work with. Excellent communication skills and a great voice to deliver on time every time. Couldn’t speak highly enough of Vellex.”',
    attribution: 'Repeat Commercial Producer · United Kingdom',
  },
  {
    quote:
      '“It’s always great working with the Vellex Voice! Deep tone fit seamlessly into our film.”',
    attribution: 'Repeat Documentary Client · United States',
  },
];
