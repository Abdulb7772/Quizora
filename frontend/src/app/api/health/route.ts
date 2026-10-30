import { NextResponse } from "next/server";

import { getDatabase } from "@/lib/db/mongodb";

export async function GET() {
  try {
    const database = await getDatabase();
    await database.command({ ping: 1 });

    return NextResponse.json({ status: "ok", database: "connected" });
  } catch (error) {
    console.error("Health check database connection failed", error);
    return NextResponse.json(
      { status: "error", database: "unavailable" },
      { status: 503 },
    );
  }
}
