type OpenAIResponseInput = {
  model: string;
  instructions: string;
  input: string;
  max_output_tokens?: number;
};

export type OpenAIResponsesResult = {
  output_text?: string;
  output?: Array<{
    content?: Array<{
      text?: string;
      type?: string;
    }>;
  }>;
};

export type OpenAIResponsesClient = {
  responses: {
    create(input: OpenAIResponseInput): Promise<OpenAIResponsesResult>;
  };
};

export function createOpenAiResponsesClient(apiKey: string): OpenAIResponsesClient {
  return {
    responses: {
      async create(input) {
        const response = await fetch("https://api.openai.com/v1/responses", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify(input),
        });

        if (!response.ok) {
          throw new OpenAIResponsesError(response.status);
        }

        return (await response.json()) as OpenAIResponsesResult;
      },
    },
  };
}

export class OpenAIResponsesError extends Error {
  constructor(public readonly status: number) {
    super(`OpenAI Responses API failed with status ${status}`);
    this.name = "OpenAIResponsesError";
  }
}

export function readOutputText(result: OpenAIResponsesResult): string | undefined {
  const directText = result.output_text?.trim();

  if (directText) {
    return directText;
  }

  return result.output
    ?.flatMap((item) => item.content ?? [])
    .map((content) => content.text?.trim())
    .filter(Boolean)
    .join("\n")
    .trim();
}
