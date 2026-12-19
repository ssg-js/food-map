"use client";

import { SessionGuard } from "@/features/session-guard";
import { QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";

import { createQueryClient } from "@/shared/lib/query-client";
import { PressFeedback } from "@/shared/ui/PressFeedback";

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => createQueryClient());

  return (
    <QueryClientProvider client={queryClient}>
      <SessionGuard />
      <PressFeedback />
      {children}
    </QueryClientProvider>
  );
}
