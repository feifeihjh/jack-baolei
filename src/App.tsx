/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { 
  Play, 
  Pause, 
  RotateCcw, 
  Trophy, 
  Heart, 
  Shield, 
  Zap, 
  Target, 
  Battery,
  Info,
  Keyboard,
  MousePointer2,
  Volume2,
  VolumeX
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { GameState, Achievement, GameStats, EnemyType, PowerUpType } from './types';
import { ACHIEVEMENTS, ENEMY_CONFIG } from './constants';

// --- Game Logic Classes ---

class Vector {
  constructor(public x: number, public y: number) {}
}

class Particle {
  life = 1.0;
  constructor(
    public x: number, 
    public y: number, 
    public vx: number, 
    public vy: number, 
    public color: string,
    public size: number = 2
  ) {}

  update(dt: number) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.life -= 0.02;
  }

  draw(ctx: CanvasRenderingContext2D) {
    ctx.globalAlpha = this.life;
    ctx.fillStyle = this.color;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1.0;
  }
}

class Bullet {
  constructor(
    public x: number, 
    public y: number, 
    public vx: number, 
    public vy: number,
    public isPlayer: boolean = true
  ) {}

  update(dt: number) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
  }

  draw(ctx: CanvasRenderingContext2D) {
    ctx.shadowBlur = 10;
    ctx.shadowColor = this.isPlayer ? '#4f46e5' : '#ef4444';
    ctx.fillStyle = this.isPlayer ? '#818cf8' : '#f87171';
    ctx.beginPath();
    ctx.arc(this.x, this.y, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }
}

class Enemy {
  health: number;
  maxHealth: number;
  speed: number;
  score: number;
  color: string;
  size: number;

  constructor(
    public x: number, 
    public y: number, 
    public type: EnemyType,
    private image?: HTMLImageElement | null
  ) {
    const config = ENEMY_CONFIG[type];
    this.health = config.health;
    this.maxHealth = config.health;
    this.speed = config.speed;
    this.score = config.score;
    this.color = config.color;
    this.size = config.size;
  }

  update(dt: number) {
    this.y += this.speed * dt;
  }

  draw(ctx: CanvasRenderingContext2D) {
    ctx.save();
    ctx.translate(this.x, this.y);
    
    if (this.image && this.image.complete && this.image.naturalWidth > 0) {
      // Draw PNG image
      ctx.drawImage(
        this.image, 
        -this.size, 
        -this.size, 
        this.size * 2, 
        this.size * 2
      );
    } else {
      // Fallback to Canvas Drawing
      ctx.shadowBlur = 15;
      ctx.shadowColor = this.color;
      ctx.fillStyle = this.color;
      ctx.beginPath();
      ctx.moveTo(0, this.size);
      ctx.lineTo(-this.size/2, -this.size/2);
      ctx.lineTo(0, -this.size/4);
      ctx.lineTo(this.size/2, -this.size/2);
      ctx.closePath();
      ctx.fill();
    }

    // Health bar if damaged
    if (this.health < this.maxHealth) {
      ctx.fillStyle = '#333';
      ctx.fillRect(-this.size/2, -this.size - 10, this.size, 4);
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(-this.size/2, -this.size - 10, this.size * (this.health / this.maxHealth), 4);
    }

    ctx.restore();
  }
}

class PowerUp {
  constructor(
    public x: number, 
    public y: number, 
    public type: PowerUpType,
    public size: number = 15
  ) {}

  update(dt: number) {
    this.y += 1.5 * dt;
  }

  draw(ctx: CanvasRenderingContext2D) {
    ctx.save();
    ctx.translate(this.x, this.y);
    
    const color = this.type === 'TRIPLE_SHOT' ? '#facc15' : '#38bdf8';
    ctx.shadowBlur = 15;
    ctx.shadowColor = color;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    
    // Rotating diamond
    ctx.rotate(Date.now() / 500);
    ctx.strokeRect(-this.size/2, -this.size/2, this.size, this.size);
    
    ctx.restore();
  }
}

