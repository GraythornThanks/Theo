export interface ItemDetails {
  name: string;
  location: string;
  purchased: string | null;
  price: string;
}

export interface NoteDraft {
  text: string;
  images: string[];
  tags: string[];
  pinned: boolean;
  item: ItemDetails | null;
}

export interface QuickNote extends NoteDraft {
  id: string;
  createdAt: string;
  updatedAt: string;
  version: string;
}
