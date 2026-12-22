export type Business = {
  id: string;
  name: string;
  sector: string;
  il: string;
  ilce: string;
  mahalle: string;
  address: string;
  lat: number;
  lng: number;
  avg_rating: number | null;
  review_count: number;
};

export type Summary = {
  month_key: string;
  avg_rating: number;
  review_count: number;
  top_tags: string[];
  summary_text: string;
};

export type Review = {
  id: string;
  month_key: string;
  rating: number;
  comment: string | null;
  username: string;
  tags: string[];
};
