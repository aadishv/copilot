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

async function getUserChoice(): Promise<"completions" | "responses"> {
  console.log("\nChoose an API to use:");
  console.log("1. gpt-4.1 with /chat/completions API");
  console.log("2. gpt-5.1-codex with /responses API");
  process.stdout.write("\nEnter your choice (1 or 2): ");

  return new Promise((resolve) => {
    process.stdin.once("data", (data) => {
      const choice = data.toString().trim();
      if (choice === "1") {
        resolve("completions");
      } else if (choice === "2") {
        resolve("responses");
      } else {
        console.log("Invalid choice, defaulting to completions API");
        resolve("completions");
      }
    });
  });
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

  // Get user's choice
  const apiChoice = await getUserChoice();

  if (apiChoice === "completions") {
    // Stream a response using completions API with gpt-4.1
    console.log("\nSending message to gpt-4.1 via /chat/completions...\n");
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

    // Process the completions stream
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
  } else {
    // Stream a response using responses API with gpt-5.1-codex
    console.log("\nSending message to gpt-5.1-codex via /responses...\n");
    const stream = await copilot.stream_responses(
      {
        model: "gpt-5.1-codex-mini",
        input: [
          {
            type: "message",
            role: "user",
            content: [
              {
                type: "input_text",
                text: "Hello! Can you introduce yourself in one sentence?",
              },
            ],
          },
        ],
        stream: true,
        tools: [],
      },
      true, // is_user_initiated
    );

    // Process the responses stream
    console.log("Response: ");
    const reader = stream.getReader();
    let fullResponse = "";

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        if (value.type == "response.output_text.delta") {
          process.stdout.write(value.delta);
          fullResponse += value.delta;
        } else if (value.type === "error") {
          console.error("\nError:", value.error);
        } else if (value.type === "response.failed") {
          console.error("\nResponse failed:", value.response.error);
        }
      }
    } finally {
      reader.releaseLock();
    }
  }

  console.log("\n\nDone!");
}

main().catch(console.error);
