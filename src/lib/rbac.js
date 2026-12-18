import { USER_ROLES } from "./constants";

export const ROLE_HIERARCHY = {
  [USER_ROLES.OWNER]: 4,
  [USER_ROLES.MANAGER]: 3,
  [USER_ROLES.STAFF]: 2,
  [USER_ROLES.KITCHEN]: 1,
};

export const ROLE_LABELS = {
  [USER_ROLES.OWNER]: "Owner",
  [USER_ROLES.MANAGER]: "Manager",
  [USER_ROLES.STAFF]: "Staff",
  [USER_ROLES.KITCHEN]: "Kitchen",
};

/**
 * Route-prefix permission matrix for authenticated UI pages.
 * Backend API routes enforce granular checks independently.
 */
export const ADMIN_ROUTE_PERMISSIONS = [
  { prefix: "/admin/users", roles: [USER_ROLES.OWNER] },
  { prefix: "/admin/settings", roles: [USER_ROLES.OWNER] },
  { prefix: "/admin/reports", roles: [USER_ROLES.OWNER, USER_ROLES.MANAGER] },
  {
    prefix: "/admin/payments",
    roles: [USER_ROLES.OWNER, USER_ROLES.MANAGER, USER_ROLES.STAFF],
  },
  {
    prefix: "/admin/menu",
    roles: [USER_ROLES.OWNER, USER_ROLES.MANAGER],
  },
  {
    prefix: "/admin/categories",
    roles: [USER_ROLES.OWNER, USER_ROLES.MANAGER],
  },
  {
    prefix: "/admin/tables",
    roles: [USER_ROLES.OWNER, USER_ROLES.MANAGER, USER_ROLES.STAFF],
  },
  {
    prefix: "/admin/orders",
    roles: [USER_ROLES.OWNER, USER_ROLES.MANAGER, USER_ROLES.STAFF],
  },
  {
    prefix: "/admin/dashboard",
    roles: [USER_ROLES.OWNER, USER_ROLES.MANAGER, USER_ROLES.STAFF],
  },
  {
    prefix: "/kitchen",
    roles: [
      USER_ROLES.OWNER,
      USER_ROLES.MANAGER,
      USER_ROLES.STAFF,
      USER_ROLES.KITCHEN,
    ],
  },
];

export function hasAllowedRole(user, allowedRoles) {
  if (!user || !user.role) return false;
  if (!allowedRoles || allowedRoles.length === 0) return true;
  return allowedRoles.includes(user.role);
}

export function canAccessRoute(role, pathname) {
  const rule = ADMIN_ROUTE_PERMISSIONS.find((entry) =>
    pathname.startsWith(entry.prefix)
  );
  if (!rule) return true;
  return rule.roles.includes(role);
}

export function canUserCollectPayment(user) {
  if (!user) return false;
  if (user.role === USER_ROLES.OWNER || user.role === USER_ROLES.MANAGER) {
    return true;
  }
  if (user.role === USER_ROLES.STAFF) {
    return Boolean(user.canCollectPayment);
  }
  return false;
}

export function getDefaultHomeForRole(role) {
  if (role === USER_ROLES.KITCHEN) {
    return "/kitchen";
  }
  return "/admin/dashboard";
}
