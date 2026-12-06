import { Suspense } from "react";
import { MarketScreen } from "@/components/market-screen";

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<div className="skeleton h-16" />}>
      <MarketGate params={params} />
    </Suspense>
  );
}

async function MarketGate({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <MarketScreen id={id} />;
}
