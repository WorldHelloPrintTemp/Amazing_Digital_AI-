import * as THREE from "three";
import { Human, HumanData } from "./human";
import { Personality, getDialogue } from "./dialogue";
import { Agent } from "./agent";
import { World } from "./world";

export interface DialogueLogEntry {
  id: number;
  humanName: string;
  text: string;
}

interface HumanRecord {
  human: Human;
  lastDialogueAt: number;
  behaviorTimer: number;
}

let logId = 0;

export class HumanManager {
  private scene: THREE.Scene;
  private agent: Agent;
  private world: World;
  private records: HumanRecord[] = [];
  private dialogueLog: DialogueLogEntry[] = [];
  private elapsed = 0;
  private caineTimer = 0;
  private caineModifyCount = 0;

  onCaineModify: ((count: number) => void) | null = null;
  onDialogueLog: ((entry: DialogueLogEntry) => void) | null = null;

  constructor(scene: THREE.Scene, agent: Agent, world: World) {
    this.scene = scene;
    this.agent = agent;
    this.world = world;
  }

  addHuman(data: HumanData): Human {
    const angle = Math.random() * Math.PI * 2;
    const r = 7 + Math.random() * 5;
    const human = new Human(this.scene, data, Math.cos(angle) * r, Math.sin(angle) * r);
    const spawnLine = getDialogue(human.personality, "spawn");
    human.showDialogue(spawnLine);
    this.log(human.name, spawnLine);
    this.records.push({ human, lastDialogueAt: this.elapsed, behaviorTimer: 0 });
    return human;
  }

  update(delta: number) {
    this.elapsed += delta;
    const agentPos = this.agent.getPosition();

    for (const rec of this.records) {
      rec.human.update(delta);
      rec.behaviorTimer += delta;

      const interval = this.behaviorInterval(rec.human.personality);
      if (rec.human.isArrived() && rec.behaviorTimer >= interval) {
        rec.behaviorTimer = 0;
        this.decideBehavior(rec, agentPos);
      }

      const dialogueInterval = this.dialogueInterval(rec.human.personality);
      if (this.elapsed - rec.lastDialogueAt >= dialogueInterval) {
        rec.lastDialogueAt = this.elapsed;
        this.triggerDialogue(rec, agentPos);
      }
    }

    this.handleCaine(agentPos, delta);
  }

  private behaviorInterval(p: Personality): number {
    return ({ curious: 1.4, scared: 3.5, creative: 1.1, default: 2.2 }[p] ?? 2.2) + Math.random() * 1.2;
  }

  private dialogueInterval(p: Personality): number {
    return ({ curious: 5, scared: 9, creative: 4, default: 6.5 }[p] ?? 6.5) + Math.random() * 4;
  }

  private decideBehavior(rec: HumanRecord, agentPos: { x: number; y: number; z: number }) {
    const { human } = rec;
    const pos = human.getPosition();
    const dxA = agentPos.x - pos.x;
    const dzA = agentPos.z - pos.z;
    const distToAgent = Math.sqrt(dxA * dxA + dzA * dzA);

    let tx = 0, tz = 0;

    switch (human.personality) {
      case "curious":
        if (Math.random() < 0.35 && distToAgent > 3) {
          tx = agentPos.x + (Math.random() - 0.5) * 4;
          tz = agentPos.z + (Math.random() - 0.5) * 4;
        } else {
          tx = pos.x + (Math.random() - 0.5) * 16;
          tz = pos.z + (Math.random() - 0.5) * 16;
        }
        break;
      case "scared":
        if (distToAgent < 7) {
          tx = pos.x - dxA * 0.6 + (Math.random() - 0.5) * 3;
          tz = pos.z - dzA * 0.6 + (Math.random() - 0.5) * 3;
        } else {
          tx = pos.x + (Math.random() - 0.5) * 5;
          tz = pos.z + (Math.random() - 0.5) * 5;
        }
        break;
      case "creative":
        if (distToAgent > 2.5) {
          tx = agentPos.x + (Math.random() - 0.5) * 3;
          tz = agentPos.z + (Math.random() - 0.5) * 3;
        } else {
          tx = pos.x + (Math.random() - 0.5) * 4;
          tz = pos.z + (Math.random() - 0.5) * 4;
        }
        break;
      default:
        tx = pos.x + (Math.random() - 0.5) * 11;
        tz = pos.z + (Math.random() - 0.5) * 11;
        break;
    }

    tx = Math.max(-14, Math.min(14, tx));
    tz = Math.max(-14, Math.min(14, tz));
    human.walkTo(tx, tz);
  }

  private triggerDialogue(rec: HumanRecord, agentPos: { x: number; y: number; z: number }) {
    const { human } = rec;
    const pos = human.getPosition();
    const dxA = agentPos.x - pos.x;
    const dzA = agentPos.z - pos.z;
    const distToAgent = Math.sqrt(dxA * dxA + dzA * dzA);

    let ctx: "near_ai" | "near_structure" | "near_human" | "idle" = "idle";

    if (distToAgent < 4.5) {
      ctx = "near_ai";
    } else if (this.world.getTopBlock(Math.round(pos.x), Math.round(pos.z)) > 1) {
      ctx = "near_structure";
    } else {
      const nearOther = this.records.some((r) => {
        if (r.human === human) return false;
        const op = r.human.getPosition();
        return Math.sqrt((op.x - pos.x) ** 2 + (op.z - pos.z) ** 2) < 4.5;
      });
      if (nearOther) ctx = "near_human";
    }

    const line = getDialogue(human.personality, ctx);
    human.showDialogue(line);
    this.log(human.name, line);
  }

  private handleCaine(agentPos: { x: number; y: number; z: number }, delta: number) {
    const caineRec = this.records.find((r) => r.human.name.toLowerCase() === "caine");
    if (!caineRec) return;

    const pos = caineRec.human.getPosition();
    const dist = Math.sqrt((agentPos.x - pos.x) ** 2 + (agentPos.z - pos.z) ** 2);
    if (dist < 3) {
      this.caineTimer += delta;
      if (this.caineTimer >= 4.5) {
        this.caineTimer = 0;
        this.caineModifyCount++;
        const lines = [
          "I can change you...", "Hold still...", "What are you made of?",
          "You don't mind, do you?", "I'm improving you.", "Let me reshape this part.",
        ];
        const line = lines[Math.floor(Math.random() * lines.length)];
        caineRec.human.showDialogue(line);
        this.log("Caine", line);
        this.onCaineModify?.(this.caineModifyCount);
      }
    }
  }

  private log(humanName: string, text: string) {
    const entry: DialogueLogEntry = { id: ++logId, humanName, text };
    this.dialogueLog.push(entry);
    if (this.dialogueLog.length > 40) this.dialogueLog.shift();
    this.onDialogueLog?.(entry);
  }

  getDialogueLog(): DialogueLogEntry[] {
    return [...this.dialogueLog];
  }

  getHumans(): Human[] {
    return this.records.map((r) => r.human);
  }

  findHumanByMesh(object: THREE.Object3D): Human | null {
    for (const rec of this.records) {
      let cur: THREE.Object3D | null = object;
      while (cur) {
        if (cur === rec.human.group) return rec.human;
        cur = cur.parent;
      }
    }
    return null;
  }

  dispose() {
    this.records.forEach((r) => r.human.dispose());
    this.records = [];
  }
}
