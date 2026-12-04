import test from "node:test";
import assert from "node:assert/strict";
import {
  MINECRAFT_CLIENT_PATTERN,
  priorityScript,
} from "../electron/core/priority.js";
import catalog from "../shared/optimizations.json" with { type: "json" };
test("Minecraft priority selector accepts clients and excludes servers and unrelated Java apps", () => {
  const client = new RegExp(MINECRAFT_CLIENT_PATTERN, "i");
  for (const cmd of [
    "javaw.exe -cp libs net.minecraft.client.main.Main --version 1.21",
    "java.exe net.fabricmc.loader.impl.launch.knot.KnotClient --gameDir C:\\Games",
    "javaw.exe org.quiltmc.loader.impl.launch.knot.KnotClient",
    "javaw.exe cpw.mods.bootstraplauncher.BootstrapLauncher --launchTarget forgeclient --version 1.21",
    "java cpw.mods.modlauncher.Launcher --launchTarget neoforgeclient",
  ])
    assert.equal(client.test(cmd), true, cmd);
  for (const cmd of [
    "java -jar minecraft_server.jar nogui",
    "java net.minecraft.server.Main",
    "java net.fabricmc.loader.impl.launch.knot.KnotServer",
    "java cpw.mods.bootstraplauncher.BootstrapLauncher --launchTarget forgeserver",
    "java -jar OtherApp.jar --launchTarget forgeclient",
    "java -Dminecraft=true -jar editor.jar",
    "java -cp C:\\minecraft\\library.jar com.example.Main",
    "java net.minecraft.client.main.MainOther",
  ])
    assert.equal(client.test(cmd), false, cmd);
  const item = catalog.find((i) => i.id === "minecraft-priority"),
    script = priorityScript(item, "C:\\User's files\\backup.json");
  assert.deepEqual(item.processes, ["Minecraft.Windows"]);
  assert.match(script, /CreationDate/);
  assert.match(script, /User''s files/);
  assert.match(script, /Priority verification failed/);
  const undo = priorityScript(item, "backup", true);
  assert.match(undo, /Ticks.ToString\(\) -eq \$r.started/);
  assert.doesNotMatch(undo, /Get-CimInstance/);
});
