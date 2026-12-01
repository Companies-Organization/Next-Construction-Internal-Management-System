import 'server-only';
import { MATERIAL_UNITS } from '@/lib/suppliers';
import {
  ContractType,
  EmployeeType,
  ExpenseType,
  MachineCategory,
  Material,
  SiteWorkType,
  SupplierType,
} from '@/server/entities';
import type { LookupDef } from './lookup.service';

export const EMPLOYEE_TYPES: LookupDef = {
  entity: EmployeeType,
  entityType: 'EmployeeType',
  table: 'employee_types',
  usageSql: `SELECT (SELECT count(*) FROM employees WHERE "primaryTypeId" = $1 AND "deletedAt" IS NULL)
                  + (SELECT count(*) FROM employee_skills s JOIN employees e ON e.id = s."employeeId"
                      WHERE s."employeeTypeId" = $1 AND e."deletedAt" IS NULL)`,
  inUseMessage: 'This type is used by employees. Archive it instead.',
};

export const SITE_WORK_TYPES: LookupDef = {
  entity: SiteWorkType,
  entityType: 'SiteWorkType',
  table: 'site_work_types',
  usageSql: `SELECT count(*) FROM sites WHERE "workTypeId" = $1 AND "deletedAt" IS NULL`,
  inUseMessage: 'This work type is used by sites. Archive it instead.',
};

export const CONTRACT_TYPES: LookupDef = {
  entity: ContractType,
  entityType: 'ContractType',
  table: 'contract_types',
  usageSql: `SELECT count(*) FROM sites WHERE "contractTypeId" = $1 AND "deletedAt" IS NULL`,
  inUseMessage: 'This contract type is used by sites. Archive it instead.',
  flagColumn: 'includesMaterials',
};

export const MACHINE_CATEGORIES: LookupDef = {
  entity: MachineCategory,
  entityType: 'MachineCategory',
  table: 'machine_categories',
  usageSql: `SELECT count(*) FROM machines WHERE "categoryId" = $1 AND "deletedAt" IS NULL`,
  inUseMessage: 'This category is used by machines. Archive it instead.',
};

export const SUPPLIER_TYPES: LookupDef = {
  entity: SupplierType,
  entityType: 'SupplierType',
  table: 'supplier_types',
  usageSql: `SELECT count(*) FROM suppliers WHERE "typeId" = $1 AND "deletedAt" IS NULL`,
  inUseMessage: 'This type is used by suppliers. Archive it instead.',
};

export const MATERIALS: LookupDef = {
  entity: Material,
  entityType: 'Material',
  table: 'materials',
  usageSql: `SELECT count(*) FROM delivery_items WHERE "materialId" = $1`,
  inUseMessage: 'This material is on delivery bills. Archive it instead.',
  choiceColumn: 'unit',
  choices: MATERIAL_UNITS,
  choiceRequiredMessage: 'Choose the unit',
};

export const EXPENSE_TYPES: LookupDef = {
  entity: ExpenseType,
  entityType: 'ExpenseType',
  table: 'expense_types',
  // Voided expenses are records too, so they count.
  usageSql: `SELECT count(*) FROM site_expenses WHERE "typeId" = $1 AND "deletedAt" IS NULL`,
  inUseMessage: 'This type is used by site expenses. Archive it instead.',
};
