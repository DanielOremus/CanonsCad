import {
  PermissionAction,
  PermissionResource,
  RolePermissions,
  type Permission,
  type UserRole,
} from "../enums/user.role.js"

export function can(
  role: UserRole,
  resource: PermissionResource,
  action: PermissionAction,
): boolean {
  const required = `${resource}:${action}` as Permission
  return (RolePermissions[role] as readonly Permission[]).includes(required)
}
