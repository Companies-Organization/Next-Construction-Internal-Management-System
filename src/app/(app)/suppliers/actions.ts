'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import type { ActionResult } from '@/lib/action-result';
import { idSchema } from '@/lib/validation/employee';
import { listQuerySchema, type ListResult } from '@/lib/validation/list-query';
import { reasonSchema } from '@/lib/validation/payroll';
import {
  deliverySchema,
  driverSchema,
  supplierPaymentSchema,
  supplierSchema,
  updateDriverSchema,
  updateSupplierSchema,
} from '@/lib/validation/supplier';
import { actorFor } from '@/server/actions/actor';
import { runAction } from '@/server/actions/safe-action';
import { requireRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import * as sup from '@/server/services/supplier.service';

/** Admin-only for now. */
const ROLES = ['ADMIN'] as const;

// ---------- Suppliers ----------

export async function listSuppliersAction(
  raw: unknown,
): Promise<ActionResult<ListResult<sup.SupplierRow>>> {
  return runAction(listQuerySchema, raw, async (q) => {
    await requireRole(ROLES);
    return sup.listSuppliers(await getDataSource(), q);
  });
}

export async function createSupplierAction(
  raw: unknown,
): Promise<ActionResult<{ id: string; supplierNo: string }>> {
  return runAction(supplierSchema, raw, async (input) => {
    const actor = await actorFor(ROLES);
    const res = await sup.createSupplier(await getDataSource(), input, actor);
    revalidatePath('/suppliers');
    return res;
  });
}

export async function updateSupplierAction(raw: unknown): Promise<ActionResult<undefined>> {
  return runAction(updateSupplierSchema, raw, async ({ id, ...input }) => {
    const actor = await actorFor(ROLES);
    await sup.updateSupplier(await getDataSource(), id, input, actor);
    revalidatePath(`/suppliers/${id}`);
    return undefined;
  });
}

export async function deleteSupplierAction(raw: unknown): Promise<ActionResult<undefined>> {
  return runAction(idSchema, raw, async ({ id }) => {
    const actor = await actorFor(ROLES);
    await sup.deleteSupplier(await getDataSource(), id, actor);
    revalidatePath('/suppliers');
    return undefined;
  });
}

// ---------- Drivers ----------

export async function addDriverAction(raw: unknown): Promise<ActionResult<undefined>> {
  return runAction(driverSchema, raw, async (input) => {
    const actor = await actorFor(ROLES);
    await sup.addDriver(await getDataSource(), input, actor);
    revalidatePath(`/suppliers/${input.supplierId}`);
    return undefined;
  });
}

export async function updateDriverAction(raw: unknown): Promise<ActionResult<undefined>> {
  return runAction(updateDriverSchema, raw, async (input) => {
    const actor = await actorFor(ROLES);
    await sup.updateDriver(await getDataSource(), input, actor);
    return undefined;
  });
}

export async function deleteDriverAction(raw: unknown): Promise<ActionResult<undefined>> {
  return runAction(idSchema, raw, async ({ id }) => {
    const actor = await actorFor(ROLES);
    await sup.deleteDriver(await getDataSource(), id, actor);
    return undefined;
  });
}

// ---------- Deliveries ----------

export async function listDeliveriesAction(
  raw: unknown,
): Promise<ActionResult<ListResult<sup.DeliveryRow>>> {
  return runAction(listQuerySchema, raw, async (q) => {
    await requireRole(ROLES);
    return sup.listDeliveries(await getDataSource(), q);
  });
}

export async function deliveryFormOptionsAction(
  raw: unknown,
): Promise<ActionResult<sup.DeliveryFormOptions>> {
  return runAction(z.object({}), raw, async () => {
    await requireRole(ROLES);
    return sup.deliveryFormOptions(await getDataSource());
  });
}

export async function createDeliveryAction(
  raw: unknown,
): Promise<ActionResult<{ id: string; deliveryNo: string; paymentNo: string | null }>> {
  return runAction(deliverySchema, raw, async (input) => {
    const actor = await actorFor(ROLES);
    const res = await sup.createDelivery(await getDataSource(), input, actor);
    revalidatePath('/deliveries');
    revalidatePath(`/suppliers/${input.supplierId}`);
    return res;
  });
}

export async function voidDeliveryAction(raw: unknown): Promise<ActionResult<undefined>> {
  return runAction(reasonSchema, raw, async ({ id, reason }) => {
    const actor = await actorFor(ROLES);
    await sup.voidDelivery(await getDataSource(), id, reason, actor);
    revalidatePath(`/deliveries/${id}`);
    return undefined;
  });
}

// ---------- Supplier payments ----------

export async function unpaidBillsAction(raw: unknown): Promise<ActionResult<sup.UnpaidBill[]>> {
  return runAction(z.object({ supplierId: z.uuid() }), raw, async ({ supplierId }) => {
    await requireRole(ROLES);
    return sup.unpaidBills(await getDataSource(), supplierId);
  });
}

export async function recordSupplierPaymentAction(
  raw: unknown,
): Promise<ActionResult<{ paymentNo: string }>> {
  return runAction(supplierPaymentSchema, raw, async (input) => {
    const actor = await actorFor(ROLES);
    const res = await sup.recordSupplierPayment(await getDataSource(), input, actor);
    revalidatePath(`/suppliers/${input.supplierId}`);
    revalidatePath('/machine-hires/[id]', 'page');
    revalidatePath('/sites/[id]', 'page');
    revalidatePath('/dashboard');
    return res;
  });
}

export async function voidSupplierPaymentAction(raw: unknown): Promise<ActionResult<undefined>> {
  return runAction(reasonSchema, raw, async ({ id, reason }) => {
    const actor = await actorFor(ROLES);
    await sup.voidSupplierPayment(await getDataSource(), id, reason, actor);
    revalidatePath('/machine-hires/[id]', 'page');
    revalidatePath('/sites/[id]', 'page');
    revalidatePath('/dashboard');
    return undefined;
  });
}

export async function getSiteMaterialsAction(
  raw: unknown,
): Promise<ActionResult<sup.SiteMaterials>> {
  return runAction(z.object({ siteId: z.uuid() }), raw, async ({ siteId }) => {
    await requireRole(ROLES);
    return sup.siteMaterials(await getDataSource(), siteId);
  });
}
