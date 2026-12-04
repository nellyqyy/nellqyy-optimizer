import React from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  X,
  Cpu,
  Activity,
  Layers,
  Zap,
  CheckCircle2,
  HardDrive,
  BarChart3,
} from "lucide-react";

interface MetricDetailsModalProps {
  metricType: "cpu" | "gpu" | "ram" | null;
  onClose: () => void;
}

export const MetricDetailsModal: React.FC<MetricDetailsModalProps> = ({
  metricType,
  onClose,
}) => {
  if (!metricType) return null;

  const dataMap = {
    cpu: {
      title: "CPU Core Allocation & Clocks",
      icon: Cpu,
      value: "29% Average Load",
      items: [
        { label: "Active Core Boost", value: "4.85 GHz (CCD0)" },
        { label: "C-States & Power Throttling", value: "Disabled (Max Perf)" },
        {
          label: "Interrupt Steering (DPC / ISR)",
          value: "Pinned to Core 0-1",
        },
        { label: "Process Affinity Hook", value: "VALORANT.exe on Cores 2-7" },
        { label: "Hardware Pre-fetcher", value: "Active (Low Latency)" },
      ],
    },
    gpu: {
      title: "GPU Pipeline & VRAM Allocation",
      icon: Activity,
      value: "19% Render Load",
      items: [
        { label: "Dedicated VRAM in Use", value: "2.84 GB / 12.0 GB" },
        { label: "NVIDIA Reflex Mode", value: "Reflex + Boost Enabled" },
        { label: "Power Management Mode", value: "Prefer Maximum Performance" },
        { label: "Low Latency Mode (Ultra)", value: "DirectX Frame Queue 1" },
        {
          label: "Resizable BAR Support",
          value: "Active (Direct VRAM Access)",
        },
      ],
    },
    ram: {
      title: "Memory Topology & Standby List",
      icon: Layers,
      value: "20% Total Allocation",
      items: [
        { label: "Used Physical Memory", value: "6.4 GB / 32.0 GB" },
        { label: "Standby List Cache", value: "1.2 GB (Auto-Purge Active)" },
        { label: "Memory Paging File", value: "Fixed 4096 MB on NVMe" },
        { label: "Memory Compression", value: "Disabled (CPU Overhead 0%)" },
        { label: "Timer Sync Hook", value: "Microsecond Synchronized" },
      ],
    },
  };

  const current = dataMap[metricType];
  const Icon = current.icon;

  return (
    <AnimatePresence>
      <div
        id="metric-details-modal-backdrop"
        className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/80 backdrop-blur-md overflow-y-auto"
        onClick={onClose}
      >
        <motion.div
          id="metric-details-modal-container"
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          className="relative w-full max-w-lg rounded-2xl bg-[#090d18] border border-white/10 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.9),0_0_35px_rgba(0,102,255,0.15)] flex flex-col overflow-hidden text-slate-100 my-auto select-none"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="p-5 sm:p-6 border-b border-white/[0.08] flex items-center justify-between bg-[#080c16]">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#0e1424] border border-cyan-500/30 flex items-center justify-center text-cyan-400 shadow-[0_0_15px_rgba(0,229,255,0.2)]">
                <Icon className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-bold text-white tracking-tight">
                  {current.title}
                </h2>
                <p className="text-xs font-mono text-cyan-300">
                  {current.value}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-lg bg-black/40 hover:bg-black/80 text-slate-400 hover:text-white flex items-center justify-center transition-all border border-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-5 sm:p-6 space-y-2.5">
            {current.items.map((it, i) => (
              <div
                key={i}
                className="p-3 rounded-xl bg-[#0c101c] border border-white/[0.06] flex items-center justify-between gap-3 text-xs"
              >
                <span className="text-slate-400 font-medium">{it.label}</span>
                <span className="text-slate-100 font-mono font-bold">
                  {it.value}
                </span>
              </div>
            ))}
          </div>

          <div className="p-4 sm:p-5 bg-[#070a14] border-t border-white/[0.07] flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 rounded-xl bg-[#0066ff] hover:bg-[#0052cc] text-xs font-bold text-white transition-all cursor-pointer shadow-[0_0_15px_rgba(0,102,255,0.4)]"
            >
              Done
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
