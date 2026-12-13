import Link from "next/link";
import AddressBookIcon from "@hugeicons/core-free-icons/AddressBookIcon";
import ArrowLeft02Icon from "@hugeicons/core-free-icons/ArrowLeft02Icon";
import Car01Icon from "@hugeicons/core-free-icons/Car01Icon";
import Door01Icon from "@hugeicons/core-free-icons/Door01Icon";
import SecurityCheckIcon from "@hugeicons/core-free-icons/SecurityCheckIcon";
import TimeScheduleIcon from "@hugeicons/core-free-icons/TimeScheduleIcon";
import UserShield01Icon from "@hugeicons/core-free-icons/UserShield01Icon";
import { Proposta } from "@/components/home/Proposta";
import { Icone } from "@/components/ui/Icone";
import styles from "@/components/home/home.module.css";

export const metadata = { title: "Recursos do ZartDomus" };

const recursos = [
  [AddressBookIcon, "Cadastros e unidades", "Encontre moradores, visitantes e prestadores. Vincule veículos e tags à ficha do morador."],
  [TimeScheduleIcon, "Visitas com hora marcada", "Registre a confirmação do morador a cada chegada e defina até quando e por quais entradas a visita pode acessar o prédio."],
  [SecurityCheckIcon, "Histórico de acessos", "Consulte as decisões por ponto, sentido e período. Confira separadamente o acionamento da porta e a passagem."],
  [UserShield01Icon, "Permissões da equipe", "Defina quem pode alterar cadastros, confirmar visitas e liberar manualmente cada ponto da portaria."],
  [Door01Icon, "Reconhecimento facial", "Vincule ou revogue credenciais e acompanhe as identificações no painel. A integração com iDFace Max e SecBox está em fase de homologação."],
  [Car01Icon, "Acesso de veículos", "O cadastro de placas e tags já está disponível. A leitura automática de placas e a integração com antenas UHF estão em desenvolvimento."],
] as const;

export default function RecursosPage() {
  return (
    <div className={styles["recursos"]}>
      <Link className={styles["link"]} href="/"><Icone icon={ArrowLeft02Icon} size={18} /> Voltar ao início</Link>
      <h1>Recursos do ZartDomus<span>.</span></h1>
      <div className={styles["lista"]}>
        {recursos.map(([icon, nome, texto]) => (
          <article key={nome}>
            <Icone icon={icon} size={28} />
            <h2>{nome}</h2>
            <p>{texto}</p>
          </article>
        ))}
      </div>
      <Proposta />
    </div>
  );
}
