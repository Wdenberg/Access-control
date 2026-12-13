import WhatsappIcon from "@hugeicons/core-free-icons/WhatsappIcon";
import { Icone } from "@/components/ui/Icone";
import styles from "./home.module.css";

const mensagem = "Olá! Gostaria de solicitar uma proposta do ZartDomus para meu prédio.";
const whatsapp = "https://wa.me/5581999130863?text=" + encodeURIComponent(mensagem);

export function Proposta() {
  return (
    <a className={styles["proposta"]} href={whatsapp} target="_blank" rel="noopener noreferrer">
      <Icone icon={WhatsappIcon} size={22} />
      Solicitar proposta para meu prédio
    </a>
  );
}
