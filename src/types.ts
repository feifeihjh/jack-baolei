import { Type } from "@google/genai";

export enum GameState {
  START = 'START',
  PLAYING = 'PLAYING',
  PAUSED = 'PAUSED',
  GAMEOVER = 'GAMEOVER'
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  unlocked: boolean;
  icon: string;
}

export interface GameStats {
  score: number;
  level: number;
  health: number;
  maxHealth: number;
  enemiesKilled: number;
  powerUpsCollected: number;
  distance: number;
}

export type EnemyType = 'BASIC' | 'FAST' | 'HEAVY';
export type PowerUpType = 'TRIPLE_SHOT' | 'SHIELD';
