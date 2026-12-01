import { CompanyProfile } from './company-profile.entity';
import { DocumentLine } from './document-line.entity';
import { SalesDocument } from './document.entity';
import { Attendance } from './attendance.entity';
import { RateLimitCounter } from './rate-limit.entity';
import { RefreshToken } from './refresh-token.entity';
import { SupplierType } from './supplier-type.entity';
import { Material } from './material.entity';
import { Supplier } from './supplier.entity';
import { SupplierPhone } from './supplier-phone.entity';
import { SupplierDriver } from './supplier-driver.entity';
import { Delivery } from './delivery.entity';
import { DeliveryItem } from './delivery-item.entity';
import { SupplierPayment } from './supplier-payment.entity';
import { SupplierPaymentAllocation } from './supplier-payment-allocation.entity';
import { ExpenseType } from './expense-type.entity';
import { SiteExpense } from './site-expense.entity';
import { MachineHire } from './machine-hire.entity';
import { MachineHireDay } from './machine-hire-day.entity';
import { EmployeeAdvance } from './employee-advance.entity';
import { PayRunLineSite } from './pay-run-line-site.entity';
import { PayRunLine } from './pay-run-line.entity';
import { PayRun } from './pay-run.entity';
import { WagePayment } from './wage-payment.entity';
import { AuditLog } from './audit-log.entity';
import { SiteAssignment } from './site-assignment.entity';
import { MachineCategory } from './machine-category.entity';
import { MachineMaintenance } from './machine-maintenance.entity';
import { MachineMovement } from './machine-movement.entity';
import { MachineStatusEvent } from './machine-status-event.entity';
import { Machine } from './machine.entity';
import { ClientPayment } from './client-payment.entity';
import { ClientPaymentRequest } from './client-payment-request.entity';
import { SitePaymentStage } from './site-payment-stage.entity';
import { SiteVariation } from './site-variation.entity';
import { Site } from './site.entity';
import { SitePlanTask } from './site-plan-task.entity';
import { SiteDailyProgress } from './site-daily-progress.entity';
import { ClientPhone } from './client-phone.entity';
import { ContractType } from './contract-type.entity';
import { SiteWorkType } from './site-work-type.entity';
import { Client } from './client.entity';
import { EmployeePhone } from './employee-phone.entity';
import { EmployeeType } from './employee-type.entity';
import { Employee } from './employee.entity';
import { StoredFile } from './stored-file.entity';
import { User } from './user.entity';

export {
  CompanyProfile,
  DocumentLine,
  SalesDocument,
  Attendance,
  RateLimitCounter,
  RefreshToken,
  SupplierType,
  Material,
  Supplier,
  SupplierPhone,
  SupplierDriver,
  Delivery,
  DeliveryItem,
  SupplierPayment,
  SupplierPaymentAllocation,
  ExpenseType,
  SiteExpense,
  MachineHire,
  MachineHireDay,
  EmployeeAdvance,
  PayRun,
  PayRunLine,
  PayRunLineSite,
  WagePayment,
  AuditLog,
  SiteAssignment,
  Machine,
  MachineCategory,
  MachineMaintenance,
  MachineMovement,
  MachineStatusEvent,
  Client,
  ClientPayment,
  ClientPaymentRequest,
  SitePlanTask,
  SiteDailyProgress,
  Site,
  SitePaymentStage,
  SiteVariation,
  ClientPhone,
  ContractType,
  SiteWorkType,
  Employee,
  EmployeePhone,
  EmployeeType,
  StoredFile,
  User,
};

/** Every entity must be listed here explicitly (no globs: the app is bundled). */
export const entities = [
  User,
  RefreshToken,
  RateLimitCounter,
  AuditLog,
  StoredFile,
  EmployeeType,
  Employee,
  EmployeePhone,
  Client,
  ClientPhone,
  SiteWorkType,
  ContractType,
  Site,
  SitePaymentStage,
  SiteVariation,
  ClientPayment,
  ClientPaymentRequest,
  SitePlanTask,
  SiteDailyProgress,
  MachineCategory,
  Machine,
  MachineMovement,
  MachineMaintenance,
  MachineStatusEvent,
  SiteAssignment,
  Attendance,
  PayRun,
  PayRunLine,
  PayRunLineSite,
  WagePayment,
  EmployeeAdvance,
  SupplierType,
  Material,
  Supplier,
  SupplierPhone,
  SupplierDriver,
  Delivery,
  DeliveryItem,
  SupplierPayment,
  SupplierPaymentAllocation,
  MachineHire,
  MachineHireDay,
  ExpenseType,
  SiteExpense,
  CompanyProfile,
  SalesDocument,
  DocumentLine,
];
