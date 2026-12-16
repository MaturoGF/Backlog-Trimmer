import {
  BacklogPlan,
  ComboGameEntry,
  ComboRecommendation,
  DynamicProposal,
  GameItem,
  GamePriority,
  PlannedGameResult,
  SessionBreakdown,
  SortStrategy,
  WeeklyFitKind,
  WeeklyRecommendation,
} from '../types';

export function formatHours(h: number): string {
  const rounded = Math.round(h * 10) / 10;
  return Number.isInteger(rounded) ? `${rounded}` : rounded.toString().replace('.', ',');
}

export function formatHoursLabel(h: number): string {
  const num = formatHours(h);
  return `${num} ${Math.abs(h - 1) < 0.05 ? 'ora' : 'ore'}`;
}

export function formatHoursShort(h: number): string {
  return `${formatHours(h)}h`;
}

export function getTargetHours(game: GameItem): number {
  if (game.durationMode === 'completionist') {
    return game.completionistHours ?? game.extraHours;
  }
  if (game.durationMode === 'extra') {
    return game.extraHours;
  }
  return game.mainHours;
}

export function getRemainingHours(game: GameItem): number {
  if (game.status === 'completed') return 0;
  const target = getTargetHours(game);
  return Math.max(0, Math.round((target - game.playedHours) * 10) / 10);
}

/**
 * Given remaining hours of a game and desired session length,
 * computes an intuitive breakdown like "3 sessioni da 2 ore".
 */
export function computeSessionBreakdown(
  remainingHours: number,
  preferredSessionHours: number
): SessionBreakdown {
  if (remainingHours <= 0) {
    return {
      sessionsCount: 0,
      hoursPerSession: 0,
      exactLabel: 'Completato',
    };
  }

  const safeSession = Math.max(0.5, preferredSessionHours);
  const sessionsCount = Math.max(1, Math.ceil(remainingHours / safeSession));
  const avgPerSession = Math.round((remainingHours / sessionsCount) * 10) / 10;
  const sessionWord = sessionsCount === 1 ? 'sessione' : 'sessioni';
  const exactLabel = `${sessionsCount} ${sessionWord} da ${formatHoursLabel(avgPerSession)}`;

  return {
    sessionsCount,
    hoursPerSession: avgPerSession,
    exactLabel,
  };
}

const PRIORITY_WEIGHT: Record<GamePriority, number> = {
  alta: 0,
  media: 1,
  bassa: 2,
};

export function sortGamesForPlan(games: GameItem[], strategy: SortStrategy): GameItem[] {
  const active = games.filter(
    (g) => (g.status === 'backlog' || g.status === 'playing') && getRemainingHours(g) > 0
  );

  if (strategy === 'quick_wins') {
    return [...active].sort((a, b) => {
      const diff = getRemainingHours(a) - getRemainingHours(b);
      if (Math.abs(diff) > 0.05) return diff;
      const pDiff = PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority];
      if (pDiff !== 0) return pDiff;
      return a.orderIndex - b.orderIndex;
    });
  }

  if (strategy === 'priority') {
    return [...active].sort((a, b) => {
      if (a.status === 'playing' && b.status !== 'playing') return -1;
      if (b.status === 'playing' && a.status !== 'playing') return 1;
      const pDiff = PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority];
      if (pDiff !== 0) return pDiff;
      return getRemainingHours(a) - getRemainingHours(b);
    });
  }

  // 'balanced': interleave 2 short games (<= 8h) + 1 longer game (> 8h)
  const shortGames = active
    .filter((g) => getRemainingHours(g) <= 8)
    .sort((a, b) => {
      const pDiff = PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority];
      if (pDiff !== 0) return pDiff;
      return getRemainingHours(a) - getRemainingHours(b);
    });
  const longGames = active
    .filter((g) => getRemainingHours(g) > 8)
    .sort((a, b) => {
      const pDiff = PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority];
      if (pDiff !== 0) return pDiff;
      return getRemainingHours(a) - getRemainingHours(b);
    });

  const out: GameItem[] = [];
  let s = 0;
  let l = 0;
  while (s < shortGames.length || l < longGames.length) {
    if (s < shortGames.length) out.push(shortGames[s++]);
    if (s < shortGames.length) out.push(shortGames[s++]);
    if (l < longGames.length) out.push(longGames[l++]);
  }
  return out;
}

