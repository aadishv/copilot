import { z } from "zod/v4";

export const ResponseIncludable = z.enum(["reasoning.encrypted_content"]);

export const ResponseImageDetail = z
  .enum(["low", "high", "auto"])
  .default("auto");

export const ItemStatus = z.enum(["in_progress", "completed", "incomplete"]);

export const IncompleteReason = z.enum(["max_output_tokens", "content_filter"]);

export const ReasoningSummary = z.enum(["auto", "concise", "detailed"]);

export const ToolDefinition = z.object({
  type: z.literal("function"),
  name: z.string(),
  description: z.string().optional(),
  parameters: z.any().optional(),
  strict: z.boolean().optional(),
});

export const ToolChoice = z.union([
  z.literal("auto"),
  z.literal("any"),
  z.literal("none"),
  ToolDefinition,
]);

export const ReasoningEffort = z.enum(["minimal", "low", "medium", "high"]);

export const ReasoningConfig = z.object({
  effort: ReasoningEffort,
  summary: ReasoningSummary.optional(),
});

export const ResponseInputContent = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("input_text"),
    text: z.string(),
  }),
  z.object({
    type: z.literal("output_text"),
    text: z.string(),
  }),
  z.object({
    type: z.literal("input_image"),
    image_url: z.string().optional(),
    detail: ResponseImageDetail,
  }),
]);

export const ResponseOutputContent = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("output_text"),
    text: z.string(),
  }),
  z.object({
    type: z.literal("refusal"),
    refusal: z.string(),
  }),
]);

export const ResponseFunctionOutput = z.union([
  z.string(),
  z.array(ResponseInputContent),
]);

export const ResponseReasoningItem = z.object({
  type: z.string(),
  text: z.string(),
});

export const ResponseInputItem = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("message"),
    role: z.string(),
    content: z.array(ResponseInputContent).optional(),
    status: z.string().optional(),
  }),
  z.object({
    type: z.literal("function_call"),
    call_id: z.string(),
    name: z.string(),
    arguments: z.string(),
    status: ItemStatus.optional(),
    thought_signature: z.string().optional(),
  }),
  z.object({
    type: z.literal("function_call_output"),
    call_id: z.string(),
    output: ResponseFunctionOutput,
    status: ItemStatus.optional(),
  }),
  z.object({
    type: z.literal("reasoning"),
    id: z.string().optional(),
    summary: z.array(ResponseReasoningItem),
    encrypted_content: z.string(),
  }),
]);

export const ResponseOutputItem = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("message"),
    id: z.string(),
    role: z.string(),
    content: z.array(ResponseOutputContent).optional(),
  }),
  z.object({
    type: z.literal("function_call"),
    id: z.string().optional(),
    call_id: z.string(),
    name: z.string(),
    arguments: z.string(),
    status: ItemStatus.optional(),
    thought_signature: z.string().optional(),
  }),
  z.object({
    type: z.literal("reasoning"),
    id: z.string(),
    summary: z.array(ResponseReasoningItem).optional(),
    encrypted_content: z.string().optional(),
  }),
]);

export const Request = z.object({
  model: z.string(),
  input: z.array(ResponseInputItem),
  stream: z.boolean().default(false),
  temperature: z.number().optional(),
  tools: z.array(ToolDefinition).default([]),
  tool_choice: ToolChoice.optional(),
  reasoning: ReasoningConfig.optional(),
  include: z.array(ResponseIncludable).optional(),
});

export const ResponseUsage = z.object({
  input_tokens: z.int().nonnegative().optional(),
  output_tokens: z.int().nonnegative().optional(),
  total_tokens: z.int().nonnegative().optional(),
});

export const IncompleteDetails = z.object({
  reason: IncompleteReason.optional(),
});

export const ResponseError = z.object({
  code: z.string(),
  message: z.string(),
});

export const Response = z.object({
  id: z.string().nullable(),
  status: z.string().nullable(),
  usage: ResponseUsage.nullable(),
  output: z.array(ResponseOutputItem).default([]),
  incomplete_details: IncompleteDetails.nullable(),
  error: ResponseError.nullable(),
});

export const StreamEvent = z.union([
  z.discriminatedUnion("type", [
    z.object({
      type: z.literal("error"),
      error: ResponseError,
    }),
    z.object({
      type: z.literal("response.created"),
      response: Response,
    }),
    z.object({
      type: z.literal("response.output_item.added"),
      output_index: z.number().int().nonnegative(),
      sequence_number: z.int().nonnegative().optional(),
      item: ResponseOutputItem,
    }),
    z.object({
      type: z.literal("response.output_text.delta"),
      item_id: z.string(),
      output_index: z.number().int().nonnegative(),
      delta: z.string(),
    }),
    z.object({
      type: z.literal("response.output_item.done"),
      output_index: z.number().int().nonnegative(),
      sequence_number: z.int().nonnegative().optional(),
      item: ResponseOutputItem,
    }),
    z.object({
      type: z.literal("response.incomplete"),
      response: Response,
    }),
    z.object({
      type: z.literal("response.completed"),
      response: Response,
    }),
    z.object({
      type: z.literal("response.failed"),
      response: Response,
    }),
    z.looseObject({
      type: z.literal("unknown"),
    })
  ]),
]);
