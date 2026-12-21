import type { Section } from '@/domain/roles';
export const SECTION_HELP: Record<Section, [string, string]> = {
  team: ['Team', 'See check-ins, add technicians'],
  jobs: ['Jobs', 'Create and assign jobs'],
  bills: ['Bills', 'Make and view invoices, edit rates'],
  quotations: ['Quotations', 'Make and view quotes'],
  leads: ['Leads', 'Assign leads, add telecallers'],
  expenses: ['Expenses', 'See all expenses, add company purchases'],
  reports: ['Reports', 'Daily and monthly totals'],
};
