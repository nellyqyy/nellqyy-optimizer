export interface SiegeGraphicsSettings {
  api: "dx12";
  overallPreset: "competitive" | "tournament-360" | "ultra-fidelity" | "custom";
  textureQuality: "low" | "medium" | "high" | "very-high" | "ultra";
  textureFiltering:
    "linear" | "aniso-2x" | "aniso-4x" | "aniso-8x" | "aniso-16x";
  lodQuality: "low" | "medium" | "high" | "very-high" | "ultra";
  shadingQuality: "low" | "medium" | "high";
  shadowQuality: "low" | "medium" | "high" | "very-high";
  reflectionQuality: "low" | "medium" | "high";
  vfxQuality: "low" | "medium" | "high";
  ambientOcclusion: "off" | "ssbc" | "hbao-plus";
  lensEffects: "off" | "bloom" | "bloom-lens";
  zoomDof: boolean;
  antiAliasing: "off" | "t-aa" | "t-aa-2x" | "t-aa-4x";
  renderScaling: number; // 25 - 100
  taaSharpness: number; // 0 - 100
  dynamicResScaling: boolean;
  targetFramerate: number;
}

export interface SiegeDisplaySettings {
  displayMode: "fullscreen" | "borderless" | "windowed";
  resolutionX: number;
  resolutionY: number;
  aspectRatio:
    "auto" | "resolution" | "4:3" | "16:10" | "16:9" | "3:2" | "5:4" | "21:9";
  refreshRate: number;
  fov: number; // 60 - 90
  vsync: "off" | "1-frame" | "2-frame";
  nvidiaReflex: "off" | "on" | "boost";
  brightness: number; // 0 - 100, default 50, pro 60
  monitorIndex: number;
}

export interface SiegeAudioSettings {
  masterVolume: number;
  musicVolume: number;
  dialogueVolume: number;
  dynamicRange: "night-mode" | "hi-fi" | "tv";
  voiceChatThreshold: number;
  voiceChatOutput: number;
  voiceChatInput: number;
  soundSpreadEnhancement: boolean;
  bassFootstepBoost: boolean;
}

export interface SiegeProPlayer {
  id: string;
  name: string;
  realName: string;
  team: string;
  teamLogo?: string;
  nationality: string;
  role: string;
  achievements: string;
  avatarColor: string;
  display: {
    resolution: string;
    aspectRatio: string;
    fov: number;
    refreshRate: string;
    displayMode: string;
  };
  graphics: {
    shadowQuality: string;
    lodQuality: string;
    textureQuality: string;
    textureFiltering: string;
    antiAliasing: string;
    shadingQuality: string;
    ambientOcclusion: string;
  };
  sensitivity: {
    dpi: number;
    horizontalSens: number;
    verticalSens: number;
    multiplier: number;
    pollingRate: string;
    rawInput: boolean;
    windowsSens: string;
    adsSens: {
      scope1x: number; // 1.0x Standard (Iron, Holo, Reflex, Red Dot)
      scope2_5x: number; // 2.5x Magnified (ACOG)
      scope3_5x?: number; // 3.5x Telescopic (DMR)
      scope5x?: number; // 5.0x Sniper
      scope12x?: number; // 12.0x Kali
      scope1_5x?: number; // Legacy config fallback
    };
  };
  peripherals: {
    mouse: string;
    mousepad: string;
    keyboard: string;
    monitor: string;
    headset: string;
    inEarMonitors?: string;
  };
  notes: string;
}

export interface SiegeOptimizationTool {
  id: string;
  title: string;
  category:
    | "engine"
    | "cpu-affinity"
    | "anti-cheat"
    | "overlay"
    | "destruction"
    | "input";
  categoryLabel: string;
  tagline: string;
  description: string;
  technicalImpact: string;
  estimatedGain: string;
  riskLevel: "safe" | "caution" | "dangerous" | "intermediate" | "advanced";
  riskReason: string;
  revertGuide?: string;
  isApplied: boolean;
  requiresRestart: boolean;
  commandSnippet: string;
}
