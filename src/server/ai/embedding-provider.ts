import crypto from "node:crypto";

export type EmbeddingProvider = {
  name: string;
  model: string;
  dimensions: number;
  embed(text: string): Promise<number[]>;
};

export class DeterministicEmbeddingProvider implements EmbeddingProvider {
  name = "mock";
  model = "deterministic-keyword-embedding-v1";
  dimensions = 64;

  async embed(text: string): Promise<number[]> {
    const vector = new Array<number>(this.dimensions).fill(0);
    const tokens = text
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, " ")
      .split(/\s+/)
      .filter(Boolean);

    for (const token of tokens) {
      const hash = crypto.createHash("sha1").update(token).digest();
      const index = hash[0] % this.dimensions;
      vector[index] += 1;
    }

    const length = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
    return length === 0 ? vector : vector.map((value) => value / length);
  }
}

export function cosineSimilarity(left: number[], right: number[]): number {
  const length = Math.min(left.length, right.length);
  let score = 0;

  for (let index = 0; index < length; index += 1) {
    score += left[index] * right[index];
  }

  return score;
}

export function getEmbeddingProvider(): EmbeddingProvider {
  return new DeterministicEmbeddingProvider();
}
