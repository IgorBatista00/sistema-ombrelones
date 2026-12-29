import { redirect } from "next/navigation";

/** Endereço antigo do teste: o Painel agora fica em /admin/painel. */
export default function OldPainel() {
  redirect("/admin/painel");
}
