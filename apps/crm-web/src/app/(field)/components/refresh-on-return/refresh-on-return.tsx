"use client";

import { useRouter } from "next/navigation";
import { useCallback } from "react";

/**
 * Re-reads the page when she comes back to the app. Opened from the iPhone home
 * screen there is no reload button, so without this "Hôm nay ai ở đâu" could
 * still be showing yesterday. The listener lives and dies with the element (a
 * ref callback with a cleanup), so no useEffect.
 */
export function RefreshOnReturn() {
  const router = useRouter();
  const listen = useCallback(() => {
    const handleVisible = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    document.addEventListener("visibilitychange", handleVisible);
    return () =>
      document.removeEventListener("visibilitychange", handleVisible);
  }, [router]);

  return <span ref={listen} hidden />;
}
