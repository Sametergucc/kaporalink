import React from 'react';
import { ArrowDown, ArrowRight, ArrowUpRight, Check, FileCheck2, Link2, Wallet } from 'lucide-react';
import './orbit-cards-hero.css';

const steps = [
  { icon: Link2, title: 'Create a payment link', description: 'Set the project total and the deposit you need to get started.' },
  { icon: Wallet, title: 'Send it to your client', description: 'Your client pays the deposit first, then returns to the same link to pay the balance.' },
  { icon: FileCheck2, title: 'Track both payments', description: 'See what’s been paid and open a Stellar receipt for each confirmed transaction.' },
];

function PaymentOrbit() {
  return <figure className="payment-orbit" aria-label="Example project with a 30 XLM deposit received and a 70 XLM balance due">
    <img className="orbit-art" src="/kaporalink-hero.webp" alt="" width="1200" height="800" fetchPriority="high"/>
    <div className="orbit-guide" aria-hidden="true"/>

    <div className="orbit-card orbit-deposit">
      <span className="orbit-icon"><Check size={19} strokeWidth={2.8}/></span>
      <span className="orbit-card-label">Deposit</span>
      <strong>30 <small>XLM</small></strong>
      <span className="orbit-status received">Received</span>
    </div>

    <div className="orbit-card orbit-balance">
      <span className="orbit-icon orbit-icon-warm"><Wallet size={19}/></span>
      <span className="orbit-card-label">Final balance</span>
      <strong>70 <small>XLM</small></strong>
      <span className="orbit-status waiting">Pending</span>
    </div>

    <div className="orbit-card orbit-receipt">
      <span className="orbit-icon"><FileCheck2 size={19}/></span>
      <span><strong>Deposit receipt</strong><small>Confirmed on Stellar</small></span>
    </div>
    <figcaption>Example payment link · Stellar Testnet</figcaption>
  </figure>;
}

export function OrbitCardsHero({ brand, demoHref }) {
  return <div className="landing">
    <header className="landing-header">
      <a className="landing-brand" href="/" aria-label="KaporaLink home">{brand}</a>
      <nav aria-label="Page navigation"><a href="#how-it-works">How it works</a></nav>
      <a className="button landing-enter" href="/panel">Open dashboard <ArrowUpRight size={16}/></a>
    </header>

    <main>
      <section className="landing-hero" aria-labelledby="hero-title">
        <div className="landing-intro">
          <p className="landing-kicker">For freelancers and small agencies</p>
          <h1 id="hero-title">Two payments.<br/><em>One link.</em></h1>
          <p className="landing-description">Collect a deposit before you start and the final balance when you deliver. Send your client one link and track both payments in the same place.</p>
          <div className="landing-actions">
            <a className="button primary" href="/panel">Connect your wallet <ArrowRight size={18}/></a>
            {demoHref ? <a className="button landing-outline" href={demoHref}>View live demo <ArrowUpRight size={17}/></a>
              : <a className="button landing-outline" href="#how-it-works">See how it works <ArrowDown size={17}/></a>}
          </div>
        </div>
        <PaymentOrbit/>
      </section>

      <section className="landing-workflow" id="how-it-works" aria-labelledby="workflow-title">
        <div className="workflow-heading">
          <h2 id="workflow-title">How payments work</h2>
          <p>Your client sees what’s due at each step. You see what’s arrived.</p>
        </div>
        <div className="workflow-steps">{steps.map(({ icon: Icon, title, description }) => <article key={title}>
          <span className="orbit-icon"><Icon size={21}/></span>
          <h3>{title}</h3>
          <p>{description}</p>
        </article>)}</div>
      </section>
    </main>

    <footer className="landing-footer">
      {brand}
      <span>Built with Stellar Testnet and Fystack Sandbox</span>
      <a href="/panel">Dashboard <ArrowUpRight size={15}/></a>
    </footer>
  </div>;
}
