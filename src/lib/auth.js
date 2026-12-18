import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import prisma from "./prisma";
import { getServerEnv } from "./env";
import { hasAllowedRole } from "./rbac";
import {
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
  signSessionToken,
  verifySessionToken,
} from "./session-token";

export async function hashPassword(plainPassword) {
  return bcrypt.hash(plainPassword, 10);
}

export async function verifyPassword(plainPassword, passwordHash) {
  return bcrypt.compare(plainPassword, passwordHash);
}

export function getSessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  };
}

export async function createSessionCookie(user) {
  const { AUTH_SECRET } = getServerEnv();
  const token = await signSessionToken(
    {
      sub: user.id,
      cafeId: user.cafeId,
      role: user.role,
      canCollectPayment: Boolean(user.canCollectPayment),
    },
    AUTH_SECRET
  );

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, getSessionCookieOptions());
  return token;
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, "", {
    ...getSessionCookieOptions(),
    maxAge: 0,
  });
}

/**
 * Reads the signed session cookie and validates the user against PostgreSQL
 * so deactivated, deleted, or role-updated accounts take effect immediately.
 */
export async function getServerSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  let secret;
  try {
    secret = getServerEnv().AUTH_SECRET;
  } catch {
    return null;
  }

  const payload = await verifySessionToken(token, secret);
  if (!payload) return null;

  const user = await prisma.user.findFirst({
    where: {
      id: payload.sub,
      cafeId: payload.cafeId,
      isActive: true,
      deletedAt: null,
    },
    select: {
      id: true,
      cafeId: true,
      name: true,
      email: true,
      role: true,
      canCollectPayment: true,
      isActive: true,
      lastLoginAt: true,
      cafe: {
        select: {
          id: true,
          name: true,
          city: true,
          currency: true,
        },
      },
    },
  });

  if (!user) return null;
  return user;
}

/**
 * Enforces authentication and optional role restriction in Route Handlers.
 * Returns `{ user }` on success, or `{ errorResponse }` (`401`/`403`) on failure.
 * @param {string[]} [allowedRoles]
 */
export async function requireApiAuth(allowedRoles = []) {
  const user = await getServerSession();
  if (!user) {
    return {
      user: null,
      errorResponse: NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
      ),
    };
  }

  if (allowedRoles.length > 0 && !hasAllowedRole(user, allowedRoles)) {
    return {
      user: null,
      errorResponse: NextResponse.json(
        { error: "Forbidden: insufficient permissions" },
        { status: 403 }
      ),
    };
  }

  return { user, errorResponse: null };
}

/**
 * Enforces authentication and optional role restriction in Server Components.
 * @param {string[]} [allowedRoles]
 * @param {string} [loginPath]
 */
export async function requirePageAuth(allowedRoles = [], loginPath = "/admin/login") {
  const user = await getServerSession();
  if (!user) {
    redirect(loginPath);
  }
  return {
    user,
    authorized: allowedRoles.length === 0 || hasAllowedRole(user, allowedRoles),
  };
}
