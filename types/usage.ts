import { z } from "zod/v4";

/**
 * Details for a specific quota category (chat, completions, or premium interactions)
 */
export const QuotaDetail = z.object({
  quota_id: z.string(),
  entitlement: z.number(),
  remaining: z.number(),
  unlimited: z.boolean(),
  overage_count: z.number(),
  overage_permitted: z.boolean(),
  percent_remaining: z.number(),
});

/**
 * Snapshot of all quota categories
 */
export const QuotaSnapshots = z.object({
  chat: QuotaDetail,
  completions: QuotaDetail,
  premium_interactions: QuotaDetail,
});

/**
 * Organization info returned from the user endpoint
 */
export const OrganizationInfo = z.object({
  login: z.string(),
  name: z.string().nullable(),
});

/**
 * Response from the /copilot_internal/user endpoint containing usage and quota information
 */
export const CopilotUsageResponse = z.object({
  access_type_sku: z.string(),
  analytics_tracking_id: z.string(),
  assigned_date: z.string(),
  can_signup_for_limited: z.boolean(),
  chat_enabled: z.boolean(),
  copilot_plan: z.string(),
  organization_login_list: z.array(z.string()),
  organization_list: z.array(OrganizationInfo),
  quota_reset_date: z.string(),
  quota_snapshots: QuotaSnapshots,
});

/**
 * Simplified quota information for a single category
 */
export const QuotaInfo = z.object({
  quota: z.number(),
  used: z.number(),
  unlimited: z.boolean(),
  overage_used: z.number(),
  overage_enabled: z.boolean(),
  percent_remaining: z.number(),
  reset_date: z.date(),
});

/**
 * Processed usage information with computed fields
 */
export const UsageInfo = z.object({
  copilot_plan: z.string(),
  chat_enabled: z.boolean(),
  quota_reset_date: z.date(),
  chat: QuotaInfo,
  completions: QuotaInfo,
  premium_interactions: QuotaInfo,
});
