export const MONTHLY_RDCD_ASSET_LIMITS = {
  count: 120,
  perImageBytes: 8 * 1024 * 1024,
  totalBytes: 64 * 1024 * 1024,
};
export type MonthlyRdcdAssetBudget = { usedBytes: number };
/** Enforces limits while streaming; no unbounded response.arrayBuffer() allocation. */
export async function readMonthlyRdcdAsset(
  response: Response,
  budget: MonthlyRdcdAssetBudget
): Promise<ArrayBuffer> {
  const declared = Number(response.headers.get("content-length"));
  if (
    declared > MONTHLY_RDCD_ASSET_LIMITS.perImageBytes ||
    declared + budget.usedBytes > MONTHLY_RDCD_ASSET_LIMITS.totalBytes
  )
    throw new Error(
      "As imagens excedem o limite de 8 MB por imagem ou 64 MB no documento. Reduza as imagens antes de gerar o Word."
    );
  if (!response.body)
    throw new Error("Não foi possível ler a imagem selecionada.");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      budget.usedBytes += value.byteLength;
      if (
        size > MONTHLY_RDCD_ASSET_LIMITS.perImageBytes ||
        budget.usedBytes > MONTHLY_RDCD_ASSET_LIMITS.totalBytes
      )
        throw new Error(
          "As imagens excedem o limite de 8 MB por imagem ou 64 MB no documento. Reduza as imagens antes de gerar o Word."
        );
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return bytes.buffer;
  } catch (error) {
    await reader.cancel().catch(() => undefined);
    throw error;
  } finally {
    reader.releaseLock();
  }
}
