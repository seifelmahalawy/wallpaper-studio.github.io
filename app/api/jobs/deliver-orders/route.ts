import { NextResponse } from "next/server";
import { processDeliveryEmailJobs } from "@/lib/delivery-jobs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  try {
    const result = await processDeliveryEmailJobs(20);
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Order delivery job failed", error);
    return NextResponse.json({ error: "Delivery job failed." }, { status: 500 });
  }
}
