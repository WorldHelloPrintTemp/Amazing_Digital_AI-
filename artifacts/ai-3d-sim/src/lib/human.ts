import * as THREE from "three";
import { Personality } from "./dialogue";

export interface HumanData {
  name: string;
  personality: string;
  appearance: string;
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function makeLabel(text: string, bgColor: string, textColor: string, fontSize: number): THREE.Sprite {
  const canvas = makeCanvas(320, 64);
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = bgColor;
  roundRect(ctx, 6, 6, canvas.width - 12, canvas.height - 12, 12);
  ctx.fill();
  ctx.font = `bold ${fontSize}px Arial, sans-serif`;
  ctx.textAlign = "center";
  ctx.fillStyle = textColor;
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 + fontSize * 0.35);
  const texture = new THREE.CanvasTexture(canvas);
  const mat = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  return sprite;
}

function makeDialogueSprite(text: string): THREE.Sprite {
  const canvas = makeCanvas(384, 80);
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = "rgba(8,12,28,0.88)";
  roundRect(ctx, 4, 4, canvas.width - 8, canvas.height - 8, 14);
  ctx.fill();
  ctx.strokeStyle = "rgba(100,160,255,0.65)";
  ctx.lineWidth = 2;
  roundRect(ctx, 4, 4, canvas.width - 8, canvas.height - 8, 14);
  ctx.stroke();

  ctx.font = "20px Arial, sans-serif";
  ctx.fillStyle = "#dce8ff";
  ctx.textAlign = "center";

  const maxW = canvas.width - 28;
  const words = text.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(test).width > maxW) { lines.push(cur); cur = w; }
    else cur = test;
  }
  if (cur) lines.push(cur);

  const lh = 24;
  const startY = (canvas.height - lines.length * lh) / 2 + lh * 0.75;
  lines.forEach((line, i) => ctx.fillText(line, canvas.width / 2, startY + i * lh));

  const texture = new THREE.CanvasTexture(canvas);
  const mat = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false });
  return new THREE.Sprite(mat);
}

export class Human {
  readonly name: string;
  readonly personality: Personality;
  readonly appearance: string;
  readonly group: THREE.Group;

  private scene: THREE.Scene;
  private posX: number;
  private posY = 0;
  private posZ: number;
  private targetX: number;
  private targetZ: number;
  private arrived = true;
  private bobTime = 0;
  private walkSpeed: number;

  private headMesh!: THREE.Mesh;
  private legL!: THREE.Mesh;
  private legR!: THREE.Mesh;
  private armL!: THREE.Mesh;
  private armR!: THREE.Mesh;

  private dialogueSprite: THREE.Sprite | null = null;
  private dialogueTimer: ReturnType<typeof setTimeout> | null = null;

  readonly povCamera: THREE.PerspectiveCamera;

  onArrived: (() => void) | null = null;

  constructor(scene: THREE.Scene, data: HumanData, spawnX: number, spawnZ: number) {
    this.scene = scene;
    this.name = data.name;
    this.personality = this.parsePersonality(data.personality);
    this.appearance = data.appearance;
    this.posX = spawnX;
    this.posZ = spawnZ;
    this.targetX = spawnX;
    this.targetZ = spawnZ;

    this.walkSpeed = this.personality === "scared" ? 2.2
      : this.personality === "curious" ? 3.2
      : this.personality === "creative" ? 2.8
      : 2.5;

    this.group = new THREE.Group();
    this.group.position.set(spawnX, 0, spawnZ);

    this.buildMesh(data.appearance);

    const nameLabel = makeLabel(data.name, "rgba(0,0,0,0.65)", "#ffffff", 26);
    nameLabel.scale.set(1.7, 0.38, 1);
    nameLabel.position.set(0, 1.55, 0);
    this.group.add(nameLabel);

    this.povCamera = new THREE.PerspectiveCamera(85, 1.6, 0.05, 120);
    scene.add(this.group);
  }

  private parsePersonality(text: string): Personality {
    const l = text.toLowerCase();
    if (l.includes("curious") || l.includes("explore") || l.includes("adventur")) return "curious";
    if (l.includes("scared") || l.includes("afraid") || l.includes("fear") || l.includes("timid")) return "scared";
    if (l.includes("creative") || l.includes("build") || l.includes("artist") || l.includes("design")) return "creative";
    return "default";
  }

