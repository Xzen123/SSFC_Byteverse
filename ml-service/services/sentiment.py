"""
Sentiment Analysis Service — Enhanced (Layer 2, v3)
Primary: FinBERT (financial domain BERT) — lazy loaded
Fallback: VADER + TextBlob (always available)

v3 Additions:
  - Emotion classification: fear, greed, uncertainty, excitement (lexicon-based)
  - Sarcasm / hype detection: pattern-based, no heavy model needed
  - FinBERT model override via SSFC_FINBERT_MODEL env variable
  - Hype-weighted sentiment: sarcastic posts get 0.5× weight multiplier
"""

from vaderSentiment.vaderSentiment import SentimentIntensityAnalyzer
from textblob import TextBlob
from typing import Dict, List
import json
import os
import threading

# Load high-impact keywords
_ACCOUNTS_PATH = os.path.join(os.path.dirname(__file__), "..", "data", "authority_accounts.json")
try:
    with open(_ACCOUNTS_PATH, "r") as f:
        _KEYWORDS = json.load(f).get("keywords", {})
except Exception:
    _KEYWORDS = {}

_HIGH_IMPACT = set(k.lower() for k in _KEYWORDS.get("high_impact", []))
_BOOSTERS = set(k.lower() for k in _KEYWORDS.get("sentiment_boosters", []))
_DAMPENERS = set(k.lower() for k in _KEYWORDS.get("sentiment_dampeners", []))

_vader = SentimentIntensityAnalyzer()

# ── FinBERT lazy loader ────────────────────────────────────────────────────────
# Tries: HF direct → HF mirror (hf-mirror.com for blocked regions) → VADER+TextBlob
_finbert_pipeline = None
_finbert_attempted = False
_FINBERT_MODEL = os.environ.get("SSFC_FINBERT_MODEL", "ProsusAI/finbert")

# HuggingFace mirror for regions where huggingface.co is blocked/slow
_HF_MIRRORS = [
    None,                        # default (huggingface.co)
    "https://hf-mirror.com",    # China/India mirror
]


def _finbert_mode() -> str:
    return os.environ.get("SSFC_FINBERT_MODE", "auto").strip().lower()


def should_use_local_finbert() -> bool:
    """Skip loading ~689 MB PyTorch FinBERT weights in constrained 512 MB cloud environments."""
    mode = _finbert_mode()
    if mode in ("off", "false", "disabled", "api"):
        return False
    if mode == "local":
        return True
    from services.ml_model import is_low_memory_mode
    return not is_low_memory_mode()


def _score_finbert_api(text: str):
    """Zero-local-RAM FinBERT classification via HuggingFace Router Inference API when HF_TOKEN is set."""
    token = os.environ.get("HF_TOKEN", "").strip()
    if not token:
        return None
    try:
        import requests
        url = f"https://router.huggingface.co/hf-inference/models/{_FINBERT_MODEL}"
        resp = requests.post(
            url,
            headers={"Authorization": f"Bearer {token}"},
            json={"inputs": text[:512]},
            timeout=3.0,
        )
        if resp.status_code != 200:
            return None
        data = resp.json()
        items = data[0] if isinstance(data, list) and data and isinstance(data[0], list) else data
        if not isinstance(items, list) or not items:
            return None
        best = max(items, key=lambda x: float(x.get("score", 0)))
        label = str(best.get("label", "")).lower()
        conf = float(best.get("score", 0))
        return conf if label == "positive" else (-conf if label == "negative" else 0.0)
    except Exception:
        return None


def _try_load_finbert(hf_endpoint: str | None) -> object | None:
    """Attempt to load FinBERT pipeline with a specific HF endpoint."""
    import os
    from transformers import pipeline

    env_backup = os.environ.get("HF_ENDPOINT")
    try:
        if hf_endpoint:
            os.environ["HF_ENDPOINT"] = hf_endpoint
        elif "HF_ENDPOINT" in os.environ:
            del os.environ["HF_ENDPOINT"]

        pipe = pipeline(
            "text-classification",
            model=_FINBERT_MODEL,
            tokenizer=_FINBERT_MODEL,
            max_length=512,
            truncation=True,
        )
        endpoint_label = hf_endpoint or "huggingface.co"
        print(f"[Sentiment] ✅ FinBERT loaded via {endpoint_label}")
        return pipe
    except Exception:
        return None
    finally:
        # Restore original env
        if env_backup is not None:
            os.environ["HF_ENDPOINT"] = env_backup
        elif "HF_ENDPOINT" in os.environ:
            del os.environ["HF_ENDPOINT"]


