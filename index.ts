import { z, ZodError } from "zod/v4";
import {
  AccessTokenResponse,
  ApiToken,
  ApiTokenResponse,
  DeviceCodeResponse,
  Model,
  ModelSchema,
  Request,
  ResponseEvent,
} from "./types/completions";
import {
  Request as ResponsesRequest,
  StreamEvent,
  Response,
} from "./types/responses";
import {
  CopilotUsageResponse,
  QuotaInfo,
  UsageInfo,
} from "./types/usage";
import { err, ResultAsync } from "neverthrow";
import { parseChunkStream } from "./utils";

class CopilotChatConfiguration {
  readonly enterprise_uri: string | undefined = undefined;
  customFetch: typeof fetch;

  constructor(
    enterprise_uri: string | undefined = undefined,
    customFetch: typeof fetch | undefined = undefined,
  ) {
    this.enterprise_uri = enterprise_uri;
    this.customFetch = customFetch ?? fetch;
  }
  token_url(): string {
    if (this.enterprise_uri) {
      const domain = CopilotChatConfiguration.parse_domain(this.enterprise_uri);
      return `https://api.${domain}/copilot_internal/v2/token`;
    } else {
      return "https://api.github.com/copilot_internal/v2/token";
    }
  }

  oauth_domain(): string {
    if (this.enterprise_uri) {
      return CopilotChatConfiguration.parse_domain(this.enterprise_uri);
    } else {
      return "github.com";
    }
  }

  device_code_url(): string {
    const domain = this.oauth_domain();
    return `https://${domain}/login/device/code`;
  }

  access_token_url(): string {
    const domain = this.oauth_domain();
    return `https://${domain}/login/oauth/access_token`;
  }

  chat_completions_url_from_endpoint(endpoint: string): string {
    return `${endpoint}/chat/completions`;
  }

  responses_url_from_endpoint(endpoint: string): string {
    return `${endpoint}/responses`;
  }

  models_url_from_endpoint(endpoint: string): string {
    return `${endpoint}/models`;
  }

  user_url(): string {
    if (this.enterprise_uri) {
      const domain = CopilotChatConfiguration.parse_domain(this.enterprise_uri);
      return `https://api.${domain}/copilot_internal/user`;
    } else {
      return "https://api.github.com/copilot_internal/user";
    }
  }

  private static parse_domain(enterprise_uri: string): string {
    const uri = enterprise_uri.replace(/\/$/, "");

    if (uri.startsWith("https://")) {
      const domain = uri.slice(8);
      return domain.split("/")[0] ?? domain;
    } else if (uri.startsWith("http://")) {
      const domain = uri.slice(7);
      return domain.split("/")[0] ?? domain;
    } else {
      return uri.split("/")[0] ?? uri;
    }
  }
}

class Copilot {
  oauth_token: string | undefined;
  api_token: z.infer<typeof ApiToken> | undefined;
  configuration: CopilotChatConfiguration = new CopilotChatConfiguration();
  models: z.infer<typeof Model>[] | undefined;

  private static readonly CLIENT_ID = "Iv1.b507a08c87ecfe98";
  private static readonly OAUTH_HEADERS = {
    Accept: "application/json",
    "Content-Type": "application/json",
    "User-Agent": "GitHubCopilotChat/0.26.7",
  };

