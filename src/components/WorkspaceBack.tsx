import { ArrowLeft } from "lucide-react";
export function WorkspaceBack({ onBack }: { onBack: () => void }) {
  return (
    <button
      type="button"
      className="workspace-back"
      onClick={onBack}
      aria-label="Back to home"
    >
      <ArrowLeft size={17} strokeWidth={1.8} />
      <span>Back</span>
    </button>
  );
}
