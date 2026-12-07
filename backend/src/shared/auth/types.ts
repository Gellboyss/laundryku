export interface AuthContext {
  userId: string;
  tenantId: string;
  membershipId: string;
  outletIds: string[];
  permissions: string[];
}
