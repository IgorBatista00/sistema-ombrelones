import { describe, expect, it } from "vitest";
import { DEFAULT_POLICY, firstDispatchDay, nextDispatchDay, parsePolicy, rollPlan } from "@/modules/deliveries/rules";

const at = (s: string) => new Date(`${s}-03:00`); // horário de Brasília
const P = DEFAULT_POLICY; // todos os dias, 07:00–12:00

describe("envio automático", () => {
  it("pedido fechado hoje sai amanhã (mesmo fechado à noite)", () => {
    expect(firstDispatchDay(at("2026-12-17T09:00:00"), P)).toBe("2026-12-18");
    expect(firstDispatchDay(at("2026-12-17T23:30:00"), P)).toBe("2026-12-18");
  });
  it("pula dias sem entrega", () => {
    const semDomingo = parsePolicy({ ...P, days: [1, 2, 3, 4, 5, 6] });
    expect(firstDispatchDay(at("2026-12-19T10:00:00"), semDomingo)).toBe("2026-12-21"); // sábado → segunda
  });
  it("próximo envio é hoje até o fim do horário; depois, amanhã", () => {
    expect(nextDispatchDay(at("2026-12-18T06:00:00"), P)).toBe("2026-12-18");
    expect(nextDispatchDay(at("2026-12-18T11:59:00"), P)).toBe("2026-12-18");
    expect(nextDispatchDay(at("2026-12-18T12:00:00"), P)).toBe("2026-12-19");
  });
  it("não entregue no dia → próximo envio, contando a reprogramação", () => {
    const d = { status: "AGENDADA" as const, scheduleMode: "AUTO", scheduledAt: at("2026-12-18T12:00:00"), closedAt: at("2026-12-17T10:00:00") };
    expect(rollPlan(d, at("2026-12-18T15:00:00"), P)).toBeNull(); // mesmo dia: ainda pode ser confirmada
    expect(rollPlan(d, at("2026-12-19T06:00:00"), P)).toEqual({ day: "2026-12-19", missed: true });
    expect(rollPlan({ ...d, status: "EM_ROTA" }, at("2026-12-19T13:00:00"), P)).toEqual({ day: "2026-12-20", missed: true });
  });
  it("não mexe em agendadas com o cliente, entregues ou com a regra desligada", () => {
    const d = { status: "AGENDADA" as const, scheduleMode: "CLIENTE", scheduledAt: at("2026-12-18T12:00:00"), closedAt: at("2026-12-17T10:00:00") };
    expect(rollPlan(d, at("2026-12-20T08:00:00"), P)).toBeNull();
    expect(rollPlan({ ...d, scheduleMode: "AUTO", status: "ENTREGUE" }, at("2026-12-20T08:00:00"), P)).toBeNull();
    expect(rollPlan({ ...d, scheduleMode: "AUTO" }, at("2026-12-20T08:00:00"), { ...P, auto: false })).toBeNull();
  });
  it("sem data: agenda pelo fechamento", () => {
    expect(rollPlan({ status: "A_AGENDAR", scheduleMode: "AUTO", scheduledAt: null, closedAt: at("2026-12-17T10:00:00") }, at("2026-12-17T16:00:00"), P)).toEqual({ day: "2026-12-18", missed: false });
  });
});