_finbert_lock = threading.Lock()


def _get_finbert():
    global _finbert_pipeline, _finbert_attempted
    if _finbert_attempted:
        return _finbert_pipeline
    with _finbert_lock:
        if _finbert_attempted:
            return _finbert_pipeline

        if not should_use_local_finbert():
            _finbert_attempted = True
            mode_note = "HF Inference API" if os.environ.get("HF_TOKEN") else "Enhanced VADER + FinLex (0 MB overhead)"
            print(f"[Sentiment] Low-memory FinBERT mode active — skipping local PyTorch weights ({mode_note})")
            return None

        try:
            import transformers  # noqa — check it's installed
        except ImportError as e:
            _finbert_attempted = True
            print(f"[Sentiment] ⚠️ FinBERT unavailable ({e}) — using Enhanced VADER")
            return None

        # Try each mirror in order (stops at first success)
        for mirror in _HF_MIRRORS:
            try:
                pipe = _try_load_finbert(mirror)
                if pipe is not None:
                    _finbert_pipeline = pipe
                    _finbert_attempted = True
                    return _finbert_pipeline
            except Exception:
                continue

        print("[Sentiment] ⚠️ FinBERT load failed (network blocked) — using Enhanced VADER+TextBlob")
        _finbert_pipeline = None
        _finbert_attempted = True
        return None



# Risk tier market-moving keywords
_CRITICAL_KEYWORDS = {
    "bankruptcy", "default", "hack", "breach", "fraud", "sec charges",
    "nuclear", "invasion", "sanctions", "ultimatum", "emergency",
}
_HIGH_KEYWORDS = {
    "tariff", "investigation", "recall", "layoff", "rate hike", "rate cut",
    "earnings miss", "guidance cut", "acquisition", "merger",
}
_MARKET_MOVING_KEYWORDS = _HIGH_IMPACT | _CRITICAL_KEYWORDS | _HIGH_KEYWORDS

# ── Enhanced Financial Lexicon (compensates when FinBERT is unavailable) ─────
# Weighted score per term: positive → bullish, negative → bearish
_FIN_LEXICON: dict[str, float] = {
    # Strong bullish (+0.4 to +0.8)
    "beat expectations": 0.7, "record revenue": 0.7, "record profit": 0.7,
    "strong earnings": 0.65, "raised guidance": 0.65, "buyback": 0.5,
    "dividend increase": 0.55, "outperform": 0.5, "upgrade": 0.5,
    "all-time high": 0.6, "blowout quarter": 0.7, "surge": 0.4,
    "rally": 0.4, "breakout": 0.45, "bullish": 0.5, "bull run": 0.55,
    "strong buy": 0.6, "overweight": 0.5, "price target raised": 0.6,
    "market share gains": 0.5, "demand strength": 0.45, "recovery": 0.4,
    "growth accelerating": 0.55, "profitability": 0.35, "expanding margins": 0.5,
    "strategic partnership": 0.4, "approved": 0.4, "FDA approval": 0.65,
    "ipo": 0.3, "acquisition deal": 0.35, "new contract": 0.45,
    "beat": 0.4, "tops": 0.4, "jumps": 0.35, "soars": 0.5, "spikes": 0.3,
    # Strong bearish (-0.4 to -0.8)
    "missed expectations": -0.7, "earnings miss": -0.7, "revenue miss": -0.65,
    "guidance cut": -0.65, "lowered guidance": -0.65, "profit warning": -0.7,
    "downgrade": -0.55, "underperform": -0.5, "sell rating": -0.55,
    "price target cut": -0.55, "layoffs": -0.5, "mass layoffs": -0.65,
    "bankruptcy": -0.85, "default": -0.8, "recession": -0.6,
    "rate hike": -0.45, "interest rate increase": -0.45, "tariff": -0.4,
    "sanctions": -0.55, "investigation": -0.5, "sec probe": -0.65,
    "fraud": -0.75, "bearish": -0.5, "bear market": -0.55, "correction": -0.4,
    "sell-off": -0.5, "plunge": -0.55, "crash": -0.65, "tumbles": -0.45,
    "slumps": -0.45, "drops": -0.35, "falls": -0.3, "declines": -0.3,
    "loss widens": -0.6, "net loss": -0.55, "cash burn": -0.5,
    "debt": -0.25, "debt crisis": -0.6, "credit downgrade": -0.65,
    "inflation": -0.35, "stagflation": -0.55, "contraction": -0.4,
    "trade war": -0.5, "supply chain disruption": -0.4, "recall": -0.5,
}


