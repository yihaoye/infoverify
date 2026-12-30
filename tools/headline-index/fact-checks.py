# Adds the fact checks of Data Commons (CC BY) in English to a list of headlines.
# Usage: python3 -I fact-checks.py data.json headlines.db   (a ClaimReview feed, 2.8 GB)
import json, re, sqlite3, sys, collections, gzip
feed, database = sys.argv[1:3]
COMMON = re.compile(r"\b(?:the|of|in|to|a|is|and|for|on|was|that|has|with|are|by|from)\b", re.I)
one = lambda value: (value[0] if value else {}) if isinstance(value, list) else value or {}
def items():
    lines = []
    for line in open(feed, encoding="utf-8"):
        if line == "    {\n": lines = []
        lines.append(line)
        if line in ("    },\n", "    }\n"):
            try: yield json.loads("".join(lines).rstrip().rstrip(","))
            except ValueError: pass
rows = []
for item in items():
    reviews = item.get("item") or []
    for review in reviews if isinstance(reviews, list) else [reviews]:
        claim, rating = review.get("claimReviewed"), one(review.get("reviewRating"))
        verdict = str(rating.get("alternateName") or "").strip()
        if not isinstance(claim, str) or not verdict or len(verdict) > 60 or len(claim) > 300: continue
        claim = re.sub(r"\s+", " ", claim).strip(" \"“”.")
        if not claim.isascii() and sum(c.isascii() for c in claim) < .95 * len(claim) or len(COMMON.findall(claim)) < 2 or not verdict.isascii(): continue
        url = str(review.get("url") or item.get("url"))
        rows.append((f"Fact check: \"{claim}\" - {verdict}", url, str(review.get("datePublished") or item.get("dateCreated"))[:10]))
site = lambda url: re.sub(r"^https?://(?:www\.)?", "", url).split("/")[0]
known = collections.Counter(site(row[1]) for row in rows)
rows = [row for row in dict.fromkeys(rows) if known[site(row[1])] >= 20 and re.fullmatch(r"20\d\d-\d\d-\d\d", row[2])]
print(len(rows), "fact checks,", round(len(gzip.compress("\n".join(row[0] + "\t" + row[1] for row in rows).encode())) / 1e6, 2), "MB", known.most_common(15))
connection = sqlite3.connect(database)
connection.executemany("INSERT INTO headlines (title, url, date) VALUES (?, ?, ?)", rows)
connection.commit()
