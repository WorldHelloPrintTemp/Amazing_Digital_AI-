import { useEffect, useRef, useState, useCallback } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { World } from "@/lib/world";
import { AIBuilder, BuildMode, AIState } from "@/lib/ai";
import { Agent } from "@/lib/agent";
import { Memory } from "@/lib/memory";
import { extractDominantColors } from "@/lib/colorExtractor";
import { HumanManager, DialogueLogEntry } from "@/lib/humanManager";
import { Human } from "@/lib/human";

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

let chatId = 0;
let dlgId = 0;

interface NewCharForm { name: string; personality: string; appearance: string; }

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
  const humanMgrRef = useRef<HumanManager | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const lastTimeRef = useRef<number>(0);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const dlgEndRef = useRef<HTMLDivElement>(null);
  const povHumanRef = useRef<Human | null>(null);
  const raycasterRef = useRef(new THREE.Raycaster());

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
  const [modeWeights, setModeWeights] = useState<Record<BuildMode, number>>(
    { city: 10, tower: 10, chaos: 10, pyramid: 10, spiral: 10, default: 10 }
  );
  const [rewardCount, setRewardCount] = useState(0);
  const [humanCount, setHumanCount] = useState(0);
  const [showAddCharModal, setShowAddCharModal] = useState(false);
  const [charForm, setCharForm] = useState<NewCharForm>({ name: "", personality: "", appearance: "" });
  const [dialogueLog, setDialogueLog] = useState<DialogueLogEntry[]>([]);
  const [showDialogueLog, setShowDialogueLog] = useState(true);
  const [povHumanName, setPovHumanName] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"ai" | "humans">("ai");

  const addChatMessage = useCallback((text: string, from: "ai" | "user") => {
    setChatMessages((prev) => [...prev, { id: ++chatId, text, from }].slice(-14));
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

    const camera = new THREE.PerspectiveCamera(60, mountRef.current.clientWidth / mountRef.current.clientHeight, 0.1, 200);
    camera.position.set(20, 18, 25);
    camera.lookAt(0, 0, 0);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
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

    const humanMgr = new HumanManager(scene, agent, world);
    humanMgr.onCaineModify = (count) => {
      agentRef.current?.applyModification(count);
    };
    humanMgr.onDialogueLog = (entry) => {
      setDialogueLog((prev) => [...prev, { ...entry, id: ++dlgId }].slice(-30));
      setTimeout(() => dlgEndRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
    };
    humanMgrRef.current = humanMgr;

    lastTimeRef.current = performance.now();

    const animate = () => {
      animFrameRef.current = requestAnimationFrame(animate);
      const now = performance.now();
      const delta = Math.min((now - lastTimeRef.current) / 1000, 0.1);
      lastTimeRef.current = now;

      agent.update(delta);
      humanMgrRef.current?.update(delta);
      controls.update();

      const rw = renderer.domElement.width;
      const rh = renderer.domElement.height;
      renderer.setViewport(0, 0, rw, rh);
      renderer.setScissorTest(false);
      renderer.render(scene, camera);

      if (povHumanRef.current) {
        const povW = Math.floor(rw * 0.3);
        const povH = Math.floor(rh * 0.3);
        const povX = rw - povW - 12;
        const povY = rh - povH - 12;
        const povCam = povHumanRef.current.getPOVCamera();
        povCam.aspect = povW / povH;
        povCam.updateProjectionMatrix();
        renderer.setScissorTest(true);
        renderer.setScissor(povX, povY, povW, povH);
        renderer.setViewport(povX, povY, povW, povH);
        renderer.render(scene, povCam);
        renderer.setScissorTest(false);
        renderer.setViewport(0, 0, rw, rh);
      }
    };
    animate();

    const handleResize = () => {
      if (!mountRef.current || !cameraRef.current || !rendererRef.current) return;
      cameraRef.current.aspect = mountRef.current.clientWidth / mountRef.current.clientHeight;
      cameraRef.current.updateProjectionMatrix();
      rendererRef.current.setSize(mountRef.current.clientWidth, mountRef.current.clientHeight);
    };
    window.addEventListener("resize", handleResize);

    const handleDblClick = (e: MouseEvent) => {
      if (!mountRef.current || !cameraRef.current || !humanMgrRef.current) return;
      const rect = mountRef.current.getBoundingClientRect();
      const mouse = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      raycasterRef.current.setFromCamera(mouse, cameraRef.current);
      const humans = humanMgrRef.current.getHumans();
      const meshes: THREE.Object3D[] = [];
      humans.forEach((h) => h.group.traverse((o) => { if (o instanceof THREE.Mesh) meshes.push(o); }));
      const hits = raycasterRef.current.intersectObjects(meshes, false);
      if (hits.length > 0) {
        const hit = humanMgrRef.current.findHumanByMesh(hits[0].object);
        if (hit) {
          if (povHumanRef.current === hit) {
            povHumanRef.current = null;
            setPovHumanName(null);
          } else {
            povHumanRef.current = hit;
            setPovHumanName(hit.name);
          }
        }
      }
    };
    renderer.domElement.addEventListener("dblclick", handleDblClick);

    return () => {
      window.removeEventListener("resize", handleResize);
      renderer.domElement.removeEventListener("dblclick", handleDblClick);
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      if (intervalRef.current) clearInterval(intervalRef.current);
      humanMgr.dispose();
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

  const handleStart = () => { setRunning(true); addChatMessage("Starting. Let's build.", "ai"); };
  const handleStop = () => { setRunning(false); addChatMessage("Paused.", "ai"); };

  const handleReset = () => {
    setRunning(false);
    stopLoop();
    worldRef.current?.reset();
    agentRef.current?.reset();
    aiRef.current?.reset();
    memoryRef.current?.reset();
    humanMgrRef.current?.dispose();
    if (sceneRef.current && agentRef.current && worldRef.current) {
      humanMgrRef.current = new HumanManager(sceneRef.current, agentRef.current, worldRef.current);
      humanMgrRef.current.onCaineModify = (count) => agentRef.current?.applyModification(count);
      humanMgrRef.current.onDialogueLog = (entry) => {
        setDialogueLog((prev) => [...prev, { ...entry, id: ++dlgId }].slice(-30));
        setTimeout(() => dlgEndRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
      };
    }
    setAiState({ x: 0, y: 0, z: 0, action: "Idle", goal: "Explore the world", phase: "deciding", blocksPlaced: 0, mode: "default" });
    setCurrentMode("default");
    setRewardCount(0);
    setModeWeights({ city: 10, tower: 10, chaos: 10, pyramid: 10, spiral: 10, default: 10 });
    setHumanCount(0);
    setDialogueLog([]);
    povHumanRef.current = null;
    setPovHumanName(null);
    addChatMessage("World reset. Ready to build again.", "ai");
  };

  const handleReward = () => {
    if (!aiRef.current) return;
    const msg = aiRef.current.reward();
    setRewardCount((c) => c + 1);
    const w = memoryRef.current?.getModeWeights();
    if (w) setModeWeights(w as Record<BuildMode, number>);
    addChatMessage(msg, "ai");
  };

  const handlePenalize = () => {
    if (!aiRef.current) return;
    const msg = aiRef.current.penalize();
    const state = aiRef.current.getState();
    setCurrentMode(state.mode);
    setAiState((prev) => ({ ...prev, mode: state.mode, goal: state.goal }));
    const w = memoryRef.current?.getModeWeights();
    if (w) setModeWeights(w as Record<BuildMode, number>);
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
    addChatMessage(aiRef.current.generateChatResponse("mode_change"), "ai");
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
    } else if (lower.includes("how many") || lower.includes("blocks")) {
      response = `I've placed ${aiRef.current.getState().blocksPlaced} blocks.`;
    } else if (lower.includes("stop") || lower.includes("pause")) {
      handleStop(); response = "Stopping now.";
    } else if (lower.includes("start") || lower.includes("go")) {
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
    setImagePreview(URL.createObjectURL(file));
    const colors = await extractDominantColors(file);
    setUploadedColors(colors);
    if (aiRef.current) aiRef.current.setColors(colors);
    addChatMessage("Colors extracted. I'll use them in my builds.", "ai");
  };

  const handleAddCharacter = () => {
    const name = charForm.name.trim() || "Stranger";
    const personality = charForm.personality.trim() || "curious";
    const appearance = charForm.appearance.trim() || "casual clothing";
    humanMgrRef.current?.addHuman({ name, personality, appearance });
    setHumanCount((c) => c + 1);
    setShowAddCharModal(false);
    setCharForm({ name: "", personality: "", appearance: "" });
    setShowDialogueLog(true);
    setActiveTab("humans");
    if (name.toLowerCase() === "caine") {
      addChatMessage("Caine has entered the world. They have a special connection with me.", "ai");
    }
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
      <div className="absolute top-3 left-3 z-20 bg-black/65 backdrop-blur-sm border border-white/10 rounded-xl p-3 text-xs font-mono min-w-[210px]">
        <div className="text-cyan-400 font-bold text-sm mb-2 flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
          AI Agent
        </div>
        <div className="space-y-1.5 text-white/70">
          <div><span className="text-white/40">POS </span><span className="text-white">({aiState.x}, {aiState.y}, {aiState.z})</span></div>
          <div><span className="text-white/40">MODE </span><span style={{ color: modeColor[currentMode] }}>{modeLabel[currentMode]}</span></div>
          <div>
            <span className="text-white/40">PHASE </span>
            <span className={aiState.phase === "walking" ? "text-yellow-400" : aiState.phase === "placing" ? "text-green-400" : "text-white/50"}>
              {aiState.phase.toUpperCase()}
            </span>
          </div>
          <div><span className="text-white/40">BLOCKS </span><span className="text-white">{aiState.blocksPlaced}</span></div>
          <div><span className="text-white/40">HUMANS </span><span className="text-indigo-300">{humanCount}</span></div>
          <div className="pt-1.5 border-t border-white/10">
            <div className="text-white/40 text-[10px]">GOAL</div>
            <div className="text-indigo-300 text-[10px] leading-snug mt-0.5">{aiState.goal}</div>
          </div>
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
            onChange={(e) => setSpeed(Number(e.target.value))} className="w-24 accent-indigo-500" />
          <span className="text-white/60 text-xs w-12">{speed}ms</span>
        </div>
        {running && <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse ml-1" />}
      </div>

      {/* REWARD / PENALIZE + ADD CHARACTER */}
      <div className="absolute top-[52px] left-1/2 -translate-x-1/2 z-20 flex items-center gap-2">
        <button onClick={handleReward}
          className="px-4 py-1.5 rounded-lg text-xs font-bold bg-emerald-500/90 hover:bg-emerald-400 text-white transition-all shadow-lg">
          👍 Reward AI
        </button>
        <button onClick={handlePenalize}
          className="px-4 py-1.5 rounded-lg text-xs font-bold bg-rose-600/90 hover:bg-rose-500 text-white transition-all shadow-lg">
          👎 Penalize
        </button>
        <button onClick={() => setShowAddCharModal(true)}
          className="px-4 py-1.5 rounded-lg text-xs font-bold bg-violet-600/90 hover:bg-violet-500 text-white transition-all shadow-lg">
          + Add Character
        </button>
        {rewardCount > 0 && <span className="text-emerald-400 text-xs font-mono">+{rewardCount}</span>}
      </div>

      {/* SIDEBAR TOGGLE */}
      <button onClick={() => setSidebarOpen((v) => !v)}
        className="absolute top-3 right-3 z-30 bg-black/65 backdrop-blur-sm border border-white/10 rounded-xl px-3 py-2 text-white/70 hover:text-white text-xs transition-all">
        {sidebarOpen ? "▶ Hide" : "◀ Panel"}
      </button>

      {/* SIDEBAR */}
      {sidebarOpen && (
        <div className="absolute top-14 right-3 z-20 w-64 bg-black/75 backdrop-blur-sm border border-white/10 rounded-xl text-xs max-h-[calc(100vh-70px)] overflow-y-auto">
          {/* Tabs */}
          <div className="flex border-b border-white/10">
            {(["ai", "humans"] as const).map((tab) => (
              <button key={tab} onClick={() => setActiveTab(tab)}
                className={`flex-1 py-2 text-[11px] uppercase tracking-widest transition-all ${activeTab === tab ? "text-white bg-white/8" : "text-white/40 hover:text-white/70"}`}>
                {tab === "ai" ? "AI Builder" : `Humans (${humanCount})`}
              </button>
            ))}
          </div>

          {activeTab === "ai" && (
            <div className="p-4 space-y-4">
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
                    className="px-2 py-1.5 bg-indigo-600 hover:bg-indigo-500 rounded-lg text-white text-xs">Apply</button>
                </div>
                <div className="mt-2 flex flex-wrap gap-1">
                  {(["tower", "city", "chaos", "pyramid", "spiral"] as BuildMode[]).map((m) => (
                    <button key={m} onClick={() => handleModeClick(m)}
                      className="px-2 py-0.5 rounded-full text-[10px] border transition-all"
                      style={{
                        borderColor: modeColor[m], color: currentMode === m ? "#000" : modeColor[m],
                        backgroundColor: currentMode === m ? modeColor[m] : "transparent",
                      }}>
                      {modeLabel[m]}
                    </button>
                  ))}
                </div>
              </div>

              {/* Weights */}
              <div>
                <div className="text-white/40 uppercase tracking-widest text-[10px] mb-2">AI Preferences</div>
                <div className="space-y-1.5">
                  {(Object.keys(modeWeights) as BuildMode[]).map((m) => (
                    <div key={m} className="flex items-center gap-2">
                      <span className="text-white/50 w-14 text-[10px]">{modeLabel[m]}</span>
                      <div className="flex-1 h-1.5 bg-white/10 rounded-full overflow-hidden">
                        <div className="h-full rounded-full transition-all duration-500"
                          style={{ width: `${(modeWeights[m] / Math.max(maxWeight, 1)) * 100}%`, backgroundColor: modeColor[m] }} />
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

              <div>
                <div className="text-white/40 uppercase tracking-widest text-[10px] mb-1">Camera</div>
                <div className="text-white/25 text-[10px] space-y-0.5">
                  <div>Left drag — rotate</div><div>Right drag — pan</div><div>Scroll — zoom</div>
                </div>
              </div>
            </div>
          )}

          {activeTab === "humans" && (
            <div className="p-4 space-y-3">
              <div className="text-white/40 text-[10px] leading-snug">
                Characters trapped in the AI world. Double-click one to see their POV.
              </div>
              {humanCount === 0 ? (
                <div className="text-white/20 text-[10px] italic text-center py-4">No characters yet.</div>
              ) : (
                <div className="text-white/50 text-[10px] font-mono">{humanCount} character{humanCount !== 1 ? "s" : ""} active</div>
              )}
              <button onClick={() => setShowAddCharModal(true)}
                className="w-full py-2 rounded-lg bg-violet-700/60 hover:bg-violet-600/80 text-white text-xs font-semibold transition-all border border-violet-500/30">
                + Add Character
              </button>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <div className="text-white/40 uppercase tracking-widest text-[10px]">Dialogue</div>
                  <button onClick={() => setShowDialogueLog((v) => !v)} className="text-white/30 hover:text-white/70 text-[10px]">
                    {showDialogueLog ? "hide" : "show"}
                  </button>
                </div>
                {showDialogueLog && (
                  <div className="max-h-52 overflow-y-auto space-y-1.5 pr-1">
                    {dialogueLog.length === 0
                      ? <div className="text-white/20 text-[10px] italic">No dialogue yet.</div>
                      : dialogueLog.slice().reverse().map((d) => (
                          <div key={d.id} className="bg-white/5 rounded-lg px-2 py-1.5">
                            <span className="text-violet-400 font-semibold text-[10px]">{d.humanName}: </span>
                            <span className="text-white/70 text-[10px]">"{d.text}"</span>
                          </div>
                        ))
                    }
                    <div ref={dlgEndRef} />
                  </div>
                )}
              </div>
              {povHumanName && (
                <div className="flex items-center gap-2 bg-blue-900/30 border border-blue-500/30 rounded-lg px-2 py-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-pulse flex-shrink-0" />
                  <span className="text-blue-300 text-[10px]">POV: {povHumanName}</span>
                  <button onClick={() => { povHumanRef.current = null; setPovHumanName(null); }}
                    className="ml-auto text-white/40 hover:text-white text-[10px]">✕</button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* CHAT PANEL (bottom-left) */}
      <div className="absolute bottom-3 left-3 z-20 w-72 bg-black/70 backdrop-blur-sm border border-white/10 rounded-xl overflow-hidden">
        <div className="px-3 py-2 border-b border-white/10 flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
          <span className="text-white/50 text-[10px] uppercase tracking-widest">Talk to AI</span>
        </div>
        <div className="h-36 overflow-y-auto px-3 py-2 space-y-1.5">
          {chatMessages.map((msg) => (
            <div key={msg.id} className={`flex gap-1.5 ${msg.from === "user" ? "flex-row-reverse" : ""}`}>
              <div className={`flex-shrink-0 w-4 h-4 rounded-full flex items-center justify-center text-[7px] font-bold mt-0.5 ${msg.from === "ai" ? "bg-cyan-500/30 text-cyan-400" : "bg-indigo-500/30 text-indigo-400"}`}>
                {msg.from === "ai" ? "AI" : "U"}
              </div>
              <div className={`px-2 py-1 rounded-lg text-[11px] leading-tight max-w-[196px] ${msg.from === "ai" ? "bg-white/5 text-white/80" : "bg-indigo-600/30 text-indigo-200"}`}>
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
            className="px-2 py-1 bg-indigo-600 hover:bg-indigo-500 rounded-lg text-white text-xs transition-all">Send</button>
        </div>
      </div>

      {/* POV OVERLAY LABEL */}
      {povHumanName && (
        <div className="absolute z-20 pointer-events-none"
          style={{ bottom: "calc(30% + 20px)", right: "calc(30% + 6px)", transform: "translateX(100%)" }}>
          <div className="bg-black/70 backdrop-blur-sm border border-blue-500/40 rounded-lg px-2 py-1 text-[10px] text-blue-300 font-mono whitespace-nowrap">
            {povHumanName}'s POV
            <button className="ml-2 text-white/50 hover:text-white pointer-events-auto"
              onClick={() => { povHumanRef.current = null; setPovHumanName(null); }}>✕</button>
          </div>
        </div>
      )}

      {/* POV BORDER OVERLAY */}
      {povHumanName && (
        <div className="absolute z-10 border-2 border-blue-500/50 rounded-xl pointer-events-none"
          style={{ bottom: 12, right: 12, width: "30%", height: "30%" }} />
      )}

      {/* ADD CHARACTER MODAL */}
      {showAddCharModal && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
          <div className="bg-[#0d1220] border border-white/15 rounded-2xl p-6 w-80 shadow-2xl">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-white font-bold text-base">Add Character</h2>
              <button onClick={() => setShowAddCharModal(false)} className="text-white/40 hover:text-white text-lg leading-none">✕</button>
            </div>
            <div className="text-[10px] text-violet-300/70 bg-violet-900/20 border border-violet-500/20 rounded-lg px-3 py-2 mb-4 leading-snug">
              A human wearing a VR headset — teleported into this world. They cannot build, but they can explore and react.
            </div>
            <div className="space-y-3">
              <div>
                <label className="text-white/50 text-[10px] uppercase tracking-widest block mb-1">Name</label>
                <input value={charForm.name} onChange={(e) => setCharForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder='e.g. "Caine"'
                  className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-white text-xs outline-none focus:border-violet-500 placeholder-white/20" />
              </div>
              <div>
                <label className="text-white/50 text-[10px] uppercase tracking-widest block mb-1">Personality / Behavior</label>
                <input value={charForm.personality} onChange={(e) => setCharForm((f) => ({ ...f, personality: e.target.value }))}
                  placeholder='e.g. "curious and adventurous"'
                  className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-white text-xs outline-none focus:border-violet-500 placeholder-white/20" />
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {["curious", "scared", "creative"].map((p) => (
                    <button key={p} onClick={() => setCharForm((f) => ({ ...f, personality: p }))}
                      className={`px-2 py-0.5 rounded-full text-[10px] border transition-all ${charForm.personality === p ? "bg-violet-500 border-violet-500 text-white" : "border-white/20 text-white/40 hover:border-white/40"}`}>
                      {p}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-white/50 text-[10px] uppercase tracking-widest block mb-1">Appearance</label>
                <input value={charForm.appearance} onChange={(e) => setCharForm((f) => ({ ...f, appearance: e.target.value }))}
                  placeholder='e.g. "red jacket, dark hair"'
                  className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-white text-xs outline-none focus:border-violet-500 placeholder-white/20" />
              </div>
            </div>
            <div className="mt-5 flex gap-2">
              <button onClick={() => setShowAddCharModal(false)}
                className="flex-1 py-2 rounded-lg border border-white/10 text-white/50 hover:text-white text-xs transition-all">
                Cancel
              </button>
              <button onClick={handleAddCharacter}
                className="flex-1 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold transition-all">
                Spawn Character
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
