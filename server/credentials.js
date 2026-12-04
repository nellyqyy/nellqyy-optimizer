import readline from "node:readline/promises";
import { Writable } from "node:stream";
import crypto from "node:crypto";
import { passwordHash } from "./security.js";
const output = new Writable({
  write(_chunk, _encoding, done) {
    done();
  },
});
const rl = readline.createInterface({
  input: process.stdin,
  output,
  terminal: true,
});
process.stdout.write(
  "Choose an admin password (minimum 16 characters; input hidden): ",
);
const password = await rl.question("");
rl.close();
process.stdout.write("\n");
if (password.length < 16) throw Error("Use at least 16 characters.");
const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567",
  bytes = crypto.randomBytes(20);
let bits = [...bytes].map((b) => b.toString(2).padStart(8, "0")).join("");
let totp = "";
for (let i = 0; i < bits.length; i += 5)
  totp += alphabet[parseInt(bits.slice(i, i + 5), 2)];
console.log(
  "Store these ONLY in your server .env; enrol the TOTP secret in your authenticator. Never commit this output.",
);
console.log("ADMIN_PASSWORD_HASH=" + passwordHash(password));
console.log("ADMIN_TOTP_SECRET=" + totp);
console.log("TOKEN_ENCRYPTION_KEY=" + crypto.randomBytes(32).toString("hex"));
console.log("HASH_PEPPER=" + crypto.randomBytes(32).toString("hex"));
