export function getAiReadiness() {
  const provider = process.env.AI_PROVIDER ?? "mock";
  const ready = provider === "openai" ? Boolean(process.env.OPENAI_API_KEY) : true;

  return {
    provider,
    ready,
  };
}
