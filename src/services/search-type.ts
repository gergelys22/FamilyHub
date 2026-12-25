export type SearchEntityType =
  | 'memories'
  | 'recipes'
  | 'community_posts'
  | 'documents'
  | 'events';

export interface SearchResult {
  id: string;
  entity_id: string;
  entity_type: SearchEntityType;
  title: string;
  content: string;
  created_at: string;
  score: number;
}

export interface SearchRequest {
  query: string;
  types?: SearchEntityType[];
  limit?: number;
}

export interface SearchResponse {
  query: string;
  results: SearchResult[];
  total: number;
}