function buildWeeklyRecommendation(
  orderedPlan: PlannedGameResult[],
  acceptedIdsSet: Set<string>,
  weeklyBudgetHours: number
): WeeklyRecommendation | null {
  const safeBudget = Math.max(1, Math.round(weeklyBudgetHours * 10) / 10);
  const pool = orderedPlan.filter((p) => !acceptedIdsSet.has(p.game.id));
  if (pool.length === 0) return null;

  const toleranceMax = Math.max(safeBudget + 1.5, Math.round(safeBudget * 1.2 * 10) / 10);
  const PRIORITY_BONUS: Record<GamePriority, number> = {
    alta: 24,
    media: 10,
    bassa: 0,
  };

  let bestItem = pool[0];
  let bestScore = -Infinity;
  let bestFitKind: WeeklyFitKind = 'multi_week';

  for (const item of pool) {
    const rem = item.remainingHours;
    const priorityScore = PRIORITY_BONUS[item.game.priority];
    const startedBonus = item.game.playedHours > 0 ? 18 : 0;

    let fitScore = 0;
    let fitKind: WeeklyFitKind = 'multi_week';

    if (rem <= safeBudget) {
      fitKind = 'comfortable';
      const ratio = rem / Math.max(0.5, safeBudget);
      const shapeScore = 35 - Math.abs(0.85 - ratio) * 35;
      fitScore = 100 + shapeScore;
    } else if (rem <= toleranceMax) {
      fitKind = 'tight';
      const over = rem - safeBudget;
      const span = Math.max(1, toleranceMax - safeBudget);
      fitScore = 82 - (over / span) * 22;
    } else {
      fitKind = 'multi_week';
      fitScore = Math.max(1, 40 - (rem - safeBudget) * 0.8);
    }

    const totalScore = fitScore + priorityScore + startedBonus;
    if (
      totalScore > bestScore ||
      (Math.abs(totalScore - bestScore) < 0.01 && rem < bestItem.remainingHours)
    ) {
      bestScore = totalScore;
      bestItem = item;
      bestFitKind = fitKind;
    }
  }

  const rem = bestItem.remainingHours;
  let reason = '';
  if (bestFitKind === 'comfortable') {
    const buffer = Math.round((safeBudget - rem) * 10) / 10;
    reason =
      buffer >= 1
        ? `Richiede ${formatHoursLabel(rem)}: lo finisci agevolmente nelle tue ${formatHoursLabel(safeBudget)} libere con ${formatHoursLabel(buffer)} di margine.`
        : `Richiede ${formatHoursLabel(rem)}: combacia perfettamente con le tue ${formatHoursLabel(safeBudget)} libere questa settimana.`;
  } else if (bestFitKind === 'tight') {
    reason = `Richiede ${formatHoursLabel(rem)}, poco più delle tue ${formatHoursLabel(safeBudget)} settimanali: ideale per chiuderlo o portarlo quasi al finale.`;
  } else {
    reason = `Richiede ${formatHoursLabel(rem)}: è il titolo più indicato da iniziare subito con le tue ${formatHoursLabel(safeBudget)} libere.`;
  }

  return {
    weeklyHours: safeBudget,
    fitKind: bestFitKind,
    reason,
    planned: bestItem,
  };
}

