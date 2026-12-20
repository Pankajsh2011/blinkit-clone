import React from 'react'
import { Link } from 'react-router-dom'

export default function PrivacyPolicy() {
  return (
    <div className="max-w-3xl mx-auto bg-white rounded-2xl border border-slate-200/80 p-6 sm:p-8 shadow-sm space-y-5 text-ink">
      <div className="border-b border-slate-100 pb-4">
        <Link to="/" className="text-xs font-bold text-forest hover:underline inline-block mb-2">
          ← Back to Home
        </Link>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-ink">Privacy Policy</h1>
        <p className="text-xs text-ink/55 mt-1">Effective Date: December 2026 • FreshTokry (freshtokry.com)</p>
      </div>

      <section className="space-y-2 text-sm text-ink/80 leading-relaxed">
        <h2 className="text-base font-bold text-ink">1. Information We Collect</h2>
        <p>
          When you use FreshTokry (&ldquo;we&rdquo;, &ldquo;our&rdquo;, &ldquo;us&rdquo;), we collect only the information needed to deliver your groceries and fresh produce accurately:
        </p>
        <ul className="list-disc pl-5 space-y-1">
          <li><strong>Account &amp; Contact Details:</strong> Name, phone number, email address, and OTP verification status.</li>
          <li><strong>Delivery Location &amp; Address:</strong> Saved delivery addresses, city, pin code, and optional GPS coordinates to match you with the nearest store and deliver orders quickly.</li>
          <li><strong>Order &amp; Payment Metadata:</strong> Items ordered, order amounts, payment method (UPI, Wallet, Cash on Delivery), and transaction reference/UTR IDs for payment verification.</li>
        </ul>
      </section>

      <section className="space-y-2 text-sm text-ink/80 leading-relaxed">
        <h2 className="text-base font-bold text-ink">2. How We Use Your Information</h2>
        <ul className="list-disc pl-5 space-y-1">
          <li>To authenticate your account securely via Mobile OTP, Email OTP, or Email &amp; Password.</li>
          <li>To process, pack, dispatch, and deliver your grocery and food orders.</li>
          <li>To verify UPI/online payments and prevent fraud or duplicate transactions.</li>
          <li>To send order updates, invoices, and customer support responses.</li>
        </ul>
      </section>

      <section className="space-y-2 text-sm text-ink/80 leading-relaxed">
        <h2 className="text-base font-bold text-ink">3. Data Storage &amp; Security</h2>
        <p>
          Your account, address, and order records are stored securely on Google Firebase infrastructure with encrypted HTTPS transport. We do not sell, rent, or trade your personal information with third-party marketers.
        </p>
      </section>

      <section className="space-y-2 text-sm text-ink/80 leading-relaxed">
        <h2 className="text-base font-bold text-ink">4. Location &amp; Device Permissions</h2>
        <p>
          GPS location permission is used strictly to auto-detect your delivery address and calculate distance to the nearest FreshTokry dark store. You may disable location permission anytime in your browser or device settings and enter your address manually.
        </p>
      </section>

      <section className="space-y-2 text-sm text-ink/80 leading-relaxed">
        <h2 className="text-base font-bold text-ink">5. Account Deletion &amp; Contact</h2>
        <p>
          You may request access, correction, or deletion of your account and personal data at any time by contacting our support team at{' '}
          <a href="mailto:support@freshtokry.com" className="text-forest font-bold underline">
            support@freshtokry.com
          </a>.
        </p>
      </section>
    </div>
  )
}
