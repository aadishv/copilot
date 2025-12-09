import { z } from "zod/v4";

export const ModelSupportedEndpoint = z.enum(["/responses", "/chat/completions"]);

export const ModelBilling = z.object({
  is_premium: z.boolean(),
  multiplier: z.number(),
  restricted_to: z.array(z.string()).optional(),
});

export const ModelLimits = z
  .object({
    max_context_window_tokens: z.int().default(0),
    max_output_tokens: z.int().default(0),
    max_prompt_tokens: z.int().default(0),
  })
  .default({
    max_context_window_tokens: 0,
    max_output_tokens: 0,
    max_prompt_tokens: 0,
  });

export const ModelSupportedFeatures = z.object({
  streaming: z.boolean().default(false),
  tool_calls: z.boolean().default(false),
  parallel_tool_calls: z.boolean().default(false),
  vision: z.boolean().default(false),
});

export const ModelCapabilities = z.object({
  family: z.string(),
  limits: ModelLimits,
  supports: ModelSupportedFeatures,
  type: z.string(),
  tokenizer: z.string().optional(),
});

export const ModelPolicy = z.object({
  state: z.string(),
});

export const ModelVendor = z.enum([
  "OpenAI",
  "Google",
  "Anthropic",
  "xAI",
  // other
  "Unknown",
  // same behavior as `OpenAI`
  "Azure OpenAI",
]);

export const Model = z.object({
  billing: ModelBilling,
  capabilities: ModelCapabilities,
  id: z.string(),
  name: z.string(),
  policy: ModelPolicy.optional(),
  vendor: ModelVendor,
  is_chat_default: z.boolean(),
  is_chat_fallback: z.boolean(),
  model_picker_enabled: z.boolean(),
  supported_endpoints: z.array(ModelSupportedEndpoint).default([]),
});

export const ImageUrl = z.object({
  url: z.string(),
});

export const ChatMessagePart = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("text"),
    text: z.string(),
  }),
  z.object({
    type: z.literal("image_url"),
    image_url: ImageUrl,
  }),
]);

export const FunctionContent = z.object({
  name: z.string(),
  arguments: z.string(),
  thought_signature: z.string().optional(),
});


export const ToolCallContent = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("function"),
    function: FunctionContent,
  }),
]);

export const ToolCall = z
  .object({
    id: z.string(),
  })
  .and(ToolCallContent);

export const ChatMessageContent = z.union([
  z.string(),
  z.array(ChatMessagePart),
]);

export const ChatMessage = z.discriminatedUnion("role", [
  z.object({
    role: z.literal("assistant"),
    content: ChatMessageContent,
    tool_calls: z.array(ToolCall).default([]),
    reasoning_opaque: z.string().optional(),
    reasoning_text: z.string().optional(),
  }),
  z.object({
    role: z.literal("user"),
    content: ChatMessageContent,
  }),
  z.object({
    role: z.literal("system"),
    content: z.string(),
  }),
  z.object({
    role: z.literal("tool"),
    content: ChatMessageContent,
    tool_call_id: z.string(),
  }),
]);

export const Function = z.object({
  name: z.string(),
  description: z.string(),
  parameters: z.any(), // JSON value
});

export const Tool = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("function"),
    function: Function,
  }),
]);

export const ToolChoice = z.enum(["auto", "any", "none"]);

export const Request = z.object({
  intent: z.boolean(),
  n: z.number(),
  stream: z.boolean(),
  temperature: z.number(),
  model: z.string(),
  messages: z.array(ChatMessage),
  tools: z.array(Tool).default([]),
  tool_choice: ToolChoice.optional(),
});

export const Role = z.enum(["assistant", "user", "system"]);

export const FunctionChunk = z.object({
  name: z.string().optional(),
  arguments: z.string().optional(),
  thought_signature: z.string().optional(),
});

export const ToolCallChunk = z.object({
  index: z.int().optional(),
  id: z.string().optional(),
  function: FunctionChunk.optional(),
});

export const ResponseDelta = z.object({
  content: z.string().nullable(),
  role: Role.optional(),
  tool_calls: z.array(ToolCallChunk).default([]),
  reasoning_opaque: z.string().optional(),
  reasoning_text: z.string().optional(),
});

export const ResponseChoice = z.object({
  index: z.int().optional(),
  finish_reason: z.string().optional(),
  delta: ResponseDelta.optional(),
  message: ResponseDelta.optional(),
});

export const Usage = z.object({
  completion_tokens: z.int(),
  prompt_tokens: z.int(),
  total_tokens: z.int(),
});

export const ResponseEvent = z.object({
  choices: z.array(ResponseChoice),
  id: z.string(),
  usage: Usage.optional(),
});

export const ApiTokenResponseEndpoints = z.object({
  api: z.string(),
});

export const ApiTokenResponse = z.object({
  token: z.string(),
  expires_at: z.int(),
  endpoints: ApiTokenResponseEndpoints,
});

export const ApiToken = z.object({
  api_key: z.string(),
  expires_at: z.date(),
  api_endpoint: z.string(),
});

export const DeviceCodeResponse = z.object({
  device_code: z.string(),
  user_code: z.string(),
  verification_uri: z.string(),
  expires_in: z.int(),
  interval: z.int(),
});

export const AccessTokenResponse = z.object({
  access_token: z.string().optional(),
  error: z.string().optional(),
  error_description: z.string().optional(),
});

export const ModelSchema = z.object({
    data: z.array(Model),
});
