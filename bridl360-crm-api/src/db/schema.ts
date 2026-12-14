import type { ColumnType, Generated, Insertable, Selectable } from 'kysely';

type Ts = ColumnType<Date, Date | string | undefined, Date | string>;
type TsNull = ColumnType<Date | null, Date | string | null | undefined, Date | string | null>;
type Json = ColumnType<Record<string, unknown>, string | Record<string, unknown> | undefined, string | Record<string, unknown>>;
type Id = Generated<number>;

export const LEAD_SOURCES = ['project_enquiry', 'consultation', 'callback'] as const;
export const LEAD_STATUSES = ['new', 'contacted', 'site_visit', 'closed'] as const;
export const PROPERTY_TYPES = ['apartment', 'villa', 'plot', 'commercial', 'independent_house'] as const;
export const PROPERTY_STATUSES = ['available', 'upcoming', 'sold_out'] as const;
export const USER_ROLES = ['admin', 'manager', 'sales'] as const;
export const HISTORY_KINDS = ['created', 'enquiry', 'status', 'note'] as const;

export type LeadSource = (typeof LEAD_SOURCES)[number];
export type LeadStatus = (typeof LEAD_STATUSES)[number];
export type PropertyType = (typeof PROPERTY_TYPES)[number];
export type PropertyStatus = (typeof PROPERTY_STATUSES)[number];
export type UserRole = (typeof USER_ROLES)[number];
export type HistoryKind = (typeof HISTORY_KINDS)[number];

export interface UsersTable {
  id: Generated<string>;
  name: string;
  email: string;
  phone: string | null;
  password_hash: string;
  role: UserRole;
  active: Generated<boolean>;
  last_login_at: TsNull;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface RefreshTokensTable {
  id: Generated<string>;
  user_id: string;
  family_id: string;
  token_hash: Buffer;
  expires_at: Ts;
  revoked_at: TsNull;
  replaced_by: string | null;
  created_at: Generated<Date>;
}

export interface PropertiesTable {
  id: Generated<string>;
  code: string;
  title: string;
  location: string;
  city: Generated<string>;
  type: PropertyType;
  bhk: string | null;
  price: number;
  area_sqft: number | null;
  possession: string | null;
  status: Generated<PropertyStatus>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface LeadsTable {
  id: Id;
  name: string;
  phone: string;
  email: string | null;
  source: LeadSource;
  summary: string;
  status: Generated<LeadStatus>;
  details: Json;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface LeadNotesTable {
  id: Id;
  lead_id: number;
  user_id: string | null;
  author_name: string;
  body: string;
  created_at: Generated<Date>;
}

export interface LeadHistoryTable {
  id: Id;
  lead_id: number;
  user_id: string | null;
  actor_name: string | null;
  kind: HistoryKind;
  summary: string;
  data: Json;
  created_at: Generated<Date>;
}

export interface Database {
  users: UsersTable;
  refresh_tokens: RefreshTokensTable;
  properties: PropertiesTable;
  leads: LeadsTable;
  lead_notes: LeadNotesTable;
  lead_history: LeadHistoryTable;
}

export type User = Selectable<UsersTable>;
export type Lead = Selectable<LeadsTable>;
export type NewLead = Insertable<LeadsTable>;
export type Property = Selectable<PropertiesTable>;
