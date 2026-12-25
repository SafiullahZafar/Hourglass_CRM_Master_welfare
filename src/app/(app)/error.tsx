"use client";

import { CircleAlert } from "lucide-react";
import { button, Card, Empty } from "@/components/ui";

export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <Card>
      <h1 className="sr-only">Something went wrong</h1>
      <Empty title="This page could not be loaded" icon={CircleAlert}>
        <p className="mb-5">Nothing was changed. Please try again.</p>
        <button type="button" onClick={() => retry()} className={button()}>Try again</button>
      </Empty>
    </Card>
  );
}
