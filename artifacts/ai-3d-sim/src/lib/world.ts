import * as THREE from "three";

export interface Block {
  x: number;
  y: number;
  z: number;
  color: string;
}

const BLOCK_SIZE = 0.6;

export class World {
  private scene: THREE.Scene;
  private blocks: Map<string, THREE.Mesh> = new Map();
  private heightMap: Map<string, number> = new Map();
  private focusMesh: THREE.Mesh | null = null;
  private previewMesh: THREE.Mesh | null = null;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.setupGrid();
    this.setupFocusIndicator();
    this.setupPreviewIndicator();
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
    const geo = new THREE.BoxGeometry(BLOCK_SIZE + 0.08, BLOCK_SIZE + 0.08, BLOCK_SIZE + 0.08);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x00ffff,
      wireframe: true,
      transparent: true,
      opacity: 0.7,
    });
    this.focusMesh = new THREE.Mesh(geo, mat);
    this.focusMesh.visible = false;
    this.scene.add(this.focusMesh);
  }

  private setupPreviewIndicator() {
    const geo = new THREE.BoxGeometry(BLOCK_SIZE, BLOCK_SIZE, BLOCK_SIZE);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffd700,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    });
    this.previewMesh = new THREE.Mesh(geo, mat);
    this.previewMesh.visible = false;

    const edgesGeo = new THREE.EdgesGeometry(geo);
    const edgesMat = new THREE.LineBasicMaterial({ color: 0xffd700, transparent: true, opacity: 0.9 });
    const edges = new THREE.LineSegments(edgesGeo, edgesMat);
    this.previewMesh.add(edges);
    this.scene.add(this.previewMesh);
  }

  private blockKey(x: number, y: number, z: number): string {
    return `${x},${y},${z}`;
  }

  private colKey(x: number, z: number): string {
    return `${x},${z}`;
  }

  placeBlock(block: Block): boolean {
    const key = this.blockKey(block.x, block.y, block.z);
    if (this.blocks.has(key)) return false;

    const geometry = new THREE.BoxGeometry(BLOCK_SIZE, BLOCK_SIZE, BLOCK_SIZE);
    const color = new THREE.Color(block.color);
    const material = new THREE.MeshLambertMaterial({ color });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(block.x, block.y * BLOCK_SIZE + BLOCK_SIZE / 2 - 0.5, block.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    const edgesGeo = new THREE.EdgesGeometry(geometry);
    const edgesMat = new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.2 });
    const edges = new THREE.LineSegments(edgesGeo, edgesMat);
    mesh.add(edges);

    this.scene.add(mesh);
    this.blocks.set(key, mesh);

    const ck = this.colKey(block.x, block.z);
    const prev = this.heightMap.get(ck) ?? -1;
    if (block.y > prev) this.heightMap.set(ck, block.y);

    return true;
  }

  hasBlock(x: number, y: number, z: number): boolean {
    return this.blocks.has(this.blockKey(x, y, z));
  }

  getTopBlock(x: number, z: number): number {
    return (this.heightMap.get(this.colKey(x, z)) ?? -1) + 1;
  }

  setFocusPosition(x: number, y: number, z: number) {
    if (this.focusMesh) {
      this.focusMesh.position.set(x, y * BLOCK_SIZE + BLOCK_SIZE / 2 - 0.5, z);
      this.focusMesh.visible = true;
    }
  }

  showPreview(x: number, y: number, z: number) {
    if (this.previewMesh) {
      this.previewMesh.position.set(x, y * BLOCK_SIZE + BLOCK_SIZE / 2 - 0.5, z);
      this.previewMesh.visible = true;
    }
  }

  clearPreview() {
    if (this.previewMesh) this.previewMesh.visible = false;
  }

  reset() {
    this.blocks.forEach((mesh) => {
      this.scene.remove(mesh);
      mesh.geometry.dispose();
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => m.dispose());
      } else {
        (mesh.material as THREE.Material).dispose();
      }
    });
    this.blocks.clear();
    this.heightMap.clear();
    if (this.focusMesh) this.focusMesh.visible = false;
    if (this.previewMesh) this.previewMesh.visible = false;
  }

  getBlockCount(): number {
    return this.blocks.size;
  }
}
