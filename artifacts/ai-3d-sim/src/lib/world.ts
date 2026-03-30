import * as THREE from "three";

export interface Block {
  x: number;
  y: number;
  z: number;
  color: string;
}

export class World {
  private scene: THREE.Scene;
  private blocks: Map<string, THREE.Mesh> = new Map();
  private focusMesh: THREE.Mesh | null = null;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.setupGrid();
    this.setupFocusIndicator();
  }

  private setupGrid() {
    const gridHelper = new THREE.GridHelper(40, 40, 0x334155, 0x1e293b);
    gridHelper.position.y = -0.5;
    this.scene.add(gridHelper);

    const groundGeo = new THREE.PlaneGeometry(40, 40);
    const groundMat = new THREE.MeshLambertMaterial({ color: 0x0f172a, side: THREE.DoubleSide });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.51;
    this.scene.add(ground);
  }

  private setupFocusIndicator() {
    const geo = new THREE.BoxGeometry(1.1, 1.1, 1.1);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x00ffff,
      wireframe: true,
      transparent: true,
      opacity: 0.8,
    });
    this.focusMesh = new THREE.Mesh(geo, mat);
    this.focusMesh.visible = false;
    this.scene.add(this.focusMesh);
  }

  private blockKey(x: number, y: number, z: number): string {
    return `${x},${y},${z}`;
  }

  placeBlock(block: Block): boolean {
    const key = this.blockKey(block.x, block.y, block.z);
    if (this.blocks.has(key)) return false;

    const geometry = new THREE.BoxGeometry(0.95, 0.95, 0.95);
    const color = new THREE.Color(block.color);
    const material = new THREE.MeshLambertMaterial({ color });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(block.x, block.y, block.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    const edgesGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(0.95, 0.95, 0.95));
    const edgesMat = new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25 });
    const edges = new THREE.LineSegments(edgesGeo, edgesMat);
    mesh.add(edges);

    this.scene.add(mesh);
    this.blocks.set(key, mesh);
    return true;
  }

  hasBlock(x: number, y: number, z: number): boolean {
    return this.blocks.has(this.blockKey(x, y, z));
  }

  setFocusPosition(x: number, y: number, z: number) {
    if (this.focusMesh) {
      this.focusMesh.position.set(x, y, z);
      this.focusMesh.visible = true;
    }
  }

  reset() {
    this.blocks.forEach((mesh) => {
      this.scene.remove(mesh);
      mesh.geometry.dispose();
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => m.dispose());
      } else {
        mesh.material.dispose();
      }
    });
    this.blocks.clear();
    if (this.focusMesh) this.focusMesh.visible = false;
  }

  getBlockCount(): number {
    return this.blocks.size;
  }
}
