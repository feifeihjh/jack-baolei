import { Achievement } from './types';

export const ACHIEVEMENTS: Achievement[] = [
  {
    id: 'first_blood',
    title: '第一滴血',
    description: '击毁第一架敌机',
    unlocked: false,
    icon: 'Target'
  },
  {
    id: 'survivor',
    title: '生存者',
    description: '到达第3关',
    unlocked: false,
    icon: 'Shield'
  },
  {
    id: 'ace',
    title: '王牌飞行员',
    description: '累计击毁50架敌机',
    unlocked: false,
    icon: 'Trophy'
  },
  {
    id: 'untouchable',
    title: '毫发无伤',
    description: '在不损失生命值的情况下到达第2关',
    unlocked: false,
    icon: 'Zap'
  },
  {
    id: 'power_hungry',
    title: '能量渴望',
    description: '收集5个道具',
    unlocked: false,
    icon: 'Battery'
  }
];

export const ENEMY_CONFIG = {
  BASIC: {
    health: 1,
    speed: 2,
    score: 100,
    color: '#3b82f6', // Blue
    size: 20
  },
  FAST: {
    health: 1,
    speed: 4,
    score: 200,
    color: '#facc15', // Yellow
    size: 15
  },
  HEAVY: {
    health: 3,
    speed: 1,
    score: 500,
    color: '#ef4444', // Red
    size: 30
  }
};
