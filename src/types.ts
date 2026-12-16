export type GamePriority = 'alta' | 'media' | 'bassa';
export type GameStatus = 'backlog' | 'playing' | 'completed' | 'dropped' | 'collection';
export type DurationMode = 'main' | 'extra' | 'completionist';

export interface GameItem {
  id: string;
  title: string;
  releaseYear?: number;
  mainHours: number;
  extraHours: number;
  completionistHours?: number;
  durationMode: DurationMode;
  playedHours: number;
  priority: GamePriority;
  platform: string;
  status: GameStatus;
  orderIndex: number;
  rating?: number; // 1..5 star rating on completion
  metacriticScore?: number; // 0..100 critic score
  coverUrl?: string;
  notes?: string;
  completedAt?: string;
  droppedAt?: string;
}

export type SortStrategy = 'quick_wins' | 'balanced' | 'priority';

export interface SessionBreakdown {
  sessionsCount: number;
  hoursPerSession: number;
  exactLabel: string; // e.g. "2 sessioni da 2 ore"
}

export interface PlannedGameResult {
  game: GameItem;
  remainingHours: number;
  targetHours: number;
  sessionsCount: number;
  hoursPerSession: number;
  sessionLabel: string; // e.g. "2 sessioni da 2 ore"
}

export type ProposalTone = 'blue' | 'emerald' | 'violet' | 'amber';

export interface DynamicProposal {
  id: string;
  tone: ProposalTone;
  kicker: string;
  reason: string;
  planned: PlannedGameResult;
  isRecommended?: boolean;
}

export type WeeklyFitKind = 'comfortable' | 'tight' | 'multi_week';

export interface WeeklyRecommendation {
  weeklyHours: number;
  fitKind: WeeklyFitKind;
  reason: string;
  planned: PlannedGameResult;
}

export interface ComboGameEntry {
  planned: PlannedGameResult;
  hoursPerEvening: number;
  eveningsToFinish: number;
  finishesFirst: boolean;
}

export interface ComboRecommendation {
  id: string;
  strategyLabel: string;
  eveningTotalHours: number;
  firstToFinishTitle: string;
  firstToFinishEvenings: number;
  secondToFinishTitle: string;
  totalEvenings: number;
  bothAlreadyAccepted: boolean;
  games: [ComboGameEntry, ComboGameEntry];
}

export interface BacklogPlan {
  preferredSessionHours: number;
  weeklyBudgetHours: number;
  weeklyRecommendation: WeeklyRecommendation | null;
  acceptedGames: PlannedGameResult[];
  proposals: DynamicProposal[];
  combo: ComboRecommendation | null;
  combos: ComboRecommendation[];
  recommendedNow: PlannedGameResult | null;
  orderedPlan: PlannedGameResult[];
  summary: {
    activeCount: number;
    completedCount: number;
    droppedCount: number;
    totalRemainingHours: number;
  };
}
