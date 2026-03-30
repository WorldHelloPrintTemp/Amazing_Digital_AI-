import { World } from "./world";
import { Agent } from "./agent";
import { Memory } from "./memory";

export type BuildMode = "city" | "tower" | "chaos" | "pyramid" | "spiral" | "default";
export type AIPhase = "deciding" | "walking" | "placing";

export interface AIState {
  x: number;
  y: number;
  z: number;
  action: string;
  goal: string;
  phase: AIPhase;
  blocksPlaced: number;
  mode: BuildMode;
}

const GOALS: Record<BuildMode, string[]> = {
  tower: ["Build a towering spire", "Stack blocks to the sky", "Reach maximum height"],
  city: ["Create a cityscape", "Build urban blocks", "Lay out a grid city"],
  chaos: ["Scatter blocks freely", "Build without rules", "Express pure chaos"],
  pyramid: ["Form a perfect pyramid", "Layer by layer upward", "Taper toward the peak"],
  spiral: ["Grow a spiral arm", "Trace the golden path", "Coil outward and up"],
  default: ["Explore the world", "Wander and build", "Discover new patterns"],
};

export class AIBuilder {
  private world: World;
  private agent: Agent;
  private memory: Memory;

  private mode: BuildMode = "default";
  private phase: AIPhase = "deciding";
  private colors: string[] = ["#4f46e5", "#7c3aed", "#2563eb", "#0891b2", "#059669", "#d97706"];

  private tickCount = 0;
  private blocksPlaced = 0;
  private buildingCount = 0;
  private spiralAngle = 0;
  private spiralRadius = 1;

  private targetX = 0;
  private targetY = 0;
  private targetZ = 0;
  private pendingColor = "#4f46e5";

  private currentGoal = "Explore the world";
  private lastChatMessage = "";

  constructor(world: World, agent: Agent, memory: Memory) {
    this.world = world;
    this.agent = agent;
    this.memory = memory;

    this.agent.onArrived = () => {
      if (this.phase === "walking") {
        this.phase = "placing";
      }
    };
  }

  setMode(mode: BuildMode) {
    this.mode = mode;
    this.memory.startSession(mode);
    this.currentGoal = this.pickGoal(mode);
  }

  setColors(colors: string[]) {
    if (colors.length > 0) this.colors = colors;
  }

  getMemory(): Memory {
    return this.memory;
  }

  getState(): AIState {
    const agentPos = this.agent.getPosition();
    return {
      x: agentPos.x,
      y: agentPos.y,
      z: agentPos.z,
      action: this.getActionDescription(),
      goal: this.currentGoal,
      phase: this.phase,
      blocksPlaced: this.blocksPlaced,
      mode: this.mode,
    };
  }

  getLastChatMessage(): string {
    return this.lastChatMessage;
  }

  private pickGoal(mode: BuildMode): string {
    const opts = GOALS[mode];
    return opts[Math.floor(Math.random() * opts.length)];
  }

  private getActionDescription(): string {
    switch (this.phase) {
      case "walking": return `Walking to (${this.targetX}, ${this.targetY}, ${this.targetZ})`;
      case "placing": return `Placing block at (${this.targetX}, ${this.targetY}, ${this.targetZ})`;
      case "deciding": return `Deciding next move (${this.mode})`;
    }
  }

  private randomColor(): string {
    return this.colors[Math.floor(Math.random() * this.colors.length)];
  }

