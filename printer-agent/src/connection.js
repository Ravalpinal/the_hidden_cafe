import fs from "node:fs/promises";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

async function printViaSimulator({ job, ticketText, escPosBuffer, config }) {
  const saveDir = path.resolve(config.simulatorSaveDir);
  await fs.mkdir(saveDir, { recursive: true });

  const safeOrderNum = String(job.orderNumber || job.id).replace(/[^a-zA-Z0-9_-]/g, "_");
  const baseName = `${safeOrderNum}-${job.id}`;
  const txtPath = path.join(saveDir, `${baseName}.txt`);
  const binPath = path.join(saveDir, `${baseName}.escpos.bin`);

  await Promise.all([
    fs.writeFile(txtPath, `${ticketText}\n`, "utf8"),
    fs.writeFile(binPath, escPosBuffer),
  ]);

  console.log("\n┌────────── SIMULATED 80MM THERMAL TICKET ──────────┐");
  for (const line of ticketText.split("\n")) {
    console.log(`│ ${line.padEnd(49, " ").slice(0, 49)} │`);
  }
  console.log("└───────────────────────────────────────────────────┘");
  console.log(`[SIMULATOR] Saved preview: ${txtPath}\n`);

  return { transport: "SIMULATOR", filePath: txtPath };
}

function printViaNetwork({ escPosBuffer, config }) {
  const host = config.printerHost;
  const port = Number(config.printerPort) || 9100;
  const timeoutMs = Number(config.timeoutMs) || 5000;

  if (!host) {
    throw new Error("PRINTER_HOST is not configured for NETWORK mode");
  }

  return new Promise((resolve, reject) => {
    const socket = new net.Socket();
    let settled = false;

    const finishError = (err) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      reject(err);
    };

    socket.setTimeout(timeoutMs);

    socket.on("timeout", () => {
      finishError(new Error(`Network printer ${host}:${port} timed out after ${timeoutMs}ms`));
    });

    socket.on("error", (err) => {
      finishError(new Error(`Network printer error (${host}:${port}): ${err.message}`));
    });

    socket.connect(port, host, () => {
      socket.write(escPosBuffer, (writeErr) => {
        if (writeErr) {
          finishError(writeErr);
          return;
        }
        socket.end(() => {
          if (settled) return;
          settled = true;
          resolve({ transport: "NETWORK", host, port });
        });
      });
    });
  });
}

async function printViaUsbShare({ job, escPosBuffer, config }) {
  const target = config.usbTarget;
  if (!target) {
    throw new Error(
      "PRINTER_USB_TARGET is not set (e.g. /dev/usb/lp0 or \\\\localhost\\POS80)"
    );
  }

  // Direct device path on Linux/macOS or COM/LPT port
  if (!target.startsWith("\\\\")) {
    await fs.writeFile(target, escPosBuffer);
    return { transport: "USB_DEVICE", target };
  }

  // Windows UNC shared thermal printer queue (raw binary spooling via temporary file)
  const tempFile = path.join(os.tmpdir(), `hc-ticket-${job.id}.bin`);
  await fs.writeFile(tempFile, escPosBuffer);
  try {
    await execFileAsync("cmd.exe", ["/c", "copy", "/b", tempFile, target], {
      timeout: Number(config.timeoutMs) || 8000,
    });
    return { transport: "WINDOWS_UNC_SHARE", target };
  } finally {
    await fs.unlink(tempFile).catch(() => {});
  }
}

export async function dispatchPrintTicket({
  job,
  ticketText,
  escPosBuffer,
  config,
}) {
  const mode = String(config.printerMode || "SIMULATOR").toUpperCase();

  if (mode === "NETWORK") {
    return printViaNetwork({ escPosBuffer, config });
  }
  if (mode === "USB_SHARE" || mode === "USB") {
    return printViaUsbShare({ job, escPosBuffer, config });
  }
  return printViaSimulator({ job, ticketText, escPosBuffer, config });
}