function buildDynamicProposals(
  orderedPlan: PlannedGameResult[],
  acceptedIdsSet: Set<string>,
  weeklyBudgetHours: number,
  recommendedGameId?: string | null
): DynamicProposal[] {
  const pool = orderedPlan.filter((p) => !acceptedIdsSet.has(p.game.id));
  if (pool.length === 0) return [];

  const pickedIds = new Set<string>();
  const proposals: DynamicProposal[] = [];

  const pushProposal = (
    item: PlannedGameResult | undefined,
    tone: DynamicProposal['tone'],
    kicker: string,
    reason: string
  ) => {
    if (!item || pickedIds.has(item.game.id)) return;
    pickedIds.add(item.game.id);
    const isRec = item.game.id === recommendedGameId;
    proposals.push({
      id: item.game.id,
      tone,
      kicker,
      reason,
      planned: item,
      isRecommended: isRec,
    });
  };

  const remaining = () => pool.filter((p) => !pickedIds.has(p.game.id));

  // 1. Più rapido (meno ore per finirlo)
  const quickPick = [...pool].sort((a, b) => a.remainingHours - b.remainingHours)[0];
  if (quickPick) {
    pushProposal(
      quickPick,
      'emerald',
      'Più rapido',
      `Solo ${formatHoursLabel(quickPick.remainingHours)} rimanenti: il modo più veloce per chiudere un titolo.`
    );
  }

  // 2. Più sessioni (campagna con più sessioni)
  const mostSessionsPick = [...remaining()].sort((a, b) => {
    const sDiff = b.sessionsCount - a.sessionsCount;
    if (sDiff !== 0) return sDiff;
    return b.remainingHours - a.remainingHours;
  })[0];
  if (mostSessionsPick) {
    pushProposal(
      mostSessionsPick,
      'amber',
      'Più sessioni',
      `Richiede ${mostSessionsPick.sessionsCount} ${
        mostSessionsPick.sessionsCount === 1 ? 'sessione' : 'sessioni'
      } (${formatHoursLabel(mostSessionsPick.remainingHours)}): perfetto per una storia di lungo respiro.`
    );
  }

  // 3. Voto più alto (Metacritic / valutazione)
  const bestRatedPick = [...remaining()].sort((a, b) => {
    const scoreA = a.game.metacriticScore ?? (a.game.rating ? a.game.rating * 18 : -1);
    const scoreB = b.game.metacriticScore ?? (b.game.rating ? b.game.rating * 18 : -1);
    if (scoreB !== scoreA) return scoreB - scoreA;
    const pDiff = PRIORITY_WEIGHT[a.game.priority] - PRIORITY_WEIGHT[b.game.priority];
    if (pDiff !== 0) return pDiff;
    return a.remainingHours - b.remainingHours;
  })[0];
  if (bestRatedPick) {
    const mc = bestRatedPick.game.metacriticScore;
    pushProposal(
      bestRatedPick,
      'blue',
      'Voto più alto',
      mc
        ? `Metacritic ${mc}/100: uno dei titoli più acclamati nel tuo backlog (${formatHoursLabel(bestRatedPick.remainingHours)}).`
        : `Titolo di spicco con priorità ${bestRatedPick.game.priority} (${bestRatedPick.sessionLabel}).`
    );
  }

  // 4. Ideale questa settimana (match sul budget settimanale)
  const weeklyPick =
    remaining().find((p) => p.game.id === recommendedGameId) ??
    [...remaining()].sort((a, b) => {
      const aFits = a.remainingHours <= weeklyBudgetHours ? 0 : 1;
      const bFits = b.remainingHours <= weeklyBudgetHours ? 0 : 1;
      if (aFits !== bFits) return aFits - bFits;
      return Math.abs(weeklyBudgetHours - a.remainingHours) - Math.abs(weeklyBudgetHours - b.remainingHours);
    })[0];
  if (weeklyPick) {
    pushProposal(
      weeklyPick,
      'emerald',
      'Ideale questa settimana',
      weeklyPick.remainingHours <= weeklyBudgetHours
        ? `Si chiude in ${formatHoursLabel(weeklyPick.remainingHours)}: entra comodamente nelle tue ${formatHoursLabel(weeklyBudgetHours)} libere.`
        : `In ${formatHoursLabel(weeklyPick.remainingHours)} sfrutti al meglio le tue ${formatHoursLabel(weeklyBudgetHours)} settimanali.`
    );
  }

  // 5. Alta priorità
  const priorityPick = [...remaining()].sort((a, b) => {
    const pDiff = PRIORITY_WEIGHT[a.game.priority] - PRIORITY_WEIGHT[b.game.priority];
    if (pDiff !== 0) return pDiff;
    return a.remainingHours - b.remainingHours;
  })[0];
  if (priorityPick) {
    pushProposal(
      priorityPick,
      'blue',
      priorityPick.game.priority === 'alta' ? 'Alta priorità' : 'Priorità mirata',
      `Priorità ${priorityPick.game.priority}, stimato in ${priorityPick.sessionLabel}.`
    );
  }

  // 6. Quasi finito / Poche sessioni
  const startedOrShortSessionsPick = [...remaining()].sort((a, b) => {
    const aPct = a.game.playedHours / Math.max(0.5, a.targetHours);
    const bPct = b.game.playedHours / Math.max(0.5, b.targetHours);
    if (aPct > 0 || bPct > 0) return bPct - aPct;
    return a.sessionsCount - b.sessionsCount;
  })[0];
  if (startedOrShortSessionsPick) {
    const pct = Math.round(
      (startedOrShortSessionsPick.game.playedHours /
        Math.max(0.5, startedOrShortSessionsPick.targetHours)) *
        100
    );
    pushProposal(
      startedOrShortSessionsPick,
      'violet',
      pct > 0 ? 'Già iniziato' : 'Poche sessioni',
      pct > 0
        ? `Sei già al ${pct}%: ti mancano solo ${formatHoursLabel(startedOrShortSessionsPick.remainingHours)}.`
        : `Lo completi in appena ${startedOrShortSessionsPick.sessionsCount} ${
            startedOrShortSessionsPick.sessionsCount === 1 ? 'sessione' : 'sessioni'
          }.`
    );
  }

  // 7. Miglior rapporto qualità / durata
  const valuePick = [...remaining()].sort((a, b) => {
    const aScore = (a.game.metacriticScore ?? 78) / Math.max(1.5, Math.sqrt(a.remainingHours));
    const bScore = (b.game.metacriticScore ?? 78) / Math.max(1.5, Math.sqrt(b.remainingHours));
    return bScore - aScore;
  })[0];
  if (valuePick) {
    const mc = valuePick.game.metacriticScore;
    pushProposal(
      valuePick,
      'emerald',
      'Massima resa',
      mc
        ? `Metacritic ${mc} in sole ${formatHoursLabel(valuePick.remainingHours)}: qualità altissima in poco tempo.`
        : `Ottimo equilibrio tra qualità e tempo richiesto (${formatHoursLabel(valuePick.remainingHours)}).`
    );
  }

  // 8. Durata equilibrata (~10h sweet spot)
  const balancedLengthPick = [...remaining()].sort(
    (a, b) => Math.abs(a.remainingHours - 10) - Math.abs(b.remainingHours - 10)
  )[0];
  if (balancedLengthPick) {
    pushProposal(
      balancedLengthPick,
      'violet',
      'Durata equilibrata',
      `Campagna compatta da ${formatHoursLabel(balancedLengthPick.remainingHours)} (${balancedLengthPick.sessionLabel}).`
    );
  }

  // 9. Grande maratona
  const marathonPick = [...remaining()].sort((a, b) => b.remainingHours - a.remainingHours)[0];
  if (marathonPick) {
    pushProposal(
      marathonPick,
      'amber',
      'Grande maratona',
      `L'avventura più ampia: ${formatHoursLabel(marathonPick.remainingHours)} divise in ${marathonPick.sessionsCount} sessioni.`
    );
  }

  // 10. In attesa da più tempo (orderIndex)
  const oldestPick = [...remaining()].sort((a, b) => a.game.orderIndex - b.game.orderIndex)[0];
  if (oldestPick) {
    pushProposal(
      oldestPick,
      'blue',
      'In attesa in lista',
      `Uno dei primi titoli salvati nel backlog: ${formatHoursLabel(oldestPick.remainingHours)} per completarlo.`
    );
  }

  // Ensure at least 8 (up to 10) whenever enough games remain in pool
  const targetCount = Math.min(pool.length, 10);
  for (const extra of remaining()) {
    if (proposals.length >= targetCount) break;
    const kicker =
      extra.remainingHours <= 5
        ? 'Esperienza breve'
        : extra.remainingHours <= 12
          ? 'Ritmo medio'
          : 'Campagna lunga';
    pushProposal(
      extra,
      extra.remainingHours <= 6 ? 'emerald' : extra.remainingHours <= 15 ? 'violet' : 'amber',
      kicker,
      `Stimato in ${extra.sessionLabel} (${formatHoursLabel(extra.remainingHours)} rimaste).`
    );
  }

  return proposals;
}

