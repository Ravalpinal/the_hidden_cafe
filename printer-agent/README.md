# The Hidden Café — Local Thermal Printer Agent

Standalone Node.js print worker that connects to your Next.js backend over Server-Sent Events (`/api/realtime/stream`) + fallback polling (`/api/print-jobs`), authenticates with `PRINTER_AGENT_SECRET`, and prints 80mm kitchen tickets without financial totals.

## Quick Start (No Physical Printer Needed)

By default, `PRINTER_MODE=SIMULATOR` is active so you can test automatic printing right away:

```bash
npm run printer:start
```

In Simulator mode, every incoming order or manual reprint prints a formatted 80mm kitchen ticket in your terminal and saves `.txt` + raw `.escpos.bin` files inside `printer-agent/printed-tickets/`.

## Switching to a Physical 80mm ESC/POS Printer Later

Copy `printer-agent/.env.example` to `printer-agent/.env` and update `PRINTER_MODE`:

- **Wi-Fi / LAN Network Printer (`TCP :9100`)**:
  ```env
  PRINTER_MODE="NETWORK"
  PRINTER_HOST="192.168.1.100"
  PRINTER_PORT="9100"
  ```
- **USB / Windows Shared Thermal Printer**:
  - Share your thermal printer in Windows Control Panel (e.g., `POS80`) and set:
    ```env
    PRINTER_MODE="USB_SHARE"
    PRINTER_USB_TARGET="\\localhost\POS80"
    ```
  - On Linux/Raspberry Pi, point directly to the USB device:
    ```env
    PRINTER_MODE="USB_SHARE"
    PRINTER_USB_TARGET="/dev/usb/lp0"
    ```
