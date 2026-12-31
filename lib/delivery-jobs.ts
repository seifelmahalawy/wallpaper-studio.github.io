import { getDb } from "@/lib/db";
import { sendDownloadEmail } from "@/lib/order-email";

type ClaimedJob = {
  job_id: string;
  order_id: string;
  order_public_id: string;
  email: string;
  attempt_count: number;
};

export async function processDeliveryEmailJobs(limit = 10, priorityOrderId: string | null = null) {
  const safeLimit = Math.max(1, Math.min(Math.floor(limit), 50));
  const sql = getDb();
  const jobs = await sql.begin(async (tx) => {
    const due = await tx<ClaimedJob[]>`
      SELECT j.id::text AS job_id, o.id::text AS order_id, o.public_id::text AS order_public_id,
             o.customer_email AS email, j.attempt_count
      FROM delivery_email_jobs j
      JOIN orders o ON o.id = j.order_id
      WHERE o.status = 'paid'
        AND o.customer_email IS NOT NULL
        AND (j.attempt_count < 10 OR (j.status = 'sending' AND j.locked_at < now() - interval '10 minutes'))
        AND (
          (j.status = 'pending' AND j.next_attempt_at <= now())
          OR (j.status = 'sending' AND j.locked_at < now() - interval '10 minutes')
        )
      ORDER BY CASE WHEN o.public_id = ${priorityOrderId}::uuid THEN 0 ELSE 1 END,
               j.next_attempt_at, j.id
      FOR UPDATE OF j SKIP LOCKED
      LIMIT ${safeLimit}`;
    const claimed: ClaimedJob[] = [];
    for (const job of due) {
      const [updated] = await tx<{ attempt_count: number }[]>`
        UPDATE delivery_email_jobs
        SET status = 'sending', locked_at = now(), attempt_count = attempt_count + 1,
            updated_at = now()
        WHERE id = ${job.job_id}
        RETURNING attempt_count`;
      claimed.push({ ...job, attempt_count: updated.attempt_count });
    }
    return claimed;
  });

  let sent = 0;
  let failed = 0;
  for (const job of jobs) {
    try {
      const grants = await sql<Array<{ grant_id: string; expires_at: Date; title: string }>>`
        SELECT dg.public_id::text AS grant_id, dg.expires_at, oi.product_title_snapshot AS title
        FROM download_grants dg
        JOIN order_items oi ON oi.id = dg.order_item_id
        WHERE oi.order_id = ${job.order_id}
          AND dg.revoked_at IS NULL
          AND dg.expires_at > now()
        ORDER BY oi.id`;
      if (!grants.length) throw new Error("Order has no active download grants.");
      await sendDownloadEmail({
        email: job.email,
        orderId: job.order_public_id,
        items: grants.map((grant) => ({ title: grant.title, grantId: grant.grant_id, expiresAt: grant.expires_at })),
      });
      await sql.begin(async (tx) => {
        await tx`
          UPDATE delivery_email_jobs
          SET status = 'sent', sent_at = now(), locked_at = NULL, last_error = NULL, updated_at = now()
          WHERE id = ${job.job_id}`;
        await tx`
          UPDATE orders
          SET receipt_email_sent_at = COALESCE(receipt_email_sent_at, now())
          WHERE id = ${job.order_id} AND status = 'paid'`;
      });
      sent += 1;
    } catch (error) {
      const delaySeconds = Math.min(3600, 30 * (2 ** Math.min(job.attempt_count - 1, 6)));
      const message = error instanceof Error ? error.message.slice(0, 500) : "Unknown email delivery failure.";
      await sql`
        UPDATE delivery_email_jobs
        SET status = CASE WHEN attempt_count >= 10 THEN 'failed' ELSE 'pending' END,
            next_attempt_at = now() + make_interval(secs => ${delaySeconds}),
            locked_at = NULL,
            last_error = ${message},
            updated_at = now()
        WHERE id = ${job.job_id}`;
      console.error("Order delivery email job failed", { orderId: job.order_public_id, attempt: job.attempt_count });
      failed += 1;
    }
  }
  return { claimed: jobs.length, sent, failed };
}
