/**
 * Mongoose Schema — Post (authority posts with sentiment)
 */

const mongoose = require("mongoose");

const SentimentSchema = new mongoose.Schema({
  vader_score: Number,
  textblob_score: Number,
  composite_score: Number,
  label: { type: String, enum: ["POSITIVE", "NEGATIVE", "NEUTRAL"] },
  has_high_impact: Boolean,
}, { _id: false });

const AuthoritySchema = new mongoose.Schema({
  type: { type: String, enum: ["ceo", "regulatory", "official", "news", "government"] },
  name: String,
  company: String,
  credibility_score: { type: Number, min: 0, max: 1 },
  match_method: String,
}, { _id: false });

const PostSchema = new mongoose.Schema(
  {
    post_id: { type: String, required: true },
    ticker: { type: String, required: true, uppercase: true },
    text: { type: String, required: true },
    author: String,
    source: String,
    url: String,
    platform: { type: String, enum: ["news", "reddit", "twitter", "other"], default: "news" },
    published_at: { type: Date, required: true },
    sentiment: SentimentSchema,
    authority: AuthoritySchema,
    engagement: {
      views: { type: Number, default: 0 },
      shares: { type: Number, default: 0 },
      comments: { type: Number, default: 0 },
    },
  },
  {
    timestamps: true,
    collection: "posts",
  }
);

PostSchema.index({ ticker: 1, published_at: -1 });
PostSchema.index({ "authority.credibility_score": -1 });
// TTL: posts expire after 3 days
PostSchema.index({ published_at: 1 }, { expireAfterSeconds: 259200 });

module.exports = mongoose.model("Post", PostSchema);
