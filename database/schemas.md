# MongoDB Schemas — Authority-Based Stock Predictor

## Collection: `stocks`

Cached stock price data (TTL: 1 hour)

```js
{
  ticker: String,           // "AAPL"
  current_price: Number,    // 175.20
  change: Number,           // +1.23
  change_pct: Number,       // +0.71
  price_history: [
    {
      timestamp: String,    // ISO datetime
      open: Number,
      high: Number,
      low: Number,
      close: Number,
      volume: Number
    }
  ],
  info: {
    name: String,           // "Apple Inc."
    sector: String,         // "Technology"
    market_cap: Number,
    pe_ratio: Number
  },
  source: String,           // "yfinance" | "sample_data"
  fetched_at: Date          // TTL index field (expire after 3600s)
}
```

**Indexes:**
- `{ ticker: 1 }`
- `{ fetched_at: 1 }` — TTL 3600s

---

## Collection: `posts`

Authority posts with sentiment analysis (TTL: 3 days)

```js
{
  post_id: String,
  ticker: String,
  text: String,
  author: String,
  source: String,
  url: String,
  platform: "news" | "reddit" | "twitter" | "other",
  published_at: Date,
  sentiment: {
    vader_score: Number,       // -1 to +1
    textblob_score: Number,    // -1 to +1
    composite_score: Number,   // -1 to +1 (weighted average)
    label: "POSITIVE" | "NEGATIVE" | "NEUTRAL",
    has_high_impact: Boolean
  },
  authority: {
    type: "ceo" | "regulatory" | "official" | "news",
    name: String,
    company: String,
    credibility_score: Number,  // 0.0 to 1.0
    match_method: String
  },
  engagement: {
    views: Number,
    shares: Number,
    comments: Number
  }
}
```

**Indexes:**
- `{ ticker: 1, published_at: -1 }`
- `{ "authority.credibility_score": -1 }`
- `{ published_at: 1 }` — TTL 259200s (3 days)

---

## Collection: `predictions`

Prediction history (TTL: 24 hours)

```js
{
  ticker: String,
  predictions: {
    "1h":  { direction: "UP"|"DOWN"|"STABLE", confidence: Number, score: Number },
    "4h":  { direction: "UP"|"DOWN"|"STABLE", confidence: Number, score: Number },
    "24h": { direction: "UP"|"DOWN"|"STABLE", confidence: Number, score: Number }
  },
  technical_indicators: {
    rsi: Number,
    rsi_signal: "OVERBOUGHT" | "OVERSOLD" | "NEUTRAL",
    ma10: Number,
    ma50: Number,
    ma_signal: "BULLISH" | "BEARISH" | "NEUTRAL",
    volume_trend: "HIGH" | "NORMAL" | "LOW",
    momentum_score: Number   // -1 to +1
  },
  risk_level: "LOW" | "MEDIUM" | "HIGH",
  anomalies: Array,
  conflicts: Array,
  reasoning: [String],
  posts_analyzed: Number,
  current_price: Number,
  generated_at: Date           // TTL index field (expire after 86400s)
}
```

**Indexes:**
- `{ ticker: 1, generated_at: -1 }`
- `{ generated_at: 1 }` — TTL 86400s (24 hours)