  /**
   * Fetch models from Copilot, store available chat models in `this.models` and return them.
   */
  async refresh_models() {
    const api_token = await this.get_api_token();
    const models_url = this.configuration.models_url_from_endpoint(
      api_token.api_endpoint,
    );

    const res = await this.configuration.customFetch(models_url, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${api_token.api_key}`,
        "Content-Type": "application/json",
        "Copilot-Integration-Id": "vscode-chat",
        "Editor-Version": "vscode/1.103.2",
        "x-github-api-version": "2025-05-01",
      },
    });
    const all_models = ModelSchema.parse(await res.json()).data;

    let chat_models: z.infer<typeof Model>[] = all_models.filter(
      (model) =>
        model.model_picker_enabled &&
        model.capabilities.type === "chat" &&
        (model.policy === undefined || model.policy.state === "enabled"),
    );
    const seen = new Set<string>();
    chat_models = chat_models.filter((model) => {
      if (!seen.has(model.capabilities.family)) {
        seen.add(model.id);
        return true;
      }
      return false;
    });

    // Sort models so that the default chat model (is_chat_default) comes first
    chat_models.sort((a, b) => {
      if (a.is_chat_default && !b.is_chat_default) return -1;
      if (!a.is_chat_default && b.is_chat_default) return 1;
      return 0;
    });

    this.models = chat_models;
    return this.models;
  }

  /**
   * Request a new API token from Copilot.
   */
  async request_api_token() {
    if (!this.oauth_token) {
      throw new Error(
        "OAuth token is missing while updating Copilot Chat models",
      );
    }
    const token_url = this.configuration.token_url();
    const res = await this.configuration.customFetch(token_url, {
      method: "GET",
      headers: {
        Authorization: `token ${this.oauth_token}`,
        Accept: "application/json",
      },
    });
    const data = ApiTokenResponse.parse(await res.json());
    const expires_at = new Date(data.expires_at * 1000);
    return {
      expires_at,
      api_key: data.token,
      api_endpoint: data.endpoints.api,
    } as z.infer<typeof ApiToken>;
  }

  /**
   * Get the cached API token if it hasn't expired, or request and return a new one if it has.
   */
  async get_api_token() {
    if (!this.api_token || Date.now() > this.api_token.expires_at.getTime()) {
      this.api_token = await this.request_api_token();
    }
    return this.api_token;
  }

  /**
   * Initiate OAuth device code flow. Returns device and user codes for authorization.
   */
  async request_device_code() {
    const device_code_url = this.configuration.device_code_url();
    const res = await this.configuration.customFetch(device_code_url, {
      method: "POST",
      headers: Copilot.OAUTH_HEADERS,
      body: JSON.stringify({
        client_id: Copilot.CLIENT_ID,
        scope: "read:user",
      }),
    });
    return DeviceCodeResponse.parse(await res.json());
  }

  /**
   * Poll for OAuth access token using device code. Returns token on success or status indicating pending/failed state.
   */
  async poll_access_token(device_code: string) {
    const access_token_url = this.configuration.access_token_url();
    const res = await this.configuration.customFetch(access_token_url, {
      method: "POST",
      headers: Copilot.OAUTH_HEADERS,
      body: JSON.stringify({
        client_id: Copilot.CLIENT_ID,
        device_code,
        grant_type: "urn:ietf:params:oauth:grant-type:device_code",
      }),
    });

    if (!res.ok) {
      return { status: "failed" as const };
    }

    const data = AccessTokenResponse.parse(await res.json());

    if (data.access_token) {
      this.oauth_token = data.access_token;
      return {
        status: "success" as const,
        access_token: data.access_token,
      };
    }

    if (data.error === "authorization_pending") {
      return { status: "pending" as const };
    }

    if (data.error) {
      return { status: "failed" as const };
    }

    return { status: "pending" as const };
  }

  /**
   * Stream a model using the /chat/completions endpoint.
   */
  async stream_completion(
    request: z.infer<typeof Request>,
    is_user_initiated: boolean,
    abortSignal: AbortSignal | undefined = undefined,
  ): Promise<ReadableStream<z.infer<typeof ResponseEvent>>> {
    const api_token = await this.get_api_token();
    const api_url = this.configuration.chat_completions_url_from_endpoint(
      api_token.api_endpoint,
    );

    const is_vision_request = request.messages.some((message) => {
      const content = message.content;
      if (typeof content === "string") return false;
      return content.some((msg) => msg.type === "image_url");
    });
    const request_initiator = is_user_initiated ? "user" : "agent";
    const headers: Record<string, string> = {
      "Editor-Version": "Zed/0.216.0",
      Authorization: `Bearer ${api_token.api_key}`,
      "Content-Type": "application/json",
      "Copilot-Integration-Id": "vscode-chat",
      "X-Initiator": request_initiator,
    };
    if (is_vision_request) {
      headers["Copilot-Vision-Request"] = is_vision_request.toString();
    }
    const res = await this.configuration.customFetch(api_url, {
      method: "POST",
      headers,
      body: JSON.stringify(request),
      signal: abortSignal,
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Failed to connect to API: ${res.status} ${body}`);
    }
    if (!res.body) throw new Error("No response body available");
    return parseChunkStream(res.body, (text) => ResponseEvent.parse(JSON.parse(text)));
  }

  /**
   * Stream a model using the /responses endpoint.
   */
  async stream_responses(
    request: z.infer<typeof ResponsesRequest>,
    is_user_initiated: boolean,
    abortSignal: AbortSignal | undefined = undefined,
  ): Promise<ReadableStream<z.infer<typeof StreamEvent>>> {
    const api_token = await this.get_api_token();
    const api_url = this.configuration.responses_url_from_endpoint(
      api_token.api_endpoint,
    );

    const is_vision_request = request.input.some((item) => {
      if (item.type === "message" && item.content) {
        return item.content.some((part) => part.type === "input_image");
      }
      return false;
    });

    const request_initiator = is_user_initiated ? "user" : "agent";
    const headers: Record<string, string> = {
      "Editor-Version": "Zed/0.216.0",
      Authorization: `Bearer ${api_token.api_key}`,
      "Content-Type": "application/json",
      "Copilot-Integration-Id": "vscode-chat",
      "X-Initiator": request_initiator,
    };

    if (is_vision_request) {
      headers["Copilot-Vision-Request"] = "true";
    }

    const res = await this.configuration.customFetch(api_url, {
      method: "POST",
      headers,
      body: JSON.stringify(request),
      signal: abortSignal,
    });

    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Failed to connect to API: ${res.status} ${body}`);
    }
    if (!res.body) throw new Error("No response body available");
    return parseChunkStream(res.body, (text) => {
      // we should propagate JSON decoding errors so no need to try
      const data = JSON.parse(text);
      try {
        return StreamEvent.parse(data);
      } catch (error) {
        if (error instanceof z.ZodError && error.issues.length === 1) {
          const issue = error.issues[0]!;
          if (
            issue.code === "invalid_union" &&
            issue.path.length === 1 &&
            issue.path[0] == "type"
          ) {
            return {
              ...data,
              type: "unknown"
            };
          }
        }
        throw error;
      }
    });
  }

  /**
   * Get raw usage information from the /copilot_internal/user endpoint.
   * Returns quota snapshots for chat, completions, and premium interactions.
   */
  async get_usage_raw(): Promise<z.infer<typeof CopilotUsageResponse>> {
    if (!this.oauth_token) {
      throw new Error("OAuth token is required to fetch usage information");
    }

    const user_url = this.configuration.user_url();
    const res = await this.configuration.customFetch(user_url, {
      method: "GET",
      headers: {
        Authorization: `token ${this.oauth_token}`,
        Accept: "application/json",
        "X-GitHub-Api-Version": "2025-04-01",
      },
    });

    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Failed to fetch usage information: ${res.status} ${body}`);
    }

    return CopilotUsageResponse.parse(await res.json());
  }

  /**
   * Get processed usage information with computed fields.
   * Converts raw quota data into a more usable format with used counts and dates.
   */
  async get_usage(): Promise<z.infer<typeof UsageInfo>> {
    const raw = await this.get_usage_raw();
    const reset_date = new Date(raw.quota_reset_date);

    const process_quota = (snapshot: z.infer<typeof CopilotUsageResponse>["quota_snapshots"]["chat"]): z.infer<typeof QuotaInfo> => {
      const used = Math.max(0, snapshot.entitlement * (1 - snapshot.percent_remaining / 100));
      return {
        quota: snapshot.entitlement,
        used,
        unlimited: snapshot.unlimited,
        overage_used: snapshot.overage_count,
        overage_enabled: snapshot.overage_permitted,
        percent_remaining: snapshot.percent_remaining,
        reset_date,
      };
    };

    return {
      copilot_plan: raw.copilot_plan,
      chat_enabled: raw.chat_enabled,
      quota_reset_date: reset_date,
      chat: process_quota(raw.quota_snapshots.chat),
      completions: process_quota(raw.quota_snapshots.completions),
      premium_interactions: process_quota(raw.quota_snapshots.premium_interactions),
    };
  }

  /**
   * Check if the user's premium interactions quota is exhausted.
   */
  async is_premium_quota_exhausted(): Promise<boolean> {
    const usage = await this.get_usage();
    if (usage.premium_interactions.unlimited) {
      return false;
    }
    return usage.premium_interactions.percent_remaining <= 0 && !usage.premium_interactions.overage_enabled;
  }
}

export { Copilot, CopilotChatConfiguration };
export { CopilotUsageResponse, QuotaDetail, QuotaSnapshots, QuotaInfo, UsageInfo, OrganizationInfo } from "./types/usage";
