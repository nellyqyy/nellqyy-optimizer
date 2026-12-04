import { GameProcessStatus } from "./GameProcessStatus";
import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  FolderOpen,
  X,
  HardDrive,
  ArrowRight,
  ClipboardPaste,
  FileCode,
} from "lucide-react";
import { GameItem } from "./data/games";
import { GameBanner } from "./GameBanner";

interface GamePreloadModalProps {
  game: GameItem;
  isOpen: boolean;
  onClose: () => void;
  onContinue: (config: { gameId: string; gamePath: string }) => void;
}

export const GamePreloadModal: React.FC<GamePreloadModalProps> = ({
  game,
  isOpen,
  onClose,
  onContinue,
}) => {
  const [gamePath, setGamePath] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Reset to empty when modal opens
  useEffect(() => {
    if (isOpen) {
      setGamePath(game.defaultPath || "");
    }
  }, [isOpen, game]);

  // Handle native file selection
  const handleFilePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      // In desktop environments (Electron, Tauri, NW.js), file.path provides the full absolute OS path
      // In standard web browsers, security isolates the full OS directory tree
      const fullPath =
        (file as any).path || (file as any).webkitRelativePath || file.name;
      setGamePath(fullPath);
    }
  };

  const handleBrowseClick = () => {
    fileInputRef.current?.click();
  };

  const handlePasteClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setGamePath(text.trim());
      }
    } catch {
      // Fallback
    }
  };

  const handleContinue = () => {
    onContinue({
      gameId: game.id,
      gamePath: gamePath.trim() || game.processName,
    });
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div
        id="preload-modal-backdrop"
        className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/80 backdrop-blur-md overflow-y-auto"
        onClick={onClose}
      >
        <motion.div
          id="preload-modal-container"
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          className="relative w-full max-w-xl rounded-2xl bg-[#090d18] border border-white/10 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.9),0_0_35px_rgba(0,102,255,0.15)] flex flex-col overflow-hidden text-slate-100 my-auto select-none"
          onClick={(e) => e.stopPropagation()}
        >
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFilePicked}
            className="hidden"
          />

          <div className="relative w-full h-28 sm:h-32 overflow-hidden border-b border-white/[0.08]">
            <GameBanner bannerType={game.bannerType} compact />
            <div className="absolute inset-0 bg-gradient-to-t from-[#090d18] via-[#090d18]/60 to-transparent" />

            <button
              id="preload-close-btn"
              type="button"
              onClick={onClose}
              className="absolute top-3.5 right-3.5 z-20 w-8 h-8 rounded-lg bg-black/60 hover:bg-black/80 text-slate-400 hover:text-white flex items-center justify-center transition-all border border-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="absolute bottom-3 left-4 sm:left-6 z-10 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#0066ff] border border-blue-400/40 flex items-center justify-center text-white font-black text-xl shadow-[0_0_15px_rgba(0,102,255,0.5)]">
                Q
              </div>
              <div className="flex flex-col">
                <h2 className="text-lg sm:text-xl font-extrabold text-white tracking-tight">
                  {game.name}
                </h2>
                <p className="text-xs text-slate-300 font-medium">
                  {game.genre}
                </p>
              </div>
            </div>
          </div>

          <div className="p-5 sm:p-6 space-y-4">
            <div
              id="preload-running-status-card"
              className="p-3.5 rounded-xl bg-[#0e1322] border border-white/[0.07] flex items-center justify-between"
            >
              <span className="text-[13px] font-semibold text-slate-300">
                Game Process Status:
              </span>
              <GameProcessStatus game={game.id === "r6" ? "siege" : game.id} />
            </div>

            <p className="text-xs text-slate-400 leading-relaxed">
              The optimizer detects supported game processes automatically.
              Opening the dashboard does not apply any tweaks.
            </p>
          </div>

          <div className="p-4 sm:p-5 bg-[#070a14] border-t border-white/[0.07] flex items-center justify-end gap-3">
            <button
              id="preload-cancel-btn"
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.09] active:scale-95 text-slate-300 text-xs font-semibold transition-all cursor-pointer border border-white/[0.06]"
            >
              Cancel
            </button>
            <button
              id="preload-continue-btn"
              type="button"
              onClick={handleContinue}
              className="px-5 py-2.5 rounded-xl bg-[#0066ff] hover:bg-[#0052cc] active:scale-95 text-white text-xs font-bold shadow-[0_0_20px_rgba(0,102,255,0.4)] transition-all cursor-pointer flex items-center gap-2 border border-blue-400/40"
            >
              <span>Continue</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