function buildComboEntry(
  id: string,
  strategyLabel: string,
  firstPick: PlannedGameResult,
  secondPick: PlannedGameResult,
  acceptedSet: Set<string>,
  preferredSessionHours: number
): ComboRecommendation {
  const [longGame, shortGame] =
    firstPick.remainingHours >= secondPick.remainingHours
      ? [firstPick, secondPick]
      : [secondPick, firstPick];

  const eveningTotalHours = Math.max(1, preferredSessionHours);

  let shortShare = 0.5;
  let longShare = 0.5;

  if (eveningTotalHours >= 2.5) {
    shortShare = Math.max(1, Math.round(eveningTotalHours * 0.35 * 2) / 2);
    longShare = Math.round((eveningTotalHours - shortShare) * 10) / 10;
    if (
      Math.ceil(shortGame.remainingHours / shortShare) >=
      Math.ceil(longGame.remainingHours / longShare)
    ) {
      shortShare = Math.round(eveningTotalHours * 0.5 * 2) / 2;
      longShare = Math.round((eveningTotalHours - shortShare) * 10) / 10;
    }
  } else if (eveningTotalHours >= 2) {
    shortShare = 1;
    longShare = Math.round((eveningTotalHours - 1) * 10) / 10;
  } else if (eveningTotalHours >= 1.5) {
    if (shortGame.remainingHours / 0.5 < longGame.remainingHours / 1) {
      shortShare = 0.5;
      longShare = 1;
    } else {
      shortShare = 1;
      longShare = 0.5;
    }
  } else {
    shortShare = 0.5;
    longShare = 0.5;
  }

  let remLong = longGame.remainingHours;
  let remShort = shortGame.remainingHours;
  let evenings = 0;
  let longFinishEvening = 0;
  let shortFinishEvening = 0;

  while ((remLong > 0.01 || remShort > 0.01) && evenings < 500) {
    evenings += 1;
    if (remLong > 0.01 && remShort > 0.01) {
      const playShort = Math.min(remShort, shortShare);
      const leftoverAfterShort = Math.max(0, eveningTotalHours - playShort);
      const playLong = Math.min(
        remLong,
        Math.max(longShare, leftoverAfterShort >= longShare ? longShare : leftoverAfterShort)
      );
      const actualLong = Math.min(
        remLong,
        playShort < shortShare ? eveningTotalHours - playShort : playLong
      );

      remShort = Math.max(0, Math.round((remShort - playShort) * 10) / 10);
      remLong = Math.max(0, Math.round((remLong - actualLong) * 10) / 10);

      if (remShort <= 0.01 && shortFinishEvening === 0) shortFinishEvening = evenings;
      if (remLong <= 0.01 && longFinishEvening === 0) longFinishEvening = evenings;
    } else if (remShort > 0.01) {
      remShort = Math.max(0, Math.round((remShort - eveningTotalHours) * 10) / 10);
      if (remShort <= 0.01 && shortFinishEvening === 0) shortFinishEvening = evenings;
    } else {
      remLong = Math.max(0, Math.round((remLong - eveningTotalHours) * 10) / 10);
      if (remLong <= 0.01 && longFinishEvening === 0) longFinishEvening = evenings;
    }
  }

  const shortFirst = shortFinishEvening <= longFinishEvening;
  const firstEntry: ComboGameEntry = {
    planned: shortGame,
    hoursPerEvening: shortShare,
    eveningsToFinish: shortFinishEvening,
    finishesFirst: shortFirst,
  };
  const secondEntry: ComboGameEntry = {
    planned: longGame,
    hoursPerEvening: longShare,
    eveningsToFinish: longFinishEvening,
    finishesFirst: !shortFirst,
  };

  const firstToFinish = shortFirst ? firstEntry : secondEntry;
  const secondToFinish = shortFirst ? secondEntry : firstEntry;

  return {
    id,
    strategyLabel,
    eveningTotalHours,
    firstToFinishTitle: firstToFinish.planned.game.title,
    firstToFinishEvenings: firstToFinish.eveningsToFinish,
    secondToFinishTitle: secondToFinish.planned.game.title,
    totalEvenings: Math.max(longFinishEvening, shortFinishEvening),
    bothAlreadyAccepted:
      acceptedSet.has(firstGameId(firstEntry)) && acceptedSet.has(firstGameId(secondEntry)),
    games: [secondEntry, firstEntry],
  };
}

