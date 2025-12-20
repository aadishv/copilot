import { Copilot } from "./index";
import { readFileSync, writeFileSync, existsSync } from "fs";
import { join } from "path";

const TOKEN_FILE = join(__dirname, ".oauth_token");

async function getOrRefreshToken(copilot: Copilot): Promise<string> {
  // Check if we have a cached token
  if (existsSync(TOKEN_FILE)) {
    const token = readFileSync(TOKEN_FILE, "utf-8").trim();
    if (token) {
      console.log("Using cached OAuth token");
      return token;
    }
  }

  // Start OAuth device flow
  console.log("Starting OAuth device flow...");
  const deviceCode = await copilot.request_device_code();

  console.log(`\nPlease visit: ${deviceCode.verification_uri}`);
  console.log(`And enter code: ${deviceCode.user_code}\n`);
  console.log("Waiting for authorization...");

  // Poll for access token
  let pollResult = await copilot.poll_access_token(deviceCode.device_code);

  while (pollResult.status === "pending") {
    await new Promise(resolve => setTimeout(resolve, deviceCode.interval * 1000));
    pollResult = await copilot.poll_access_token(deviceCode.device_code);
  }

  if (pollResult.status === "failed") {
    throw new Error("OAuth authorization failed");
  }

  if (pollResult.status === "success") {
    console.log("Authorization successful!\n");
    // Save token to file
    writeFileSync(TOKEN_FILE, pollResult.access_token);
    return pollResult.access_token;
  }

  throw new Error("Unexpected poll result");
}

async function main() {
  const copilot = new Copilot();

  // Handle authentication
  const token = await getOrRefreshToken(copilot);
  copilot.oauth_token = token;

  console.log("\nFetching Copilot usage information...\n");

  // Get processed usage info (recommended for most use cases)
  const usage = await copilot.get_usage();

  console.log("=== Copilot Usage Summary ===\n");
  console.log(`Plan: ${usage.copilot_plan}`);
  console.log(`Chat Enabled: ${usage.chat_enabled}`);
  console.log(`Quota Reset Date: ${usage.quota_reset_date.toLocaleDateString()}\n`);

  // Display premium interactions quota (most relevant for premium models)
  console.log("--- Premium Interactions ---");
  if (usage.premium_interactions.unlimited) {
    console.log("Status: Unlimited ✓");
  } else {
    console.log(`Entitlement: ${usage.premium_interactions.quota}`);
    console.log(`Used: ${Math.round(usage.premium_interactions.used)}`);
    console.log(`Remaining: ${usage.premium_interactions.percent_remaining.toFixed(1)}%`);
    if (usage.premium_interactions.overage_enabled) {
      console.log(`Overage Used: ${usage.premium_interactions.overage_used}`);
      console.log("Overage: Enabled ✓");
    } else {
      console.log("Overage: Disabled");
    }
  }

  console.log("\n--- Chat Quota ---");
  if (usage.chat.unlimited) {
    console.log("Status: Unlimited ✓");
  } else {
    console.log(`Entitlement: ${usage.chat.quota}`);
    console.log(`Used: ${Math.round(usage.chat.used)}`);
    console.log(`Remaining: ${usage.chat.percent_remaining.toFixed(1)}%`);
  }

  console.log("\n--- Completions Quota ---");
  if (usage.completions.unlimited) {
    console.log("Status: Unlimited ✓");
  } else {
    console.log(`Entitlement: ${usage.completions.quota}`);
    console.log(`Used: ${Math.round(usage.completions.used)}`);
    console.log(`Remaining: ${usage.completions.percent_remaining.toFixed(1)}%`);
  }

  // Check if premium quota is exhausted
  const isExhausted = await copilot.is_premium_quota_exhausted();
  console.log(`\n=== Premium Quota Exhausted: ${isExhausted ? "Yes ✗" : "No ✓"} ===`);

  // You can also get raw API response if needed
  console.log("\n--- Raw API Response (first few fields) ---");
  const raw = await copilot.get_usage_raw();
  console.log(`Access Type SKU: ${raw.access_type_sku}`);
  console.log(`Assigned Date: ${raw.assigned_date}`);
  console.log(`Organizations: ${raw.organization_login_list.join(", ") || "(none)"}`);
}

main().catch(console.error);
