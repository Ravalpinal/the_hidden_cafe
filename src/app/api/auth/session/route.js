import { connection, NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";

export async function GET() {
  await connection();

  try {
    const user = await getServerSession();
    if (!user) {
      return NextResponse.json(
        { authenticated: false, user: null },
        { status: 401 }
      );
    }

    return NextResponse.json(
      { authenticated: true, user },
      { status: 200 }
    );
  } catch (error) {
    console.error("Session check error:", error);
    return NextResponse.json(
      { authenticated: false, user: null },
      { status: 500 }
    );
  }
}
