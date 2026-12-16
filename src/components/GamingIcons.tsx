import React from 'react';

export interface GamingIconProps {
  className?: string;
  filled?: boolean;
}

/** Cyber Gamepad HUD icon (Adesso / Active Play) */
export const GamingControllerIcon: React.FC<GamingIconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M5.5 7.5H18.5L21 10.5L22 17.5C22.2 19 20.8 20 19.4 19.3L16.2 17.5H7.8L4.6 19.3C3.2 20 1.8 19 2 17.5L3 10.5L5.5 7.5Z"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinejoin="round"
    />
    {/* D-pad */}
    <path
      d="M7.5 11V14.5M5.75 12.75H9.25"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="square"
    />
    {/* Face buttons */}
    <circle cx="16.5" cy="11.4" r="1" fill="currentColor" />
    <circle cx="18.3" cy="13.1" r="1" fill="currentColor" />
    <circle cx="16.5" cy="14.8" r="1" fill="currentColor" />
    <circle cx="14.7" cy="13.1" r="1" fill="currentColor" />
    {/* Guide bar */}
    <path d="M11 10H13" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" />
  </svg>
);

/** Chamfered Game Cartridge Stack / Quest Library icon (Backlog) */
export const GamingLibraryIcon: React.FC<GamingIconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M4 5.5L6 3.5H18L20 5.5V9.5H4V5.5Z"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinejoin="round"
    />
    <path
      d="M3.5 11.5H20.5V15.5H3.5V11.5Z"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinejoin="round"
    />
    <path
      d="M4 17.5H20V19.5L18.5 21H5.5L4 19.5V17.5Z"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinejoin="round"
    />
    <path d="M8 6.5H16" stroke="currentColor" strokeWidth="1.7" strokeLinecap="square" />
    <circle cx="17.2" cy="13.5" r="0.9" fill="currentColor" />
    <path d="M7 13.5H12" stroke="currentColor" strokeWidth="1.7" strokeLinecap="square" />
  </svg>
);

/** Championship / Platinum Crown Trophy icon (Completati) */
export const GamingTrophyIcon: React.FC<GamingIconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M7 4H17V10.5C17 13.3 14.8 15.5 12 15.5C9.2 15.5 7 13.3 7 10.5V4Z"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinejoin="round"
    />
    <path
      d="M7 6H4L3 8.5L4.8 11.5H7"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
    <path
      d="M17 6H20L21 8.5L19.2 11.5H17"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
    <path d="M12 15.5V19" stroke="currentColor" strokeWidth="1.9" />
    <path d="M8 20.5L9.5 19H14.5L16 20.5H8Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    <path d="M12 7L12.9 8.9L15 9.2L13.5 10.6L13.9 12.6L12 11.6L10.1 12.6L10.5 10.6L9 9.2L11.1 8.9L12 7Z" fill="currentColor" />
  </svg>
);

/** Tactical Hex-Nut HUD Gear icon (Impostazioni) */
export const GamingSettingsIcon: React.FC<GamingIconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M10.2 3H13.8L14.7 5.3L16.9 6.2L19.2 5.3L21 7.8L19.6 9.8V14.2L21 16.2L19.2 18.7L16.9 17.8L14.7 18.7L13.8 21H10.2L9.3 18.7L7.1 17.8L4.8 18.7L3 16.2L4.4 14.2V9.8L3 7.8L4.8 5.3L7.1 6.2L9.3 5.3L10.2 3Z"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
    <polygon
      points="12,8.5 15,10.25 15,13.75 12,15.5 9,13.75 9,10.25"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
    <circle cx="12" cy="12" r="1.2" fill="currentColor" />
  </svg>
);

/** Crosshair HUD Plus icon (FAB / Add) */
export const GamingPlusIcon: React.FC<GamingIconProps> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M12 4.5V19.5M4.5 12H19.5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="square" />
    <path d="M3 7V3H7M17 3H21V7M21 17V21H17M7 21H3V17" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" opacity="0.7" />
  </svg>
);

/** Energy Slash Play Trigger icon (Gioca / Avvia) */
export const GamingPlayTriggerIcon: React.FC<GamingIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M7 4.5L20 12L7 19.5L9.5 12L7 4.5Z"
      fill="currentColor"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    <path d="M3.5 8.5L5.5 12L3.5 15.5" stroke="currentColor" strokeWidth="2" strokeLinecap="square" />
  </svg>
);

/** Crossed Combo Blades icon (Abbinamento rapido per alternare) */
export const GamingComboBladesIcon: React.FC<GamingIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M14.5 3.5L20.5 3.5L20.5 9.5L10.5 19.5L4.5 13.5L14.5 3.5Z"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
    <path d="M4 20L7.5 16.5M3.5 15.5L8.5 20.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="square" />
    <path d="M5 4L9.5 8.5M15.5 14.5L20 19M19.5 15.5L15.5 19.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" />
  </svg>
);

/** Quest Chronometer HUD icon (Piano settimanale) */
export const GamingQuestTimerIcon: React.FC<GamingIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <polygon
      points="7.5,3 16.5,3 21,7.5 21,16.5 16.5,21 7.5,21 3,16.5 3,7.5"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinejoin="round"
    />
    <path d="M12 7V12.5L16 14.5" stroke="currentColor" strokeWidth="2" strokeLinecap="square" />
    <path d="M9.5 1.5H14.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" />
  </svg>
);

