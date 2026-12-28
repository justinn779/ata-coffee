"use client";

import { CoffeeHub } from "@/components/coffee-hub";
import { useQS } from "@/lib/page";

export default function GreenCoffeePage() {
  const id = useQS("id");
  return <CoffeeHub coffeeId={id} />;
}