// --- Sound Manager ---

class SoundManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private isMusicPlaying = false;
  private musicOscillators: OscillatorNode[] = [];

  init() {
    if (this.ctx) return;
    this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    this.masterGain = this.ctx.createGain();
    this.musicGain = this.ctx.createGain();
    this.sfxGain = this.ctx.createGain();

    this.masterGain.connect(this.ctx.destination);
    this.musicGain.connect(this.masterGain);
    this.sfxGain.connect(this.masterGain);

    this.musicGain.gain.value = 0.3;
    this.sfxGain.gain.value = 0.5;
  }

  playShoot() {
    if (!this.ctx || !this.sfxGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(800, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(100, this.ctx.currentTime + 0.1);
    gain.gain.setValueAtTime(0.1, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.1);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start();
    osc.stop(this.ctx.currentTime + 0.1);
  }

  playExplosion() {
    if (!this.ctx || !this.sfxGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(100, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(10, this.ctx.currentTime + 0.3);
    gain.gain.setValueAtTime(0.2, this.ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0, this.ctx.currentTime + 0.3);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start();
    osc.stop(this.ctx.currentTime + 0.3);
  }

  playPowerUp() {
    if (!this.ctx || !this.sfxGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(400, this.ctx.currentTime);
    osc.frequency.linearRampToValueAtTime(800, this.ctx.currentTime + 0.2);
    gain.gain.setValueAtTime(0.1, this.ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0, this.ctx.currentTime + 0.2);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start();
    osc.stop(this.ctx.currentTime + 0.2);
  }

  startMusic() {
    if (!this.ctx || !this.musicGain || this.isMusicPlaying) return;
    this.isMusicPlaying = true;
    this.playMusicLoop();
  }

  private playMusicLoop() {
    if (!this.isMusicPlaying || !this.ctx || !this.musicGain) return;
    
    const notes = [261.63, 329.63, 392.00, 523.25]; // C4, E4, G4, C5
    const tempo = 0.2;
    let time = this.ctx.currentTime;

    const playNote = (freq: number, startTime: number) => {
      if (!this.ctx || !this.musicGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, startTime);
      gain.gain.setValueAtTime(0.05, startTime);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + tempo);
      osc.connect(gain);
      gain.connect(this.musicGain);
      osc.start(startTime);
      osc.stop(startTime + tempo);
    };

    for (let i = 0; i < 8; i++) {
      playNote(notes[i % notes.length], time + i * tempo);
    }

    setTimeout(() => this.playMusicLoop(), tempo * 8 * 1000);
  }

  stopMusic() {
    this.isMusicPlaying = false;
  }

  toggleMute() {
    if (!this.masterGain) return;
    this.masterGain.gain.value = this.masterGain.gain.value === 0 ? 1 : 0;
    return this.masterGain.gain.value === 0;
  }
}

const soundManager = new SoundManager();

// --- Main Component ---

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [gameState, setGameState] = useState<GameState>(GameState.START);
  const [stats, setStats] = useState<GameStats>({
    score: 0,
    level: 1,
    health: 3,
    maxHealth: 3,
    enemiesKilled: 0,
    powerUpsCollected: 0,
    distance: 0
  });
  const [achievements, setAchievements] = useState<Achievement[]>(ACHIEVEMENTS);
  const [recentAchievement, setRecentAchievement] = useState<Achievement | null>(null);
  const [showWarning, setShowWarning] = useState(false);
  const [isMuted, setIsMuted] = useState(false);

  // Asset Refs
  const assetsRef = useRef<{
    player: HTMLImageElement | null;
    enemies: Record<EnemyType, HTMLImageElement | null>;
  }>({
    player: null,
    enemies: { BASIC: null, FAST: null, HEAVY: null }
  });

  // Load Assets
  useEffect(() => {
    const loadImage = (src: string) => {
      const img = new Image();
      img.src = src;
      return img;
    };

    // 本地运行说明：
    // 请在项目根目录创建 public/assets 文件夹
    // 并放入以下文件：player.png, enemy_basic.png, enemy_fast.png, enemy_heavy.png
    assetsRef.current.player = loadImage('/assets/player.png');
    assetsRef.current.enemies.BASIC = loadImage('/assets/enemy_basic.png');
    assetsRef.current.enemies.FAST = loadImage('/assets/enemy_fast.png');
    assetsRef.current.enemies.HEAVY = loadImage('/assets/enemy_heavy.png');
  }, []);

  // Game state refs (to avoid closure issues in loop)
  const stateRef = useRef({
    player: { x: 0, y: 0, width: 40, height: 40, invincibility: 0, shield: false, tripleShot: 0 },
    bullets: [] as Bullet[],
    enemies: [] as Enemy[],
    powerUps: [] as PowerUp[],
    particles: [] as Particle[],
    stars: [] as {x: number, y: number, size: number, speed: number}[],
    keys: {} as Record<string, boolean>,
    lastShot: 0,
    lastEnemySpawn: 0,
    lastPowerUpSpawn: 0,
    levelUpPending: false,
    gameTime: 0
  });

  const initGame = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    stateRef.current.player = {
      x: canvas.width / 2,
      y: canvas.height - 100,
      width: 40,
      height: 40,
      invincibility: 0,
      shield: false,
      tripleShot: 0
    };
    stateRef.current.bullets = [];
    stateRef.current.enemies = [];
    stateRef.current.powerUps = [];
    stateRef.current.particles = [];
    stateRef.current.gameTime = 0;
    stateRef.current.lastEnemySpawn = 0;
    stateRef.current.lastPowerUpSpawn = 0;

    // Init stars
    stateRef.current.stars = Array.from({ length: 100 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      size: Math.random() * 2,
      speed: Math.random() * 2 + 0.5
    }));

    setStats({
      score: 0,
      level: 1,
      health: 3,
      maxHealth: 3,
      enemiesKilled: 0,
      powerUpsCollected: 0,
      distance: 0
    });
    setAchievements(ACHIEVEMENTS.map(a => ({ ...a, unlocked: false })));
  }, []);

  const unlockAchievement = useCallback((id: string) => {
    setAchievements(prev => {
      const index = prev.findIndex(a => a.id === id);
      if (index !== -1 && !prev[index].unlocked) {
        const newArr = [...prev];
        newArr[index] = { ...newArr[index], unlocked: true };
        setRecentAchievement(newArr[index]);
        setTimeout(() => setRecentAchievement(null), 3000);
        return newArr;
      }
      return prev;
    });
  }, []);

  useEffect(() => {
    const handleResize = () => {
      if (canvasRef.current) {
        canvasRef.current.width = window.innerWidth;
        canvasRef.current.height = window.innerHeight;
      }
    };
    window.addEventListener('resize', handleResize);
    handleResize();
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      stateRef.current.keys[e.code] = true;
      if (e.code === 'KeyP') {
        setGameState(prev => {
          if (prev === GameState.PLAYING) return GameState.PAUSED;
          if (prev === GameState.PAUSED) return GameState.PLAYING;
          return prev;
        });
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      stateRef.current.keys[e.code] = false;
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  // Main Loop
  useEffect(() => {
    if (gameState !== GameState.PLAYING) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationId: number;
    let lastTime = performance.now();

    const loop = (time: number) => {
      const dt = (time - lastTime) / 16.67; // Normalize to 60fps
      lastTime = time;

      update(dt, time);
      draw();

      animationId = requestAnimationFrame(loop);
    };

    const update = (dt: number, time: number) => {
      const state = stateRef.current;
      state.gameTime += dt;

      // Player Movement
      const moveSpeed = 5 * dt;
      if (state.keys['ArrowLeft'] || state.keys['KeyA']) state.player.x -= moveSpeed;
      if (state.keys['ArrowRight'] || state.keys['KeyD']) state.player.x += moveSpeed;
      if (state.keys['ArrowUp'] || state.keys['KeyW']) state.player.y -= moveSpeed;
      if (state.keys['ArrowDown'] || state.keys['KeyS']) state.player.y += moveSpeed;

      // Boundaries
      state.player.x = Math.max(state.player.width / 2, Math.min(canvas.width - state.player.width / 2, state.player.x));
      state.player.y = Math.max(state.player.height / 2, Math.min(canvas.height - state.player.height / 2, state.player.y));

      // Shooting
      if (state.keys['Space'] && time - state.lastShot > 150) {
        if (state.player.tripleShot > 0) {
          state.bullets.push(new Bullet(state.player.x, state.player.y - 20, 0, -10));
          state.bullets.push(new Bullet(state.player.x - 10, state.player.y - 15, -2, -9));
          state.bullets.push(new Bullet(state.player.x + 10, state.player.y - 15, 2, -9));
          state.player.tripleShot -= 1;
        } else {
          state.bullets.push(new Bullet(state.player.x, state.player.y - 20, 0, -10));
        }
        state.lastShot = time;
        soundManager.playShoot();
      }

      // Stars
      state.stars.forEach(star => {
        star.y += star.speed * dt;
        if (star.y > canvas.height) {
          star.y = -10;
          star.x = Math.random() * canvas.width;
        }
      });

      // Bullets
      state.bullets.forEach((b, i) => {
        b.update(dt);
        if (b.y < -50 || b.y > canvas.height + 50) state.bullets.splice(i, 1);
      });

      // Enemies Spawn
      const spawnRate = Math.max(500, 2000 - stats.level * 200);
      if (time - state.lastEnemySpawn > spawnRate) {
        const types: EnemyType[] = ['BASIC'];
        if (stats.level >= 2) types.push('FAST');
        if (stats.level >= 4) types.push('HEAVY');
        
        const type = types[Math.floor(Math.random() * types.length)];
        state.enemies.push(new Enemy(
          Math.random() * (canvas.width - 40) + 20, 
          -50, 
          type,
          assetsRef.current.enemies[type]
        ));
        state.lastEnemySpawn = time;
      }

      // Enemies Update
      state.enemies.forEach((e, i) => {
        e.update(dt);
        if (e.y > canvas.height + 50) {
          state.enemies.splice(i, 1);
          setStats(s => ({ ...s, score: Math.max(0, s.score - 50) }));
          setShowWarning(true);
          setTimeout(() => setShowWarning(false), 1000);
        }

        // Collision with Player
        const dist = Math.hypot(e.x - state.player.x, e.y - state.player.y);
        if (dist < (e.size + state.player.width / 2) && state.player.invincibility <= 0) {
          if (state.player.shield) {
            state.player.shield = false;
            state.player.invincibility = 60;
            createExplosion(e.x, e.y, e.color);
            state.enemies.splice(i, 1);
            soundManager.playExplosion();
          } else {
            setStats(s => {
              const newHealth = s.health - 1;
              if (newHealth <= 0) {
                setGameState(GameState.GAMEOVER);
                soundManager.stopMusic();
              }
              return { ...s, health: newHealth };
            });
            state.player.invincibility = 120;
            createExplosion(state.player.x, state.player.y, '#ffffff');
            soundManager.playExplosion();
          }
        }

        // Collision with Bullets
        state.bullets.forEach((b, bi) => {
          if (b.isPlayer) {
            const bDist = Math.hypot(e.x - b.x, e.y - b.y);
            if (bDist < e.size) {
              e.health -= 1;
              state.bullets.splice(bi, 1);
              if (e.health <= 0) {
                createExplosion(e.x, e.y, e.color);
                soundManager.playExplosion();
                setStats(s => ({ 
                  ...s, 
                  score: s.score + e.score, 
                  enemiesKilled: s.enemiesKilled + 1 
                }));
                state.enemies.splice(i, 1);
                
                // Achievement: First Blood
                unlockAchievement('first_blood');
              }
            }
          }
        });
      });

      // PowerUps Spawn
      if (time - state.lastPowerUpSpawn > 10000) {
        const type: PowerUpType = Math.random() > 0.5 ? 'TRIPLE_SHOT' : 'SHIELD';
        state.powerUps.push(new PowerUp(Math.random() * (canvas.width - 40) + 20, -50, type));
        state.lastPowerUpSpawn = time;
      }

      // PowerUps Update
      state.powerUps.forEach((p, i) => {
        p.update(dt);
        if (p.y > canvas.height + 50) state.powerUps.splice(i, 1);

        const dist = Math.hypot(p.x - state.player.x, p.y - state.player.y);
        if (dist < (p.size + state.player.width / 2)) {
          if (p.type === 'TRIPLE_SHOT') state.player.tripleShot += 30;
          if (p.type === 'SHIELD') state.player.shield = true;
          
          setStats(s => ({ ...s, powerUpsCollected: s.powerUpsCollected + 1 }));
          state.powerUps.splice(i, 1);
          soundManager.playPowerUp();
          
          // Achievement: Power Hungry
          if (stats.powerUpsCollected + 1 >= 5) unlockAchievement('power_hungry');
        }
      });

      // Particles
      state.particles.forEach((p, i) => {
        p.update(dt);
        if (p.life <= 0) state.particles.splice(i, 1);
      });

      // Level Up Logic
      if (stats.score >= stats.level * 2000 && !state.levelUpPending) {
        state.levelUpPending = true;
        setTimeout(() => {
          setStats(s => ({ ...s, level: s.level + 1 }));
          state.enemies = []; // Clear screen
          state.levelUpPending = false;
          
          // Achievement: Survivor
          if (stats.level + 1 >= 3) unlockAchievement('survivor');
          // Achievement: Untouchable
          if (stats.level + 1 >= 2 && stats.health === stats.maxHealth) unlockAchievement('untouchable');
        }, 500);
      }

      // Achievement: Ace
      if (stats.enemiesKilled >= 50) unlockAchievement('ace');

      if (state.player.invincibility > 0) state.player.invincibility -= dt;
    };

    const createExplosion = (x: number, y: number, color: string) => {
      for (let i = 0; i < 20; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = Math.random() * 5 + 2;
        stateRef.current.particles.push(new Particle(
          x, y, 
          Math.cos(angle) * speed, 
          Math.sin(angle) * speed, 
          color,
          Math.random() * 3 + 1
        ));
      }
    };

    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Stars
      ctx.fillStyle = '#fff';
      stateRef.current.stars.forEach(s => {
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
        ctx.fill();
      });

      // Particles
      stateRef.current.particles.forEach(p => p.draw(ctx));

      // PowerUps
      stateRef.current.powerUps.forEach(p => p.draw(ctx));

      // Enemies
      stateRef.current.enemies.forEach(e => e.draw(ctx));

      // Bullets
      stateRef.current.bullets.forEach(b => b.draw(ctx));

      // Player
      const p = stateRef.current.player;
      if (p.invincibility <= 0 || Math.floor(p.invincibility / 5) % 2 === 0) {
        ctx.save();
        ctx.translate(p.x, p.y);
        
        // Shield
        if (p.shield) {
          ctx.beginPath();
          ctx.arc(0, 0, p.width * 0.8, 0, Math.PI * 2);
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.shadowBlur = 10;
          ctx.shadowColor = '#38bdf8';
        }

        const playerImg = assetsRef.current.player;
        if (playerImg && playerImg.complete && playerImg.naturalWidth > 0) {
          ctx.drawImage(playerImg, -p.width/2, -p.height/2, p.width, p.height);
        } else {
          // Engine glow
          ctx.shadowBlur = 15;
          ctx.shadowColor = '#4f46e5';
          ctx.fillStyle = '#4f46e5';
          ctx.beginPath();
          ctx.moveTo(-10, 10);
          ctx.lineTo(0, 25);
          ctx.lineTo(10, 10);
          ctx.fill();

          // Ship body
          ctx.shadowBlur = 10;
          ctx.shadowColor = '#818cf8';
          ctx.fillStyle = '#fff';
          ctx.beginPath();
          ctx.moveTo(0, -20);
          ctx.lineTo(-20, 15);
          ctx.lineTo(-10, 10);
          ctx.lineTo(10, 10);
          ctx.lineTo(20, 15);
          ctx.closePath();
          ctx.fill();
        }

        ctx.restore();
      }
    };

    animationId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animationId);
  }, [gameState, stats.level, stats.score, unlockAchievement]);

  const handleStart = () => {
    soundManager.init();
    soundManager.startMusic();
    initGame();
    setGameState(GameState.PLAYING);
  };

  const handleRestart = () => {
    soundManager.startMusic();
    initGame();
    setGameState(GameState.PLAYING);
  };

  const handleResume = () => {
    soundManager.startMusic();
    setGameState(GameState.PLAYING);
  };

  const handleQuit = () => {
    soundManager.stopMusic();
    setGameState(GameState.START);
  };

  const toggleMute = () => {
    const muted = soundManager.toggleMute();
    setIsMuted(!!muted);
  };

  return (
    <div className="relative w-full h-screen overflow-hidden bg-black font-sans select-none">
      <canvas ref={canvasRef} className="block w-full h-full" />

      {/* HUD */}
      {gameState === GameState.PLAYING && (
        <div className="absolute top-0 left-0 w-full p-6 flex justify-between items-start pointer-events-none">
          <div className="flex flex-col gap-2">
            <div className="glass px-4 py-2 rounded-xl flex items-center gap-4">
              <div className="flex items-center gap-2">
                <Trophy className="w-5 h-5 text-yellow-400" />
                <span className="font-display font-bold text-xl tracking-wider">{stats.score.toLocaleString()}</span>
              </div>
              <div className="w-px h-6 bg-white/20" />
              <div className="flex items-center gap-2">
                <Target className="w-5 h-5 text-indigo-400" />
                <span className="font-display font-bold text-xl tracking-wider">LV.{stats.level}</span>
              </div>
            </div>
            
            <div className="glass px-4 py-2 rounded-xl flex items-center gap-2">
              <div className="flex gap-1">
                {Array.from({ length: stats.maxHealth }).map((_, i) => (
                  <Heart 
                    key={i} 
                    className={`w-5 h-5 ${i < stats.health ? 'text-red-500 fill-red-500' : 'text-white/20'}`} 
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2 items-end">
             <button 
               onClick={toggleMute}
               className="glass p-2 rounded-lg pointer-events-auto hover:bg-white/20 transition-colors"
             >
               {isMuted ? <VolumeX className="w-5 h-5 text-red-400" /> : <Volume2 className="w-5 h-5 text-white" />}
             </button>
             {stateRef.current.player.shield && (
               <motion.div 
                 initial={{ opacity: 0, scale: 0.5 }}
                 animate={{ opacity: 1, scale: 1 }}
                 className="glass px-3 py-1 rounded-lg flex items-center gap-2 text-sky-400"
               >
                 <Shield className="w-4 h-4" />
                 <span className="text-xs font-bold uppercase">Shield Active</span>
               </motion.div>
             )}
             {stateRef.current.player.tripleShot > 0 && (
               <motion.div 
                 initial={{ opacity: 0, scale: 0.5 }}
                 animate={{ opacity: 1, scale: 1 }}
                 className="glass px-3 py-1 rounded-lg flex items-center gap-2 text-yellow-400"
               >
                 <Zap className="w-4 h-4" />
                 <span className="text-xs font-bold uppercase">Triple Shot: {stateRef.current.player.tripleShot}</span>
               </motion.div>
             )}
          </div>
        </div>
      )}

      {/* Warning Overlay */}
      <AnimatePresence>
        {showWarning && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 border-4 border-red-500/50 pointer-events-none flex items-center justify-center"
          >
            <span className="text-red-500 font-display font-bold text-4xl uppercase tracking-widest animate-pulse">Warning: Enemy Escaped!</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Achievement Popup */}
      <AnimatePresence>
        {recentAchievement && (
          <motion.div 
            initial={{ y: -100, opacity: 0 }}
            animate={{ y: 20, opacity: 1 }}
            exit={{ y: -100, opacity: 0 }}
            className="absolute top-0 left-1/2 -translate-x-1/2 glass px-6 py-4 rounded-2xl flex items-center gap-4 z-50"
          >
            <div className="w-12 h-12 rounded-full bg-yellow-400/20 flex items-center justify-center">
              <Trophy className="w-6 h-6 text-yellow-400" />
            </div>
            <div>
              <p className="text-xs font-bold text-yellow-400 uppercase tracking-tighter">成就解锁</p>
              <h3 className="font-display font-bold text-lg">{recentAchievement.title}</h3>
              <p className="text-sm text-white/60">{recentAchievement.description}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Start Screen */}
      {gameState === GameState.START && (
        <div className="absolute inset-0 flex items-center justify-center z-40 bg-black/80 backdrop-blur-sm">
          <div className="flex flex-col md:flex-row gap-8 max-w-6xl w-full px-6">
            <motion.div 
              initial={{ x: -100, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              className="flex-1 flex flex-col justify-center items-center md:items-start text-center md:text-left"
            >
              <h1 className="font-display text-6xl md:text-8xl font-black mb-4 tracking-tighter leading-none">
                JACK<br />
                <span className="text-indigo-500">太空堡垒</span>
              </h1>
              <p className="text-xl text-white/60 mb-8 max-w-md">
                在无尽的星海中穿梭，击溃来袭的敌军，成为最顶尖的星际飞行员。
              </p>
              <button onClick={handleStart} className="btn-primary text-xl px-12 py-4">
                立即启航
              </button>
            </motion.div>

            <motion.div 
              initial={{ x: 100, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              className="flex-1 glass-dark rounded-3xl p-8 hidden md:block"
            >
              <h2 className="font-display text-2xl font-bold mb-6 flex items-center gap-2">
                <Info className="w-6 h-6 text-indigo-400" />
                操作指南
              </h2>
              <div className="space-y-6">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-white/5 flex items-center justify-center">
                    <Keyboard className="w-6 h-6 text-white/40" />
                  </div>
                  <div>
                    <p className="font-bold">移动</p>
                    <p className="text-sm text-white/40">方向键 或 WASD</p>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-white/5 flex items-center justify-center">
                    <Zap className="w-6 h-6 text-white/40" />
                  </div>
                  <div>
                    <p className="font-bold">射击</p>
                    <p className="text-sm text-white/40">空格键</p>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-white/5 flex items-center justify-center">
                    <Pause className="w-6 h-6 text-white/40" />
                  </div>
                  <div>
                    <p className="font-bold">暂停</p>
                    <p className="text-sm text-white/40">P 键</p>
                  </div>
                </div>
                <div className="pt-4 border-t border-white/10">
                  <h3 className="font-bold text-indigo-400 mb-2">道具说明</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="flex items-center gap-2 text-xs">
                      <div className="w-4 h-4 border border-yellow-400 rotate-45" />
                      <span>三向子弹</span>
                    </div>
                    <div className="flex items-center gap-2 text-xs">
                      <div className="w-4 h-4 border border-sky-400 rotate-45" />
                      <span>能量护盾</span>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      )}

      {/* Pause Screen */}
      {gameState === GameState.PAUSED && (
        <div className="absolute inset-0 flex items-center justify-center z-40 bg-black/60 backdrop-blur-md">
          <motion.div 
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="glass-dark p-12 rounded-3xl text-center max-w-sm w-full"
          >
            <h2 className="font-display text-4xl font-bold mb-8">游戏暂停</h2>
            <div className="flex flex-col gap-4">
              <button onClick={handleResume} className="btn-primary flex items-center justify-center gap-2">
                <Play className="w-5 h-5" /> 继续游戏
              </button>
              <button onClick={handleQuit} className="px-6 py-3 bg-white/5 hover:bg-white/10 rounded-lg transition-all">
                退出到主菜单
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* Game Over Screen */}
      {gameState === GameState.GAMEOVER && (
        <div className="absolute inset-0 flex items-center justify-center z-40 bg-black/90 backdrop-blur-xl">
          <motion.div 
            initial={{ y: 50, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            className="glass-dark p-12 rounded-3xl text-center max-w-lg w-full"
          >
            <h2 className="font-display text-5xl font-black mb-2 text-red-500">任务失败</h2>
            <p className="text-white/40 mb-8 uppercase tracking-widest text-sm">Mission Terminated</p>
            
            <div className="grid grid-cols-2 gap-4 mb-8">
              <div className="glass p-4 rounded-2xl">
                <p className="text-xs text-white/40 uppercase font-bold">最终得分</p>
                <p className="text-2xl font-display font-bold text-indigo-400">{stats.score.toLocaleString()}</p>
              </div>
              <div className="glass p-4 rounded-2xl">
                <p className="text-xs text-white/40 uppercase font-bold">到达关卡</p>
                <p className="text-2xl font-display font-bold text-indigo-400">{stats.level}</p>
              </div>
            </div>

            <div className="mb-8 text-left">
              <h3 className="text-sm font-bold uppercase text-white/40 mb-4 flex items-center gap-2">
                <Trophy className="w-4 h-4" /> 解锁成就
              </h3>
              <div className="flex flex-wrap gap-2">
                {achievements.filter(a => a.unlocked).map(a => (
                  <div key={a.id} className="glass px-3 py-1 rounded-full text-xs flex items-center gap-2 bg-yellow-400/10 border-yellow-400/20">
                    <Trophy className="w-3 h-3 text-yellow-400" />
                    <span>{a.title}</span>
                  </div>
                ))}
                {achievements.filter(a => a.unlocked).length === 0 && (
                  <p className="text-sm text-white/20 italic">本次航行未解锁成就</p>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-4">
              <button onClick={handleRestart} className="btn-primary flex items-center justify-center gap-2">
                <RotateCcw className="w-5 h-5" /> 再次挑战
              </button>
              <button onClick={handleQuit} className="px-6 py-3 bg-white/5 hover:bg-white/10 rounded-lg transition-all">
                返回主菜单
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* Mobile Controls */}
      {gameState === GameState.PLAYING && (
        <div className="absolute bottom-10 left-0 w-full px-10 flex justify-between items-center md:hidden pointer-events-none">
          <div className="w-32 h-32 rounded-full border-2 border-white/10 bg-white/5 flex items-center justify-center pointer-events-auto">
            <MousePointer2 className="w-8 h-8 text-white/20" />
          </div>
          <button 
            className="w-24 h-24 rounded-full bg-indigo-600/40 border-2 border-indigo-400/50 flex items-center justify-center pointer-events-auto active:scale-90 transition-transform"
            onTouchStart={() => stateRef.current.keys['Space'] = true}
            onTouchEnd={() => stateRef.current.keys['Space'] = false}
          >
            <Zap className="w-10 h-10 text-white" />
          </button>
        </div>
      )}
    </div>
  );
}