  private buildMesh(appearance: string) {
    const l = appearance.toLowerCase();

    let skinColor = 0xffe0b2;
    if (l.includes("dark") || l.includes("brown")) skinColor = 0x8d5524;
    else if (l.includes("pale") || l.includes("light")) skinColor = 0xffdbac;
    else if (l.includes("tan")) skinColor = 0xd2976b;

    let shirtColor = 0x3a6bc4;
    if (l.includes("red")) shirtColor = 0xb02020;
    else if (l.includes("green")) shirtColor = 0x2e7d32;
    else if (l.includes("yellow")) shirtColor = 0xd4a017;
    else if (l.includes("purple")) shirtColor = 0x6a1b9a;
    else if (l.includes("white")) shirtColor = 0xdddddd;
    else if (l.includes("black")) shirtColor = 0x1a1a1a;
    else if (l.includes("orange")) shirtColor = 0xc46020;

    const pantsColor = 0x1c2333;

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.35, 0.44, 0.2),
      new THREE.MeshLambertMaterial({ color: shirtColor })
    );
    body.position.set(0, 0.52, 0);
    body.castShadow = true;
    this.group.add(body);

    const headGeo = new THREE.BoxGeometry(0.28, 0.28, 0.28);
    const headMat = new THREE.MeshLambertMaterial({ color: skinColor });
    this.headMesh = new THREE.Mesh(headGeo, headMat);
    this.headMesh.position.set(0, 0.9, 0);
    this.headMesh.castShadow = true;
    this.group.add(this.headMesh);

    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.31, 0.11, 0.05),
      new THREE.MeshLambertMaterial({ color: 0x0a0a0a, emissive: 0x0033cc, emissiveIntensity: 0.5 })
    );
    visor.position.set(0, 0.9, 0.165);
    this.group.add(visor);

    const glowStrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.25, 0.045, 0.02),
      new THREE.MeshLambertMaterial({ color: 0x00aaff, emissive: 0x00aaff, emissiveIntensity: 2 })
    );
    glowStrip.position.set(0, 0.9, 0.193);
    this.group.add(glowStrip);

    const band = new THREE.Mesh(
      new THREE.BoxGeometry(0.37, 0.055, 0.33),
      new THREE.MeshLambertMaterial({ color: 0x1a1a1a })
    );
    band.position.set(0, 0.975, 0);
    this.group.add(band);

    const legGeo = new THREE.BoxGeometry(0.11, 0.3, 0.12);
    const legMat = new THREE.MeshLambertMaterial({ color: pantsColor });
    this.legL = new THREE.Mesh(legGeo, legMat);
    this.legL.position.set(-0.09, 0.15, 0);
    this.legL.castShadow = true;
    this.group.add(this.legL);
    this.legR = new THREE.Mesh(legGeo, legMat);
    this.legR.position.set(0.09, 0.15, 0);
    this.legR.castShadow = true;
    this.group.add(this.legR);

    const armGeo = new THREE.BoxGeometry(0.09, 0.3, 0.1);
    const armMat = new THREE.MeshLambertMaterial({ color: skinColor });
    this.armL = new THREE.Mesh(armGeo, armMat);
    this.armL.position.set(-0.23, 0.52, 0);
    this.armL.castShadow = true;
    this.group.add(this.armL);
    this.armR = new THREE.Mesh(armGeo, armMat);
    this.armR.position.set(0.23, 0.52, 0);
    this.armR.castShadow = true;
    this.group.add(this.armR);
  }

  showDialogue(text: string) {
    if (this.dialogueTimer) clearTimeout(this.dialogueTimer);
    this.clearDialogue();

    const sprite = makeDialogueSprite(text);
    sprite.scale.set(2.2, 0.5, 1);
    sprite.position.set(0, 1.95, 0);
    this.group.add(sprite);
    this.dialogueSprite = sprite;

    this.dialogueTimer = setTimeout(() => this.clearDialogue(), 4500);
  }

  private clearDialogue() {
    if (this.dialogueSprite) {
      this.group.remove(this.dialogueSprite);
      (this.dialogueSprite.material as THREE.SpriteMaterial).map?.dispose();
      (this.dialogueSprite.material as THREE.SpriteMaterial).dispose();
      this.dialogueSprite = null;
    }
  }

  walkTo(tx: number, tz: number) {
    this.targetX = tx;
    this.targetZ = tz;
    this.arrived = false;
  }

  isArrived(): boolean { return this.arrived; }

  getPosition(): { x: number; y: number; z: number } {
    return { x: this.posX, y: this.posY, z: this.posZ };
  }

  getPOVCamera(): THREE.PerspectiveCamera {
    const wp = new THREE.Vector3();
    this.headMesh.getWorldPosition(wp);
    this.povCamera.position.set(wp.x, wp.y + 0.08, wp.z);
    const dir = new THREE.Vector3(
      Math.sin(this.group.rotation.y), -0.05, Math.cos(this.group.rotation.y)
    ).normalize();
    this.povCamera.lookAt(wp.clone().add(dir.multiplyScalar(8)));
    return this.povCamera;
  }

  update(delta: number) {
    if (this.arrived) {
      this.bobTime += delta * 0.8;
      this.group.position.y = Math.sin(this.bobTime) * 0.018;
      return;
    }

    this.bobTime += delta * 3.5;

    const dx = this.targetX - this.posX;
    const dz = this.targetZ - this.posZ;
    const dist = Math.sqrt(dx * dx + dz * dz);

    if (dist < 0.1) {
      this.posX = this.targetX;
      this.posZ = this.targetZ;
      this.arrived = true;
      this.group.position.set(this.posX, this.posY, this.posZ);
      if (this.onArrived) this.onArrived();
      return;
    }

    const speed = this.walkSpeed * delta;
    const nx = dx / dist;
    const nz = dz / dist;
    this.posX += nx * Math.min(speed, dist);
    this.posZ += nz * Math.min(speed, dist);

    const targetAngle = Math.atan2(dx, dz);
    let angleDiff = targetAngle - this.group.rotation.y;
    while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
    while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
    this.group.rotation.y += angleDiff * 0.18;

    this.group.position.set(
      this.posX,
      this.posY + Math.abs(Math.sin(this.bobTime)) * 0.055,
      this.posZ
    );

    const swing = Math.sin(this.bobTime) * 0.55;
    this.legL.rotation.x = swing;
    this.legR.rotation.x = -swing;
    this.armL.rotation.x = -swing * 0.45;
    this.armR.rotation.x = swing * 0.45;
  }

  dispose() {
    if (this.dialogueTimer) clearTimeout(this.dialogueTimer);
    this.clearDialogue();
    this.scene.remove(this.group);
  }
}
