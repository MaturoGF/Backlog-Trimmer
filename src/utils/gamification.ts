import { GameItem } from '../types';
import { getTargetHours } from './scheduler';

export interface PlayerGamificationStats {
  level: number;
  rankTitle: string;
  totalXp: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
  levelProgressPct: number;
  completedCount: number;
  todayGames: GameItem[];
  todayXp: number;
  totalHoursCleared: number;
  averageRating: number | null;
  ratedCount: number;
}

export function isSameLocalDay(iso?: string, reference = new Date()): boolean {
  if (!iso) return false;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  return (
    d.getFullYear() === reference.getFullYear() &&
    d.getMonth() === reference.getMonth() &&
    d.getDate() === reference.getDate()
  );
}

export function isCompletedYesterday(iso?: string, reference = new Date()): boolean {
  if (!iso) return false;
  const yesterday = new Date(reference);
  yesterday.setDate(yesterday.getDate() - 1);
  return isSameLocalDay(iso, yesterday);
}

export function formatCompletionDateLabel(iso?: string): string {
  if (!iso) return 'Completato';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Completato';

  const datePart = d.toLocaleDateString('it-IT', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  const timePart = d.toLocaleTimeString('it-IT', {
    hour: '2-digit',
    minute: '2-digit',
  });

  if (isSameLocalDay(iso)) {
    return `Completato oggi alle ${timePart} · ${datePart}`;
  }
  if (isCompletedYesterday(iso)) {
    return `Completato ieri · ${datePart}`;
  }
  return `Completato il ${datePart}`;
}

export function computeGameXp(game: GameItem): number {
  const hours = getTargetHours(game);
  const baseXp = 100;
  const durationXp = Math.round(hours * 10);
  const ratingBonus = game.rating && game.rating > 0 ? 25 : 0;
  return baseXp + durationXp + ratingBonus;
}

function getRankTitle(level: number): string {
  if (level >= 15) return 'Leggenda del Backlog';
  if (level >= 10) return 'Gran Maestro';
  if (level >= 7) return 'Campione';
  if (level >= 5) return 'Veterano';
  if (level >= 3) return 'Esploratore';
  if (level >= 2) return 'Giocatore Attivo';
  return 'Recluta';
}

export function computePlayerGamification(completedGames: GameItem[]): PlayerGamificationStats {
  const completedCount = completedGames.length;
  const totalHoursCleared =
    Math.round(completedGames.reduce((sum, g) => sum + getTargetHours(g), 0) * 10) / 10;

  const todayGames = completedGames.filter((g) => isSameLocalDay(g.completedAt));
  const todayXp = todayGames.reduce((sum, g) => sum + computeGameXp(g), 0);

  const totalXp = completedGames.reduce((sum, g) => sum + computeGameXp(g), 0);

  // Clean 300 XP per level progression
  const xpPerLevel = 300;
  const level = Math.floor(totalXp / xpPerLevel) + 1;
  const xpIntoLevel = totalXp % xpPerLevel;
  const xpForNextLevel = xpPerLevel;
  const levelProgressPct = Math.min(100, Math.round((xpIntoLevel / xpForNextLevel) * 100));

  const ratedGames = completedGames.filter((g) => typeof g.rating === 'number' && g.rating > 0);
  const ratedCount = ratedGames.length;
  const averageRating =
    ratedCount > 0
      ? Math.round(
          (ratedGames.reduce((sum, g) => sum + (g.rating ?? 0), 0) / ratedCount) * 10
        ) / 10
      : null;

  return {
    level,
    rankTitle: getRankTitle(level),
    totalXp,
    xpIntoLevel,
    xpForNextLevel,
    levelProgressPct,
    completedCount,
    todayGames,
    todayXp,
    totalHoursCleared,
    averageRating,
    ratedCount,
  };
}
