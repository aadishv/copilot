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
          if (data === 'DONE') return;

          const parsed = schema.safeParse(JSON.parse(data));
          if (!parsed.success) {
            controller.error(new Error(`Invalid SSE message: ${data}`));
            return;
          }

          controller.enqueue(parsed.data);
        },
      })
    );
}