/** Rank Crest / Rating Star icon (Consigliato / Voto stelle) */
export const GamingRankStarIcon: React.FC<GamingIconProps> = ({
  className = 'w-4 h-4',
  filled = true,
}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <polygon
      points="12,2.5 14.9,8.5 21.5,9.4 16.7,14 17.9,20.5 12,17.4 6.1,20.5 7.3,14 2.5,9.4 9.1,8.5"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
  </svg>
);

/** Beveled HUD Clock / Hours icon (Ore) */
export const GamingChronoIcon: React.FC<GamingIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <polygon
      points="8,3 16,3 21,8 21,16 16,21 8,21 3,16 3,8"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinejoin="round"
    />
    <path d="M12 7.5V12.2L15.2 14" stroke="currentColor" strokeWidth="1.9" strokeLinecap="square" />
  </svg>
);

/** Shield Check Crest icon (Finito / Completato) */
export const GamingQuestDoneIcon: React.FC<GamingIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M12 2.5L20 5.5V12C20 16.8 16.5 20.1 12 21.5C7.5 20.1 4 16.8 4 12V5.5L12 2.5Z"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinejoin="round"
    />
    <path
      d="M8.5 12.2L11 14.7L16 9.5"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="square"
      strokeLinejoin="miter"
    />
  </svg>
);

/** Angular Esports Streak Flame icon */
export const GamingStreakFlameIcon: React.FC<GamingIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M12.5 2.5L15 8.5L18.5 7L19.5 13.5C19.5 18 16.2 21.5 12 21.5C7.8 21.5 4.5 18 4.5 13.5L6.5 8.5L9.5 10.5L12.5 2.5Z"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinejoin="round"
    />
    <path
      d="M12 13L14 16.5L12 19L10 16.5L12 13Z"
      fill="currentColor"
    />
  </svg>
);

/** HUD Tactical Reticle Search icon */
export const GamingRadarSearchIcon: React.FC<GamingIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <polygon
      points="8,3 14,3 18,7 18,13 14,17 8,17 4,13 4,7"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinejoin="round"
    />
    <path d="M15.8 15.8L20.5 20.5" stroke="currentColor" strokeWidth="2.1" strokeLinecap="square" />
    <circle cx="11" cy="10" r="1.4" fill="currentColor" />
  </svg>
);

/** Cyber Prism Core icon (Temi / Aspetto) */
export const GamingThemeCoreIcon: React.FC<GamingIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <polygon
      points="12,2.5 20.5,7.5 20.5,16.5 12,21.5 3.5,16.5 3.5,7.5"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinejoin="round"
    />
    <polygon
      points="12,7 16.5,12 12,17 7.5,12"
      fill="currentColor"
      opacity="0.9"
    />
  </svg>
);

/** Beveled Handheld / Android Device icon */
export const GamingDeviceIcon: React.FC<GamingIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M7 2.5H17L18.5 4V20L17 21.5H7L5.5 20V4L7 2.5Z"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinejoin="round"
    />
    <path d="M10 5.5H14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" />
    <path d="M10.5 18.5H13.5" stroke="currentColor" strokeWidth="2" strokeLinecap="square" />
  </svg>
);

/** HUD Ping Beacon icon (Notifiche) */
export const GamingAlertBellIcon: React.FC<GamingIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M12 3.5L17.5 6.5V13.5L20 17H4L6.5 13.5V6.5L12 3.5Z"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinejoin="round"
    />
    <path d="M9.5 17.5C9.8 19.2 10.8 20.5 12 20.5C13.2 20.5 14.2 19.2 14.5 17.5" stroke="currentColor" strokeWidth="1.85" />
    <circle cx="12" cy="10.5" r="1.3" fill="currentColor" />
  </svg>
);

/** Memory Card / Save Data Cartridge icon (Backup) */
export const GamingSaveCartIcon: React.FC<GamingIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M4.5 3.5H16.5L19.5 6.5V20.5H4.5V3.5Z"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinejoin="round"
    />
    <path d="M8 3.5V8.5H15V3.5" stroke="currentColor" strokeWidth="1.7" />
    <path d="M7.5 13H16.5V20.5H7.5V13Z" stroke="currentColor" strokeWidth="1.7" />
  </svg>
);

/** Chamfered 2x2 Game Case Shelf / Collection Grid icon (Collezione) */
export const GamingCollectionIcon: React.FC<GamingIconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M4 3.5H10.5V10.5H4V3.5Z"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinejoin="round"
    />
    <path
      d="M13.5 3.5H20V10.5H13.5V3.5Z"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinejoin="round"
    />
    <path
      d="M4 13.5H10.5V20.5H4V13.5Z"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinejoin="round"
    />
    <path
      d="M13.5 13.5H20V18.5L18 20.5H13.5V13.5Z"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinejoin="round"
    />
    <circle cx="7.25" cy="7" r="1" fill="currentColor" />
    <path d="M15.5 7H18" stroke="currentColor" strokeWidth="1.7" strokeLinecap="square" />
  </svg>
);

/** Angular Eject / Dropped Cartridge HUD icon (Droppati) */
export const GamingDropIcon: React.FC<GamingIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M12 16L6 9.5H18L12 16Z"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinejoin="round"
    />
    <path d="M5.5 19.5H18.5" stroke="currentColor" strokeWidth="2" strokeLinecap="square" />
    <path d="M12 4.5V9.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="square" />
  </svg>
);

