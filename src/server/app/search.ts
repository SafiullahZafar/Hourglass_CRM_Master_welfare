"use server";

import { formatDate } from "@/lib/dates";
import { labelOf, STAGES } from "@/lib/options";
import { can, requireBusinessUser } from "../auth/session";
import { withBusiness } from "../db";
import { caseScope, personScope } from "./access";

export type SearchHit = { href: string; title: string; sub: string };

export async function searchRecords(input: string): Promise<SearchHit[]> {
  const user = await requireBusinessUser();
  const words = String(input).trim().slice(0, 80).split(/\s+/).slice(0, 4);
  if (words.join("").length < 2) return [];
  return withBusiness(user.business.id, async (tx) => {
    const people = !can(user, "person.view") ? [] : await tx.person.findMany({
      where: { AND: [personScope(user), ...words.map((w) => ({ OR: (["firstName", "lastName", "alias"] as const).map((f) => ({ [f]: { contains: w, mode: "insensitive" as const } })) }))] },
      select: { id: true, firstName: true, lastName: true, dob: true, town: true }, orderBy: [{ lastName: "asc" }, { firstName: "asc" }], take: 8,
    });
    const cases = !can(user, "case.view") ? [] : await tx.case.findMany({
      where: { AND: [caseScope(user), { reference: { contains: words[0], mode: "insensitive" } }] },
      select: { id: true, reference: true, concernType: true, stage: true }, orderBy: { reference: "asc" }, take: 6,
    });
    return [
      ...people.map((p) => ({ href: `/people/${p.id}`, title: `${p.firstName} ${p.lastName}`, sub: `${p.dob ? `Born ${formatDate(p.dob)}` : "Date of birth not known"}${p.town ? `, ${p.town}` : ""}` })),
      ...cases.map((c) => ({ href: `/cases/${c.id}`, title: c.reference, sub: `${c.concernType}, ${labelOf(STAGES, c.stage).toLowerCase()}` })),
    ];
  });
}
