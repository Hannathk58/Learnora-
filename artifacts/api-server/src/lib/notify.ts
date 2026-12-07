import { db, notificationsTable } from "@workspace/db";
import { sendPushToProfile } from "./push-send";

export type NotificationKind =
  | "message"
  | "class_request"
  | "class_update"
  | "issue"
  | "general";

/** Add an in-app notification. Never throws: a failed notification must not break the action. */
export async function notify(
  profileId: string,
  title: string,
  body = "",
  kind: NotificationKind = "general",
  targetUrl = "/profile?tab=notices",
): Promise<void> {
  try {
    await db.insert(notificationsTable).values({ profileId, title, body, kind, targetUrl });
    void sendPushToProfile(profileId, title, body, targetUrl);
  } catch {
    /* ignore */
  }
}