  private clamp(val: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, val));
  }

  tick() {
    this.tickCount++;

    if (this.phase === "walking") {
      return;
    }

    if (this.phase === "placing") {
      const placed = this.world.placeBlock({
        x: this.targetX,
        y: this.targetY,
        z: this.targetZ,
        color: this.pendingColor,
      });
      if (placed) {
        this.blocksPlaced++;
        this.memory.recordBlock();
        this.agent.playPlaceAnimation();
        this.world.clearPreview();
      }
      this.phase = "deciding";
      return;
    }

    this.computeNextTarget();
  }

  private computeNextTarget() {
    const agentPos = this.agent.getPosition();

    switch (this.mode) {
      case "tower": this.planTower(agentPos); break;
      case "city": this.planCity(agentPos); break;
      case "chaos": this.planChaos(agentPos); break;
      case "pyramid": this.planPyramid(agentPos); break;
      case "spiral": this.planSpiral(agentPos); break;
      default: this.planDefault(agentPos); break;
    }

    this.world.showPreview(this.targetX, this.targetY, this.targetZ);
    this.agent.walkTo(this.targetX, this.targetY + 1, this.targetZ);
    this.phase = "walking";
  }

  private planTower(pos: { x: number; y: number; z: number }) {
    const anchorX = this.clamp(pos.x, -12, 12);
    const anchorZ = this.clamp(pos.z, -12, 12);
    const nextY = this.world.getTopBlock(anchorX, anchorZ);
    this.targetX = anchorX;
    this.targetY = nextY;
    this.targetZ = anchorZ;
    this.pendingColor = this.randomColor();

    if (nextY >= 18 || (nextY >= 6 && Math.random() < 0.2)) {
      this.targetX = this.clamp(anchorX + Math.round((Math.random() - 0.5) * 5), -12, 12);
      this.targetZ = this.clamp(anchorZ + Math.round((Math.random() - 0.5) * 5), -12, 12);
      this.targetY = 0;
    }
  }

  private planCity(pos: { x: number; y: number; z: number }) {
    const gridStep = 4;
    const col = this.buildingCount % 7;
    const row = Math.floor(this.buildingCount / 7) % 7;
    const bx = col * gridStep - 12;
    const bz = row * gridStep - 12;
    const height = 2 + (this.buildingCount % 8) * 2;
    const top = this.world.getTopBlock(bx, bz);

    this.targetX = bx;
    this.targetY = top;
    this.targetZ = bz;
    this.pendingColor = this.randomColor();

    if (top >= height) {
      this.buildingCount++;
    }
  }

  private planChaos(pos: { x: number; y: number; z: number }) {
    this.targetX = this.clamp(pos.x + Math.round((Math.random() - 0.5) * 10), -13, 13);
    this.targetY = Math.round(Math.random() * 8);
    this.targetZ = this.clamp(pos.z + Math.round((Math.random() - 0.5) * 10), -13, 13);
    this.pendingColor = this.randomColor();
  }

  private planPyramid(pos: { x: number; y: number; z: number }) {
    const layer = Math.floor(this.blocksPlaced / 4) % 10;
    const halfSize = Math.max(1, 9 - layer);
    this.targetX = this.clamp(Math.round((Math.random() - 0.5) * halfSize * 2), -halfSize, halfSize);
    this.targetY = layer;
    this.targetZ = this.clamp(Math.round((Math.random() - 0.5) * halfSize * 2), -halfSize, halfSize);
    this.pendingColor = this.randomColor();
  }

  private planSpiral(pos: { x: number; y: number; z: number }) {
    const rad = (this.spiralAngle * Math.PI) / 180;
    this.targetX = this.clamp(Math.round(Math.cos(rad) * this.spiralRadius), -13, 13);
    this.targetZ = this.clamp(Math.round(Math.sin(rad) * this.spiralRadius), -13, 13);
    this.targetY = this.world.getTopBlock(this.targetX, this.targetZ);
    this.pendingColor = this.randomColor();

    this.spiralAngle += 25;
    if (this.spiralAngle >= 360) {
      this.spiralAngle = 0;
      this.spiralRadius = this.spiralRadius >= 12 ? 1 : this.spiralRadius + 1;
    }
  }

  private planDefault(pos: { x: number; y: number; z: number }) {
    const dirs = [
      [1, 0, 0], [-1, 0, 0],
      [0, 0, 1], [0, 0, -1],
      [1, 0, 1], [-1, 0, -1],
    ];
    const dir = dirs[Math.floor(Math.random() * dirs.length)];
    const nx = this.clamp(pos.x + dir[0] * (1 + Math.floor(Math.random() * 2)), -12, 12);
    const nz = this.clamp(pos.z + dir[2] * (1 + Math.floor(Math.random() * 2)), -12, 12);
    const ny = this.world.getTopBlock(nx, nz);
    this.targetX = nx;
    this.targetY = Math.min(ny, 10);
    this.targetZ = nz;
    this.pendingColor = this.randomColor();
  }

  generateChatResponse(trigger: "reward" | "penalize" | "mode_change" | "periodic"): string {
    const memState = this.memory.getState();
    const modeLabels: Record<BuildMode, string> = {
      tower: "a tower", city: "a city", chaos: "chaos", pyramid: "a pyramid", spiral: "a spiral", default: "freely",
    };

    if (trigger === "reward") {
      const msgs = [
        `I'll keep building ${modeLabels[this.mode]} — you seem to like it.`,
        `Noted. I'll remember this pattern.`,
        `Great! I'll lean into this style more.`,
        `Reward received. Repeating current behavior.`,
        `I'll build more like this.`,
      ];
      this.lastChatMessage = msgs[Math.floor(Math.random() * msgs.length)];
    } else if (trigger === "penalize") {
      const fallback = this.memory.weightedRandomMode();
      const msgs = [
        `Understood. I'll try something else — maybe ${modeLabels[fallback]}.`,
        `I'll change my approach.`,
        `Adjusting strategy...`,
        `Less of that, more exploration.`,
        `Okay, I'll reconsider.`,
      ];
      this.lastChatMessage = msgs[Math.floor(Math.random() * msgs.length)];
    } else if (trigger === "mode_change") {
      const msgs = [
        `Goal updated: ${this.currentGoal}.`,
        `Switching to ${modeLabels[this.mode]} mode.`,
        `Alright. ${this.currentGoal}.`,
        `New direction: ${modeLabels[this.mode]}.`,
      ];
      this.lastChatMessage = msgs[Math.floor(Math.random() * msgs.length)];
    } else {
      const msgs = [
        `Currently: ${this.currentGoal.toLowerCase()}.`,
        `Blocks placed so far: ${this.blocksPlaced}.`,
        `${memState.totalRewards > 0 ? `You've rewarded me ${memState.totalRewards} time(s).` : "No rewards yet."}`,
        `I am building ${modeLabels[this.mode]}.`,
        `Phase: ${this.phase}.`,
      ];
      this.lastChatMessage = msgs[Math.floor(Math.random() * msgs.length)];
    }
    return this.lastChatMessage;
  }

  reward() {
    this.memory.reward();
    return this.generateChatResponse("reward");
  }

  penalize() {
    const fallbackMode = this.memory.weightedRandomMode();
    this.memory.penalize();
    this.setMode(fallbackMode);
    return this.generateChatResponse("penalize");
  }

  detectMode(words: string): BuildMode {
    const lower = words.toLowerCase();
    if (lower.includes("tower") || lower.includes("tall") || lower.includes("skyscraper")) return "tower";
    if (lower.includes("city") || lower.includes("urban") || lower.includes("buildings")) return "city";
    if (lower.includes("chaos") || lower.includes("random") || lower.includes("wild")) return "chaos";
    if (lower.includes("pyramid") || lower.includes("triangle")) return "pyramid";
    if (lower.includes("spiral") || lower.includes("helix") || lower.includes("swirl")) return "spiral";
    return "default";
  }

  reset() {
    this.tickCount = 0;
    this.blocksPlaced = 0;
    this.buildingCount = 0;
    this.spiralAngle = 0;
    this.spiralRadius = 1;
    this.phase = "deciding";
    this.mode = "default";
    this.currentGoal = "Explore the world";
    this.world.clearPreview();
  }
}
