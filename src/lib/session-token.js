export const SESSION_COOKIE_NAME = "hc_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 12; // 12 hours

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function bytesToBase64Url(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlToBytes(str) {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (str.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function importHmacKey(secret) {
  return crypto.subtle.importKey(
    "raw",
    textEncoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

/**
 * Signs a session payload using HMAC-SHA256 (Web Crypto API, Edge + Node compatible).
 * @param {object} payload
 * @param {string} secret
 * @returns {Promise<string>}
 */
export async function signSessionToken(
  payload,
  secret,
  ttlSeconds = SESSION_MAX_AGE_SECONDS
) {
  if (!secret || secret.length < 16) {
    throw new Error("AUTH_SECRET must be configured and at least 16 characters");
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const fullPayload = {
    ...payload,
    iat: nowSec,
    exp: nowSec + ttlSeconds,
  };

  const encodedHeader = bytesToBase64Url(
    textEncoder.encode(JSON.stringify({ alg: "HS256", typ: "JWT" }))
  );
  const encodedBody = bytesToBase64Url(
    textEncoder.encode(JSON.stringify(fullPayload))
  );
  const signingInput = `${encodedHeader}.${encodedBody}`;

  const key = await importHmacKey(secret);
  const sigBuffer = await crypto.subtle.sign(
    "HMAC",
    key,
    textEncoder.encode(signingInput)
  );
  const encodedSig = bytesToBase64Url(new Uint8Array(sigBuffer));
  return `${signingInput}.${encodedSig}`;
}

/**
 * Verifies any HMAC-SHA256 signed JWT payload and checks expiration.
 * @param {string|undefined|null} token
 * @param {string} secret
 * @returns {Promise<object|null>}
 */
export async function verifySignedPayload(token, secret) {
  if (!token || typeof token !== "string" || !secret) return null;

  const parts = token.split(".");
  if (parts.length !== 3) return null;

  const [encodedHeader, encodedBody, encodedSig] = parts;
  if (!encodedHeader || !encodedBody || !encodedSig) return null;

  try {
    const key = await importHmacKey(secret);
    const sigBytes = base64UrlToBytes(encodedSig);
    const isValid = await crypto.subtle.verify(
      "HMAC",
      key,
      sigBytes,
      textEncoder.encode(`${encodedHeader}.${encodedBody}`)
    );

    if (!isValid) return null;

    const payloadJson = textDecoder.decode(base64UrlToBytes(encodedBody));
    const payload = JSON.parse(payloadJson);

    const nowSec = Math.floor(Date.now() / 1000);
    if (!payload.exp || typeof payload.exp !== "number" || payload.exp <= nowSec) {
      return null;
    }

    return payload;
  } catch {
    return null;
  }
}

/**
 * Verifies an HMAC-SHA256 staff session token and checks required staff claims.
 * @param {string|undefined|null} token
 * @param {string} secret
 * @returns {Promise<object|null>}
 */
export async function verifySessionToken(token, secret) {
  const payload = await verifySignedPayload(token, secret);
  if (!payload || !payload.sub || !payload.role || !payload.cafeId) {
    return null;
  }
  return payload;
}
