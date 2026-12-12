# Fair Price Valuer

Stock valuation app with editable low, mid, and high scenarios.

## Run locally

Use Node.js 22.13 or newer.

```sh
npm ci
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). The app uses free market-data endpoints and requires no API keys. Scenario settings remain in the browser. The META screenshot example is a public-market data fixture.

## Walkthrough

1. Enter a US ticker and select Analyze.
2. Choose the forecast horizon, scenario count, and valuation method.
3. Edit revenue growth, profit margin, free cash flow margin, exit multiples, desired return, and annual share change. Negative share change represents buybacks.
4. Compare fair values today with the current price. The separate projected-price section shows exit prices before discounting.
5. Expand Model inputs to override revenue, diluted shares, or price. Empty fields use reported values.
6. Use the financial statements, news, economic context, and methodology tabs to examine the evidence.
7. Screenshot example reproduces the provided META analysis at $655.04. Current data fetches current sources. Assumptions save locally for each ticker; they start with the screenshot's illustrative values rather than analyst recommendations.
8. Export downloads a CSV; Print analysis opens the browser print dialog.

## Financial conventions

Screenshot method: discounted annual flow proxies for years 1 to N-1, plus a discounted exit multiple in year N. No separate Nth-year flow. Returns are cash-flow IRRs. The terminal-only method discounts just the exit price and reports price CAGR. Profit and FCF are not automatically distributed to shareholders.

Base financials: TTM revenue from SEC, latest available diluted weighted-average shares. TTM = latest FY + current YTD - comparable prior YTD. Cash/debt are context only; no enterprise-to-equity bridge is applied. Historical margins are aggregate flow/revenue; growth is fiscal-endpoint CAGR. ROIC is an estimate based on standard debt tags; missing components remain unavailable.

20-F filers require a manually verified ADS-equivalent share count. Banks, funds, distressed stocks, and non-USD quotes need different modeling treatment. Unsupported source fields remain unavailable rather than being guessed.

## Free sources and performance

- Yahoo Finance chart endpoint: indicative quotes and five years of daily price history, cached 1 minute. Personal research use; not a guaranteed real-time feed.
- SEC Company Facts and filing-search APIs: financials and ticker/CIK resolution, cached 6 hours and 24 hours respectively.
- Yahoo Finance RSS: recent company headlines, cached 30 minutes.
- US Treasury XML: dated 10-year par yield; BLS: CPI and unemployment. Successful observations cached 24 hours.
- Browser retains last retrieved quote/financials and explicitly labels previous data while refreshing. Editing assumptions performs no network requests.
- Host process memory caches are bounded. Cloudflare fetch cache TTLs are also requested. Providers can still rate-limit or change their interfaces.

## Build and test

```sh
npm run build
node --test tests/valuation.test.mjs
npx tsc --noEmit
```
