import React, { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  X,
  HardDrive,
  Trash2,
  CheckCircle2,
  RefreshCw,
  Sparkles,
  Layers,
  FileCode2,
} from "lucide-react";

interface DiskCleanModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const DiskCleanModal: React.FC<DiskCleanModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [cleaning, setCleaning] = useState(false);
  const [cleaned, setCleaned] = useState(false);
  const [selectedItems, setSelectedItems] = useState<string[]>([
    "shaders",
    "temp",
    "prefetch",
    "crashdumps",
  ]);

  const cleanupTargets = [
    {
      id: "shaders",
      label: "DirectX & Vulkan Shader Cache",
      size: "1.42 GB",
      desc: "Corrupted and stale PSO cache files causing micro-stutters",
    },
    {
      id: "temp",
      label: "Windows User Temp Directory",
      size: "3.18 GB",
      desc: "Residual telemetry files and unneeded background logs",
    },
    {
      id: "prefetch",
      label: "Windows Prefetch & Run History",
      size: "240 MB",
      desc: "Old application execution timestamps and index maps",
    },
    {
      id: "crashdumps",
      label: "Valorant Riot Vanguard Crash Reports",
      size: "510 MB",
      desc: "DMP memory minidumps and Vanguard diagnostic traces",
    },
  ];

  const toggleItem = (id: string) => {
    setSelectedItems((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id],
    );
  };

  const handleCleanNow = () => {
    setCleaning(true);
    setTimeout(() => {
      setCleaning(false);
      setCleaned(true);
    }, 1200);
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div
        id="disk-clean-modal-backdrop"
        className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/80 backdrop-blur-md overflow-y-auto"
        onClick={onClose}
      >
        <motion.div
          id="disk-clean-modal-container"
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
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-bold text-white tracking-tight">
                  Disk & Game Cache Cleaner
                </h2>
                <p className="text-xs text-slate-400">
                  Safely purge stale shader caches and system junk files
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

          <div className="p-5 sm:p-6 space-y-3">
            {cleaned ? (
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="py-8 flex flex-col items-center justify-center text-center space-y-3"
              >
                <div className="w-14 h-14 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shadow-[0_0_25px_rgba(16,185,129,0.3)]">
                  <CheckCircle2 className="w-7 h-7" />
                </div>
                <h3 className="text-base font-bold text-white">
                  Successfully Cleaned 5.35 GB
                </h3>
                <p className="text-xs text-slate-400 max-w-xs">
                  Shader caches reset and temporary system telemetry flushed.
                  Ready for match play.
                </p>
              </motion.div>
            ) : (
              cleanupTargets.map((target) => {
                const isSelected = selectedItems.includes(target.id);
                return (
                  <div
                    key={target.id}
                    onClick={() => toggleItem(target.id)}
                    className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                      isSelected
                        ? "bg-[#0c1222] border-cyan-500/40 shadow-[0_0_15px_rgba(0,229,255,0.06)]"
                        : "bg-[#0c101c] border-white/[0.06] opacity-60"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => {}}
                        className="w-4 h-4 mt-0.5 accent-cyan-500 rounded cursor-pointer pointer-events-none"
                      />
                      <div>
                        <div className="text-xs font-semibold text-white">
                          {target.label}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          {target.desc}
                        </div>
                      </div>
                    </div>

                    <span className="text-xs font-mono font-bold text-cyan-300 shrink-0">
                      {target.size}
                    </span>
                  </div>
                );
              })
            )}
          </div>

          <div className="p-4 sm:p-5 bg-[#070a14] border-t border-white/[0.07] flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400">
              Total Reclaimable:{" "}
              <strong className="text-white font-mono">5.35 GB</strong>
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] text-xs font-semibold text-slate-300 transition-colors"
              >
                {cleaned ? "Close" : "Cancel"}
              </button>

              {!cleaned && (
                <button
                  type="button"
                  disabled={cleaning || selectedItems.length === 0}
                  onClick={handleCleanNow}
                  className="px-5 py-2 rounded-xl bg-[#0066ff] hover:bg-[#0052cc] disabled:opacity-50 text-xs font-bold text-white transition-all cursor-pointer shadow-[0_0_15px_rgba(0,102,255,0.4)] flex items-center gap-2"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${cleaning ? "animate-spin" : ""}`}
                  />
                  <span>
                    {cleaning ? "Purging Cache..." : "Clean Selected"}
                  </span>
                </button>
              )}
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
