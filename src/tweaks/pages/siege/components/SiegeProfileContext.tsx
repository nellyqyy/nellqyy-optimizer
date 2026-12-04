import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  type ReactNode,
} from "react";
import { desktop } from "../../../../lib/desktop";
const STORAGE_KEY = "sxq-siege-profile";
function remembered() {
  try {
    return localStorage.getItem(STORAGE_KEY) || "";
  } catch {
    return "";
  }
}
function remember(value: string) {
  try {
    if (value) localStorage.setItem(STORAGE_KEY, value);
    else localStorage.removeItem(STORAGE_KEY);
  } catch {}
}
export interface SiegeProfileSelection {
  profiles: string[];
  profile: string;
  loading: boolean;
  error: string;
  select: (value: string) => void;
  refresh: () => Promise<void>;
}
const Context = createContext<SiegeProfileSelection | null>(null);
export function SiegeProfileProvider({ children }: { children: ReactNode }) {
  const [profiles, setProfiles] = useState<string[]>([]),
    [profile, setProfile] = useState(remembered),
    [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const list = await desktop<string[]>("siege-profiles");
      setProfiles(list);
      setProfile((previous) => {
        const next = previous
          ? list.includes(previous)
            ? previous
            : ""
          : list.length === 1
            ? list[0]
            : "";
        remember(next);
        return next;
      });
    } catch (e) {
      setError(String(e));
      setProfiles([]);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  const select = (value: string) => {
    if (value && !profiles.includes(value)) return;
    setProfile(value);
    remember(value);
  };
  const selected = !loading && profiles.includes(profile) ? profile : "";
  return (
    <Context.Provider
      value={{ profiles, profile: selected, loading, error, select, refresh }}
    >
      {children}
    </Context.Provider>
  );
}
export function useSiegeProfile() {
  const value = useContext(Context);
  if (!value) throw Error("Siege profile provider is missing.");
  return value;
}
