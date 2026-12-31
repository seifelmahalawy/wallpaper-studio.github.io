# Commercial readiness

Provider notes checked on December 31, 2026. These are a shortlist for follow-up, not an approval to launch with any provider.

## Payment-provider notes

- **Lemon Squeezy:** its official migration page says it will stop processing transactions on March 31, 2027. Do not build the store around it as the long-term provider.
- **Paddle:** its seller-support page says it works with software businesses worldwide except for listed unsupported countries; Egypt is not on that exclusion list. Confirm directly that a digital wallpaper shop qualifies, that payout onboarding works for the business, and that the provider supports the exact checkout and fulfillment model.
- **Stripe:** its global availability page lists the countries where direct Stripe accounts are supported. Egypt is not listed there, so do not assume an Egypt-based seller can open a standard Stripe account. Check any separate product's eligibility with Stripe before implementation.
- **PayPal Egypt:** PayPal's Egypt business page describes business-account onboarding and lists business registration and bank details among the required information. Confirm that its current checkout product meets the store's buyer-country, payout, refund, and tax requirements.

## Decision checklist

Before accepting a provider, get clear answers to these questions:

1. Can this Egypt-based business sell original digital wallpapers through the service?
2. Which countries and payment methods can customers use?
3. Who is the merchant of record, and who calculates, collects, files, and remits indirect taxes?
4. What are the payout methods, payout currencies, fees, reserves, and dispute rules?
5. Can the service send signed webhooks and support refunds and disputes?
6. Does the service deliver files, or must this app implement the entire download flow?

## Official references

- [Lemon Squeezy migration notice](https://docs.lemonsqueezy.com/migration)
- [Paddle supported seller countries](https://www.paddle.com/help/start/intro-to-paddle/which-countries-are-supported-by-paddle)
- [Stripe global availability](https://stripe.com/global)
- [PayPal Egypt business account](https://www.paypal.com/eg/business/open-business-account)
