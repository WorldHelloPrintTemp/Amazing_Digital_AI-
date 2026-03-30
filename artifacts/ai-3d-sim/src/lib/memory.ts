import { BuildMode } from "./ai";

export interface PatternRecord {
  mode: BuildMode;
  blockCount: number;
  score: number;
  timestamp: number;
}

export interface MemoryState {
  patterns: PatternRecord[];
  modeWeights: Record<BuildMode, number>;
  totalRewards: number;
  totalPenalties: number;
  lastRewardedMode: BuildMode | null;
}

const ALL_MODES: BuildMode[] = ["tower", "city", "chaos", "pyramid", "spiral", "default"];
const BASE_WEIGHT = 10;

export class Memory {
  private patterns: PatternRecord[] = [];
  private modeWeights: Record<BuildMode, number>;
  private totalRewards = 0;
  private totalPenalties = 0;
  private lastRewardedMode: BuildMode | null = null;
  private currentSessionMode: BuildMode = "default";
  private sessionBlockCount = 0;

  constructor() {
    this.modeWeights = {} as Record<BuildMode, number>;
    ALL_MODES.forEach((m) => { this.modeWeights[m] = BASE_WEIGHT; });
  }

  startSession(mode: BuildMode) {
    this.currentSessionMode = mode;
    this.sessionBlockCount = 0;
  }

  recordBlock() {
    this.sessionBlockCount++;
  }

  reward() {
    this.totalRewards++;
    this.lastRewardedMode = this.currentSessionMode;
    this.modeWeights[this.currentSessionMode] = Math.min(50, this.modeWeights[this.currentSessionMode] + 6);
    ALL_MODES.forEach((m) => {
      if (m !== this.currentSessionMode) {
        this.modeWeights[m] = Math.max(2, this.modeWeights[m] - 1);
      }
    });
    this.patterns.push({
      mode: this.currentSessionMode,
      blockCount: this.sessionBlockCount,
      score: 1,
      timestamp: Date.now(),
    });
    if (this.patterns.length > 30) this.patterns.shift();
  }

  penalize() {
    this.totalPenalties++;
    this.modeWeights[this.currentSessionMode] = Math.max(2, this.modeWeights[this.currentSessionMode] - 5);
    this.patterns.push({
      mode: this.currentSessionMode,
      blockCount: this.sessionBlockCount,
      score: -1,
      timestamp: Date.now(),
    });
    if (this.patterns.length > 30) this.patterns.shift();
  }

  weightedRandomMode(): BuildMode {
    const total = ALL_MODES.reduce((sum, m) => sum + this.modeWeights[m], 0);
    let rand = Math.random() * total;
    for (const m of ALL_MODES) {
      rand -= this.modeWeights[m];
      if (rand <= 0) return m;
    }
    return "default";
  }

  getState(): MemoryState {
    return {
      patterns: [...this.patterns],
      modeWeights: { ...this.modeWeights },
      totalRewards: this.totalRewards,
      totalPenalties: this.totalPenalties,
      lastRewardedMode: this.lastRewardedMode,
    };
  }

  getModeWeights(): Record<BuildMode, number> {
    return { ...this.modeWeights };
  }

  reset() {
    this.patterns = [];
    ALL_MODES.forEach((m) => { this.modeWeights[m] = BASE_WEIGHT; });
    this.totalRewards = 0;
    this.totalPenalties = 0;
    this.lastRewardedMode = null;
    this.currentSessionMode = "default";
    this.sessionBlockCount = 0;
  }
}
