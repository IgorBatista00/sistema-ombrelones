import { rollDeliveries } from "@/modules/deliveries/service";

/** Tarefa diária (6h de Brasília): entregas automáticas não entregues ontem entram no envio de hoje. */
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Unauthorized", { status: 401 });
  const r = await rollDeliveries();
  return Response.json({ ok: true, ...r });
}
