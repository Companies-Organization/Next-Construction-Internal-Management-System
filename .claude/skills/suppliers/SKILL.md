---
name: suppliers
description: Suppliers, drivers, material deliveries (supplier bills) to sites, supplier payments split across bills oldest first, voids, the materials list with units, and what is owed to suppliers in the Next Construction app. Payments and bills are money, so changes are size L. Use for anything under /suppliers, /deliveries, /admin/materials or /admin/supplier-types.
---

# Suppliers and deliveries (money: size L)

Decisions 2026-11-25; rules verified in code 2026-11-26.

## Where

| What                | Where                                                                                                                                                        |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Maths and constants | `src/lib/suppliers.ts` (+ test): `lineAmount`, `billPayStatus`, `allocateOldestFirst`, `MATERIAL_UNITS`                                                      |
| Schema              | `src/lib/validation/supplier.ts` (+ test: payment rows only)                                                                                                 |
| Service             | `src/server/services/supplier.service.ts`                                                                                                                    |
| Screens             | `src/app/(app)/suppliers/`, `src/app/(app)/deliveries/`, `/admin/materials`, `/admin/supplier-types`                                                         |
| UI                  | `src/components/suppliers/` (`DeliveryDialog`, `SupplierPaymentDialog`, `DeliveriesTable`, `DriverDialog`, `SiteMaterials`)                                  |
| Entities            | `supplier`, `supplier-phone`, `supplier-driver`, `delivery`, `delivery-item`, `supplier-payment`, `supplier-payment-allocation`, `supplier-type`, `material` |
| Migration           | `AddSuppliers`                                                                                                                                               |

## Suppliers and drivers

- Number `SUP-...`. Status `ACTIVE`/`INACTIVE`. Name + city must be unique.
- Delete only without deliveries or payments (else mark INACTIVE). A driver on deliveries is
  archived, not deleted.

## Deliveries (one supplier bill to one site)

- Number `DEL-00001`. Only for ACTIVE suppliers and sites that are not cancelled.
- **Blocked for labour-only sites** (contract type without `includesMaterials`).
- Items from the editable materials list, each with a unit; line amount = quantity × unit
  price. Separate **transport charge**. Total = items + transport, must be > 0.
- The supplier's bill number is unique. The driver must be one of that supplier's drivers.
- "Paid now" records a payment at the same time, not more than the bill.
- Void instead of delete; **can't void while payments are linked** (void them first).

## Supplier payments

- Number `SPAY-00001`. The supplier row is locked (`FOR UPDATE`) first.
- Split across open bills **oldest first** (`allocateOldestFirst`); the user can change the
  split. Each allocation ≤ that bill's balance; overpaying is blocked.
- Bill status `UNPAID`, `PARTLY_PAID`, `PAID` (`billPayStatus`).
- Void returns the amounts to the bills.
- The schema drops blank and zero rows but keeps each kept row's on-screen position (`row`);
  a bill's error must use it, not the position in the shortened list (2026-11-27).

## Costs

Delivery items → site materials cost; transport → site transport cost; allocations → cash paid
out for the site (see `clients-sites`). Owed to suppliers = recorded bills − recorded payments.

## Must stay true (test these)

- Allocations of a payment sum to the payment amount.
- Paid on a bill ≤ bill total; owed never below zero.
- Voids leave balances right.

## Machine hire bills (2026-11-30)

A supplier bill is a delivery **or** a machine hire (see `machinery`). `supplier_payment_allocations`
has `deliveryId` or `hireId` (exactly one). `unpaidBills` returns `kind`, `no`, `date`. "Owed to
suppliers" (supplier list, supplier page, dashboard) uses one shared SQL piece that includes hires.
Supplier type "Machine hire" was added by the migration `AddMachineHire1796031629558`.

## Open work

- Tests for the supplier, driver and delivery schemas in `src/lib/validation/supplier.ts`.
