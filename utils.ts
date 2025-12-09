import { EventSourceParserStream, type EventSourceMessage } from "eventsource-parser/stream";
import type { z } from "zod/v4";

export function parseChunkStream<T>(
  stream: ReadableStream<Uint8Array>,
  parser: (text: string) => T
) {
  return stream
    .pipeThrough(new TextDecoderStream())
    .pipeThrough(new EventSourceParserStream())
    .pipeThrough(
      new TransformStream<EventSourceMessage, T>({
        async transform({ data }, controller) {
          if (data === 'DONE' || data === '[DONE]') return;

          const parsed = parser(data);

          controller.enqueue(parsed);
        },
      })
    );
}
