# Commercial readiness

## PayPal and Egypt

- PayPal's developer country list includes Egypt for REST API payments when the seller has a Business account. This supports using PayPal Checkout API for this store, subject to account setup and PayPal's review.
- PayPal.Me is a payment link. PayPal's Egypt documentation says Business accounts can accept Goods and Services payments through it. A PayPal.Me link is not the app's automated cart checkout; the store uses PayPal Checkout Orders API so each payment has an order ID, server-side capture, and webhook events.
- PayPal Egypt documents withdrawals to eligible local bank accounts, but the public documentation does not name Banque Misr. Confirm Banque Misr's eligibility by linking it in the actual PayPal Wallet or with PayPal support before relying on it for payouts. PayPal notes that availability and timing can differ by market and bank.
- PayPal handles payment processing; the store owner still needs to handle their own business, consumer, privacy, licensing, and tax obligations. Confirm taxes and payout fees for the seller's exact account and customer markets.

## Before going live

1. Use a PayPal Business account and create REST app credentials while signed into the same account associated with `paypal.me/Seif337`.
2. Confirm the account can receive Goods and Services payments and link/withdraw to Banque Misr.
3. Complete identity and business details requested by PayPal.
4. Create a webhook for the deployed PayPal REST app and subscribe to capture completed, refund, reversal, and dispute events.
5. Replace all sample products with original artwork, final pack ZIPs, licenses, support contact, privacy notice, terms, and refund policy.
6. Run sandbox orders and verify capture, email delivery, downloads, refunds, and duplicate webhook behavior before switching to live credentials.

## Official references

- [PayPal Egypt Business account](https://www.paypal.com/eg/business/open-business-account)
- [PayPal REST API country support](https://developer.paypal.com/api/codes/country-region/)
- [What is PayPal.Me?](https://www.paypal.com/eg/cshelp/article/what-is-paypalme-help432?locale.x=en_EG)
- [PayPal Egypt bank withdrawals](https://securepayments.paypal.com/eg/cshelp/article/how-do-i-withdraw-money-to-my-bank-account-help394?locale.x=en_EG)
- [PayPal Checkout Orders API](https://developer.paypal.com/api/rest/integration/orders-api/)
- [PayPal webhooks](https://developer.paypal.com/api/rest/webhooks/)
- [PayPal payment links webhook limitations](https://developer.paypal.com/payment-links-buttons/webhooks/)
