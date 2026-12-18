import { connection, NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { authenticatePrinterAgent } from "@/lib/printer-auth";
import {
  flushOutboxEvents,
  listRecentOutboxEvents,
} from "@/services/outbox.service";

export async function GET(request) {
  await connection();

  let cafeId = null;
  const user = await getServerSession();
  if (user) {
    cafeId = user.cafeId;
  } else {
    const printerCafe = await authenticatePrinterAgent(request);
    if (printerCafe) {
      cafeId = printerCafe.id;
    }
  }

  if (!cafeId) {
    return NextResponse.json(
      { error: "Authentication required" },
      { status: 401 }
    );
  }

  const since = request.nextUrl.searchParams.get("since") || null;

  await flushOutboxEvents(cafeId).catch(() => {});
  const events = await listRecentOutboxEvents(cafeId, since);

  return NextResponse.json(
    {
      serverTime: new Date().toISOString(),
      events,
    },
    { status: 200 }
  );
}
