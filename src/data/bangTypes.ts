// Source records are editorial only. They have no inventory, owner, payout or booking IDs.
export interface BangCard {
  id: string;
  name: string;
  address: string;
  description: string;
  en: string;
  tags: string[];
  tagsEn: string[];
  images: string[];
  source: string;
  sources?: string[];
  lat?: number;
  lng?: number;
  priceTHB?: number;
  supplier?: string;
}
