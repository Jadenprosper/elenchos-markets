import { Suspense } from "react";
import { CreateFlow } from "@/components/create-flow";

export default function Page({ searchParams }: { searchParams: Promise<{ text?: string }> }) {
  return (
    <Suspense fallback={<div className="skeleton h-16" />}>
      <CreateGate searchParams={searchParams} />
    </Suspense>
  );
}

async function CreateGate({ searchParams }: { searchParams: Promise<{ text?: string }> }) {
  const { text } = await searchParams;
  return <CreateFlow initialText={text || ""} />;
}
