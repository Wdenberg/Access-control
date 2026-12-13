import { cookies } from "next/headers";
import Link from "next/link";
import ArrowRight02Icon from "@hugeicons/core-free-icons/ArrowRight02Icon";
import { Icone } from "@/components/ui/Icone";
import { AcessoHome } from "@/components/home/AcessoHome";
import { Proposta } from "@/components/home/Proposta";
import { Horizonte } from "@/components/home/Horizonte";
import styles from "@/components/home/home.module.css";

export default async function RootPage() {
  const verificarSessao = (await cookies()).has("access_token");
  return (
    <div className={styles["home"]}>
      <Horizonte />
      <AcessoHome verificarSessao={verificarSessao} />
      <section className={styles["apresentacao"]}>
        <p className={styles["rotulo"]}>Controle de acesso para condomínios</p>
        <h1>Controle absoluto sobre cada porta, cancela e acesso<span>.</span></h1>
        <p className={styles["descricao"]}>
          Mais do que registrar entradas e saídas, o ZartDomus transforma a portaria em um centro de inteligência.
          Gerencie permissões por horário, integre biometria e leitura de placas e tenha rastreabilidade total de
          prestadores e visitantes — sem depender de planilhas ou interfonadas intermináveis.
        </p>
        <div className={styles["acoes"]}>
          <Proposta />
          <Link href="/recursos" className={styles["link"]}>
            Conhecer os recursos <Icone icon={ArrowRight02Icon} size={18} />
          </Link>
        </div>
      </section>
    </div>
  );
}
