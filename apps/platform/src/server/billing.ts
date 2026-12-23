import type { Commercial, Plan } from "@sky-forge/engine";
import { hmac, safeEqual, token } from "./crypto.ts";
import { DAY, now, type Db, type Row } from "./db.ts";
import { AppError, invalid, notFound } from "./errors.ts";

export type BillingEventType = "payment.succeeded" | "payment.failed" | "payment.refunded" | "subscription.renewed" | "subscription.canceled";
export interface BillingEvent { id: string; type: BillingEventType; orderId: string; amountCents?: number; currency?: string; periodStart?: string }
/** O que um provedor real precisa oferecer. O domínio não conhece Stripe, Asaas nem outro. */
export interface BillingProvider {
  readonly id: string;
  /** Em assinatura, `amountCents` é o primeiro pagamento e `recurringCents` é o valor de cada renovação. */
  createCheckout(order: { id: string; amountCents: number; currency: string; recurring: boolean; recurringCents: number | null }): Promise<{ url: string; ref: string | null }>;
  /** Verifica a assinatura e traduz o evento; null quando o tipo não interessa. */
  parseWebhook(rawBody: string, signature: string | null): BillingEvent | null;
  cancelAtPeriodEnd(subscriptionRef: string): Promise<void>;
}
export class SandboxProvider implements BillingProvider {
  readonly id = "sandbox";
  #secret: string;
  constructor(secret: string) { this.#secret = secret; }
  async createCheckout(o: { id: string }) { return { url: `/sandbox/checkout/${o.id}`, ref: `sbx_${o.id}` }; }
  sign(e: BillingEvent) { const body = JSON.stringify(e); return { body, signature: hmac(this.#secret, body) }; }
  parseWebhook(raw: string, signature: string | null): BillingEvent {
    if (!signature || !safeEqual(signature, hmac(this.#secret, raw))) throw new AppError(401, "bad_signature", "Assinatura inválida.", "Invalid signature.");
    return JSON.parse(raw) as BillingEvent;
  }
  async cancelAtPeriodEnd() {}
}

export class Billing {
  #db: Db; commercial: Commercial; provider: BillingProvider; #audit: (actor: string, action: string, target: string, outcome?: string, detail?: string) => void;
  constructor(db: Db, commercial: Commercial, provider: BillingProvider, audit: Billing["audit"]) { this.#db = db; this.commercial = commercial; this.provider = provider; this.#audit = audit; }
  get audit() { return this.#audit; }

  plan(accountId: number | null): Plan {
    const free = this.commercial.plans.find((p) => p.price_cents === 0)!;
    if (!accountId) return free;
    const s = this.subscription(accountId);
    return s && s.state === "active" && s.period_end > now() ? (this.commercial.plans.find((p) => p.id === s.plan) ?? free) : free;
  }
  subscription(accountId: number): Row | undefined { return this.#db.get("SELECT * FROM subscriptions WHERE account_id = ?", accountId); }
  balance(accountId: number): number { return this.#normalizedLedger(accountId).reduce((sum, row) => sum + row.amount, 0); }
  ledger(accountId: number) { return this.#normalizedLedger(accountId).slice(-100).reverse(); }
  /** (kind, ref) é único: repetir o mesmo lançamento não muda o saldo. */
  entry(accountId: number, kind: "grant" | "reserve" | "capture" | "release" | "expire", amount: number, ref: string): boolean {
    return this.#db.run("INSERT INTO credit_ledger (account_id, amount, kind, ref, created_at) VALUES (?,?,?,?,?) ON CONFLICT(kind, ref) DO NOTHING", accountId, amount, kind, ref, now()).changes === 1;
  }
  passes(accountId: number) { return this.#db.all("SELECT e.*, r.full_name FROM entitlements e LEFT JOIN repositories r ON r.id = e.repository_id WHERE e.account_id = ? AND e.state = 'available'", accountId); }
  #normalizedLedger(accountId: number): Row[] {
    const rows = this.#db.all<Row>("SELECT * FROM credit_ledger WHERE account_id = ? ORDER BY id", accountId);
    if (!rows.length) return rows;
    const orderIds = [...new Set(rows.filter((row) => ["grant", "expire"].includes(row.kind)).map((row) => this.#orderRef(row.ref)).filter(Boolean))] as string[];
    const runIds = [...new Set(rows.filter((row) => ["reserve", "capture", "release"].includes(row.kind)).map((row) => String(row.ref)))];
    const orders = new Map<string, Row>();
    if (orderIds.length) for (const order of this.#db.all<Row>(`SELECT id, plan, commercial_version FROM orders WHERE id IN (${orderIds.map(() => "?").join(",")})`, ...orderIds)) orders.set(order.id, order);
    const runs = new Map<string, Row>();
    if (runIds.length) for (const run of this.#db.all<Row>(`SELECT id, size_class, credits FROM assessment_runs WHERE id IN (${runIds.map(() => "?").join(",")})`, ...runIds)) runs.set(run.id, run);
    const planCredits = new Map(this.commercial.plans.map((plan) => [plan.id, plan.credits]));
    const sizeCredits = new Map(this.commercial.size_classes.map((size) => [size.id, size.credits]));
    const legacyCycleBalance = new Map<string, number>();
    let activeLegacyOrder: string | null = null;
    return rows.map((row) => {
      let amount = row.amount as number;
      const order = orders.get(this.#orderRef(row.ref) ?? "");
      const legacyPlanCredits = order && this.#isLegacyCommercial(order.commercial_version) ? planCredits.get(order.plan) : undefined;
      if (order && legacyPlanCredits !== undefined && row.kind === "grant") {
        amount = legacyPlanCredits;
        activeLegacyOrder = order.id as string;
        legacyCycleBalance.set(activeLegacyOrder, (legacyCycleBalance.get(activeLegacyOrder) ?? 0) + amount);
        return { ...row, amount };
      }
      if (order && legacyPlanCredits !== undefined && row.kind === "expire") {
        const left = legacyCycleBalance.get(order.id as string) ?? 0;
        amount = left > 0 ? -left : 0;
        legacyCycleBalance.set(order.id as string, 0);
        if (activeLegacyOrder === order.id) activeLegacyOrder = null;
        return { ...row, amount };
      }
      const run = runs.get(String(row.ref));
      const currentCredits = run?.size_class ? sizeCredits.get(run.size_class as string) : undefined;
      if (run && currentCredits !== undefined && run.credits !== currentCredits) amount = row.kind === "capture" ? 0 : row.amount < 0 ? -currentCredits : currentCredits;
      if (activeLegacyOrder && ["reserve", "capture", "release"].includes(row.kind)) legacyCycleBalance.set(activeLegacyOrder, (legacyCycleBalance.get(activeLegacyOrder) ?? 0) + amount);
      return { ...row, amount };
    });
  }
  #isLegacyCommercial(version: string | null | undefined) { return !!version && version !== this.commercial.version; }
  #orderRef(ref: string) { return String(ref).split(":")[0] || null; }

  async checkout(accountId: number, want: { kind: "one_off"; repositoryId: number; sizeClass: string } | { kind: "subscription"; plan: string }): Promise<string> {
    const c = this.commercial;
    let amount: number, plan: string | null = null, repo: number | null = null, size: string | null = null, credit: { orderId: string; cents: number } | null = null;
    if (want.kind === "subscription") {
      const p = c.plans.find((x) => x.id === want.plan && x.price_cents > 0);
      if (!p) throw invalid("Plano inexistente.", "Unknown plan.");
      const isOrg = !!this.#db.get("SELECT 1 FROM accounts WHERE id = ? AND org_id IS NOT NULL", accountId);
      if (isOrg !== p.features.includes("organization")) throw invalid(isOrg ? "Organizações usam o plano Equipe." : "O plano Equipe é contratado por uma organização. Crie a sua primeiro.", isOrg ? "Organizations use the Team plan." : "The Team plan is purchased by an organization. Create yours first.");
      if (this.plan(accountId).id === p.id) throw invalid("Esse plano já está ativo.", "That plan is already active.");
      credit = isOrg ? null : this.upgradeCredit(accountId);
      amount = p.price_cents - (credit?.cents ?? 0); plan = p.id;
    } else {
      const s = c.size_classes.find((x) => x.id === want.sizeClass);
      if (!s) throw invalid("Classe de tamanho inexistente.", "Unknown size class.");
      if (this.#db.get("SELECT 1 FROM entitlements WHERE account_id = ? AND repository_id = ? AND state = 'available'", accountId, want.repositoryId)) throw invalid("Você já tem uma análise paga e não usada para esse repositório.", "You already have an unused paid analysis for that repository.");
      amount = s.one_off_cents; repo = want.repositoryId; size = s.id;
    }
    // Um pagamento em aberto por vez para a mesma coisa: reabrir devolve o mesmo pedido, e pagar duas vezes deixa de ser possível.
    const open = this.#db.get("SELECT * FROM orders WHERE account_id = ? AND kind = ? AND state = 'pending' AND checkout_url IS NOT NULL AND (kind = 'subscription' OR repository_id = ?) ORDER BY created_at DESC LIMIT 1", accountId, want.kind, repo);
    if (open) {
      if (open.plan === plan && open.size_class === size && open.amount_cents === amount) return open.checkout_url;
      if (Date.now() - Date.parse(open.created_at) < 30 * 60_000) throw invalid("Há outro pagamento em aberto. Conclua esse pagamento ou espere 30 minutos para começar um novo.", "Another payment is open. Complete it, or wait 30 minutes to start a new one.");
    }
    const id = `ord_${token(12)}`;
    this.#db.run("INSERT INTO orders (id, account_id, kind, plan, repository_id, size_class, amount_cents, currency, commercial_version, provider, created_at, discount_cents, discount_order_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)", id, accountId, want.kind, plan, repo, size, amount, c.currency, c.version, this.provider.id, now(), credit?.cents ?? 0, credit?.orderId ?? null);
    const { url, ref } = await this.provider.createCheckout({ id, amountCents: amount, currency: c.currency, recurring: want.kind === "subscription", recurringCents: plan ? c.plans.find((p) => p.id === plan)!.price_cents : null });
    this.#db.run("UPDATE orders SET provider_ref = ?, checkout_url = ? WHERE id = ?", ref, url, id);
    return url;
  }
  /** Quem comprou uma avulsa há pouco abate o valor no primeiro mês. Vale uma vez, e só com a compra ainda paga. */
  upgradeCredit(accountId: number, orderId?: string): { orderId: string; cents: number; until: string } | null {
    const u = this.commercial.upgrade;
    if (!u) return null;
    const params: (number | string)[] = [accountId, new Date(Date.now() - u.days * DAY).toISOString()];
    const extra = orderId ? " AND o.id = ?" : "";
    if (orderId) params.push(orderId);
    const o = this.#db.get(`SELECT id, amount_cents, paid_at FROM orders o WHERE account_id = ? AND kind = 'one_off' AND state = 'paid' AND paid_at > ?${extra} AND NOT EXISTS (SELECT 1 FROM orders d WHERE d.discount_order_id = o.id AND d.state IN ('paid','refunded')) ORDER BY amount_cents DESC, paid_at DESC LIMIT 1`, ...params);
    return o ? { orderId: o.id, cents: Math.min(o.amount_cents, u.max_discount_cents), until: new Date(Date.parse(o.paid_at) + u.days * DAY).toISOString() } : null;
  }
  order(id: string, accountIds: number[]): Row { const o = this.#db.get("SELECT o.*, r.full_name FROM orders o LEFT JOIN repositories r ON r.id = o.repository_id WHERE o.id = ?", id); if (!o || !accountIds.includes(o.account_id)) throw notFound(); return o; }

  webhook(raw: string, signature: string | null): "applied" | "duplicate" | "ignored" {
    const e = this.provider.parseWebhook(raw, signature);
    if (!e) return "ignored";
    return this.#db.tx(() => {
      // Registrar o evento e aplicá-lo é uma coisa só: se a aplicação falha, o provedor pode reenviar.
      if (!this.#db.run("INSERT INTO billing_events VALUES (?,?,?,?,?) ON CONFLICT DO NOTHING", this.provider.id, e.id, e.type, e.orderId, now()).changes) return "duplicate";
      const o = this.#db.get("SELECT * FROM orders WHERE id = ? AND provider = ?", e.orderId, this.provider.id);
      if (!o) throw new AppError(404, "unknown_order", "Pedido desconhecido.", "Unknown order.");
      this.#audit("billing", e.type, e.orderId);
      switch (e.type) {
        case "payment.succeeded": {
          if (o.state !== "pending" && o.state !== "failed") return "ignored";
          if (e.amountCents !== o.amount_cents || e.currency !== o.currency) throw new AppError(409, "amount_mismatch", "Valor pago diferente do pedido.", "Paid amount differs from the order.");
          if (o.discount_order_id) {
            const credit = this.upgradeCredit(o.account_id, o.discount_order_id);
            if (!credit || credit.cents !== o.discount_cents) throw new AppError(409, "discount_expired", "Esse desconto não está mais disponível para este pagamento.", "This discount is no longer available for this payment.");
          }
          // Dois pedidos abertos não podem abater a mesma compra.
          if (o.discount_order_id && this.#db.get("SELECT 1 FROM orders WHERE discount_order_id = ? AND id != ? AND state = 'paid'", o.discount_order_id, o.id)) throw new AppError(409, "discount_used", "Esse desconto já foi usado.", "That discount was already used.");
          this.#db.run("UPDATE orders SET state = 'paid', paid_at = ? WHERE id = ?", now(), o.id);
          if (o.kind === "one_off") this.#db.run("INSERT INTO entitlements (account_id, repository_id, size_class, order_id) VALUES (?,?,?,?)", o.account_id, o.repository_id, o.size_class, o.id);
          else this.#startPeriod(o, now());
          return "applied";
        }
        case "subscription.renewed": {
          const s = this.subscription(o.account_id);
          if (!s || s.order_id !== o.id || s.state === "canceled" || !e.periodStart || e.periodStart <= s.period_start) return "ignored";
          this.#startPeriod(o, e.periodStart);
          return "applied";
        }
        case "payment.failed": {
          if (o.state === "pending") this.#db.run("UPDATE orders SET state = 'failed' WHERE id = ?", o.id);
          else if (o.kind === "subscription") this.#db.run("UPDATE subscriptions SET state = 'past_due' WHERE account_id = ? AND order_id = ?", o.account_id, o.id);
          return "applied";
        }
        case "payment.refunded": {
          this.#db.run("UPDATE orders SET state = 'refunded' WHERE id = ?", o.id);
          this.#db.run("UPDATE entitlements SET state = 'void' WHERE order_id = ? AND state = 'available'", o.id);
          if (o.kind === "subscription") this.#end(o);
          return "applied";
        }
        case "subscription.canceled": this.#end(o); return "applied";
        default: return "ignored";
      }
    });
  }
  #startPeriod(o: Row, start: string) {
    const plan = this.commercial.plans.find((p) => p.id === o.plan)!;
    const end = new Date(Date.parse(start) + 30 * DAY).toISOString();
    this.#db.run("INSERT INTO subscriptions (account_id, plan, state, period_start, period_end, order_id) VALUES (?,?,'active',?,?,?) ON CONFLICT(account_id) DO UPDATE SET plan=excluded.plan, state='active', period_start=excluded.period_start, period_end=excluded.period_end, order_id=excluded.order_id, cancel_at_period_end=0", o.account_id, o.plan, start, end, o.id);
    // A franquia não acumula: o que sobrou do ciclo anterior expira antes da nova concessão.
    const left = this.balance(o.account_id);
    if (left > 0) this.entry(o.account_id, "expire", -left, `${o.id}:${start}`);
    this.entry(o.account_id, "grant", plan.credits, `${o.id}:${start}`);
  }
  #end(o: Row) {
    // Evento atrasado de um pedido antigo não mexe nos créditos da assinatura atual.
    if (!this.#db.run("UPDATE subscriptions SET state = 'canceled' WHERE account_id = ? AND order_id = ? AND state != 'canceled'", o.account_id, o.id).changes) return;
    const left = this.balance(o.account_id);
    if (left > 0) this.entry(o.account_id, "expire", -left, `${o.id}:end`);
  }
  async cancel(accountId: number) {
    const s = this.subscription(accountId);
    if (!s || s.state !== "active") throw invalid("Não há assinatura ativa.", "There is no active subscription.");
    const o = this.#db.get("SELECT provider_ref FROM orders WHERE id = ?", s.order_id)!;
    await this.provider.cancelAtPeriodEnd(o.provider_ref);
    this.#db.run("UPDATE subscriptions SET cancel_at_period_end = 1 WHERE account_id = ?", accountId);
  }
  /** Assinatura com cancelamento marcado ou sem renovação confirmada termina quando o ciclo acaba. */
  expireDue() {
    for (const s of this.#db.all("SELECT * FROM subscriptions WHERE state != 'canceled' AND period_end < ? AND (cancel_at_period_end = 1 OR period_end < ?)", now(), new Date(Date.now() - 7 * DAY).toISOString())) this.#db.tx(() => this.#end({ account_id: s.account_id, id: s.order_id }));
  }
}