function firstGameId(entry: ComboGameEntry): string {
  return entry.planned.game.id;
}

function buildComboRecommendations(
  orderedPlan: PlannedGameResult[],
  acceptedGames: PlannedGameResult[],
  preferredSessionHours: number,
  weeklyBudgetHours: number
): ComboRecommendation[] {
  if (orderedPlan.length < 2) return [];

  const acceptedSet = new Set(acceptedGames.map((a) => a.game.id));
  const seenPairKeys = new Set<string>();
  const combos: ComboRecommendation[] = [];

  const tryAddCombo = (
    strategyLabel: string,
    a: PlannedGameResult | undefined,
    b: PlannedGameResult | undefined
  ) => {
    if (!a || !b || a.game.id === b.game.id) return;
    const key = [a.game.id, b.game.id].sort().join('::');
    if (seenPairKeys.has(key)) return;
    seenPairKeys.add(key);
    combos.push(
      buildComboEntry(
        `combo-${key}`,
        strategyLabel,
        a,
        b,
        acceptedSet,
        preferredSessionHours
      )
    );
  };

  const byPriorityShort = [...orderedPlan]
    .filter((p) => p.remainingHours <= 8)
    .sort((a, b) => {
      const pDiff = PRIORITY_WEIGHT[a.game.priority] - PRIORITY_WEIGHT[b.game.priority];
      if (pDiff !== 0) return pDiff;
      return a.remainingHours - b.remainingHours;
    });

  const byPriorityLong = [...orderedPlan]
    .filter((p) => p.remainingHours > 8)
    .sort((a, b) => {
      const pDiff = PRIORITY_WEIGHT[a.game.priority] - PRIORITY_WEIGHT[b.game.priority];
      if (pDiff !== 0) return pDiff;
      return a.remainingHours - b.remainingHours;
    });

  // 1. Active session pair (if user already has 1 or 2 games active)
  if (acceptedGames.length >= 2) {
    tryAddCombo('Sessione attiva', acceptedGames[0], acceptedGames[1]);
  } else if (acceptedGames.length === 1) {
    const active = acceptedGames[0];
    const partner =
      active.remainingHours > 8
        ? byPriorityShort.find((p) => p.game.id !== active.game.id)
        : byPriorityLong.find((p) => p.game.id !== active.game.id);
    tryAddCombo(
      'Completa la tua sessione',
      active,
      partner ?? orderedPlan.find((p) => p.game.id !== active.game.id)
    );
  }

  // 2. Principale + Rapido (Alta priorità lungo + corto veloce)
  tryAddCombo('Principale + Rapido', byPriorityLong[0], byPriorityShort[0]);

  // 3. Doppio Sprint (2 giochi brevi per sfoltire velocemente)
  const sprintPool = [...orderedPlan].sort((a, b) => a.remainingHours - b.remainingHours);
  if (sprintPool.length >= 2 && sprintPool[1].remainingHours <= 10) {
    tryAddCombo('Doppio sprint', sprintPool[0], sprintPool[1]);
  }

  // 4. Top Metacritic (Qualità massima alternata)
  const ratedDesc = [...orderedPlan].sort((a, b) => {
    const sa = a.game.metacriticScore ?? 75;
    const sb = b.game.metacriticScore ?? 75;
    return sb - sa;
  });
  const topRatedMain = ratedDesc.find((p) => p.remainingHours > 8) ?? ratedDesc[0];
  const topRatedAlt =
    ratedDesc.find((p) => p.game.id !== topRatedMain?.game.id && p.remainingHours <= 10) ??
    ratedDesc.find((p) => p.game.id !== topRatedMain?.game.id);
  tryAddCombo('Top Metacritic', topRatedMain, topRatedAlt);

  // 5. Settimana su misura (combinazione che sfrutta il budget settimanale)
  const fitWeekly =
    orderedPlan.find((p) => p.remainingHours <= weeklyBudgetHours && p.remainingHours >= 3) ??
    sprintPool[0];
  const companionWeekly =
    byPriorityLong.find((p) => p.game.id !== fitWeekly?.game.id) ??
    orderedPlan.find((p) => p.game.id !== fitWeekly?.game.id);
  tryAddCombo('Settimana su misura', fitWeekly, companionWeekly);

  // 6. Maratona + Pausa leggera
  const longest = [...orderedPlan].sort((a, b) => b.remainingHours - a.remainingHours)[0];
  const shortest = sprintPool.find((p) => p.game.id !== longest?.game.id);
  tryAddCombo('Maratona + Pausa breve', longest, shortest);

  // 7. Extra complementary pairs up to 6 combos total
  for (let i = 0; i < byPriorityLong.length && combos.length < 6; i += 1) {
    for (let j = 0; j < byPriorityShort.length && combos.length < 6; j += 1) {
      tryAddCombo('Abbinamento bilanciato', byPriorityLong[i], byPriorityShort[j]);
    }
  }

  // Fallback if few games (< 2 combos)
  if (combos.length === 0 && orderedPlan.length >= 2) {
    tryAddCombo('Coppia consigliata', orderedPlan[0], orderedPlan[1]);
  }

  return combos.slice(0, 6);
}

