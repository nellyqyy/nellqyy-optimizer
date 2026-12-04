const fs = require("node:fs"),
  path = require("node:path"),
  crypto = require("node:crypto"),
  yaml = require("js-yaml");
const signatures = require("../shared/update-manifest.cjs");
function signRelease(directory, config) {
  const keyFile = process.env.SQ_UPDATE_PRIVATE_KEY_FILE;
  if (!keyFile)
    throw Error(
      "Set SQ_UPDATE_PRIVATE_KEY_FILE to your private Ed25519 key outside the project.",
    );
  const root = path.resolve(__dirname, ".."),
    keyPath = path.resolve(keyFile);
  if (keyPath === root || keyPath.startsWith(root + path.sep))
    throw Error("Keep the update private key outside the project.");
  const key = crypto.createPrivateKey(fs.readFileSync(keyFile));
  if (key.asymmetricKeyType !== "ed25519")
    throw Error("An Ed25519 private key is required.");
  const file = path.join(directory, "latest.yml"),
    info = yaml.load(fs.readFileSync(file, "utf8"));
  info.sqSignature = crypto
    .sign(null, signatures.canonical(info), key)
    .toString("base64");
  signatures.verify(info, config.updates.manifestPublicKey);
  fs.writeFileSync(file, yaml.dump(info));
  console.log(
    "Signed latest.yml with Ed25519. Keep its matching installer and blockmap together.",
  );
}
module.exports = { signRelease };
if (require.main === module)
  try {
    signRelease(
      path.resolve(__dirname, "../release"),
      require("../desktop-config.json"),
    );
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
