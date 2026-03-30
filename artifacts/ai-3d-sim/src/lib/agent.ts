import * as THREE from "three";

export interface AgentAnimState {
  px: number;
  py: number;
  pz: number;
  walking: boolean;
}

export class Agent {
  private scene: THREE.Scene;
  group: THREE.Group;

  private posX = 0;
  private posY = 0;
  private posZ = 0;

  private targetX = 0;
  private targetY = 0;
  private targetZ = 0;

  private walkSpeed = 5;
  private bobTime = 0;
  private arrived = true;

  private body!: THREE.Mesh;
  private head!: THREE.Mesh;
  private legL!: THREE.Mesh;
  private legR!: THREE.Mesh;
  private armL!: THREE.Mesh;
  private armR!: THREE.Mesh;
  private glow!: THREE.PointLight;

  onArrived: (() => void) | null = null;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.buildMesh();
    scene.add(this.group);
    this.group.position.set(0, 0, 0);
  }

  private buildMesh() {
    const bodyColor = 0x00e5ff;
    const darkColor = 0x007a99;
    const headColor = 0xffe0b2;

    const bodyGeo = new THREE.BoxGeometry(0.38, 0.5, 0.22);
    const bodyMat = new THREE.MeshLambertMaterial({ color: bodyColor });
    this.body = new THREE.Mesh(bodyGeo, bodyMat);
    this.body.position.set(0, 0.55, 0);
    this.body.castShadow = true;
    this.group.add(this.body);

    const headGeo = new THREE.BoxGeometry(0.3, 0.3, 0.3);
    const headMat = new THREE.MeshLambertMaterial({ color: headColor });
    this.head = new THREE.Mesh(headGeo, headMat);
    this.head.position.set(0, 0.95, 0);
    this.head.castShadow = true;
    this.group.add(this.head);

    const antennaGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.18, 6);
    const antennaMat = new THREE.MeshLambertMaterial({ color: 0x00ffff });
    const antenna = new THREE.Mesh(antennaGeo, antennaMat);
    antenna.position.set(0, 1.19, 0);
    this.group.add(antenna);
    const tipGeo = new THREE.SphereGeometry(0.04, 6, 6);
    const tipMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x00ffff, emissiveIntensity: 1 });
    const tip = new THREE.Mesh(tipGeo, tipMat);
    tip.position.set(0, 1.29, 0);
    this.group.add(tip);

    const legGeo = new THREE.BoxGeometry(0.12, 0.34, 0.14);
    const legMat = new THREE.MeshLambertMaterial({ color: darkColor });
    this.legL = new THREE.Mesh(legGeo, legMat);
    this.legL.position.set(-0.1, 0.17, 0);
    this.legL.castShadow = true;
    this.group.add(this.legL);

    this.legR = new THREE.Mesh(legGeo, legMat);
    this.legR.position.set(0.1, 0.17, 0);
    this.legR.castShadow = true;
    this.group.add(this.legR);

    const armGeo = new THREE.BoxGeometry(0.1, 0.34, 0.12);
    const armMat = new THREE.MeshLambertMaterial({ color: bodyColor });
    this.armL = new THREE.Mesh(armGeo, armMat);
    this.armL.position.set(-0.26, 0.55, 0);
    this.armL.castShadow = true;
    this.group.add(this.armL);

    this.armR = new THREE.Mesh(armGeo, armMat);
    this.armR.position.set(0.26, 0.55, 0);
    this.armR.castShadow = true;
    this.group.add(this.armR);

    this.glow = new THREE.PointLight(0x00e5ff, 1.2, 3.5);
    this.glow.position.set(0, 0.7, 0);
    this.group.add(this.glow);
  }

  walkTo(tx: number, ty: number, tz: number) {
    this.targetX = tx;
    this.targetY = Math.max(0, ty);
    this.targetZ = tz;
    this.arrived = false;
  }

  isArrived(): boolean {
    return this.arrived;
  }

  getPosition(): { x: number; y: number; z: number } {
    return { x: Math.round(this.posX), y: Math.round(this.posY), z: Math.round(this.posZ) };
  }

  update(delta: number) {
    if (this.arrived) {
      this.bobTime += delta * 0.8;
      this.group.position.y = Math.sin(this.bobTime) * 0.02;
      this.armL.rotation.x = Math.sin(this.bobTime) * 0.05;
      this.armR.rotation.x = -Math.sin(this.bobTime) * 0.05;
      return;
    }

    this.bobTime += delta * 4;

    const dx = this.targetX - this.posX;
    const dy = this.targetY - this.posY;
    const dz = this.targetZ - this.posZ;
    const dist = Math.sqrt(dx * dx + dz * dz);

    if (dist < 0.08 && Math.abs(dy) < 0.08) {
      this.posX = this.targetX;
      this.posY = this.targetY;
      this.posZ = this.targetZ;
      this.arrived = true;
      this.group.position.set(this.posX, this.posY, this.posZ);
      if (this.onArrived) this.onArrived();
      return;
    }

    const speed = this.walkSpeed * delta;

    if (dist > 0.01) {
      const nx = dx / dist;
      const nz = dz / dist;
      this.posX += nx * Math.min(speed, dist);
      this.posZ += nz * Math.min(speed, dist);

      const targetAngle = Math.atan2(dx, dz);
      const currentAngle = this.group.rotation.y;
      let angleDiff = targetAngle - currentAngle;
      while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
      while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
      this.group.rotation.y += angleDiff * 0.25;
    }

    this.posY += (this.targetY - this.posY) * 0.18;

    this.group.position.set(
      this.posX,
      this.posY + Math.abs(Math.sin(this.bobTime)) * 0.06,
      this.posZ
    );

    const swing = Math.sin(this.bobTime) * 0.6;
    this.legL.rotation.x = swing;
    this.legR.rotation.x = -swing;
    this.armL.rotation.x = -swing * 0.5;
    this.armR.rotation.x = swing * 0.5;
  }

  playPlaceAnimation() {
    this.armR.rotation.x = -1.2;
    setTimeout(() => { this.armR.rotation.x = 0; }, 200);
  }

  applyModification(count: number) {
    if (count === 1) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.32, 0.04, 8, 24),
        new THREE.MeshLambertMaterial({ color: 0xff66cc, emissive: 0xff66cc, emissiveIntensity: 0.9 })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, 0.55, 0);
      this.group.add(ring);
    } else if (count === 2) {
      (this.body.material as THREE.MeshLambertMaterial).color.setHex(0xff44aa);
      (this.body.material as THREE.MeshLambertMaterial).emissive.setHex(0x441133);
      (this.body.material as THREE.MeshLambertMaterial).emissiveIntensity = 0.4;
    } else if (count === 3) {
      this.group.scale.set(1.18, 1.18, 1.18);
    } else if (count === 4) {
      const spike1 = new THREE.Mesh(
        new THREE.ConeGeometry(0.06, 0.22, 5),
        new THREE.MeshLambertMaterial({ color: 0x00ffcc, emissive: 0x00ffcc, emissiveIntensity: 1 })
      );
      spike1.position.set(0.22, 0.75, 0);
      this.group.add(spike1);
      const spike2 = new THREE.Mesh(
        new THREE.ConeGeometry(0.06, 0.22, 5),
        new THREE.MeshLambertMaterial({ color: 0x00ffcc, emissive: 0x00ffcc, emissiveIntensity: 1 })
      );
      spike2.position.set(-0.22, 0.75, 0);
      this.group.add(spike2);
    } else if (count >= 5) {
      this.glow.color.setHex(0xff44cc);
      this.glow.intensity = 2.8;
      this.glow.distance = 6;
    }
  }

  reset() {
    this.posX = 0;
    this.posY = 0;
    this.posZ = 0;
    this.targetX = 0;
    this.targetY = 0;
    this.targetZ = 0;
    this.arrived = true;
    this.bobTime = 0;
    this.group.position.set(0, 0, 0);
    this.group.rotation.y = 0;
  }

  dispose() {
    this.scene.remove(this.group);
  }
}
