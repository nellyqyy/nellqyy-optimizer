import { SiegeVulkanBeta } from "../components/SiegeVulkanBeta";
import { OptimizationPanel } from "../../../../components/OptimizationPanel";
import { useSiegeProfile } from "../components/SiegeProfileContext";
export function SiegeToolsTab() {
  const selection = useSiegeProfile();
  return (
    <>
      <OptimizationPanel
        game="siege"
        title="Siege tweaks & fixes"
        siegeSelection={selection}
      />
      <SiegeVulkanBeta />
    </>
  );
}
