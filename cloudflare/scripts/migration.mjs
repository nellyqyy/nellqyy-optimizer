import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
const tables = ["users", "licences", "devices", "settings", "flags", "audit"];
const quote = (value) =>
  value === null
    ? "NULL"
    : typeof value === "number" || typeof value === "bigint"
      ? String(value)
      : "'" + String(value).replaceAll("'", "''") + "'";
export function exportExisting(database, destination) {
  const db = new DatabaseSync(database, { readOnly: true });
  let count = 0;
  try {
    db.exec("BEGIN");
    let sql =
      "-- Private licensing data. Keep out of GitHub and customer packages.\n";
    // Active sessions are deliberately not transferred between hosts. Customers
    // sign in again; licences, expiry dates, revocations and device limits remain.
    for (const table of tables) {
      const rows = db.prepare(`SELECT * FROM ${table}`).all();
      for (const row of rows) {
        const keys = Object.keys(row);
        sql += `INSERT INTO ${table} (${keys.map((k) => '"' + k + '"').join(",")}) VALUES (${keys.map((k) => quote(row[k])).join(",")});\n`;
        count++;
      }
    }
    db.exec("COMMIT");
    fs.writeFileSync(destination, sql, { mode: 0o600, flag: "wx" });
    return count;
  } finally {
    db.close();
  }
}
