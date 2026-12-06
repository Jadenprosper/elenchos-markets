import { Suspense } from "react";
import { CallerProfile } from "@/components/callers-screen";

export default function Page({ params }: { params: Promise<{ handle: string }> }) {
  return (
    <Suspense fallback={<div className="skeleton h-16" />}>
      <Gate params={params} />
    </Suspense>
  );
}

async function Gate({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  return <CallerProfile handle={handle} />;
}
