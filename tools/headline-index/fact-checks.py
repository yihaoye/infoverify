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
        domain = re.sub(r"^https?://(?:www\.)?", "", url).split("/")[0]
        rows.append((f"Fact check: \"{claim}\" - {verdict}", url, domain, str(one(review.get("author")).get("name") or domain), str(review.get("datePublished") or item.get("dateCreated"))))
known = collections.Counter(row[2] for row in rows)
rows = [row for row in dict.fromkeys(rows) if known[row[2]] >= 20]
print(len(rows), "fact checks,", round(len(gzip.compress("\n".join(row[0] + "\t" + row[1] for row in rows).encode())) / 1e6, 2), "MB", known.most_common(15))
NUMBERS = {word: str(number) for number, word in enumerate("zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split())}
def words(text):
    text = re.sub(r"(\d),(?=\d{3}\b)", r"\1", text.lower())
    return " ".join(NUMBERS.get(word, word) for word in re.findall(r"\d+(?:\.\d+)?|\w+", re.sub(r"['’]s\b", "", text)))
connection = sqlite3.connect(database)
connection.executemany("INSERT INTO headlines VALUES (?, ?, ?, ?, ?, ?)", [(words(row[0]), *row) for row in rows])
connection.commit()
