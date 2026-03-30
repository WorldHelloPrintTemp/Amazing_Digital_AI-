import { useEffect, useRef, useState, useCallback } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { World } from "@/lib/world";
import { AIBuilder, BuildMode, AIState } from "@/lib/ai";
import { Agent } from "@/lib/agent";
import { Memory } from "@/lib/memory";
import { extractDominantColors } from "@/lib/colorExtractor";

interface ChatMessage {
  id: number;
  text: string;
  from: "ai" | "user";
}

const modeLabel: Record<BuildMode, string> = {
  city: "City", tower: "Tower", chaos: "Chaos",
  pyramid: "Pyramid", spiral: "Spiral", default: "Wander",
};
const modeColor: Record<BuildMode, string> = {
  city: "#f59e0b", tower: "#3b82f6", chaos: "#ef4444",
  pyramid: "#10b981", spiral: "#a855f7", default: "#6b7280",
};

let chatIdCounter = 0;

export default function Simulation() {
  const mountRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const worldRef = useRef<World | null>(null);
  const agentRef = useRef<Agent | null>(null);
  const aiRef = useRef<AIBuilder | null>(null);
  const memoryRef = useRef<Memory | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const lastTimeRef = useRef<number>(0);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState(600);
  const [aiState, setAiState] = useState<AIState>({
    x: 0, y: 0, z: 0, action: "Idle", goal: "Explore the world",
    phase: "deciding", blocksPlaced: 0, mode: "default",
  });
  const [inspiration, setInspiration] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [uploadedColors, setUploadedColors] = useState<string[]>([]);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [currentMode, setCurrentMode] = useState<BuildMode>("default");
  const [webglError, setWebglError] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
    { id: 0, text: "I am ready to build. Press Start.", from: "ai" },
  ]);
  const [chatInput, setChatInput] = useState("");
  const [modeWeights, setModeWeights] = useState<Record<BuildMode, number>>({
    city: 10, tower: 10, chaos: 10, pyramid: 10, spiral: 10, default: 10,
  });
  const [rewardCount, setRewardCount] = useState(0);

  const addChatMessage = useCallback((text: string, from: "ai" | "user") => {
    setChatMessages((prev) => {
      const next = [...prev, { id: ++chatIdCounter, text, from }];
      return next.slice(-14);
    });
    setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
  }, []);

  useEffect(() => {
    if (!mountRef.current) return;

    const testCanvas = document.createElement("canvas");
    const testCtx = testCanvas.getContext("webgl") || testCanvas.getContext("experimental-webgl");
    if (!testCtx) { setWebglError(true); return; }

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a0f1e);
    scene.fog = new THREE.FogExp2(0x0a0f1e, 0.022);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(
      60, mountRef.current.clientWidth / mountRef.current.clientHeight, 0.1, 200
    );
    camera.position.set(20, 18, 25);
    camera.lookAt(0, 0, 0);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
      failIfMajorPerformanceCaveat: false,
    });
    renderer.setSize(mountRef.current.clientWidth, mountRef.current.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    mountRef.current.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    scene.add(new THREE.AmbientLight(0x334155, 1.2));

    const dirLight = new THREE.DirectionalLight(0xffffff, 2.5);
    dirLight.position.set(20, 30, 10);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(2048, 2048);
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

    const agent = new Agent(scene);
    agentRef.current = agent;

    const memory = new Memory();
    memoryRef.current = memory;

    const ai = new AIBuilder(world, agent, memory);
    aiRef.current = ai;

    lastTimeRef.current = performance.now();

    const animate = () => {
      animFrameRef.current = requestAnimationFrame(animate);
      const now = performance.now();
      const delta = Math.min((now - lastTimeRef.current) / 1000, 0.1);
      lastTimeRef.current = now;
      agent.update(delta);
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
      agent.dispose();
      renderer.dispose();
      mountRef.current?.removeChild(renderer.domElement);
    };
  }, []);

  const stopLoop = useCallback(() => {
    if (intervalRef.current) { clearInterval(intervalRef.current); intervalRef.current = null; }
  }, []);

  const startLoop = useCallback((ms: number) => {
    stopLoop();
    intervalRef.current = setInterval(() => {
      if (!aiRef.current) return;
      aiRef.current.tick();
      const state = aiRef.current.getState();
      setAiState({ ...state });
      setCurrentMode(state.mode);
    }, ms);
  }, [stopLoop]);

  useEffect(() => {
    if (running) startLoop(speed);
    else stopLoop();
  }, [running, speed, startLoop, stopLoop]);

  const handleStart = () => {
    setRunning(true);
    addChatMessage("Starting. Let's build.", "ai");
  };

  const handleStop = () => {
    setRunning(false);
    addChatMessage("Paused.", "ai");
  };

  const handleReset = () => {
    setRunning(false);
    stopLoop();
    worldRef.current?.reset();
    agentRef.current?.reset();
    aiRef.current?.reset();
    memoryRef.current?.reset();
    setAiState({ x: 0, y: 0, z: 0, action: "Idle", goal: "Explore the world", phase: "deciding", blocksPlaced: 0, mode: "default" });
    setCurrentMode("default");
    setRewardCount(0);
    setModeWeights({ city: 10, tower: 10, chaos: 10, pyramid: 10, spiral: 10, default: 10 });
    addChatMessage("World reset. Ready to build again.", "ai");
  };

  const handleReward = () => {
    if (!aiRef.current) return;
    const msg = aiRef.current.reward();
    setRewardCount((c) => c + 1);
    const weights = memoryRef.current?.getModeWeights();
    if (weights) setModeWeights(weights as Record<BuildMode, number>);
    addChatMessage(msg, "ai");
  };

  const handlePenalize = () => {
    if (!aiRef.current) return;
    const msg = aiRef.current.penalize();
    const state = aiRef.current.getState();
    setCurrentMode(state.mode);
    setAiState((prev) => ({ ...prev, mode: state.mode, goal: state.goal }));
    const weights = memoryRef.current?.getModeWeights();
    if (weights) setModeWeights(weights as Record<BuildMode, number>);
    addChatMessage(msg, "ai");
  };

  const handleApplyInspiration = () => {
    if (!aiRef.current) return;
    const mode = aiRef.current.detectMode(inspiration);
    setCurrentMode(mode);
    aiRef.current.setMode(mode);
    const state = aiRef.current.getState();
    setAiState((prev) => ({ ...prev, mode, goal: state.goal }));
    if (uploadedColors.length > 0) aiRef.current.setColors(uploadedColors);
    const msg = aiRef.current.generateChatResponse("mode_change");
    addChatMessage(msg, "ai");
  };

  const handleModeClick = (m: BuildMode) => {
    setInspiration(m);
    setCurrentMode(m);
    if (!aiRef.current) return;
    aiRef.current.setMode(m);
    const state = aiRef.current.getState();
    setAiState((prev) => ({ ...prev, mode: m, goal: state.goal }));
    addChatMessage(aiRef.current.generateChatResponse("mode_change"), "ai");
  };

  const handleSendChat = () => {
    const text = chatInput.trim();
    if (!text || !aiRef.current) return;
    addChatMessage(text, "user");
    setChatInput("");

    const lower = text.toLowerCase();
    let response = "";

    if (lower.includes("what") && (lower.includes("doing") || lower.includes("building"))) {
      response = aiRef.current.getState().action;
    } else if (lower.includes("goal")) {
      response = `Current goal: ${aiRef.current.getState().goal}`;
    } else if (lower.includes("how many") || lower.includes("count") || lower.includes("blocks")) {
      response = `I have placed ${aiRef.current.getState().blocksPlaced} blocks so far.`;
    } else if (lower.includes("stop") || lower.includes("pause")) {
      handleStop(); response = "Stopping now.";
    } else if (lower.includes("start") || lower.includes("go") || lower.includes("begin")) {
      handleStart(); response = "Starting the build.";
    } else {
      const detected = aiRef.current.detectMode(text);
      if (detected !== "default") {
        aiRef.current.setMode(detected);
        setCurrentMode(detected);
        response = aiRef.current.generateChatResponse("mode_change");
      } else {
        response = aiRef.current.generateChatResponse("periodic");
      }
    }
    setTimeout(() => addChatMessage(response, "ai"), 350);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const preview = URL.createObjectURL(file);
    setImagePreview(preview);
    const colors = await extractDominantColors(file);
    setUploadedColors(colors);
    if (aiRef.current) aiRef.current.setColors(colors);
    addChatMessage("Colors extracted. I'll use them in my builds.", "ai");
  };

  const maxWeight = Math.max(...Object.values(modeWeights));

  if (webglError) {
    return (
      <div className="w-full h-screen bg-[#0a0f1e] flex items-center justify-center">
        <div className="text-center p-8 bg-black/60 border border-white/10 rounded-2xl max-w-md">
          <div className="text-4xl mb-4">🎮</div>
          <h2 className="text-white text-xl font-bold mb-2">WebGL Required</h2>
          <p className="text-white/50 text-sm">
            This 3D simulation requires WebGL. Please open in a browser with hardware acceleration enabled.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full h-screen bg-[#0a0f1e] overflow-hidden select-none">
      <div ref={mountRef} className="absolute inset-0" />

      {/* TOP-LEFT HUD */}
      <div className="absolute top-3 left-3 z-20 bg-black/65 backdrop-blur-sm border border-white/10 rounded-xl p-3 text-xs font-mono min-w-[215px]">
        <div className="text-cyan-400 font-bold text-sm mb-2 flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
          AI Agent
        </div>
        <div className="space-y-1.5 text-white/70">
          <div><span className="text-white/40">POS </span><span className="text-white">({aiState.x}, {aiState.y}, {aiState.z})</span></div>
          <div>
            <span className="text-white/40">MODE </span>
            <span style={{ color: modeColor[currentMode] }}>{modeLabel[currentMode]}</span>
          </div>
          <div>
            <span className="text-white/40">PHASE </span>
            <span className={
              aiState.phase === "walking" ? "text-yellow-400" :
              aiState.phase === "placing" ? "text-green-400" : "text-white/50"
            }>{aiState.phase.toUpperCase()}</span>
          </div>
          <div><span className="text-white/40">BLOCKS </span><span className="text-white">{aiState.blocksPlaced}</span></div>
          <div className="pt-1.5 border-t border-white/10">
            <div className="text-white/40 text-[10px]">GOAL</div>
            <div className="text-indigo-300 text-[10px] leading-snug mt-0.5">{aiState.goal}</div>
          </div>
          <div className="text-white/25 text-[9px] leading-snug">{aiState.action}</div>
        </div>
      </div>

      {/* TOP CENTER CONTROLS */}
      <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 bg-black/65 backdrop-blur-sm border border-white/10 rounded-xl px-3 py-2">
        <button onClick={handleStart} disabled={running}
          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:bg-emerald-900 disabled:text-emerald-700 text-white transition-all">
          ▶ Start
        </button>
        <button onClick={handleStop} disabled={!running}
          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-600 hover:bg-amber-500 disabled:bg-amber-900 disabled:text-amber-700 text-white transition-all">
          ⏸ Pause
        </button>
        <button onClick={handleReset}
          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-700 hover:bg-rose-600 text-white transition-all">
          ↺ Reset
        </button>
        <div className="flex items-center gap-2 ml-2 pl-2 border-l border-white/10">
          <span className="text-white/50 text-xs">Speed</span>
          <input type="range" min={100} max={1200} step={100} value={speed}
            onChange={(e) => setSpeed(Number(e.target.value))}
            className="w-24 accent-indigo-500" />
          <span className="text-white/60 text-xs w-12">{speed}ms</span>
        </div>
        {running && <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse ml-1" />}
      </div>

      {/* REWARD / PENALIZE ROW */}
      <div className="absolute top-[52px] left-1/2 -translate-x-1/2 z-20 flex items-center gap-2">
        <button onClick={handleReward}
          className="px-4 py-1.5 rounded-lg text-xs font-bold bg-emerald-500/90 hover:bg-emerald-400 text-white transition-all shadow-lg">
          👍 Reward AI
        </button>
        <button onClick={handlePenalize}
          className="px-4 py-1.5 rounded-lg text-xs font-bold bg-rose-600/90 hover:bg-rose-500 text-white transition-all shadow-lg">
          👎 Penalize AI
        </button>
        {rewardCount > 0 && (
          <span className="text-emerald-400 text-xs font-mono">+{rewardCount} reward{rewardCount !== 1 ? "s" : ""}</span>
        )}
      </div>

      {/* SIDEBAR TOGGLE */}
      <button onClick={() => setSidebarOpen((v) => !v)}
        className="absolute top-3 right-3 z-30 bg-black/65 backdrop-blur-sm border border-white/10 rounded-xl px-3 py-2 text-white/70 hover:text-white text-xs transition-all">
        {sidebarOpen ? "▶ Hide" : "◀ Panel"}
      </button>

      {/* SIDEBAR */}
      {sidebarOpen && (
        <div className="absolute top-14 right-3 z-20 w-64 bg-black/75 backdrop-blur-sm border border-white/10 rounded-xl p-4 text-xs space-y-4 max-h-[calc(100vh-70px)] overflow-y-auto">

          {/* Inspiration */}
          <div>
            <div className="text-white/40 uppercase tracking-widest text-[10px] mb-2">Inspiration</div>
            <div className="flex gap-2">
              <input type="text" value={inspiration}
                onChange={(e) => setInspiration(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleApplyInspiration()}
                placeholder="tower, city, chaos..."
                className="flex-1 bg-white/5 border border-white/10 rounded-lg px-2 py-1.5 text-white placeholder-white/20 text-xs outline-none focus:border-indigo-500" />
              <button onClick={handleApplyInspiration}
                className="px-2 py-1.5 bg-indigo-600 hover:bg-indigo-500 rounded-lg text-white text-xs transition-all">
                Apply
              </button>
            </div>
            <div className="mt-2 flex flex-wrap gap-1">
              {(["tower", "city", "chaos", "pyramid", "spiral"] as BuildMode[]).map((m) => (
                <button key={m} onClick={() => handleModeClick(m)}
                  className="px-2 py-0.5 rounded-full text-[10px] border transition-all"
                  style={{
                    borderColor: modeColor[m],
                    color: currentMode === m ? "#000" : modeColor[m],
                    backgroundColor: currentMode === m ? modeColor[m] : "transparent",
                  }}>
                  {modeLabel[m]}
                </button>
              ))}
            </div>
          </div>

          {/* AI Preference weights */}
          <div>
            <div className="text-white/40 uppercase tracking-widest text-[10px] mb-2">AI Preferences</div>
            <div className="space-y-1.5">
              {(Object.keys(modeWeights) as BuildMode[]).map((m) => (
                <div key={m} className="flex items-center gap-2">
                  <span className="text-white/50 w-14 text-[10px]">{modeLabel[m]}</span>
                  <div className="flex-1 h-1.5 bg-white/10 rounded-full overflow-hidden">
                    <div className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${(modeWeights[m] / Math.max(maxWeight, 1)) * 100}%`,
                        backgroundColor: modeColor[m],
                      }} />
                  </div>
                  <span className="text-white/30 text-[10px] w-5 text-right">{modeWeights[m]}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Image Upload */}
          <div>
            <div className="text-white/40 uppercase tracking-widest text-[10px] mb-2">Image Colors</div>
            <button onClick={() => fileInputRef.current?.click()}
              className="w-full py-2 rounded-lg border border-dashed border-white/20 text-white/40 hover:text-white/70 hover:border-white/40 transition-all text-xs">
              {imagePreview ? "Change Image" : "Upload Image"}
            </button>
            <input ref={fileInputRef} type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
            {imagePreview && (
              <div className="mt-2 rounded-lg overflow-hidden border border-white/10">
                <img src={imagePreview} alt="Uploaded" className="w-full h-20 object-cover" />
              </div>
            )}
            {uploadedColors.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1">
                {uploadedColors.map((c, i) => (
                  <div key={i} className="w-5 h-5 rounded border border-white/10" style={{ backgroundColor: c }} title={c} />
                ))}
              </div>
            )}
          </div>

          {/* Camera hint */}
          <div>
            <div className="text-white/40 uppercase tracking-widest text-[10px] mb-1">Camera</div>
            <div className="text-white/25 text-[10px] space-y-0.5">
              <div>Left drag — rotate</div><div>Right drag — pan</div><div>Scroll — zoom</div>
            </div>
          </div>
        </div>
      )}

      {/* CHAT PANEL */}
      <div className="absolute bottom-3 left-3 z-20 w-72 bg-black/70 backdrop-blur-sm border border-white/10 rounded-xl overflow-hidden">
        <div className="px-3 py-2 border-b border-white/10 flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-pulse" />
          <span className="text-white/50 text-[10px] uppercase tracking-widest">AI Communication</span>
        </div>
        <div className="h-36 overflow-y-auto px-3 py-2 space-y-1.5">
          {chatMessages.map((msg) => (
            <div key={msg.id} className={`flex gap-1.5 ${msg.from === "user" ? "flex-row-reverse" : ""}`}>
              <div className={`flex-shrink-0 w-4 h-4 rounded-full flex items-center justify-center text-[7px] font-bold mt-0.5
                ${msg.from === "ai" ? "bg-cyan-500/30 text-cyan-400" : "bg-indigo-500/30 text-indigo-400"}`}>
                {msg.from === "ai" ? "AI" : "U"}
              </div>
              <div className={`px-2 py-1 rounded-lg text-[11px] leading-tight max-w-[196px]
                ${msg.from === "ai" ? "bg-white/5 text-white/80" : "bg-indigo-600/30 text-indigo-200"}`}>
                {msg.text}
              </div>
            </div>
          ))}
          <div ref={chatEndRef} />
        </div>
        <div className="px-2 py-2 border-t border-white/10 flex gap-2">
          <input type="text" value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSendChat()}
            placeholder="Talk to AI..."
            className="flex-1 bg-white/5 border border-white/10 rounded-lg px-2 py-1 text-white text-xs placeholder-white/20 outline-none focus:border-indigo-500" />
          <button onClick={handleSendChat}
            className="px-2 py-1 bg-indigo-600 hover:bg-indigo-500 rounded-lg text-white text-xs transition-all">
            Send
          </button>
        </div>
      </div>
    </div>
  );
}
