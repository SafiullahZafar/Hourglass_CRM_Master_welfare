import { SearchX } from "lucide-react";
import { Card, Empty, LinkButton } from "@/components/ui";

export default function NotFound() {
  return (
    <Card>
      <h1 className="sr-only">Page not available</h1>
      <Empty title="This page is not available" icon={SearchX}>
        <p className="mb-5">It may not exist, or your role may not include it.</p>
        <LinkButton href="/home">Back to My day</LinkButton>
      </Empty>
    </Card>
  );
}
