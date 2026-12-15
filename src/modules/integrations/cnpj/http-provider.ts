import { AppError } from "@/lib/errors";
import type { CnpjLookupResult, CnpjProvider } from "./types";
import type { CnpjRegistrationStatus } from "@prisma/client";

/**
 * Adaptador HTTP genérico. O mapeamento de campos (mapResponse) deve ser
 * ajustado ao contrato do provedor escolhido (CNPJá, ReceitaWS, SERPRO…)
 * durante a homologação. PENDENTE: confirmar contrato e limites de uso.
 */
export class HttpCnpjProvider implements CnpjProvider {
  constructor(readonly name: string, private baseUrl: string, private apiKey?: string) {}

  async lookup(cnpj: string): Promise<CnpjLookupResult | null> {
    try {
      return await this.fetchOne(this.baseUrl, cnpj);
    } catch (e) {
      // serviço gratuito fora do ar ou recusando: tenta a API pública do CNPJá (mesmo formato que mapResponse entende)
      if (this.name === "brasilapi" && e instanceof AppError && e.code === "CNPJ_LOOKUP_FAILED") return this.fetchOne(FALLBACK_URL, cnpj);
      throw e;
    }
  }

  private async fetchOne(baseUrl: string, cnpj: string): Promise<CnpjLookupResult | null> {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 8000);
    try {
      const res = await fetch(`${baseUrl.replace(/\/$/, "")}/${cnpj}`, {
        headers: { Accept: "application/json", "User-Agent": "Ombrelar-cadastro/1.0", ...(this.apiKey && baseUrl === this.baseUrl ? { Authorization: this.apiKey } : {}) },
        signal: ctrl.signal,
        cache: "no-store",
      });
      if (res.status === 404) return null;
      if (!res.ok) {
        console.error("cnpj.lookup", new URL(baseUrl).host, res.status); // sem o CNPJ no log
        throw new AppError("CNPJ_LOOKUP_FAILED", "Não foi possível consultar o CNPJ agora.", 502);
      }
      return mapResponse(cnpj, await res.json());
    } catch (e) {
      if (e instanceof AppError) throw e;
      console.error("cnpj.lookup", new URL(baseUrl).host, e instanceof Error ? e.name : "erro");
      throw new AppError("CNPJ_LOOKUP_FAILED", "Não foi possível consultar o CNPJ agora. Tente novamente em instantes.", 502);
    } finally {
      clearTimeout(t);
    }
  }
}

/** API pública e gratuita do CNPJá (5 consultas/min por IP), usada só se a BrasilAPI falhar. */
const FALLBACK_URL = "https://open.cnpja.com/office";

function mapStatus(v: unknown): CnpjRegistrationStatus {
  const s = String(v ?? "").toUpperCase();
  if (s.includes("ATIV")) return "ATIVA";
  if (s.includes("SUSP")) return "SUSPENSA";
  if (s.includes("INAPT")) return "INAPTA";
  if (s.includes("BAIX")) return "BAIXADA";
  if (s.includes("NUL")) return "NULA";
  return "DESCONHECIDA";
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export function mapResponse(cnpj: string, d: any): CnpjLookupResult {
  // BrasilAPI (/api/cnpj/v1) devolve o endereço "solto" no objeto, e a situação em descricao_situacao_cadastral
  const addr = d.address ?? d.endereco ?? (d.logradouro || d.cep ? d : null);
  return {
    cnpj,
    legalName: d.company?.name ?? d.razao_social ?? d.nome ?? "",
    tradeName: d.alias ?? d.nome_fantasia ?? d.fantasia ?? null,
    registrationStatus: mapStatus(d.status?.text ?? d.descricao_situacao_cadastral ?? d.situacao_cadastral ?? d.situacao),
    openedAt: d.founded ?? d.data_inicio_atividade ?? d.abertura ?? null,
    mainActivity: d.mainActivity
      ? { code: String(d.mainActivity.id), description: d.mainActivity.text }
      : d.cnae_fiscal ? { code: String(d.cnae_fiscal), description: d.cnae_fiscal_descricao ?? "" } : null,
    email: d.emails?.[0]?.address ?? d.email ?? null,
    phone: d.phones?.[0] ? `${d.phones[0].area}${d.phones[0].number}` : d.telefone ?? (d.ddd_telefone_1 ? String(d.ddd_telefone_1).replace(/\D/g, "") : null),
    address: addr
      ? {
          zipCode: String(addr.zip ?? addr.cep ?? "").replace(/\D/g, ""),
          street: [addr.descricao_tipo_de_logradouro, addr.street ?? addr.logradouro].filter(Boolean).join(" ").trim(),
          number: addr.number ?? addr.numero ?? "",
          complement: addr.details ?? addr.complemento ?? null,
          district: addr.district ?? addr.bairro ?? "",
          city: addr.city ?? addr.municipio ?? "",
          state: addr.state ?? addr.uf ?? "",
        }
      : null,
    raw: d,
  };
}
