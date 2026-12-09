export type ReelCategory = 'All' | 'Festivals' | 'Commercials' | 'Film';

export interface VideoReelItem {
  number: string;
  id: string;
  title: string;
  subtitle: string;
  category: Exclude<ReelCategory, 'All'>;
  kind: 'youtube' | 'local';
  youtubeId?: string;
  youtubeUrl?: string;
  videoSrc?: string;
  posterSrc: string;
  durationLabel: string;
  tagLabel: string;
  isLiveYouTube?: boolean;
}

export const REEL_CATEGORIES: ReelCategory[] = ['All', 'Festivals', 'Commercials', 'Film'];

export const PORTFOLIO_REELS: VideoReelItem[] = [
  // Live Mainstage Festival Intro Captures (self-hosted ~1-min MP4 demos & 16:9 WebP posters)
  {
    number: '01',
    id: 'yt-adf-samski',
    title: 'ADF Samski — Live Mainstage',
    subtitle: 'Urban Festival · Hasselt',
    category: 'Festivals',
    kind: 'local',
    videoSrc: '/video/yt-adf-samski.mp4',
    posterSrc: '/posters/yt-adf-samski.webp',
    durationLabel: '01:14',
    tagLabel: 'Live Mainstage',
    isLiveYouTube: false,
  },
  {
    number: '02',
    id: 'yt-rijck',
    title: 'Rijck — Live Mainstage',
    subtitle: 'Urban Festival · Hasselt',
    category: 'Festivals',
    kind: 'local',
    videoSrc: '/video/yt-rijck.mp4',
    posterSrc: '/posters/yt-rijck.webp',
    durationLabel: '01:02',
    tagLabel: 'Live Mainstage',
    isLiveYouTube: false,
  },
  {
    number: '03',
    id: 'yt-ronnie-flex',
    title: 'Ronnie Flex — Live Mainstage',
    subtitle: 'Urban Festival · Hasselt',
    category: 'Festivals',
    kind: 'local',
    videoSrc: '/video/yt-ronnie-flex.mp4',
    posterSrc: '/posters/yt-ronnie-flex.webp',
    durationLabel: '01:04',
    tagLabel: 'Live Mainstage',
    isLiveYouTube: false,
  },
  {
    number: '04',
    id: 'yt-josylvio',
    title: 'Josylvio — Live Mainstage',
    subtitle: 'Urban Festival · Hasselt',
    category: 'Festivals',
    kind: 'local',
    videoSrc: '/video/yt-josylvio.mp4',
    posterSrc: '/posters/yt-josylvio.webp',
    durationLabel: '01:04',
    tagLabel: 'Live Mainstage',
    isLiveYouTube: false,
  },

  // Stage Walkout & Commercial/Narrative Captures
  {
    number: '05',
    id: 'uf-aftermovie-opener',
    title: 'Festival Opening & Crowd Drop',
    subtitle: 'Voiceover Opener + Stage Pyro Cue',
    category: 'Festivals',
    kind: 'local',
    videoSrc: '/video/uf-aftermovie-opener.mp4',
    posterSrc: '/posters/uf-aftermovie-opener.webp',
    durationLabel: '00:32',
    tagLabel: 'Stage Opener',
  },
  {
    number: '06',
    id: 'uf-illi-walkout',
    title: 'Artist Walkout — Illi Cut',
    subtitle: 'Custom Hype Buildup & Intro Cue',
    category: 'Festivals',
    kind: 'local',
    videoSrc: '/video/uf-illi-walkout.mp4',
    posterSrc: '/posters/uf-illi-walkout.webp',
    durationLabel: '00:28',
    tagLabel: 'Artist Intro',
  },
  {
    number: '07',
    id: 'uf-kevin-walkout',
    title: 'Closing Act — Kevin Intro',
    subtitle: 'Headline Callout & Stage Drop',
    category: 'Festivals',
    kind: 'local',
    videoSrc: '/video/uf-kevin-walkout.mp4',
    posterSrc: '/posters/uf-kevin-walkout.webp',
    durationLabel: '00:34',
    tagLabel: 'Headline Intro',
  },
  {
    number: '08',
    id: 'uf-mensa-walkout',
    title: 'Artist Walkout — Mensa Cut',
    subtitle: 'Live Cue + Mainstage Entrance',
    category: 'Festivals',
    kind: 'local',
    videoSrc: '/video/uf-mensa-walkout.mp4',
    posterSrc: '/posters/uf-mensa-walkout.webp',
    durationLabel: '00:33',
    tagLabel: 'Artist Intro',
  },
  {
    number: '09',
    id: 'uf-mula-walkout',
    title: 'Artist Walkout — Mula Cut',
    subtitle: 'The Hague Intro & Beat Entry',
    category: 'Festivals',
    kind: 'local',
    videoSrc: '/video/uf-mula-walkout.mp4',
    posterSrc: '/posters/uf-mula-walkout.webp',
    durationLabel: '00:36',
    tagLabel: 'Artist Intro',
  },
  {
    number: '10',
    id: 'uf-mainstage-intro',
    title: 'Festival Stage Opener — XXL',
    subtitle: 'Mainstage Crowd Address & Kickoff',
    category: 'Festivals',
    kind: 'local',
    videoSrc: '/video/uf-mainstage-intro.mp4',
    posterSrc: '/posters/uf-mainstage-intro.webp',
    durationLabel: '00:36',
    tagLabel: 'Festival Intro',
  },
  {
    number: '11',
    id: 'brand-character-ad',
    title: 'Character Brand Commercial',
    subtitle: 'Narrative Product & Brand Spot',
    category: 'Commercials',
    kind: 'local',
    videoSrc: '/video/brand-character-ad.mp4',
    posterSrc: '/posters/brand-character-ad.webp',
    durationLabel: '00:23',
    tagLabel: 'Commercial VO',
  },
  {
    number: '12',
    id: 'work-art-monologue',
    title: 'Pressure — Spec Commercial',
    subtitle: 'Dramatic Ad Monologue',
    category: 'Commercials',
    kind: 'local',
    videoSrc: '/video/work-art-monologue.mp4',
    posterSrc: '/posters/work-art-monologue.webp',
    durationLabel: '00:36',
    tagLabel: 'Spec Commercial',
  },
  {
    number: '13',
    id: 'indie-roadtrip-story',
    title: 'Caravan Morning — Film Narration',
    subtitle: 'Dry Deadpan Narrative Read',
    category: 'Film',
    kind: 'local',
    videoSrc: '/video/indie-roadtrip-story.mp4',
    posterSrc: '/posters/indie-roadtrip-story.webp',
    durationLabel: '00:36',
    tagLabel: 'Film Narration',
  },
  {
    number: '14',
    id: 'radamanth-anime-film',
    title: 'Radamanth — Animated Short',
    subtitle: 'Low Trailer & Story Voiceover',
    category: 'Film',
    kind: 'local',
    videoSrc: '/video/radamanth-anime-film.mp4',
    posterSrc: '/posters/radamanth-anime-film.webp',
    durationLabel: '00:32',
    tagLabel: 'Animation Film',
  },
];