export function generateBacklogPlan(
  games: GameItem[],
  preferredSessionHours: number,
  strategy: SortStrategy,
  acceptedGameIds: string[] = [],
  _comboVariantIndex = 0,
  weeklyBudgetHours = 8
): BacklogPlan {
  const acceptedSet = new Set(acceptedGameIds);
  let ordered = sortGamesForPlan(games, strategy);

  if (acceptedGameIds.length > 0) {
    const acceptedOrdered: GameItem[] = [];
    for (const id of acceptedGameIds) {
      const found = ordered.find((g) => g.id === id);
      if (found) acceptedOrdered.push(found);
    }
    const restOrdered = ordered.filter((g) => !acceptedSet.has(g.id));
    ordered = [...acceptedOrdered, ...restOrdered];
  }

  const orderedPlan: PlannedGameResult[] = ordered.map((game) => {
    const rem = getRemainingHours(game);
    const target = getTargetHours(game);
    const bd = computeSessionBreakdown(rem, preferredSessionHours);

    return {
      game,
      remainingHours: rem,
      targetHours: target,
      sessionsCount: bd.sessionsCount,
      hoursPerSession: bd.hoursPerSession,
      sessionLabel: bd.exactLabel,
    };
  });

  const acceptedGames = orderedPlan.filter((item) => acceptedSet.has(item.game.id));
  const weeklyRecommendation = buildWeeklyRecommendation(
    orderedPlan,
    acceptedSet,
    weeklyBudgetHours
  );
  const proposals = buildDynamicProposals(
    orderedPlan,
    acceptedSet,
    weeklyBudgetHours,
    weeklyRecommendation?.planned.game.id ?? null
  );
  const combos = buildComboRecommendations(
    orderedPlan,
    acceptedGames,
    preferredSessionHours,
    weeklyBudgetHours
  );
  const combo = combos[0] ?? null;
  const recommendedNow =
    acceptedGames[0] ?? weeklyRecommendation?.planned ?? proposals[0]?.planned ?? orderedPlan[0] ?? null;

  const totalRemainingHours = orderedPlan.reduce((s, i) => s + i.remainingHours, 0);
  const completedCount = games.filter(
    (g) =>
      g.status === 'completed' ||
      ((g.status === 'backlog' || g.status === 'playing') && getRemainingHours(g) <= 0)
  ).length;
  const droppedCount = games.filter((g) => g.status === 'dropped').length;

  return {
    preferredSessionHours,
    weeklyBudgetHours: Math.max(1, Math.round(weeklyBudgetHours * 10) / 10),
    weeklyRecommendation,
    acceptedGames,
    proposals,
    combo,
    combos,
    recommendedNow,
    orderedPlan,
    summary: {
      activeCount: orderedPlan.length,
      completedCount,
      droppedCount,
      totalRemainingHours: Math.round(totalRemainingHours * 10) / 10,
    },
  };
}
