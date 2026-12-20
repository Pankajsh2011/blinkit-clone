import React from 'react'
import { Link } from 'react-router-dom'

export default function TermsOfService() {
  return (
    <div className="max-w-3xl mx-auto bg-white rounded-2xl border border-slate-200/80 p-6 sm:p-8 shadow-sm space-y-5 text-ink">
      <div className="border-b border-slate-100 pb-4">
        <Link to="/" className="text-xs font-bold text-forest hover:underline inline-block mb-2">
          ← Back to Home
        </Link>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-ink">Terms of Service</h1>
        <p className="text-xs text-ink/55 mt-1">Effective Date: December 2026 • FreshTokry (freshtokry.com)</p>
      </div>

      <section className="space-y-2 text-sm text-ink/80 leading-relaxed">
        <h2 className="text-base font-bold text-ink">1. Acceptance of Terms</h2>
        <p>
          By accessing or placing an order through FreshTokry (web or mobile app), you agree to comply with these Terms of Service and our{' '}
          <Link to="/privacy-policy" className="text-forest font-bold underline">Privacy Policy</Link>.
        </p>
      </section>

      <section className="space-y-2 text-sm text-ink/80 leading-relaxed">
        <h2 className="text-base font-bold text-ink">2. User Accounts &amp; Verification</h2>
        <p>
          You are responsible for providing accurate contact details (mobile number, email address, and delivery address) when registering or placing an order. Accounts verified via OTP or email must not be used for fraudulent or automated abuse.
        </p>
      </section>

      <section className="space-y-2 text-sm text-ink/80 leading-relaxed">
        <h2 className="text-base font-bold text-ink">3. Orders, Pricing &amp; Availability</h2>
        <ul className="list-disc pl-5 space-y-1">
          <li>All product prices, taxes, packaging fees, and delivery fees are displayed clearly at checkout before order confirmation.</li>
          <li>Fresh vegetables, fruits, and groceries are subject to local store stock availability.</li>
          <li>Promotional offers (including welcome gifts on qualifying orders) apply per eligible verified customer as described on the active offer banner.</li>
        </ul>
      </section>

      <section className="space-y-2 text-sm text-ink/80 leading-relaxed">
        <h2 className="text-base font-bold text-ink">4. Payments &amp; Verification</h2>
        <p>
          FreshTokry supports UPI payments (via YouPI-PG / Direct UPI with valid UTR verification), FreshTokry Wallet, and Cash on Delivery (COD) where eligible. Orders paid via UPI are confirmed only upon valid payment verification.
        </p>
      </section>

      <section className="space-y-2 text-sm text-ink/80 leading-relaxed">
        <h2 className="text-base font-bold text-ink">5. Cancellations, Refunds &amp; Support</h2>
        <p>
          For damaged, missing, or incorrect items, please report the issue from your Orders page or email{' '}
          <a href="mailto:support@freshtokry.com" className="text-forest font-bold underline">
            support@freshtokry.com
          </a>{' '}
          with your Order ID. Eligible refunds are credited to your FreshTokry Wallet or original payment source.
        </p>
      </section>
    </div>
  )
}
