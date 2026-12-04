import logo from "../../logo/icon.png";
import brand from "../../shared/brand.json";
export function LoadingScreen() {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-[#06080e] text-slate-100">
      <div className="text-center max-w-md px-6">
        <img
          src={logo}
          alt=""
          className="w-20 h-20 mx-auto rounded-2xl border border-cyan-400/20 shadow-[0_0_50px_#0891b222]"
        />
        <p className="uppercase tracking-[.25em] text-[10px] text-cyan-300 mt-7 mb-3">
          Your next session starts here
        </p>
        <h1 className="text-2xl font-bold">{brand.name}</h1>
        <div
          role="status"
          className="flex gap-3 justify-center items-center mt-6 text-sm text-slate-400"
        >
          <span className="w-4 h-4 rounded-full border-2 border-slate-700 border-t-cyan-300 animate-spin" />
          Checking your saved sign-in…
        </div>
        <p className="mt-3 text-xs text-slate-600">
          No optimizations are applied during startup.
        </p>
      </div>
    </div>
  );
}
