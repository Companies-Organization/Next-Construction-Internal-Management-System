/**
 * What the browser has before the page's script loads: a page form must not be able to put
 * its fields (passwords, NIC, bank account…) in the web address.
 */
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { createElement, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ChangePasswordForm } from './(app)/account/password/ChangePasswordForm';
import { ClientForm } from './(app)/clients/ClientForm';
import { CompanyProfileForm } from './(app)/admin/company-profile/CompanyProfileForm';
import { DocumentForm } from './(app)/documents/DocumentForm';
import { EmployeeForm } from './(app)/employees/EmployeeForm';
import { MachineForm } from './(app)/machines/MachineForm';
import { SiteForm } from './(app)/sites/SiteForm';
import { SupplierForm } from './(app)/suppliers/SupplierForm';
import { LoginForm } from './(auth)/login/LoginForm';
import type * as ReactHookForm from 'react-hook-form';

/** The react-hook-form control of every form rendered below. */
const seen = vi.hoisted(() => ({
  controls: [] as { _proxyFormState: { isDirty?: unknown } }[],
}));

vi.mock('react-hook-form', async (importOriginal) => {
  const real = await importOriginal<typeof ReactHookForm>();
  const useForm: typeof real.useForm = (options) => {
    const form = real.useForm(options);
    seen.controls.push(form.control as unknown as (typeof seen.controls)[number]);
    return form;
  };
  return { ...real, useForm };
});
vi.mock('next/navigation', () => ({ useRouter: () => ({}) }));
vi.mock('./(auth)/actions', () => ({}));
vi.mock('./(app)/account/password/actions', () => ({}));
vi.mock('./(app)/admin/company-profile/actions', () => ({}));
vi.mock('./(app)/clients/actions', () => ({}));
vi.mock('./(app)/documents/actions', () => ({}));
vi.mock('./(app)/employees/actions', () => ({}));
vi.mock('./(app)/machines/actions', () => ({}));
vi.mock('./(app)/sites/actions', () => ({}));
vi.mock('./(app)/suppliers/actions', () => ({}));
vi.mock('@/components/feedback/NotifyProvider', () => ({ useNotify: () => ({}) }));
vi.mock('@/components/feedback/ConfirmProvider', () => ({ useConfirm: () => vi.fn() }));

const one = [{ value: '11111111-1111-4111-8111-111111111111', label: 'One' }];
const documentOptions = { clients: [], sites: [], defaultTerms: null };

/** Every page form, as it is first shown for a new record. */
const forms: [string, ComponentType<never>, object][] = [
  ['sign in', LoginForm, {}],
  ['change password', ChangePasswordForm, {}],
  ['change password (portal)', ChangePasswordForm, { redirectTo: '/portal' }],
  ['employee', EmployeeForm, { employee: null, typeOptions: one, knownCities: [] }],
  ['client', ClientForm, { client: null, knownCities: [] }],
  [
    'site',
    SiteForm,
    {
      site: null,
      options: { clients: one, workTypes: one, contractTypes: one, supervisors: [], cities: [] },
    },
  ],
  [
    'machine',
    MachineForm,
    {
      machine: null,
      options: { categories: one, sites: [], allSites: [], chargeSites: [], employees: [] },
    },
  ],
  ['supplier', SupplierForm, { supplier: null, types: one, knownCities: [] }],
  ['document', DocumentForm, { type: 'QUOTATION', doc: null, options: documentOptions }],
  ['company profile', CompanyProfileForm, { profile: null }],
];

const render = (Form: ComponentType<never>, props: object) =>
  renderToStaticMarkup(
    createElement(
      LocalizationProvider,
      { dateAdapter: AdapterDayjs },
      createElement(Form as ComponentType<object>, props),
    ),
  );

const submitButtons = (html: string) => html.match(/<button[^>]*type="submit"[^>]*>/g) ?? [];

describe.each(forms)('%s form, before the page is ready', (_name, Form, props) => {
  const html = render(Form, props);

  it('would send by POST, so fields never appear in the address', () => {
    expect(html).toMatch(/<form[^>]*\smethod="post"/);
  });

  it('cannot be submitted: the submit button is disabled', () => {
    expect(submitButtons(html).length).toBeGreaterThan(0);
    for (const button of submitButtons(html)) expect(button).toMatch(/\sdisabled=""/);
  });
});

const record = { id: '22222222-2222-4222-8222-222222222222', status: 'ACTIVE', phones: [] };

/** The same forms editing an existing record (only the fields they read to start). */
const editForms: [string, ComponentType<never>, object][] = [
  [
    'employee',
    EmployeeForm,
    { employee: { ...record, skills: [] }, typeOptions: one, knownCities: [] },
  ],
  ['client', ClientForm, { client: { ...record, emails: [] }, knownCities: [] }],
  [
    'site',
    SiteForm,
    {
      site: { ...record, client: { id: one[0]!.value }, supervisor: null, photoFileIds: [] },
      options: { clients: one, workTypes: one, contractTypes: one, supervisors: [], cities: [] },
    },
  ],
  [
    'machine',
    MachineForm,
    {
      machine: record,
      options: { categories: one, sites: [], allSites: [], chargeSites: [], employees: [] },
    },
  ],
  ['supplier', SupplierForm, { supplier: record, types: one, knownCities: [] }],
  [
    'document',
    DocumentForm,
    {
      type: 'QUOTATION',
      doc: { ...record, type: 'QUOTATION', lines: [] },
      options: documentOptions,
    },
  ],
  ['company profile', CompanyProfileForm, { profile: { name: 'Next', phones: [] } }],
];

describe.each(editForms)('%s edit form', (_name, Form, props) => {
  // react-hook-form only keeps `isDirty` up to date once a render has read it. A change made
  // before the page is ready is lost on Save's side if the first render does not read it.
  it('tracks changes from the first render, so an early change frees Save', () => {
    seen.controls.length = 0;
    const html = render(Form, props);
    expect(seen.controls[0]?._proxyFormState.isDirty).toBeTruthy();
    for (const button of submitButtons(html)) expect(button).toMatch(/\sdisabled=""/);
  });
});
