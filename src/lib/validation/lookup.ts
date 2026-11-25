import { z } from 'zod';
import { optionalText, requiredText } from './common';

const fields = {
  name: requiredText(60, 'Enter a name'),
  description: optionalText(255),
  /** Extra yes/no setting some lists have (e.g. contract type: "we supply materials"). */
  flag: z.boolean().default(false),
  /** Extra pick-one setting some lists have (e.g. material: its usual unit). */
  choice: optionalText(20),
};

export const lookupSchema = z.object(fields);
export const updateLookupSchema = z.object({ ...fields, id: z.uuid(), isActive: z.boolean() });
export type LookupInput = z.input<typeof lookupSchema>;
export type UpdateLookupInput = z.input<typeof updateLookupSchema>;
