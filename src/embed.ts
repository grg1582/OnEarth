import { env, pipeline, type FeatureExtractionPipeline } from '@huggingface/transformers';

/**
 * A multilingual model, so that Hebrew and Arabic reports of one event get similar vectors.
 * It beat multilingual-e5 (small and base) and LaBSE on hand-labelled pairs of real headlines,
 * mostly because it matches Hebrew with Arabic much better.
 */
const MODEL = 'Xenova/paraphrase-multilingual-mpnet-base-v2';
env.cacheDir = '.cache/models';

let extractor: Promise<FeatureExtractionPipeline> | undefined;

/** Returns one unit-length vector for each text. */
export async function embed(texts: string[]): Promise<Float32Array[]> {
  extractor ??= pipeline('feature-extraction', MODEL, { dtype: 'q8' });
  const run = await extractor;
  const out: Float32Array[] = [];
  const BATCH = 16;
  for (let i = 0; i < texts.length; i += BATCH) {
    const batch = texts.slice(i, i + BATCH);
    const { data, dims } = await run(batch, { pooling: 'mean', normalize: true });
    const width = dims.at(-1)!;
    for (let j = 0; j < batch.length; j++) out.push((data as Float32Array).slice(j * width, (j + 1) * width));
  }
  return out;
}
