import { GameItem, GamePriority } from '../types';
import { getRemainingHours, getTargetHours } from './scheduler';

export type BacklogStatusFilter = 'active' | 'playing' | 'completed' | 'all';

export type GameListSort =
  | 'default'
  | 'title_asc'
  | 'title_desc'
  | 'hours_asc'
  | 'hours_desc'
  | 'priority_desc'
  | 'metacritic_desc';

export const PRIORITY_WEIGHT: Record<GamePriority, number> = {
  alta: 3,
  media: 2,
  bassa: 1,
};

export const SORT_OPTIONS: Array<{ id: GameListSort; label: string }> = [
  { id: 'default', label: 'Predefinito' },
  { id: 'title_asc', label: 'Alfabetico (A–Z)' },
  { id: 'title_desc', label: 'Alfabetico (Z–A)' },
  { id: 'hours_asc', label: 'Ore (meno → più)' },
  { id: 'hours_desc', label: 'Ore (più → meno)' },
  { id: 'priority_desc', label: 'Priorità (Alta → Bassa)' },
  { id: 'metacritic_desc', label: 'Voto Metacritic' },
];

export const SORT_LABEL_MAP: Record<GameListSort, string> = {
  default: 'Predefinito',
  title_asc: 'A–Z',
  title_desc: 'Z–A',
  hours_asc: 'Ore ↑',
  hours_desc: 'Ore ↓',
  priority_desc: 'Priorità ↓',
  metacritic_desc: 'Metacritic ↓',
};

function getSortableHours(game: GameItem): number {
  if (game.status === 'completed' || game.status === 'dropped') {
    return getTargetHours(game);
  }
  return getRemainingHours(game);
}

export function sortGameList(list: GameItem[], sortBy: GameListSort): GameItem[] {
  if (sortBy === 'default') return list;

  const copy = [...list];
  copy.sort((a, b) => {
    switch (sortBy) {
      case 'title_asc':
        return a.title.localeCompare(b.title, 'it', { sensitivity: 'base' });
      case 'title_desc':
        return b.title.localeCompare(a.title, 'it', { sensitivity: 'base' });
      case 'hours_asc': {
        const diff = getSortableHours(a) - getSortableHours(b);
        return diff !== 0 ? diff : a.title.localeCompare(b.title, 'it', { sensitivity: 'base' });
      }
      case 'hours_desc': {
        const diff = getSortableHours(b) - getSortableHours(a);
        return diff !== 0 ? diff : a.title.localeCompare(b.title, 'it', { sensitivity: 'base' });
      }
      case 'priority_desc': {
        const diff = PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
        return diff !== 0 ? diff : a.orderIndex - b.orderIndex;
      }
      case 'metacritic_desc': {
        const scoreA = typeof a.metacriticScore === 'number' ? a.metacriticScore : -1;
        const scoreB = typeof b.metacriticScore === 'number' ? b.metacriticScore : -1;
        const diff = scoreB - scoreA;
        return diff !== 0 ? diff : a.title.localeCompare(b.title, 'it', { sensitivity: 'base' });
      }
      default:
        return 0;
    }
  });
  return copy;
}
