export interface WishlistItem {
  id: string;
  name: string;
  platform: string;
  distributionForm?: string;
  /** Adres okładki do wyświetlenia albo nowy obraz (data URL) z formularza */
  coverImage?: string | null;
  coverFileId?: string | null;
  coverUrl?: string | null;
  link: string;
  releaseDate?: string;
  comment?: string;
}
