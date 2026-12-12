import {
  createCipheriv,
  createECDH,
  createPrivateKey,
  hkdfSync,
  randomBytes,
  sign,
} from "node:crypto";
import { db, pushSubscriptionsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

type StoredSubscription = {
  endpoint: string;
  keys: { p256dh: string; auth: string };
};

const b64url = (value: Buffer) =>
  value.toString("base64").replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");

const fromB64url = (value: string) =>
  Buffer.from(value.replace(/-/g, "+").replace(/_/g, "/"), "base64");

function vapidToken(endpoint: string): string {
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT;
  if (!publicKey || !privateKey || !subject) {
    throw new Error("Web Push VAPID keys are not configured.");
  }

  const publicBytes = fromB64url(publicKey);
  if (publicBytes.length !== 65 || publicBytes[0] !== 4) {
    throw new Error("VAPID public key must be an uncompressed P-256 key.");
  }
  const jwk = {
    kty: "EC",
    crv: "P-256",
    x: b64url(publicBytes.subarray(1, 33)),
    y: b64url(publicBytes.subarray(33, 65)),
    d: privateKey,
  };
  const key = createPrivateKey({ key: jwk, format: "jwk" });
  const audience = new URL(endpoint).origin;
  const header = b64url(Buffer.from(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const payload = b64url(
    Buffer.from(
      JSON.stringify({
        aud: audience,
        exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60,
        sub: subject,
      }),
    ),
  );
  const unsigned = `${header}.${payload}`;
  const signature = sign("sha256", Buffer.from(unsigned), {
    key,
    dsaEncoding: "ieee-p1363",
  });
  return `${unsigned}.${b64url(signature)}`;
}

function encryptPayload(subscription: StoredSubscription, payload: string) {
  const userPublicKey = fromB64url(subscription.keys.p256dh);
  const authSecret = fromB64url(subscription.keys.auth);
  if (userPublicKey.length !== 65 || userPublicKey[0] !== 4 || authSecret.length < 16) {
    throw new Error("Invalid browser push subscription keys.");
  }

  const ecdh = createECDH("prime256v1");
  ecdh.generateKeys();
  const serverPublicKey = ecdh.getPublicKey();
  const sharedSecret = ecdh.computeSecret(userPublicKey);
  const keyInfo = Buffer.concat([
    Buffer.from("WebPush: info\0", "utf8"),
    userPublicKey,
    serverPublicKey,
  ]);
  const inputKeyMaterial = Buffer.from(
    hkdfSync("sha256", sharedSecret, authSecret, keyInfo, 32),
  );
  const salt = randomBytes(16);
  const cek = Buffer.from(
    hkdfSync(
      "sha256",
      inputKeyMaterial,
      salt,
      Buffer.from("Content-Encoding: aes128gcm\0", "utf8"),
      16,
    ),
  );
  const nonce = Buffer.from(
    hkdfSync(
      "sha256",
      inputKeyMaterial,
      salt,
      Buffer.from("Content-Encoding: nonce\0", "utf8"),
      12,
    ),
  );

  const plaintext = Buffer.concat([Buffer.from(payload, "utf8"), Buffer.from([2])]);
  const cipher = createCipheriv("aes-128-gcm", cek, nonce);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final(), cipher.getAuthTag()]);

  const header = Buffer.alloc(21 + serverPublicKey.length);
  salt.copy(header, 0);
  header.writeUInt32BE(4096, 16);
  header.writeUInt8(serverPublicKey.length, 20);
  serverPublicKey.copy(header, 21);
  return Buffer.concat([header, ciphertext]);
}

/** Send one standards-based Web Push message. Uses Node crypto only (no paid push provider). */
export async function sendTutorPush(
  subscription: StoredSubscription,
  title: string,
  body: string,
  targetUrl = "/profile?tab=notices",
): Promise<"sent" | "expired" | "retry"> {
  try {
    if (!process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY || !process.env.VAPID_SUBJECT) {
      return "retry";
    }
    const token = vapidToken(subscription.endpoint);
    const encrypted = encryptPayload(
      subscription,
      JSON.stringify({ title, body, url: targetUrl }),
    );
    const response = await fetch(subscription.endpoint, {
      method: "POST",
      headers: {
        Authorization: `vapid t=${token}, k=${process.env.VAPID_PUBLIC_KEY}`,
        "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
        TTL: "86400",
      },
      body: encrypted,
    });
    if (response.status === 404 || response.status === 410) return "expired";
    return response.ok ? "sent" : "retry";
  } catch {
    return "retry";
  }
}

export async function sendPushToProfile(
  profileId: string,
  title: string,
  body: string,
  targetUrl = "/profile?tab=notices",
): Promise<void> {
  try {
    if (!process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY || !process.env.VAPID_SUBJECT) {
      return;
    }
    const subscriptions = await db
      .select()
      .from(pushSubscriptionsTable)
      .where(eq(pushSubscriptionsTable.profileId, profileId));
    await Promise.all(
      subscriptions.map(async (row) => {
        const result = await sendTutorPush(row.subscription, title, body, targetUrl);
        if (result === "expired") {
          await db
            .delete(pushSubscriptionsTable)
            .where(eq(pushSubscriptionsTable.id, row.id))
            .catch(() => undefined);
        }
      }),
    );
  } catch {
    // Push delivery must never prevent the main Class Avenue action.
  }
}
