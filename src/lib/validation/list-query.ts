import { z } from 'zod';

/** Matches Material React Table's server-side state. Shared by every list page. */
export const listQuerySchema = z.object({
  pageIndex: z.number().int().min(0).default(0),
  /** Up to 5000 so "export all" can reuse the same query. */
  pageSize: z.number().int().min(1).max(5000).default(25),
  sorting: z
    .array(z.object({ id: z.string().max(60), desc: z.boolean() }))
    .max(3)
    .default([]),
  globalFilter: z.string().trim().max(200).default(''),
  columnFilters: z
    .array(
      z.object({
        id: z.string().max(60),
        value: z.union([z.string().max(200), z.array(z.string().max(200)).max(50)]),
      }),
    )
    .max(20)
    .default([]),
});

export type ListQuery = z.input<typeof listQuerySchema>;
export type ParsedListQuery = z.output<typeof listQuerySchema>;

export interface ListResult<T> {
  rows: T[];
  total: number;
}
