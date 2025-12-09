import { EventSourceParserStream, type EventSourceMessage } from "eventsource-parser/stream";
import type { z } from "zod/v4";

export function parseChunkedStream<T extends z.ZodType>(
  stream: ReadableStream<Uint8Array>,
  schema: T
) {
  return stream
    .pipeThrough(new TextDecoderStream())
    .pipeThrough(new EventSourceParserStream())
    .pipeThrough(
      new TransformStream<EventSourceMessage, z.infer<T>>({
        async transform({ data }, controller) {
          if (data === 'DONE' || data === '[DONE]') return;

          const parsed = schema.parse(JSON.parse(data));

          controller.enqueue(parsed);
        },
      })
    );
}
