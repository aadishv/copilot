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

  // Fetch available models
  console.log("Fetching available models...");
  await copilot.refresh_models();
  console.log(`Available models: ${copilot.models?.map((m: any) => m.id).join(", ")}\n`);

  // Stream a response from gpt-4o
  console.log("Sending message to gpt-4o...\n");
  const stream = await copilot.stream_completion(
    {
      model: "gpt-4.1",
      messages: [
        {
          role: "user",
          content: "Hello! Can you introduce yourself in one sentence?",
        },
      ],
      stream: true,
      temperature: 0.7,
      n: 1,
      intent: true,
      tools: [],
    },
    true, // is_user_initiated
  );

  // Process the stream
  console.log("Response: ");
  const reader = stream.getReader();
  let fullResponse = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      // Extract content from the event
      if (value.choices && value.choices.length > 0) {
        const choice = value.choices[0];
        if (choice) {
          const content = choice.delta?.content || choice.message?.content;
          if (content) {
            process.stdout.write(content);
            fullResponse += content;
          }
        }
      }
    }
  } finally {
    reader.releaseLock();
  }

  console.log("\n\nDone!");
}

main().catch(console.error);
