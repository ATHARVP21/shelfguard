import { useState } from 'react';
import { ArrowUpRight, Check, IndianRupee, Repeat, ShieldCheck, Store, TrendingUp } from 'lucide-react';
import type { CurrencyCode, PlanId, SubscriptionAccount } from '../types';
import { formatMoney } from '../lib/dateUtils';
import { PLAN_DEFINITIONS } from '../lib/plans';

interface PricingAndRevenueViewProps {
  currency: CurrencyCode;
  subscription: SubscriptionAccount | null;
  onSelectPlan: (planId: PlanId) => Promise<void>;
}

export function PricingAndRevenueView({
  currency,
  subscription,
  onSelectPlan,
}: PricingAndRevenueViewProps) {
  const [yearlyBilling, setYearlyBilling] = useState(true);
  const [monthlyStockSpend, setMonthlyStockSpend] = useState(65000);
  const [wastePercent, setWastePercent] = useState(7);
  const [busyPlan, setBusyPlan] = useState<string>('');
  const [planNotice, setPlanNotice] = useState('');

  const monthlyLoss = Math.round((monthlyStockSpend * wastePercent) / 100);
  const projectedRecovery = Math.round(monthlyLoss * 0.78);
  const annualRecovery = projectedRecovery * 12;
  const businessPlanCost = currency === 'INR' ? 799 : 19;
  const paybackMultiple = Math.max(1, Math.round(projectedRecovery / businessPlanCost));

  async function handlePlanPick(tierKey: 'free' | 'pro' | 'business' | 'enterprise') {
    let targetPlan: PlanId = 'free';
    if (tierKey === 'pro') targetPlan = yearlyBilling ? 'pro_yearly' : 'pro_monthly';
    if (tierKey === 'business') targetPlan = yearlyBilling ? 'business_yearly' : 'business_monthly';
    if (tierKey === 'enterprise') targetPlan = 'enterprise_monthly';

    setBusyPlan(tierKey);
    setPlanNotice('');
    try {
      await onSelectPlan(targetPlan);
      setPlanNotice(`Your workspace plan is now set to ${targetPlan.replace('_', ' ').toUpperCase()}.`);
    } catch (err) {
      setPlanNotice(err instanceof Error ? err.message : 'Unable to update plan.');
    } finally {
      setBusyPlan('');
    }
  }

  return (
    <section className="view-section">
      <div className="section-heading-row">
        <div>
          <h1>Plans, ROI Calculator & Revenue Engine</h1>
          <p className="section-sub">
            Built to save households thousands every year and give pharmacies, kirana stores, and cafes instant payback.
          </p>
        </div>
        <div className="billing-toggle" role="group" aria-label="Billing frequency">
          <button
            id="btn-billing-monthly"
            type="button"
            className={`toggle-pill ${!yearlyBilling ? 'active' : ''}`}
            onClick={() => setYearlyBilling(false)}
          >
            Monthly
          </button>
          <button
            id="btn-billing-yearly"
            type="button"
            className={`toggle-pill ${yearlyBilling ? 'active' : ''}`}
            onClick={() => setYearlyBilling(true)}
          >
            Yearly (Save up to 33%)
          </button>
        </div>
      </div>

      {planNotice && <div className="inline-banner-success">{planNotice}</div>}

      <div className="roi-calculator-card">
        <div className="roi-inputs">
          <div className="roi-badge-line">
            <TrendingUp size={16} />
            <span>Interactive Loss-Prevention ROI Calculator</span>
          </div>
          <h2>See how much expiry waste costs you today</h2>

          <div className="form-field">
            <div className="label-row">
              <label htmlFor="roi-spend-slider" className="field-label">
                Monthly Grocery / Store Inventory Value
              </label>
              <strong className="mono">{formatMoney(monthlyStockSpend, currency)}</strong>
            </div>
            <input
              id="roi-spend-slider"
              type="range"
              min={5000}
              max={500000}
              step={5000}
              value={monthlyStockSpend}
              onChange={(e) => setMonthlyStockSpend(Number(e.target.value))}
              className="range-slider"
            />
          </div>

          <div className="form-field">
            <div className="label-row">
              <label htmlFor="roi-waste-slider" className="field-label">
                Estimated Monthly Expiry / Spoilage Rate
              </label>
              <strong className="mono">{wastePercent}%</strong>
            </div>
            <input
              id="roi-waste-slider"
              type="range"
              min={1}
              max={20}
              step={1}
              value={wastePercent}
              onChange={(e) => setWastePercent(Number(e.target.value))}
              className="range-slider"
            />
          </div>
        </div>

        <div className="roi-results">
          <div className="roi-stat">
            <span>Current Monthly Loss</span>
            <strong className="text-crimson">{formatMoney(monthlyLoss, currency)}</strong>
          </div>
          <div className="roi-stat">
            <span>Monthly Value Protected (78%)</span>
            <strong className="text-emerald">{formatMoney(projectedRecovery, currency)}</strong>
          </div>
          <div className="roi-stat roi-stat-highlight">
            <span>Annual Savings Potential</span>
            <strong>{formatMoney(annualRecovery, currency)} / yr</strong>
            <small>{paybackMultiple}x return vs Store Pro subscription</small>
          </div>
        </div>
      </div>

      <div className="pricing-grid">
        {PLAN_DEFINITIONS.map((plan) => {
          const isCurrent =
            subscription?.planId === plan.id ||
            (plan.tierKey === 'pro' &&
              (subscription?.planId === 'pro_monthly' || subscription?.planId === 'pro_yearly')) ||
            (plan.tierKey === 'business' &&
              (subscription?.planId === 'business_monthly' || subscription?.planId === 'business_yearly'));

          const displayPrice =
            currency === 'INR'
              ? yearlyBilling
                ? plan.yearlyInr
                : plan.monthlyInr
              : yearlyBilling
                ? plan.yearlyUsd
                : plan.monthlyUsd;

          return (
            <article
              key={plan.id}
              className={`pricing-card ${plan.tierKey === 'business' ? 'pricing-featured' : ''}`}
            >
              <div className="pricing-card-top">
                <div className="pricing-title-row">
                  <h3>{plan.title}</h3>
                  {plan.badge && <span className="plan-badge">{plan.badge}</span>}
                </div>
                <p className="pricing-audience">{plan.audience}</p>
                <div className="pricing-price">
                  <strong>{formatMoney(displayPrice, currency)}</strong>
                  <span>{displayPrice === 0 ? 'forever' : yearlyBilling ? '/ year' : '/ month'}</span>
                </div>
              </div>

              <ul className="pricing-features">
                {plan.highlights.map((item) => (
                  <li key={item}>
                    <Check size={15} />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>

              <button
                id={`btn-select-plan-${plan.tierKey}`}
                type="button"
                className={`btn ${plan.tierKey === 'business' ? 'btn-primary' : 'btn-secondary'} full-width`}
                disabled={busyPlan === plan.tierKey}
                onClick={() => handlePlanPick(plan.tierKey)}
              >
                {busyPlan === plan.tierKey
                  ? 'Activating...'
                  : isCurrent
                    ? 'Current Plan'
                    : displayPrice === 0
                      ? 'Start Free'
                      : `Activate ${plan.title}`}
              </button>
            </article>
          );
        })}
      </div>

      <div className="monetization-playbook">
        <div className="playbook-head">
          <h2>How ShelfGuard Generates High-Margin Revenue</h2>
          <p>Four compounding monetization levers designed for Indian & global markets.</p>
        </div>
        <div className="playbook-grid">
          <div className="playbook-card">
            <Store size={20} />
            <h3>1. B2B Store & Pharmacy SaaS</h3>
            <p>
              Pharmacies, kirana shops, and bakeries pay monthly subscriptions because preventing even 1 expired batch saves 5x–15x the plan cost.
            </p>
          </div>
          <div className="playbook-card">
            <IndianRupee size={20} />
            <h3>2. Clearance & Markdown Engine</h3>
            <p>
              1-click printable price tags and WhatsApp customer deal broadcasts convert soon-to-expire shelves into cash before zero-day write-offs.
            </p>
          </div>
          <div className="playbook-card">
            <Repeat size={20} />
            <h3>3. B2C Pro + Reorder Affiliates</h3>
            <p>
              Free users upgrade when passing 25 items or sharing family pantries, plus 1-tap grocery/medicine restock links earn recurring partner commissions.
            </p>
          </div>
          <div className="playbook-card">
            <ShieldCheck size={20} />
            <h3>4. Distributor Return & Compliance</h3>
            <p>
              Automated 30-day supplier return alerts and GST/audit CSV exports lock in high retention for multi-branch clinics and retail chains.
              <ArrowUpRight size={14} className="inline-icon" />
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
