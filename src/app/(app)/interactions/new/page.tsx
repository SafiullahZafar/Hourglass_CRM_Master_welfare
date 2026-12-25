import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import { InteractionForm } from "@/components/interaction-form";
import { Card, Empty, LinkButton, Notice, PageHeader } from "@/components/ui";
import { toLocalInput } from "@/lib/dates";
import { caseScope } from "@/server/app/access";
import { publishedFields } from "@/server/app/custom-fields";
import { fullName, isUuid, victimName, type Search } from "@/server/app/queries";
import { can, requirePermission } from "@/server/auth/session";
import { withBusiness } from "@/server/db";

export const metadata: Metadata = { title: "Log interaction" };

export default async function NewInteractionPage({ searchParams }: { searchParams: Search }) {
  const user = await requirePermission("interaction.create");
  const sp = await searchParams;
  const itemId = typeof sp.item === "string" && isUuid(sp.item) ? sp.item : undefined;
  return withBusiness(user.business.id, async (tx) => {
    const item = itemId ? await tx.inboxItem.findFirst({ where: { id: itemId, status: "CLAIMED", claimedById: user.id } }) : null;
    const cases = await tx.case.findMany({ where: { AND: [caseScope(user), { stage: { not: "CLOSED" } }] }, orderBy: { reference: "desc" }, take: 300, select: { id: true, reference: true, concernType: true, participants: victimName } });
    const custom = await publishedFields(tx);
    const intake = can(user, "case.view_all");
    return (
      <div className="mx-auto max-w-4xl">
        <PageHeader title="Log interaction" intro="Record a call, message or meeting. Only fill in what you know." back={item ? ["/inbox?status=CLAIMED", "Inbox"] : ["/interactions", "Interactions"]} />
        {item && <Notice title={`From the inbox: ${item.subject}`}>{item.channel} from {item.sender}</Notice>}
        {!intake && !cases.length ? <Card><Empty title="No cases are assigned to you"><p className="mb-4">You can log contact once a case is assigned.</p><LinkButton href="/home">Back to My day</LinkButton></Empty></Card> : (
          <InteractionForm submissionKey={randomUUID()} receivedAt={toLocalInput(item?.receivedAt ?? new Date())} intake={intake} caseId={cases.find((c) => c.id === sp.case)?.id}
            item={item ? { id: item.id, channel: item.channel, summary: item.summary } : undefined}
            cases={cases.map((c) => [c.id, `${c.reference}, ${c.participants[0] ? fullName(c.participants[0].person) : "person not identified"}, ${c.concernType.toLowerCase()}`])}
            custom={custom.map(({ key, label, type, options, required }) => ({ key, label, type, options, required }))} />
        )}
      </div>
    );
  });
}
