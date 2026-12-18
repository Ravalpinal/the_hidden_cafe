import prisma from "./prisma";

/**
 * Write an audit trail entry without crashing the primary flow if logging fails.
 */
export async function recordAuditLog({
  cafeId,
  userId = null,
  action,
  entityType,
  entityId,
  metadata = null,
  request = null,
}) {
  try {
    const ipAddress = request
      ? request.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
        request.headers.get("x-real-ip") ||
        null
      : null;
    const userAgent = request ? request.headers.get("user-agent") || null : null;

    await prisma.auditLog.create({
      data: {
        cafeId,
        userId,
        action,
        entityType,
        entityId,
        metadata: metadata ?? undefined,
        ipAddress,
        userAgent,
      },
    });
  } catch (error) {
    console.error("Failed to record audit log:", error);
  }
}
