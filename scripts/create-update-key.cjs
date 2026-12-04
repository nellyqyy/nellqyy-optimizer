const fs = require("node:fs"),
  path = require("node:path"),
  crypto = require("node:crypto");
const destination = process.argv[2];
if (!destination)
  throw Error(
    "Usage: node scripts/create-update-key.cjs ABSOLUTE_PATH_OUTSIDE_PROJECT",
  );
const p = path.resolve(destination),
  root = path.resolve(__dirname, "..");
if (
  !path.isAbsolute(destination) ||
  p === root ||
  p.startsWith(root + path.sep)
)
  throw Error("Choose an absolute private-key path outside this project.");
const pair = crypto.generateKeyPairSync("ed25519");
fs.writeFileSync(p, pair.privateKey.export({ type: "pkcs8", format: "pem" }), {
  mode: 0o600,
  flag: "wx",
});
const file = path.join(root, "desktop-config.json"),
  config = JSON.parse(fs.readFileSync(file));
config.updates.manifestPublicKey = pair.publicKey
  .export({ type: "spki", format: "pem" })
  .toString();
fs.writeFileSync(file, JSON.stringify(config, null, 2) + "\n");
console.log(
  "Private key saved outside project. Public key added to desktop-config.json. Back up the private key securely and set SQ_UPDATE_PRIVATE_KEY_FILE when building.",
);