# ── Emotion Lexicons ───────────────────────────────────────────────────────────
_FEAR_WORDS: set = {
    "crash", "collapse", "panic", "plunge", "fear", "terror", "risk", "danger",
    "warning", "alert", "crisis", "default", "bankruptcy", "recession", "disaster",
    "catastrophe", "meltdown", "selloff", "sell-off", "dump", "disaster",
    "uncertainty", "volatility", "shock", "turmoil", "rout", "slump",
}
_GREED_WORDS: set = {
    "moon", "lambo", "rocket", "diamond", "hands", "hodl", "fomo", "yolo",
    "all-in", "buy the dip", "bull", "surge", "soar", "rally", "breakout",
    "all time high", "ath", "profit", "gain", "returns", "upside", "bullish",
    "growth", "expansion", "opportunity", "beat", "outperform", "upgrade",
}
_UNCERTAINTY_WORDS: set = {
    "uncertain", "unclear", "wait", "watch", "unclear", "mixed", "hesitant",
    "cautious", "concern", "worry", "question", "doubt", "maybe", "possibly",
    "potential", "could", "might", "if", "unclear", "ambiguous", "undecided",
    "neutral", "flat", "sideways", "range", "consolidation",
}
_EXCITEMENT_WORDS: set = {
    "amazing", "incredible", "massive", "huge", "massive", "best", "greatest",
    "epic", "wild", "insane", "unbelievable", "shocking", "explosive", "launch",
    "announce", "reveal", "ipo", "merger", "acquisition", "deal", "contract",
    "partnership", "breakthrough", "innovation", "record",
}

# Sarcasm/Hype patterns
import re as _re
_HYPE_CAPS_RATIO    = 0.40   # > 40% uppercase chars = hype
_HYPE_PUNCT_RE      = _re.compile(r'[!?]{2,}')    # !! or ?? or !? patterns
_HYPE_EMOJI_RE      = _re.compile(
    r'[\U0001F680-\U0001F6FF\U0001F300-\U0001F5FF\U0001F900-\U0001F9FF'
    r'\U0001FA00-\U0001FA7F\u2600-\u26FF]+'
)
_SARCASM_PATTERNS   = [
    _re.compile(r'\byeah right\b', _re.I),
    _re.compile(r'\bsure sure\b',  _re.I),
    _re.compile(r'\bnot at all\b', _re.I),
    _re.compile(r'absolutely not', _re.I),
    _re.compile(r'\boh really\b',  _re.I),
    _re.compile(r'\bwhat could go wrong\b', _re.I),
    _re.compile(r"\b(great|fine|perfect)\b.*\b(not|never)\b", _re.I),
    _re.compile(r"/s$"),   # Reddit sarcasm marker
]
_NEGATION_POSITIVES = [
    ("not great", -0.3), ("not good", -0.4), ("not bullish", -0.5),
    ("nothing to celebrate", -0.4), ("far from perfect", -0.3),
]


def _apply_financial_lexicon(text_lower: str) -> float:
    """Score text against the financial lexicon. Returns adjustment in [-0.5, +0.5]."""
    score = 0.0
    for term, weight in _FIN_LEXICON.items():
        if term in text_lower:
            score += weight
    return max(-0.5, min(0.5, score * 0.5))


def detect_emotion(text: str) -> Dict:
    """
    Classify the dominant emotion in text using lexicon matching.

    Returns:
        {
            fear:        float [0, 1],
            greed:       float [0, 1],
            uncertainty: float [0, 1],
            excitement:  float [0, 1],
            dominant:    str  ("fear" | "greed" | "uncertainty" | "excitement" | "neutral")
        }
    """
    if not text or not text.strip():
        return {"fear": 0.0, "greed": 0.0, "uncertainty": 0.0, "excitement": 0.0, "dominant": "neutral"}

    words = set(text.lower().split())
    n = max(len(words), 1)

    fear_score        = min(1.0, len(words & _FEAR_WORDS)        / n * 8)
    greed_score       = min(1.0, len(words & _GREED_WORDS)       / n * 8)
    uncertainty_score = min(1.0, len(words & _UNCERTAINTY_WORDS) / n * 8)
    excitement_score  = min(1.0, len(words & _EXCITEMENT_WORDS)  / n * 8)

    scores = {
        "fear":        round(fear_score,        3),
        "greed":       round(greed_score,       3),
        "uncertainty": round(uncertainty_score, 3),
        "excitement":  round(excitement_score,  3),
    }
    dominant = max(scores, key=scores.get) if max(scores.values()) > 0.05 else "neutral"
    scores["dominant"] = dominant
    return scores


