import { useQuery } from "@tanstack/react-query";
import { useLocation } from "react-router-dom";

import { api } from "@/api/client";

/**
 * Wording published from the portal's Screen Manager for the current route.
 * Undefined while loading or on failure, so screens keep their own text.
 */
export function useScreenContent() {
  const { pathname } = useLocation();
  const { data } = useQuery({
    queryKey: ["content"],
    queryFn: api.content,
    staleTime: 60_000,
    refetchInterval: 120_000,
  });
  return data?.find((c) => c.path === pathname);
}

export function ScreenBanner() {
  const content = useScreenContent();
  if (!content?.banner) return null;
  return (
    <p className={`content-banner content-banner-${content.banner_tone}`} role="status">
      {content.banner}
    </p>
  );
}
