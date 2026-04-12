"""
Ultimatum Detector — Layer 2 NLP Intelligence Engine
Detects "If/Then" ultimatum language used by Defense OEMs, World Leaders,
and High-Impact geopolitical accounts that historically move markets.

Returns:
    ultimatum_score (float 0-1): probability this post contains an ultimatum
    ultimatum_detected (bool): threshold-based binary flag
    patterns_matched (list): which pattern categories matched
    severity (str): NONE | LOW | MEDIUM | HIGH | CRITICAL
"""

import re
from typing import Dict, List, Tuple


# ── Pattern Libraries ─────────────────────────────────────────────────────────

# Core "If/Then" threat constructs
_IF_THEN_PATTERNS = [
    r"\bif\b.{0,80}\b(then|will|shall|would)\b",
    r"\bunless\b.{0,60}\b(will|shall|must|force|impose)\b",
    r"\bfail(ure|ing)? to\b.{0,60}\b(result|trigger|lead|force|cause)\b",
    r"\b(impose|place|put)\b.{0,40}\b(tariff|sanction|ban|embargo|restriction)\b",
    r"\b(withdraw|pull|exit|leave)\b.{0,40}\b(deal|agreement|treaty|alliance|accord)\b",
    r"\b(military|armed|force|naval|strike|attack)\b.{0,50}\b(option|action|response|ready|prepared)\b",
]

# Geopolitical escalation language
_GEOPOLITICAL_PATTERNS = [
    r"\b(sanction|sanctions|embargo|blockade)\b",
    r"\b(tariff|trade war|trade barrier|import duty)\b",
    r"\b(military action|armed conflict|war|invasion|strike)\b",
    r"\b(nuclear|missile|weapon|defense contract|arms deal)\b",
    r"\b(treaty|alliance|NATO|OPEC|UN resolution)\b",
    r"\b(nationaliz|expropri|seiz).{0,20}\b(asset|oil|mine|resource)\b",
]

# Defense & energy sector-specific triggers
_DEFENSE_ENERGY_PATTERNS = [
    r"\b(defense contract|pentagon|DARPA|Lockheed|Raytheon|Boeing|Northrop)\b",
    r"\b(oil field|drilling|pipeline|LNG|crude|OPEC cut|production cut)\b",
    r"\b(F-35|fighter jet|submarine|destroyer|aircraft carrier|drone strike)\b",
    r"\b(supply chain disruption|chip ban|semiconductor export|technology restriction)\b",
]

# Central bank & regulatory ultimatums
_MONETARY_PATTERNS = [
    r"\b(rate hike|rate cut|quantitative|tapering|emergency meeting)\b",
    r"\b(default|debt ceiling|fiscal cliff|government shutdown)\b",
    r"\b(interest rate|fed funds|basis point|bps)\b.{0,40}\b(raise|cut|hike|slash)\b",
    r"\b(SEC investigation|DOJ probe|antitrust|class action|fine|penalty)\b",
]

# Severity modifiers
_HIGH_SEVERITY_SIGNALS = [
    r"\b(immediately|immediately|within \d+ (hour|day|week))\b",
    r"\b(ultimatum|deadline|final warning|last chance|red line)\b",
    r"\b(will not hesitate|prepared to act|all options|swift response)\b",
]

# Authority source keywords for high-impact accounts
_WORLD_LEADER_KEYWORDS = [
    "president", "prime minister", "chancellor", "secretary of state",
    "minister of defense", "pentagon", "white house", "kremlin",
    "state council", "bundeswehr", "ministry",
]

_DEFENSE_OEM_KEYWORDS = [
    "lockheed martin", "raytheon", "boeing defense", "northrop grumman",
    "general dynamics", "bae systems", "l3harris", "leidos",
    "thales", "rheinmetall", "saab", "dassault",
]