def _analyze_aspects(text_lower: str, base_sentiment: float) -> Dict:
    """
    Aspect-Based Sentiment Analysis (ABSA) for TSLA and EVs.
    Routes the base sentiment towards specific aspects mentioned.
    """
    aspects = {
        "earnings": 0.0,
        "delivery": 0.0,
        "robotaxi": 0.0,
        "management": 0.0,
        "macro": 0.0
    }
    
    if any(k in text_lower for k in ["earnings", "revenue", "profit", "eps", "margin", "guidance"]):
        aspects["earnings"] = base_sentiment
    if any(k in text_lower for k in ["deliveries", "production", "shipped", "sales", "china demand"]):
        aspects["delivery"] = base_sentiment
    if any(k in text_lower for k in ["robotaxi", "fsd", "autonomous", "AI", "autopilot", "cybercab", "optimus"]):
        aspects["robotaxi"] = base_sentiment
    if any(k in text_lower for k in ["musk", "elon", "management", "x", "twitter", "board"]):
        aspects["management"] = base_sentiment
    if any(k in text_lower for k in ["tariff", "fed", "rate", "macro", "china rate", "subsidy", "biden", "trump"]):
        aspects["macro"] = base_sentiment
        
    return aspects


def detect_hype_sarcasm(text: str) -> Dict:
    """
    Detect hype and sarcasm patterns.

    Returns:
        {
            hype_score:   float [0, 1],
            sarcasm_flag: bool,
            weight_multiplier: float  (1.0 normal; 0.5 if sarcastic)
        }
    """
    if not text or len(text) < 5:
        return {"hype_score": 0.0, "sarcasm_flag": False, "weight_multiplier": 1.0}

    # ── Hype signals ─────────────────────────────────────────────────────────
    letters = [c for c in text if c.isalpha()]
    caps_ratio   = sum(1 for c in letters if c.isupper()) / max(len(letters), 1)
    punct_hits   = len(_HYPE_PUNCT_RE.findall(text))
    emoji_hits   = len(_HYPE_EMOJI_RE.findall(text))
    text_lower   = text.lower()
    # Word-level hype: all-caps words
    allcaps_words = sum(1 for w in text.split() if len(w) > 2 and w.isupper())

    hype_score = min(1.0,
        caps_ratio * 0.4 +
        min(punct_hits, 3) * 0.15 +
        min(emoji_hits, 3) * 0.10 +
        min(allcaps_words, 5) * 0.05
    )

    # ── Sarcasm signals ───────────────────────────────────────────────────────
    sarcasm_flag = any(p.search(text) for p in _SARCASM_PATTERNS)
    if not sarcasm_flag:
        for phrase, _ in _NEGATION_POSITIVES:
            if phrase in text_lower:
                sarcasm_flag = True
                break

    weight_multiplier = 0.5 if sarcasm_flag else 1.0

    return {
        "hype_score":        round(float(hype_score), 3),
        "sarcasm_flag":      bool(sarcasm_flag),
        "weight_multiplier": weight_multiplier,
    }


