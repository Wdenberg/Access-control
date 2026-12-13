// @vitest-environment node
import { expect, it, vi } from "vitest";
import { enviarFoto } from "./foto-terminal";

const alvo = { url: "http://127.0.0.1", serial: "teste", deviceId: "42" };

it.each(["atual", "antiga", "outro usuário", "recusada"])("confere retorno parcial da foto %s", async caso => {
  let timestamp = "";
  const post = vi.fn(async (url: URL, dados: object) => {
    switch (url.pathname) {
      case "/login.fcgi": return { session: "teste" };
      case "/system_information.fcgi": return { serial: alvo.serial, device_id: 42 };
      case "/load_objects.fcgi": {
        const { where } = dados as { where: { users: { registration: string } } };
        return { users: [{ ...where.users, id: timestamp && caso === "outro usuário" ? 4 : 3,
          image_timestamp: caso === "antiga" ? 12 : timestamp }] };
      }
      case "/user_set_image.fcgi":
        timestamp = url.searchParams.get("timestamp")!;
        return { success: caso !== "recusada" };
      default: return {};
    }
  });
  const envio = enviarFoto(alvo, { login: "teste", password: "teste" }, { id: "1", nome: "Teste" },
    Buffer.from("teste"), async () => {}, post);
  if (caso === "atual") await expect(envio).resolves.toBe("3");
  else await expect(envio).rejects.toThrow();
  expect(post.mock.calls.at(-1)?.[0].pathname).toBe("/logout.fcgi");
});
