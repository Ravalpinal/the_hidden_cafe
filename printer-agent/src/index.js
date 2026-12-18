import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { dispatchPrintTicket } from "./connection.js";
import { buildEscPosBuffer, formatTicketText } from "./print-ticket.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const AGENT_ROOT = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(AGENT_ROOT, "..");

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let val = line.slice(eqIndex + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

loadEnvFile(path.join(AGENT_ROOT, ".env"));
loadEnvFile(path.join(REPO_ROOT, ".env"));

const CONFIG = {
  appUrl: (process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/+$/, ""),
  secret: process.env.PRINTER_AGENT_SECRET || "",
  cafeSlug: process.env.CAFE_SLUG || "",
  cafeName: process.env.CAFE_NAME || "The Hidden Cafe & Restro",
  printerMode: (process.env.PRINTER_MODE || "SIMULATOR").toUpperCase(),
  simulatorSaveDir: process.env.SIMULATOR_SAVE_DIR || path.join(AGENT_ROOT, "printed-tickets"),
  printerHost: process.env.PRINTER_HOST || "",
  printerPort: Number(process.env.PRINTER_PORT || 9100),
  timeoutMs: Number(process.env.PRINTER_TIMEOUT_MS || 5000),
  usbTarget: process.env.PRINTER_USB_TARGET || "",
  pollIntervalMs: Math.max(Number(process.env.POLL_INTERVAL_MS || 10000), 3000),
};

if (!CONFIG.secret) {
  console.error("[PRINTER-AGENT] Fatal: PRINTER_AGENT_SECRET is missing.");
  process.exit(1);
}

function buildHeaders(extra = {}) {
  return {
    "x-printer-agent-secret": CONFIG.secret,
    ...(CONFIG.cafeSlug ? { "x-cafe-slug": CONFIG.cafeSlug } : {}),
    ...extra,
  };
}

async function apiRequest(apiPath, options = {}) {
  const res = await fetch(`${CONFIG.appUrl}${apiPath}`, {
    ...options,
    headers: buildHeaders({
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {}),
    }),
  });

  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

const activeJobIds = new Set();

async function processJob(job) {
  if (!job?.id || activeJobIds.has(job.id)) return;
  activeJobIds.add(job.id);

  try {
    // 1. Atomically claim so no second printer instance prints the same job
    const claim = await apiRequest(`/api/print-jobs/${job.id}`, {
      method: "PATCH",
      body: JSON.stringify({ status: "CLAIMED" }),
    });
    if (!claim.ok) {
      if (claim.status !== 409) {
        console.warn(`[PRINTER-AGENT] Claim failed for ${job.id}: ${claim.data.error || claim.status}`);
      }
      return;
    }

    // 2. Mark PRINTING
    await apiRequest(`/api/print-jobs/${job.id}`, {
      method: "PATCH",
      body: JSON.stringify({ status: "PRINTING" }),
    });

    // 3. Format 80mm ticket & send to configured transport (Simulator / Network / USB)
    const ticketText = formatTicketText(job, CONFIG.cafeName);
    const escPosBuffer = buildEscPosBuffer(job, CONFIG.cafeName);

    await dispatchPrintTicket({
      job,
      ticketText,
      escPosBuffer,
      config: CONFIG,
    });

    // 4. Mark PRINTED
    const done = await apiRequest(`/api/print-jobs/${job.id}`, {
      method: "PATCH",
      body: JSON.stringify({ status: "PRINTED" }),
    });

    if (done.ok) {
      console.log(
        `[PRINTER-AGENT] Printed job ${job.id} (Order ${job.orderNumber || "-"}, Table ${job.tableNumber || "-"})`
      );
    }
  } catch (error) {
    console.error(`[PRINTER-AGENT] Print error on job ${job.id}:`, error.message);

    await apiRequest(`/api/print-jobs/${job.id}`, {
      method: "PATCH",
      body: JSON.stringify({
        status: "FAILED",
        lastError: error.message || "Printer unreachable",
      }),
    }).catch(() => {});

    // Automatic local retry if attempts remain and printer reconnects shortly
    const remainingAttempts = (job.maxAttempts || 3) - ((job.attempts || 0) + 1);
    if (remainingAttempts > 0) {
      setTimeout(() => {
        void pollClaimableJobs();
      }, 5000);
    }
  } finally {
    activeJobIds.delete(job.id);
  }
}

let polling = false;
async function pollClaimableJobs() {
  if (polling) return;
  polling = true;
  try {
    const res = await apiRequest("/api/print-jobs?claimable=true&limit=20");
    if (!res.ok) {
      console.warn(`[PRINTER-AGENT] Poll returned ${res.status}: ${res.data.error || ""}`);
      return;
    }

    const jobs = res.data.jobs || [];
    for (const job of jobs) {
      await processJob(job);
    }
  } catch (error) {
    console.warn(`[PRINTER-AGENT] Backend connection error: ${error.message}`);
  } finally {
    polling = false;
  }
}

async function connectSseLoop() {
  let backoffMs = 2000;

  while (true) {
    try {
      const response = await fetch(`${CONFIG.appUrl}/api/realtime/stream`, {
        headers: buildHeaders({ Accept: "text/event-stream" }),
      });

      if (!response.ok || !response.body) {
        throw new Error(`SSE HTTP ${response.status}`);
      }

      console.log(`[PRINTER-AGENT] Connected to live event stream (${CONFIG.appUrl})`);
      backoffMs = 2000;
      await pollClaimableJobs();

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const frames = buffer.split(/\r?\n\r?\n/);
        buffer = frames.pop() || "";

        for (const frame of frames) {
          if (!frame.trim() || frame.startsWith(":")) continue;
          const eventMatch = /^event:\s*(.+)$/m.exec(frame);
          const eventName = eventMatch ? eventMatch[1].trim() : "";

          if (eventName === "order.created" || eventName === "printjob.updated") {
            void pollClaimableJobs();
          }
        }
      }
    } catch (error) {
      console.warn(
        `[PRINTER-AGENT] SSE disconnected (${error.message}). Reconnecting in ${backoffMs / 1000}s...`
      );
    }

    await new Promise((r) => setTimeout(r, backoffMs));
    backoffMs = Math.min(backoffMs * 2, 15000);
  }
}

console.log("[PRINTER-AGENT] Starting The Hidden Cafe Printer Agent...");
console.log(`[PRINTER-AGENT] Mode: ${CONFIG.printerMode} | Backend: ${CONFIG.appUrl}`);

setInterval(() => {
  void pollClaimableJobs();
}, CONFIG.pollIntervalMs);

void connectSseLoop();