def analyze_sentiment(text: str, use_finbert: bool = True) -> Dict:
    """
    Analyze sentiment of a single text string.

    Returns:
        {
            vader_score, textblob_score, composite_score, label,
            has_high_impact, finbert_score (if available),
            risk_tier, is_market_moving, vader_detail
        }
    """
    if not text or not text.strip():
        return _neutral_result()

    text_lower = text.lower()

    # ── VADER ─────────────────────────────────────────────────────────────────
    vader_scores = _vader.polarity_scores(text)
    vader_compound = vader_scores["compound"]

    # ── TextBlob ──────────────────────────────────────────────────────────────
    blob = TextBlob(text)
    tb_polarity = blob.sentiment.polarity

    # ── FinBERT (local pipeline OR zero-RAM HF Inference API when HF_TOKEN set) ─
    finbert_score = None
    if use_finbert:
        if should_use_local_finbert():
            fb = _get_finbert()
            if fb is not None:
                try:
                    result = fb(text[:512])[0]
                    label = result["label"].lower()
                    conf = result["score"]
                    finbert_score = conf if label == "positive" else (-conf if label == "negative" else 0.0)
                except Exception:
                    finbert_score = None
        elif _finbert_mode() != "off":
            finbert_score = _score_finbert_api(text)

    # ── Composite ─────────────────────────────────────────────────────────────
    if finbert_score is not None:
        # VADER 35% + TextBlob 25% + FinBERT 40%
        composite = round(
            vader_compound * 0.35 + tb_polarity * 0.25 + finbert_score * 0.40,
            4
        )
        model_used = "finbert"
    else:
        # Enhanced fallback: VADER 50% + TextBlob 25% + Financial Lexicon 25%
        fin_lex_score = _apply_financial_lexicon(text_lower)
        composite = round(
            vader_compound * 0.50 + tb_polarity * 0.25 + fin_lex_score * 0.25,
            4
        )
        model_used = "vader_textblob_finlex"

    # ── Keyword adjustments ───────────────────────────────────────────────────
    words = set(text_lower.split())
    has_high_impact = bool(words & _HIGH_IMPACT)
    booster_count = len(words & _BOOSTERS)
    dampener_count = len(words & _DAMPENERS)
    keyword_adj = (booster_count - dampener_count) * 0.05
    composite = round(max(-1.0, min(1.0, composite + keyword_adj)), 4)

    # ── Risk tier ─────────────────────────────────────────────────────────────
    risk_tier = _compute_risk_tier(text_lower, composite)

    # ── Market-moving filter ──────────────────────────────────────────────────
    is_market_moving = bool(words & _MARKET_MOVING_KEYWORDS) or risk_tier in ("HIGH", "CRITICAL")

    result = {
        "vader_score": round(vader_compound, 4),
        "textblob_score": round(tb_polarity, 4),
        "composite_score": composite,
        "label": _score_to_label(composite),
        "has_high_impact": has_high_impact,
        "risk_tier": risk_tier,
        "is_market_moving": is_market_moving,
        "vader_detail": {
            "pos": vader_scores["pos"],
            "neg": vader_scores["neg"],
            "neu": vader_scores["neu"],
        },
    }
    if finbert_score is not None:
        result["finbert_score"] = round(finbert_score, 4)
    result["model"] = model_used

    # ── v3: Emotion + Hype/Sarcasm ────────────────────────────────────────────
    result["emotion"]  = detect_emotion(text)
    hs = detect_hype_sarcasm(text)
    result["hype_score"]        = hs["hype_score"]
    result["sarcasm_flag"]      = hs["sarcasm_flag"]
    result["weight_multiplier"] = hs["weight_multiplier"]

    # Apply sarcasm damping to composite score
    if hs["sarcasm_flag"]:
        dampened = round(composite * 0.5, 4)
        result["composite_score"] = dampened
        result["label"]           = _score_to_label(dampened)

    # ── v4: Aspect-Based Sentiment Analysis (ABSA) ────────────────────────────
    result["absa"] = _analyze_aspects(text_lower, result["composite_score"])

    return result


def batch_analyze(posts: List[Dict]) -> List[Dict]:
    """
    Analyze sentiment for a list of post dicts.
    Uses FinBERT only once per batch for efficiency (lazy init).
    """
    results = []
    for post in posts:
        text = post.get("text", post.get("content", post.get("title", "")))
        sentiment = analyze_sentiment(text)
        results.append({**post, "sentiment": sentiment})
    return results


def compute_noise_ratio(posts: List[Dict]) -> float:
    """
    Compute the fraction of posts that are NOT market-moving (noise).
    Returns 0.0 (all signal) to 1.0 (all noise).
    """
    if not posts:
        return 0.5
    noise_count = sum(1 for p in posts if not p.get("sentiment", {}).get("is_market_moving", False))
    return round(noise_count / len(posts), 4)


def _compute_risk_tier(text_lower: str, composite: float) -> str:
    if any(kw in text_lower for kw in _CRITICAL_KEYWORDS):
        return "CRITICAL"
    if any(kw in text_lower for kw in _HIGH_KEYWORDS):
        return "HIGH"
    if abs(composite) > 0.4 or any(kw in text_lower for kw in _HIGH_IMPACT):
        return "MEDIUM"
    return "LOW"


def _score_to_label(score: float) -> str:
    if score >= 0.15:
        return "POSITIVE"
    elif score <= -0.15:
        return "NEGATIVE"
    return "NEUTRAL"


def _neutral_result() -> Dict:
    return {
        "vader_score": 0.0,
        "textblob_score": 0.0,
        "composite_score": 0.0,
        "label": "NEUTRAL",
        "has_high_impact": False,
        "risk_tier": "LOW",
        "is_market_moving": False,
        "model": "vader_textblob",
        "vader_detail": {"pos": 0, "neg": 0, "neu": 1},
    }
