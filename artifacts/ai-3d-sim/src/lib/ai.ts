import { World } from "./world";

export type BuildMode = "city" | "tower" | "chaos" | "pyramid" | "spiral" | "default";

export interface AIState {
  x: number;
  y: number;
  z: number;
  action: string;
  blocksPlaced: number;
}

export class AIBuilder {
  private world: World;
  private x: number = 0;
  private y: number = 0;
  private z: number = 0;
  private mode: BuildMode = "default";
  private colors: string[] = ["#4f46e5", "#7c3aed", "#2563eb", "#0891b2", "#059669", "#d97706"];
  private tickCount: number = 0;
  private blocksPlaced: number = 0;
  private baseX: number = 0;
  private baseZ: number = 0;
  private buildingCount: number = 0;
  private spiralAngle: number = 0;
  private spiralRadius: number = 1;

  constructor(world: World) {
    this.world = world;
  }

  setMode(mode: BuildMode) {
    this.mode = mode;
  }

  setColors(colors: string[]) {
    if (colors.length > 0) {
      this.colors = colors;
    }
  }

  getState(): AIState {
    return {
      x: this.x,
      y: this.y,
      z: this.z,
      action: this.getActionDescription(),
      blocksPlaced: this.blocksPlaced,
    };
  }

  private getActionDescription(): string {
    switch (this.mode) {
      case "city": return `Building city block at (${this.x}, ${this.y}, ${this.z})`;
      case "tower": return `Stacking tower — floor ${this.y + 1}`;
      case "chaos": return `Chaos placement at (${this.x}, ${this.y}, ${this.z})`;
      case "pyramid": return `Pyramid layer ${this.y + 1}`;
      case "spiral": return `Spiral arm at angle ${Math.round(this.spiralAngle)}°`;
      default: return `Placing block at (${this.x}, ${this.y}, ${this.z})`;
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

    switch (this.mode) {
      case "tower":
        this.tickTower();
        break;
      case "city":
        this.tickCity();
        break;
      case "chaos":
        this.tickChaos();
        break;
      case "pyramid":
        this.tickPyramid();
        break;
      case "spiral":
        this.tickSpiral();
        break;
      default:
        this.tickDefault();
        break;
    }

    this.world.setFocusPosition(this.x, this.y, this.z);
  }

  private tickTower() {
    const placed = this.world.placeBlock({ x: this.x, y: this.y, z: this.z, color: this.randomColor() });
    if (placed) this.blocksPlaced++;

    if (this.tickCount % 3 === 0) {
      this.y++;
    }

    if (this.y > 20) {
      this.y = 0;
      this.x = this.clamp(this.x + Math.round((Math.random() - 0.5) * 4), -15, 15);
      this.z = this.clamp(this.z + Math.round((Math.random() - 0.5) * 4), -15, 15);
    }
  }

  private tickCity() {
    const placed = this.world.placeBlock({ x: this.x, y: this.y, z: this.z, color: this.randomColor() });
    if (placed) this.blocksPlaced++;

    const buildingHeight = 3 + Math.floor(this.buildingCount % 7) * 2;

    if (this.y < buildingHeight) {
      this.y++;
    } else {
      this.buildingCount++;
      this.y = 0;
      const gridStep = 4;
      const col = this.buildingCount % 7;
      const row = Math.floor(this.buildingCount / 7);
      this.x = col * gridStep - 12;
      this.z = row * gridStep - 12;
    }
  }

  private tickChaos() {
    this.x = this.clamp(Math.round((Math.random() - 0.5) * 28), -14, 14);
    this.y = Math.round(Math.random() * 10);
    this.z = this.clamp(Math.round((Math.random() - 0.5) * 28), -14, 14);
    const placed = this.world.placeBlock({ x: this.x, y: this.y, z: this.z, color: this.randomColor() });
    if (placed) this.blocksPlaced++;
  }

  private tickPyramid() {
    const layer = this.y;
    const maxLayer = 10;
    const halfSize = maxLayer - layer;

    if (halfSize <= 0) {
      this.y = 0;
      return;
    }

    const placed = this.world.placeBlock({ x: this.x, y: this.y, z: this.z, color: this.randomColor() });
    if (placed) this.blocksPlaced++;

    this.x++;
    if (this.x > halfSize) {
      this.x = -halfSize;
      this.z++;
      if (this.z > halfSize) {
        this.z = -halfSize;
        this.y++;
      }
    }
  }

  private tickSpiral() {
    const rad = (this.spiralAngle * Math.PI) / 180;
    this.x = Math.round(Math.cos(rad) * this.spiralRadius);
    this.z = Math.round(Math.sin(rad) * this.spiralRadius);

    const placed = this.world.placeBlock({ x: this.x, y: this.y, z: this.z, color: this.randomColor() });
    if (placed) this.blocksPlaced++;

    this.spiralAngle += 15;
    if (this.spiralAngle >= 360) {
      this.spiralAngle = 0;
      this.spiralRadius = Math.min(this.spiralRadius + 1, 14);
      this.y = Math.max(0, this.y - 1);
    }
  }

  private tickDefault() {
    const placed = this.world.placeBlock({ x: this.x, y: this.y, z: this.z, color: this.randomColor() });
    if (placed) this.blocksPlaced++;

    const dir = Math.floor(Math.random() * 6);
    const dx = [1, -1, 0, 0, 0, 0];
    const dy = [0, 0, 1, -1, 0, 0];
    const dz = [0, 0, 0, 0, 1, -1];
    this.x = this.clamp(this.x + dx[dir], -14, 14);
    this.y = this.clamp(this.y + dy[dir], 0, 12);
    this.z = this.clamp(this.z + dz[dir], -14, 14);
  }

  reset() {
    this.x = 0;
    this.y = 0;
    this.z = 0;
    this.tickCount = 0;
    this.blocksPlaced = 0;
    this.buildingCount = 0;
    this.spiralAngle = 0;
    this.spiralRadius = 1;
    this.baseX = 0;
    this.baseZ = 0;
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
}
