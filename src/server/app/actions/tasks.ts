"use server";

import { z } from "zod";
import type { FormState } from "@/lib/form-state";
import { PRIORITIES, TASK_TYPES } from "@/lib/options";
import { can, type BusinessUser } from "../../auth/session";
import type { Tx } from "../../db";
import { findCase, taskScope } from "../access";
import { run, UserError } from "../action";
import { choice, id, maybeId, text, time } from "../fields";

const future = time.refine((d) => d > new Date(), "Choose a time in the future");

async function openTask(tx: Tx, user: BusinessUser, taskId: string) {
  const task = await tx.task.findFirst({ where: { AND: [{ id: taskId, status: "OPEN" }, taskScope(user)] }, include: { person: { select: { contactSafety: true } } } });
  if (!task) throw new UserError("This task is no longer open.");
  return task;
}

export async function addTask(_: FormState, form: FormData) {
  return run(form, { permission: "task.view", schema: z.object({ title: text(120), type: choice(TASK_TYPES), dueAt: future, priority: choice(PRIORITIES), caseId: maybeId, ownerId: maybeId }), audit: "task.create", target: "Task" }, async ({ tx, user, data, businessId }) => {
    const ownerId = data.ownerId ?? user.id;
    if (ownerId !== user.id) {
      if (!can(user, "task.team")) throw new UserError("You can only add tasks for yourself.");
      const owner = await tx.user.findFirst({ where: { id: ownerId, status: "ACTIVE", role: { permissions: { has: "task.view" } } } });
      if (!owner) throw new UserError("Choose an active team member.");
    }
    let personId: string | null = null;
    if (data.caseId) {
      if (!(await findCase(tx, user, data.caseId))) throw new UserError("That case is not available to you.");
      const victim = await tx.caseParticipant.findFirst({ where: { caseId: data.caseId, role: "Victim-survivor" }, include: { person: true } });
      personId = victim?.personId ?? null;
      if (data.type === "Callback" && victim && !["SAFE", "RESTRICTED"].includes(victim.person.contactSafety)) throw new UserError("It is not recorded as safe to contact this person. Add a review task instead.");
    }
    const task = await tx.task.create({ data: { ...data, ownerId, personId, businessId } });
    return { message: "Task added", targetId: task.id };
  });
}

export async function finishTask(_: FormState, form: FormData) {
  return run(form, { permission: "task.view", schema: z.object({ id, status: z.enum(["DONE", "CANCELLED"], { error: "Choose one" }), resolution: text(500) }), audit: "task.finish", target: "Task" }, async ({ tx, user, data }) => {
    const task = await openTask(tx, user, data.id);
    // Contact safety may have changed since the task was made, so check it again now.
    if (data.status === "DONE" && task.type === "Callback" && task.person && !["SAFE", "RESTRICTED"].includes(task.person.contactSafety)) throw new UserError("It is no longer recorded as safe to contact this person. Cancel this callback instead.");
    await tx.task.update({ where: { id: task.id }, data: { status: data.status, resolution: data.resolution } });
    return { message: data.status === "DONE" ? "Task completed" : "Task cancelled", targetId: task.id };
  });
}

export async function moveTask(_: FormState, form: FormData) {
  return run(form, { permission: "task.view", schema: z.object({ id, dueAt: future }), audit: "task.reschedule", target: "Task" }, async ({ tx, user, data }) => {
    const task = await openTask(tx, user, data.id);
    await tx.task.update({ where: { id: task.id }, data: { dueAt: data.dueAt } });
    return { message: "Task moved", targetId: task.id };
  });
}
