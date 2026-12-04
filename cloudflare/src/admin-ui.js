import { scryptAsync } from "@noble/hashes/scrypt.js";
import { bytesToHex } from "@noble/hashes/utils.js";
("use strict");
const $ = (id) => document.getElementById(id);
let csrf = "",
  data = {},
  tab = "users",
  offset = 0,
  batchRows = [];
const selected = new Set();
const status = (text) => {
  $("status").textContent = text;
};
async function api(route, body) {
  const r = await fetch("/admin/api/" + route, {
    method: body ? "POST" : "GET",
    credentials: "same-origin",
    headers: body
      ? { "Content-Type": "application/json", "X-CSRF-Token": csrf }
      : {},
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const b = await r.json();
  if (!r.ok) {
    if (r.status === 401) {
      batchRows = [];
      $("batchKeys").value = "";
      $("batchOutput").hidden = true;
      csrf = "";
      $("dashboard").hidden = true;
      $("login").hidden = false;
      $("logout").hidden = true;
    }
    $("newKey").value = "";
    $("keyBox").hidden = true;
    throw Error(b.reason || "Request failed");
  }
  return b;
}
function attempt(fn) {
  return async (event) => {
    event?.preventDefault();
    try {
      status("");
      await fn();
    } catch (e) {
      status(e.message);
    }
  };
}
async function refresh() {
  selected.clear();
  data = await api(
    `overview?offset=${offset}&user=${encodeURIComponent($("filter").value.trim())}`,
  );
  if (["community", "batches"].includes(tab)) {
    const r = await api("community");
    data.community = r.profiles;
    data.batches = r.batches;
  }
  $("version").value = data.minimumVersion;
  $("previous").disabled = offset === 0;
  render();
  const m = $("metrics");
  m.replaceChildren();
  for (const [label, value] of [
    ["Users loaded", data.users.length],
    [
      "Active licences loaded",
      data.licences.filter((x) => x.status === "active").length,
    ],
    [
      "Unresolved flags loaded",
      data.flags.filter((x) => !x.resolved_at).length,
    ],
  ]) {
    const card = document.createElement("article"),
      b = document.createElement("b"),
      span = document.createElement("span");
    b.textContent = value;
    span.textContent = label;
    card.append(b, span);
    m.append(card);
  }
}
async function action(action, id, extra = {}) {
  await api("action", { action, id, ...extra });
  await refresh();
  status("Saved.");
}
function button(text, fn) {
  const b = document.createElement("button");
  b.textContent = text;
  b.onclick = attempt(fn);
  return b;
}
function render() {
  const nav = $("tabs");
  nav.replaceChildren();
  for (const name of [
    "users",
    "licences",
    "devices",
    "sessions",
    "flags",
    "audit",
    "community",
    "batches",
  ]) {
    const b = button(name, async () => {
      selected.clear();
      tab = name;
      if (["community", "batches"].includes(name)) {
        const r = await api("community");
        data.community = r.profiles;
        data.batches = r.batches;
      }
      render();
    });
    b.setAttribute("aria-current", String(tab === name));
    nav.append(b);
  }
  const root = $("records");
  root.replaceChildren();
  $("selectedCount").textContent = selected.size + " selected";
  $("bulkApply").disabled = tab !== "licences" || !selected.size;
  const q = $("tableSearch").value.trim().toLowerCase();
  const rows = (data[tab] || []).filter(
    (r) =>
      !q || Object.values(r).some((v) => String(v).toLowerCase().includes(q)),
  );
  $("recordCount").textContent =
    rows.length + " " + tab + " shown" + (q ? " · filtered" : "");
  for (const id of ["bulkApply", "bulkDays", "bulkOperation", "selectedCount"])
    $(id).hidden = tab !== "licences";
  if (!rows.length) {
    root.textContent = q
      ? "No matching records. Try a different search."
      : "No records on this page.";
    return;
  }
  const table = document.createElement("table"),
    head = document.createElement("thead"),
    tr = document.createElement("tr");
  for (const key of [
    ...(tab === "licences" ? ["select"] : []),
    ...Object.keys(rows[0]),
    "actions",
  ]) {
    const th = document.createElement("th");
    th.textContent = key.replaceAll("_", " ");
    tr.append(th);
  }
  head.append(tr);
  table.append(head);
  const body = document.createElement("tbody");
  for (const row of rows) {
    const tr = document.createElement("tr");
    if (tab === "licences") {
      const td = document.createElement("td"),
        cb = document.createElement("input");
      cb.type = "checkbox";
      cb.setAttribute("aria-label", "Select licence " + row.licence_id);
      cb.checked = selected.has(row.licence_id);
      cb.onchange = () => {
        if (cb.checked && selected.size >= 10) {
          cb.checked = false;
          status("Select up to 10 licences per action.");
          return;
        }
        if (cb.checked) selected.add(row.licence_id);
        else selected.delete(row.licence_id);
        $("selectedCount").textContent = selected.size + " selected";
        $("bulkApply").disabled = !selected.size;
      };
      td.append(cb);
      tr.append(td);
    }
    for (const [k, v] of Object.entries(row)) {
      const td = document.createElement("td");
      td.textContent =
        /(?:_at|_seen|_expires)$/.test(k) && typeof v === "number"
          ? new Date(v).toLocaleString()
          : v == null
            ? "—"
            : String(v);
      tr.append(td);
    }
    const a = document.createElement("td");
    const confirmAction = (label, act, id, extra) =>
      a.append(
        button(label, async () => {
          if (confirm(`${label}?\n${id}`)) await action(act, id, extra);
        }),
      );
    if (tab === "users") {
      a.append(
        button("View licences", () => {
          $("filter").value = row.discord_id;
          $("tableSearch").value = "";
          offset = 0;
          tab = "licences";
          return refresh();
        }),
      );
      confirmAction(
        row.status === "active" ? "Disable account" : "Enable account",
        row.status === "active" ? "disableAccount" : "enableAccount",
        row.discord_id,
      );
      confirmAction(
        "Revoke all sessions",
        "revokeUserSessions",
        row.discord_id,
      );
      a.append(
        button("History", () => {
          $("filter").value = row.discord_id;
          offset = 0;
          tab = "audit";
          return refresh();
        }),
      );
    }
    if (tab === "licences") {
      confirmAction("Revoke licence", "revoke", row.licence_id);
      confirmAction("Disable licence", "disableLicence", row.licence_id);
      confirmAction("Reset devices", "resetDevices", row.licence_id);
      confirmAction("Revoke sessions", "revokeLicenceSessions", row.licence_id);
      if (row.licence_type !== "lifetime")
        a.append(
          button("Extend", async () => {
            const days = prompt("Days to add (1–3650)");
            if (days !== null)
              await action("extend", row.licence_id, { days: Number(days) });
          }),
        );
    }
    if (tab === "sessions" && !row.revoked)
      confirmAction("Revoke session", "revokeSession", row.session_id);
    if (tab === "community")
      a.append(
        button(row.hidden ? "Restore profile" : "Hide profile", async () => {
          if (
            !confirm(
              (row.hidden ? "Restore" : "Hide") + " this community profile?",
            )
          )
            return;
          await api("moderate", { id: row.id, hidden: !row.hidden });
          const r = await api("community");
          data.community = r.profiles;
          render();
        }),
      );
    if (tab === "flags" && !row.resolved_at)
      confirmAction("Mark resolved", "resolveFlag", String(row.id));
    tr.append(a);
    body.append(tr);
  }
  table.append(body);
  root.append(table);
}
async function opened() {
  csrf = (await api("session")).csrf;
  $("login").hidden = true;
  $("dashboard").hidden = false;
  $("logout").hidden = false;
  await refresh();
}
$("login").onsubmit = attempt(async () => {
  const submit = $("login").querySelector("button");
  submit.disabled = true;
  let derived;
  try {
    const { salt } = await api("challenge");
    if (!/^[a-f0-9]{32}$/.test(salt)) throw Error("Invalid server response");
    status("Checking password…");
    derived = await scryptAsync(
      new TextEncoder().encode($("password").value),
      new TextEncoder().encode(salt),
      {
        N: 32768,
        r: 8,
        p: 1,
        dkLen: 64,
        maxmem: 64 * 1024 * 1024,
        asyncTick: 10,
      },
    );
    const r = await api("login", {
      passwordProof: bytesToHex(derived),
      totp: $("totp").value,
    });
    csrf = r.csrf;
    status("");
    await opened();
  } finally {
    derived?.fill(0);
    $("password").value = "";
    $("totp").value = "";
    submit.disabled = false;
  }
});
$("logout").onclick = attempt(async () => {
  batchRows = [];
  $("batchKeys").value = "";
  $("batchOutput").hidden = true;
  await api("logout", {});
  csrf = "";
  $("dashboard").hidden = true;
  $("login").hidden = false;
  $("logout").hidden = true;
  $("newKey").value = "";
  $("keyBox").hidden = true;
});
$("create").onsubmit = attempt(async () => {
  const r = await api("action", {
    action: "create",
    type: $("type").value,
    discordId: $("owner").value.trim(),
    deviceLimit: Number($("limit").value),
  });
  await refresh();
  $("newKey").value = r.key;
  $("keyBox").hidden = false;
});
$("minimum").onsubmit = attempt(async () => {
  if (confirm("Block all older app versions?"))
    await action("minimum", "policy", { version: $("version").value });
});
$("reload").onclick = attempt(refresh);
$("applyFilter").onclick = attempt(() => {
  offset = 0;
  return refresh();
});
$("previous").onclick = attempt(() => {
  offset = Math.max(0, offset - 100);
  return refresh();
});
$("next").onclick = attempt(() => {
  offset += 100;
  return refresh();
});
$("copyKey").onclick = attempt(() =>
  navigator.clipboard.writeText($("newKey").value),
);
$("closeKey").onclick = () => {
  $("newKey").value = "";
  $("keyBox").hidden = true;
};
opened().catch(() => {});
$("tableSearch").oninput = render;
$("batch").onsubmit = attempt(async () => {
  const button = $("batch").querySelector("button");
  button.disabled = true;
  try {
    const r = await api("batch", {
      name: $("batchName").value,
      type: $("batchType").value,
      quantity: Number($("batchCount").value),
      deviceLimit: Number($("batchLimit").value),
    });
    batchRows = r.keys;
    $("batchKeys").value = batchRows.map((k) => k.key).join("\n");
    $("batchOutput").hidden = false;
    await refresh();
    status(
      "Batch created. Copy or download the keys before leaving this page.",
    );
  } finally {
    button.disabled = false;
  }
});
$("batchCopy").onclick = attempt(() =>
  navigator.clipboard.writeText($("batchKeys").value),
);
$("batchClose").onclick = () => {
  batchRows = [];
  $("batchKeys").value = "";
  $("batchOutput").hidden = true;
};
$("batchExport").onclick = () => {
  if (!batchRows.length) return;
  const csv =
    "key,type,device_limit,licence_id\r\n" +
    batchRows
      .map((r) => [r.key, r.type, r.deviceLimit, r.licenceId].join(","))
      .join("\r\n");
  const a = document.createElement("a"),
    url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8" }),
    );
  a.href = url;
  a.download = "SxQ-key-batch.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
$("bulkApply").onclick = attempt(async () => {
  if (!selected.size) return;
  const ids = [...selected],
    operation = $("bulkOperation").value,
    days = Number($("bulkDays").value);
  if (
    !confirm(
      operation.toUpperCase() +
        " " +
        ids.length +
        " selected licences?" +
        (operation === "extend"
          ? " Add " + days + " days."
          : " Active sessions will be revoked.") +
        "\n\n" +
        ids.join("\n"),
    )
  )
    return;
  const b = $("bulkApply");
  b.disabled = true;
  try {
    await api("bulk", { ids, operation, days });
    await refresh();
    status("Updated " + ids.length + " licences.");
  } finally {
    b.disabled = !selected.size;
  }
});
