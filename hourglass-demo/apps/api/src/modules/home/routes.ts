import { Router } from "express";
import { requireAuth } from "../../core/auth.js";
import { requirePageAccess } from "../../core/policies.js";
import { prisma } from "../../core/prisma.js";
import { requestId } from "../../core/requestId.js";
import { now } from "../../core/clock.js";

export const homeRouter = Router();

interface Widget {
  key: string;
  label: string;
  count: number;
  filterToken: string | null;
  updatedAt: string;
}

homeRouter.get("/home", requireAuth, requirePageAccess("02"), async (req, res, next) => {
  try {
    const { roleCode, teamId, tenantId } = req.auth!;
    const widgets: Widget[] = [];
    const nowIso = now().toISOString();
    const todayStart = new Date(now());
    todayStart.setHours(0, 0, 0, 0);

    if (roleCode === "H" || roleCode === "L") {
      const newConcerns = await prisma.inboxItem.count({ where: { tenantId, teamId: teamId ?? undefined, status: "NEW" } });
      widgets.push({ key: "newConcerns", label: "New inbox items", count: newConcerns, filterToken: "status:NEW", updatedAt: nowIso });

      const claimed = await prisma.inboxItem.count({ where: { tenantId, teamId: teamId ?? undefined, status: "CLAIMED" } });
      widgets.push({ key: "myClaimed", label: "Claimed items awaiting logging", count: claimed, filterToken: "status:CLAIMED", updatedAt: nowIso });
    }

    const interactionsToday = await prisma.interaction.count({
      where: { tenantId, teamId: teamId ?? undefined, createdAt: { gte: todayStart } },
    });
    widgets.push({ key: "interactionsToday", label: "Interactions logged today", count: interactionsToday, filterToken: null, updatedAt: nowIso });

    if (roleCode === "L") {
      const duplicates = await prisma.inboxItem.count({ where: { tenantId, teamId: teamId ?? undefined, status: "DUPLICATE" } });
      widgets.push({ key: "duplicatesMarked", label: "Marked duplicate", count: duplicates, filterToken: "status:DUPLICATE", updatedAt: nowIso });
    }

    res.json({
      data: {
        greeting: `Welcome, ${req.auth!.displayName}`,
        roleCode,
        widgets,
      },
      requestId: requestId(res),
    });
  } catch (err) {
    next(err);
  }
});
