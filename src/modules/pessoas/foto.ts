import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { config } from "@/lib/config";

const prefixo = "data:image/jpeg;base64,";

export async function normalizarFoto(valor: unknown) {
  if (typeof valor !== "string" || valor.length > 950000 || !valor.startsWith(prefixo)) return null;
  const bytes = Buffer.from(valor.slice(prefixo.length), "base64");
  if (bytes.length > config.MAX_UPLOAD_SIZE || bytes[0] !== 255 || bytes[1] !== 216) return null;
  try {
    const imagem = sharp(bytes, { limitInputPixels: 4096 * 4096, failOn: "warning" });
    const meta = await imagem.metadata();
    if (meta.format !== "jpeg" || Math.min(meta.width, meta.height) < 240) return null;
    const jpeg = await imagem.rotate().resize(800, 1000, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 90 }).toBuffer();
    return jpeg.length <= Math.min(config.MAX_UPLOAD_SIZE, 1900000) ? jpeg : null;
  } catch { return null; }
}

export async function gravarFoto(bytes: Buffer) {
  await mkdir(config.MEDIA_DIR, { recursive: true, mode: 0o700 });
  const nome = "morador-" + randomUUID() + ".jpg";
  await writeFile(join(config.MEDIA_DIR, nome), bytes, { flag: "wx", mode: 0o600 });
  return nome;
}

export async function descartarFoto(nome: string) {
  if (/^morador-[0-9a-f-]{36}\.jpg$/.test(nome)) {
    await unlink(join(config.MEDIA_DIR, nome)).catch(() => console.warn("Limpeza de foto pendente."));
  }
}

export async function lerFoto(nome: string | null) {
  if (!nome || !/^[\w-]{1,100}\.jpg$/.test(nome)) return null;
  const bytes = await readFile(join(config.MEDIA_DIR, nome)).catch(() => null);
  return bytes && bytes.length <= Math.min(1900000, config.MAX_UPLOAD_SIZE) &&
    bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 ? bytes : null;
}
