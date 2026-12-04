"use strict";
const $ = (id) => document.getElementById(id);
let csrf = "",
  data = {},
  tab = "users",
  offset = 0;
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
  data = await api(
    `overview?offset=${offset}&user=${encodeURIComponent($("filter").value.trim())}`,
  );
  $("version").value = data.minimumVersion;
  $("previous").disabled = offset === 0;
  render();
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
  ]) {
    const b = button(name, () => {
      tab = name;
      render();
    });
    b.setAttribute("aria-current", String(tab === name));
    nav.append(b);
  }
  const root = $("records");
  root.replaceChildren();
  const rows = data[tab] || [];
  if (!rows.length) {
    root.textContent = "No records on this page.";
    return;
  }
  const table = document.createElement("table"),
    head = document.createElement("thead"),
    tr = document.createElement("tr");
  for (const key of [...Object.keys(rows[0]), "actions"]) {
    const th = document.createElement("th");
    th.textContent = key.replaceAll("_", " ");
    tr.append(th);
  }
  head.append(tr);
  table.append(head);
  const body = document.createElement("tbody");
  for (const row of rows) {
    const tr = document.createElement("tr");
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
  try {
    const r = await api("login", {
      password: $("password").value,
      totp: $("totp").value,
    });
    csrf = r.csrf;
    await opened();
  } finally {
    $("password").value = "";
    $("totp").value = "";
  }
});
$("logout").onclick = attempt(async () => {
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
