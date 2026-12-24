import Echo from "laravel-echo";
import Pusher from "pusher-js";
import { apiClient } from "@/lib/api/client";

declare global {
  interface Window {
    Pusher?: typeof Pusher;
  }
}

let echoInstance: Echo<"reverb"> | null = null;

export function isRealtimeConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_REVERB_APP_KEY?.trim());
}

export function getEcho(): Echo<"reverb"> | null {
  if (typeof window === "undefined") return null;

  const appKey = process.env.NEXT_PUBLIC_REVERB_APP_KEY?.trim();
  if (!appKey) return null;

  if (echoInstance) return echoInstance;

  window.Pusher = Pusher;

  const scheme = (process.env.NEXT_PUBLIC_REVERB_SCHEME || "https").toLowerCase();
  const forceTLS = scheme === "https";
  const wsHost =
    process.env.NEXT_PUBLIC_REVERB_HOST?.trim() || window.location.hostname;
  const rawPort = process.env.NEXT_PUBLIC_REVERB_PORT?.trim();
  const parsedPort = rawPort ? Number(rawPort) : forceTLS ? 443 : 8080;

  echoInstance = new Echo({
    broadcaster: "reverb",
    key: appKey,
    wsHost,
    wsPort: parsedPort,
    wssPort: parsedPort,
    forceTLS,
    enabledTransports: ["ws", "wss"],
    authorizer: (channel: { name: string }) => ({
      authorize: (
        socketId: string,
        callback: (error: Error | null, authData: { auth: string; channel_data?: string } | null) => void
      ) => {
        apiClient
          .post<{ auth: string; channel_data?: string }>(
            "/api/v1/broadcasting/auth",
            {
              socket_id: socketId,
              channel_name: channel.name,
            }
          )
          .then((res) => {
            callback(null, res.data);
          })
          .catch((err: unknown) => {
            callback(
              err instanceof Error ? err : new Error("Channel authorization failed."),
              null
            );
          });
      },
    }),
  });

  return echoInstance;
}

export function disconnectEcho(): void {
  if (echoInstance) {
    try {
      echoInstance.disconnect();
    } catch {
      // Ignore disconnect errors on teardown
    }
    echoInstance = null;
  }
}
