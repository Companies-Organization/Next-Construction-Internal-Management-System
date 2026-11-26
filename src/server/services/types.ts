import 'server-only';
import type { Role } from '@/lib/auth/roles';

/** Who is performing an operation; passed into services for audit and createdBy/updatedBy. */
export interface Actor {
  id: string;
  fullName: string;
  role: Role;
  ip?: string | null;
}
