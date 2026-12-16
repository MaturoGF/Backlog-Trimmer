import React, { useEffect, useState } from 'react';
import { GameItem } from '../types';
import {
  GamingControllerIcon,
  GamingDropIcon,
  GamingTrophyIcon,
} from './GamingIcons';

interface GameCoverArtProps {
  game: Pick<GameItem, 'id' | 'title' | 'platform' | 'coverUrl'>;
  variant?: 'default' | 'completed' | 'dropped';
  className?: string;
  imageClassName?: string;
  dense?: boolean;
  showFallbackText?: boolean;
}

export const GameCoverArt: React.FC<GameCoverArtProps> = ({
  game,
  variant = 'default',
  className = '',
  imageClassName = '',
  dense = false,
  showFallbackText = false,
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [game.coverUrl]);

  const showImage = Boolean(game.coverUrl && !failed);

  return (
    <div
      className={`aspect-[2/3] shrink-0 overflow-hidden theme-radius-small border theme-border bg-black/50 flex items-center justify-center ${className}`}
    >
      {showImage ? (
        <img
          src={game.coverUrl}
          alt={game.title}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={`w-full h-full object-cover ${imageClassName}`}
        />
      ) : (
        <div
          className={`w-full h-full relative flex flex-col items-center justify-center ${
            dense ? 'p-1.5' : 'p-2.5'
          } text-center select-none overflow-hidden`}
          style={{
            backgroundImage:
              'radial-gradient(circle at 50% 24%, var(--app-accent-soft), transparent 68%), linear-gradient(160deg, rgba(25, 29, 38, 0.96) 0%, rgba(10, 12, 18, 0.99) 100%)',
          }}
        >
          <div
            aria-hidden="true"
            className="absolute inset-0 opacity-20"
            style={{
              backgroundImage:
                'repeating-linear-gradient(135deg, rgba(255,255,255,0.08) 0px, rgba(255,255,255,0.08) 1px, transparent 1px, transparent 14px)',
            }}
          />
          <div className="relative z-10 flex flex-col items-center justify-center gap-1.5">
            {variant === 'completed' ? (
              <GamingTrophyIcon className={dense ? 'w-4 h-4 theme-accent' : 'w-5 h-5 theme-accent'} />
            ) : variant === 'dropped' ? (
              <GamingDropIcon className={dense ? 'w-4 h-4 text-rose-400' : 'w-5 h-5 text-rose-400'} />
            ) : (
              <GamingControllerIcon className={dense ? 'w-4 h-4 theme-accent' : 'w-5 h-5 theme-accent'} />
            )}
            {showFallbackText && (
              <>
                <p
                  className={`font-display font-bold uppercase tracking-wider text-white leading-tight ${
                    dense ? 'text-[10px] line-clamp-2' : 'text-[11px] line-clamp-3'
                  }`}
                >
                  {game.title}
                </p>
                {!dense && (
                  <p className="text-[10px] font-medium text-zinc-400 line-clamp-1">
                    {game.platform || 'Console / PC'}
                  </p>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
