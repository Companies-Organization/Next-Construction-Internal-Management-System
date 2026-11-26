---
name: frontend-patterns
description: UI patterns of the Next Construction app — server page plus client view, DataTable lists with FilterPanel, RHF + Zod forms with the shared Form* fields, FormDialog, notify and confirm, StatusChip, MoneyText, strings in en.ts, LKR and DD/MM/YYYY. Use when building or changing any page, form, table or dialog.
---

# Frontend patterns

MUI 7, Material React Table, React Hook Form + Zod 4, dayjs. Copy the page next to the one
you are building; the `ui-consistency` skills apply to every visible change.

## Page shape

- `page.tsx` is a **server** component: `await requirePageRole(['ADMIN'])`, load options with
  services in `Promise.all`, render one client view. `export const metadata = { title: t.x.title }`.
- `params` are async: `const { id } = await params;`.
- The client view (`XxxTable.tsx`, `XxxDetailView.tsx`, `XxxForm.tsx`) calls server actions.
- Section-level `error.tsx` and `loading.tsx` already exist in `src/app/(app)/`.

## Lists

`DataTable` (`src/components/data-table/DataTable.tsx`) with a list action that takes the
`listQuerySchema` shape (paging, sorting, global filter, column filters). Filters are
`FilterDef`s in `FilterPanel.tsx`, including `kind: 'dateRange'` (values `from:`/`to:`). Excel
export is in `export-excel.ts` and loads on demand.

## Forms

```tsx
const form = useForm<Input>({ resolver: zodResolver(schema) as Resolver<Input> });
const res = await createXAction(values);
if (!res.ok) return setError(applyActionErrors(res, form.setError));
notify.success(t.x.saved);
```

- Fields: `FormTextField`, `FormSelectField`, `FormPasswordField` (`form/fields.tsx`),
  `FormDateField`, `FormMoneyField`, `FormAutocompleteField`, `FormMultiSelectField`,
  `FormSwitchField` (`form/more-fields.tsx`), `PhoneListField`, `EmailListField`,
  `FileUploadField`, `MultiPhotoField`. Group with `FormSection`.
- Dialog forms use `FormDialog` (full screen on phones).
- The **same Zod schema** runs on the client and in the action.
- Feedback: `useNotify()` for toasts, `useConfirm()` before deletes and voids
  (`src/components/feedback/`). Empty lists use `EmptyState`.

## Display

- Money: `MoneyText` / `formatLkr` (`src/lib/money.ts`). Dates: `formatDate`,
  `formatDateTime` (`src/lib/format.ts`, DD/MM/YYYY, Asia/Colombo).
- Status: `StatusChip` with tones; colours per status in `src/lib/site-ui.ts`.
- Detail pages: `DetailSection`, `DetailList`, `HistoryTimeline` (audit history).
- Headers: `PageHeader`. Links that look like buttons: `LinkButton`.
- Uploaded images: plain `<img loading="lazy" decoding="async">` (files are private, so no
  `next/image`).

## Strings

Every visible string is in `src/lib/strings/en.ts` under the screen's key (`t.payroll.*`,
`t.suppliers.*`, ...). No literal text in components. Plain, short words: the users are site
staff and office staff.

## Accessibility

ESLint runs `jsx-a11y` recommended. Every control has a label; icon buttons have
`aria-label`; dialogs have a title id. A "Skip to content" link is in `AppShell.tsx`.

## Checklist

- [ ] server page with `requirePageRole`, client view below it
- [ ] same Zod schema on both sides; errors shown on the field
- [ ] strings in `en.ts`; LKR, DD/MM/YYYY
- [ ] confirm before destructive actions; notify after saves
- [ ] works at phone width (dialogs go full screen)