def detect_ultimatum(text: str, source: str = "", author: str = "") -> Dict:
    """
    Analyze a single text for ultimatum / geopolitical threat language.

    Args:
        text: Post/news text content
        source: Source domain or platform
        author: Author name or handle

    Returns:
        {
            ultimatum_score: float 0-1,
            ultimatum_detected: bool,
            patterns_matched: List[str],
            severity: str,
            high_impact_source: bool,
        }
    """
    if not text or not text.strip():
        return _null_result()

    text_lower = text.lower()
    combined = f"{text_lower} {source.lower()} {author.lower()}"

    matched_categories = []
    score = 0.0

    # ── Pattern matching ─────────────────────────────────────────────────────
    if_then_hits = sum(1 for p in _IF_THEN_PATTERNS if re.search(p, text_lower, re.IGNORECASE))
    if if_then_hits > 0:
        matched_categories.append("if_then_construct")
        score += 0.25 * min(if_then_hits, 2)

    geo_hits = sum(1 for p in _GEOPOLITICAL_PATTERNS if re.search(p, text_lower, re.IGNORECASE))
    if geo_hits > 0:
        matched_categories.append("geopolitical_escalation")
        score += 0.20 * min(geo_hits, 3)

    defense_hits = sum(1 for p in _DEFENSE_ENERGY_PATTERNS if re.search(p, text_lower, re.IGNORECASE))
    if defense_hits > 0:
        matched_categories.append("defense_energy_trigger")
        score += 0.15 * min(defense_hits, 2)

    monetary_hits = sum(1 for p in _MONETARY_PATTERNS if re.search(p, text_lower, re.IGNORECASE))
    if monetary_hits > 0:
        matched_categories.append("monetary_regulatory")
        score += 0.10 * min(monetary_hits, 2)

    severity_hits = sum(1 for p in _HIGH_SEVERITY_SIGNALS if re.search(p, text_lower, re.IGNORECASE))
    if severity_hits > 0:
        matched_categories.append("high_severity_signal")
        score += 0.15 * min(severity_hits, 2)

    # ── High-impact source multiplier ─────────────────────────────────────────
    is_high_impact = (
        any(kw in combined for kw in _WORLD_LEADER_KEYWORDS) or
        any(kw in combined for kw in _DEFENSE_OEM_KEYWORDS)
    )
    if is_high_impact:
        score *= 1.40  # 40% boost for high-impact source

    score = round(min(1.0, score), 4)
    ultimatum_detected = score >= 0.35

    severity = _score_to_severity(score)

    return {
        "ultimatum_score": score,
        "ultimatum_detected": ultimatum_detected,
        "patterns_matched": matched_categories,
        "severity": severity,
        "high_impact_source": is_high_impact,
    }


def batch_detect(posts: List[Dict]) -> List[Dict]:
    """
    Run ultimatum detection on a list of posts.
    Enriches each post with 'ultimatum' key.
    """
    results = []
    for post in posts:
        text = post.get("text", post.get("content", post.get("title", "")))
        source = post.get("source", post.get("author", ""))
        ultimatum = detect_ultimatum(text, source=source)
        results.append({**post, "ultimatum": ultimatum})
    return results


def get_aggregate_ultimatum_score(posts: List[Dict]) -> Dict:
    """
    Aggregate ultimatum signal across multiple posts.
    Returns the max score, count of detected ultimatums, and severity distribution.
    """
    if not posts:
        return {"max_score": 0.0, "detected_count": 0, "severity_distribution": {}}

    ultimatums = [p.get("ultimatum", {}) for p in posts if p.get("ultimatum")]
    if not ultimatums:
        # Run detection if not already done
        enriched = batch_detect(posts)
        ultimatums = [p.get("ultimatum", {}) for p in enriched]

    scores = [u.get("ultimatum_score", 0) for u in ultimatums]
    detected = [u for u in ultimatums if u.get("ultimatum_detected")]

    severity_dist = {}
    for u in ultimatums:
        sev = u.get("severity", "NONE")
        severity_dist[sev] = severity_dist.get(sev, 0) + 1

    return {
        "max_score": round(max(scores), 4) if scores else 0.0,
        "avg_score": round(sum(scores) / len(scores), 4) if scores else 0.0,
        "detected_count": len(detected),
        "severity_distribution": severity_dist,
        "top_severity": _top_severity(severity_dist),
    }


def _score_to_severity(score: float) -> str:
    if score >= 0.75:
        return "CRITICAL"
    elif score >= 0.50:
        return "HIGH"
    elif score >= 0.35:
        return "MEDIUM"
    elif score >= 0.15:
        return "LOW"
    return "NONE"


def _top_severity(dist: Dict) -> str:
    order = ["CRITICAL", "HIGH", "MEDIUM", "LOW", "NONE"]
    for sev in order:
        if dist.get(sev, 0) > 0:
            return sev
    return "NONE"


def _null_result() -> Dict:
    return {
        "ultimatum_score": 0.0,
        "ultimatum_detected": False,
        "patterns_matched": [],
        "severity": "NONE",
        "high_impact_source": False,
    }
