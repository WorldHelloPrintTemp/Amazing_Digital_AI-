import { useEffect, useRef, useState, useCallback } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { World } from "@/lib/world";
import { AIBuilder, BuildMode, AIState } from "@/lib/ai";
import { extractDominantColors } from "@/lib/colorExtractor";

const DEFAULT_COLORS = ["#4f46e5", "#7c3aed", "#2563eb", "#0891b2", "#059669", "#d97706"];

export default function Simulation() {
  const mountRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const worldRef = useRef<World | null>(null);
  const aiRef = useRef<AIBuilder | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState(300);
  const [aiState, setAiState] = useState<AIState>({ x: 0, y: 0, z: 0, action: "Idle", blocksPlaced: 0 });
  const [inspiration, setInspiration] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [uploadedColors, setUploadedColors] = useState<string[]>([]);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [currentMode, setCurrentMode] = useState<BuildMode>("default");

  const [webglError, setWebglError] = useState(false);

  useEffect(() => {
    if (!mountRef.current) return;

    const testCanvas = document.createElement("canvas");
    const testCtx = testCanvas.getContext("webgl") || testCanvas.getContext("experimental-webgl");
    if (!testCtx) {
      setWebglError(true);
      return;
    }

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a0f1e);
    scene.fog = new THREE.FogExp2(0x0a0f1e, 0.025);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(60, mountRef.current.clientWidth / mountRef.current.clientHeight, 0.1, 200);
    camera.position.set(20, 18, 25);
    camera.lookAt(0, 0, 0);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance", failIfMajorPerformanceCaveat: false });
    renderer.setSize(mountRef.current.clientWidth, mountRef.current.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    mountRef.current.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const ambient = new THREE.AmbientLight(0x334155, 1.2);
    scene.add(ambient);

    const dirLight = new THREE.DirectionalLight(0xffffff, 2.5);
    dirLight.position.set(20, 30, 10);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 2048;
    dirLight.shadow.mapSize.height = 2048;
    dirLight.shadow.camera.near = 1;
    dirLight.shadow.camera.far = 100;
    dirLight.shadow.camera.left = -25;
    dirLight.shadow.camera.right = 25;
    dirLight.shadow.camera.top = 25;
    dirLight.shadow.camera.bottom = -25;
    scene.add(dirLight);

    const fillLight = new THREE.PointLight(0x4f46e5, 1.5, 40);
    fillLight.position.set(-10, 8, -10);
    scene.add(fillLight);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI / 2.05;
    controls.minDistance = 5;
    controls.maxDistance = 80;
    controlsRef.current = controls;

    const world = new World(scene);
    worldRef.current = world;

    const ai = new AIBuilder(world);
    aiRef.current = ai;

    const animate = () => {
      animFrameRef.current = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!mountRef.current || !cameraRef.current || !rendererRef.current) return;
      cameraRef.current.aspect = mountRef.current.clientWidth / mountRef.current.clientHeight;
      cameraRef.current.updateProjectionMatrix();
      rendererRef.current.setSize(mountRef.current.clientWidth, mountRef.current.clientHeight);
    };

    window.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("resize", handleResize);
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      if (intervalRef.current) clearInterval(intervalRef.current);
      renderer.dispose();
      if (mountRef.current) {
        mountRef.current.removeChild(renderer.domElement);
      }
    };
  }, []);

  const stopLoop = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  const startLoop = useCallback((ms: number) => {
    stopLoop();
    intervalRef.current = setInterval(() => {
      if (!aiRef.current) return;
      aiRef.current.tick();
      setAiState({ ...aiRef.current.getState() });
    }, ms);
  }, [stopLoop]);

  useEffect(() => {
    if (running) {
      startLoop(speed);
    } else {
      stopLoop();
    }
  }, [running, speed, startLoop, stopLoop]);

  const handleStart = () => setRunning(true);
  const handleStop = () => setRunning(false);

  const handleReset = () => {
    setRunning(false);
    stopLoop();
    worldRef.current?.reset();
    aiRef.current?.reset();
    setAiState({ x: 0, y: 0, z: 0, action: "Idle", blocksPlaced: 0 });
  };

  const handleApplyInspiration = () => {
    if (!aiRef.current) return;
    const mode = aiRef.current.detectMode(inspiration);
    setCurrentMode(mode);
    aiRef.current.setMode(mode);
    if (uploadedColors.length > 0) {
      aiRef.current.setColors(uploadedColors);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const preview = URL.createObjectURL(file);
    setImagePreview(preview);
    const colors = await extractDominantColors(file);
    setUploadedColors(colors);
    if (aiRef.current) {
      aiRef.current.setColors(colors);
    }
  };

  const handleSpeedChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = Number(e.target.value);
    setSpeed(val);
  };

  const modeLabel: Record<BuildMode, string> = {
    city: "City",
    tower: "Tower",
    chaos: "Chaos",
    pyramid: "Pyramid",
    spiral: "Spiral",
    default: "Wander",
  };

  const modeColor: Record<BuildMode, string> = {
    city: "#f59e0b",
    tower: "#3b82f6",
    chaos: "#ef4444",
    pyramid: "#10b981",
    spiral: "#a855f7",
    default: "#6b7280",
  };

  if (webglError) {
    return (
      <div className="relative w-full h-screen bg-[#0a0f1e] flex items-center justify-center">
        <div className="text-center p-8 bg-black/60 border border-white/10 rounded-2xl max-w-md">
          <div className="text-4xl mb-4">🎮</div>
          <h2 className="text-white text-xl font-bold mb-2">WebGL Required</h2>
          <p className="text-white/50 text-sm">
            This 3D simulation requires WebGL support. Please open this app in a browser with hardware acceleration enabled.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full h-screen bg-[#0a0f1e] overflow-hidden select-none">
      <div ref={mountRef} className="absolute inset-0" />

      <div className="absolute top-3 left-3 z-20 bg-black/60 backdrop-blur-sm border border-white/10 rounded-xl p-3 text-xs font-mono min-w-[200px]">
        <div className="text-cyan-400 font-bold text-sm mb-2 flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
          AI Builder
        </div>
        <div className="text-white/70 space-y-1">
          <div>
            <span className="text-white/40">POS</span>{" "}
            <span className="text-white">({aiState.x}, {aiState.y}, {aiState.z})</span>
          </div>
          <div>
            <span className="text-white/40">MODE</span>{" "}
            <span style={{ color: modeColor[currentMode] }}>{modeLabel[currentMode]}</span>
          </div>
          <div>
            <span className="text-white/40">BLOCKS</span>{" "}
            <span className="text-white">{aiState.blocksPlaced}</span>
          </div>
          <div className="text-white/50 pt-1 border-t border-white/10 text-[10px] leading-tight">
            {aiState.action}
          </div>
        </div>
      </div>

      <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 bg-black/60 backdrop-blur-sm border border-white/10 rounded-xl px-3 py-2">
        <button
          onClick={handleStart}
          disabled={running}
          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:bg-emerald-900 disabled:text-emerald-600 text-white transition-all"
        >
          ▶ Start
        </button>
        <button
          onClick={handleStop}
          disabled={!running}
          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-600 hover:bg-amber-500 disabled:bg-amber-900 disabled:text-amber-600 text-white transition-all"
        >
          ⏸ Pause
        </button>
        <button
          onClick={handleReset}
          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-700 hover:bg-rose-600 text-white transition-all"
        >
          ↺ Reset
        </button>
        <div className="flex items-center gap-2 ml-2 pl-2 border-l border-white/10">
          <span className="text-white/50 text-xs">Speed</span>
          <input
            type="range"
            min={50}
            max={800}
            step={50}
            value={speed}
            onChange={handleSpeedChange}
            className="w-24 accent-indigo-500"
          />
          <span className="text-white/60 text-xs w-12">{speed}ms</span>
        </div>
        {running && (
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse ml-1" />
        )}
      </div>

      <button
        onClick={() => setSidebarOpen((v) => !v)}
        className="absolute top-3 right-3 z-30 bg-black/60 backdrop-blur-sm border border-white/10 rounded-xl px-3 py-2 text-white/70 hover:text-white text-xs transition-all"
      >
        {sidebarOpen ? "▶ Hide" : "◀ Panel"}
      </button>

      {sidebarOpen && (
        <div className="absolute top-14 right-3 z-20 w-64 bg-black/70 backdrop-blur-sm border border-white/10 rounded-xl p-4 text-xs space-y-4">
          <div>
            <div className="text-white/40 uppercase tracking-widest text-[10px] mb-2">Inspiration Words</div>
            <div className="flex gap-2">
              <input
                type="text"
                value={inspiration}
                onChange={(e) => setInspiration(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleApplyInspiration()}
                placeholder="tower, city, chaos..."
                className="flex-1 bg-white/5 border border-white/10 rounded-lg px-2 py-1.5 text-white placeholder-white/20 text-xs outline-none focus:border-indigo-500"
              />
              <button
                onClick={handleApplyInspiration}
                className="px-2 py-1.5 bg-indigo-600 hover:bg-indigo-500 rounded-lg text-white text-xs transition-all"
              >
                Apply
              </button>
            </div>
            <div className="mt-2 flex flex-wrap gap-1">
              {(["tower", "city", "chaos", "pyramid", "spiral"] as BuildMode[]).map((m) => (
                <button
                  key={m}
                  onClick={() => {
                    setInspiration(m);
                    setCurrentMode(m);
                    aiRef.current?.setMode(m);
                  }}
                  className="px-2 py-0.5 rounded-full text-[10px] border transition-all"
                  style={{
                    borderColor: modeColor[m],
                    color: currentMode === m ? "#000" : modeColor[m],
                    backgroundColor: currentMode === m ? modeColor[m] : "transparent",
                  }}
                >
                  {modeLabel[m]}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-white/40 uppercase tracking-widest text-[10px] mb-2">Image Colors</div>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="w-full py-2 rounded-lg border border-dashed border-white/20 text-white/40 hover:text-white/70 hover:border-white/40 transition-all text-xs"
            >
              {imagePreview ? "Change Image" : "Upload Image"}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleImageUpload}
              className="hidden"
            />
            {imagePreview && (
              <div className="mt-2 rounded-lg overflow-hidden border border-white/10">
                <img src={imagePreview} alt="Uploaded" className="w-full h-24 object-cover" />
              </div>
            )}
            {uploadedColors.length > 0 && (
              <div className="mt-2">
                <div className="text-white/30 text-[10px] mb-1">Extracted colors:</div>
                <div className="flex flex-wrap gap-1">
                  {uploadedColors.map((c, i) => (
                    <div
                      key={i}
                      className="w-6 h-6 rounded border border-white/10"
                      style={{ backgroundColor: c }}
                      title={c}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>

          <div>
            <div className="text-white/40 uppercase tracking-widest text-[10px] mb-2">Controls</div>
            <div className="text-white/30 text-[10px] space-y-0.5">
              <div>Left drag — rotate camera</div>
              <div>Right drag — pan</div>
              <div>Scroll — zoom in/out</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
