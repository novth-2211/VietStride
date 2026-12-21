#!/usr/bin/env bash
# Khảo sát khả năng truy cập và điều khoản của nguồn (chạy tay trên GitHub Actions, IP ngoài Việt Nam).
# Chỉ đọc robots.txt và trang điều khoản; in mã trả về, các dòng robots liên quan và câu điều khoản có từ khóa về truy cập tự động.
UA="Mozilla/5.0 (compatible; VietStride-research/1.0; +https://vietstride.pages.dev)"
show() { local u="$1" pat="$2"; local code; code=$(curl -sL -m 20 -A "$UA" -o /tmp/p.html -w '%{http_code}' "$u"); echo "=== $u -> HTTP $code, $(wc -c </tmp/p.html) byte";
  if [ -n "$pat" ]; then sed -e 's/<[^>]*>/ /g' /tmp/p.html | tr -s ' \t' ' ' | grep -ioE ".{0,140}($pat).{0,140}" | head -8; fi; }
for u in https://www.cmegroup.com/robots.txt https://www.forexfactory.com/robots.txt https://www.investing.com/robots.txt https://tradingeconomics.com/robots.txt https://congbothongtin.ssc.gov.vn/robots.txt https://www.vsd.vn/robots.txt; do
  show "$u" "fedwatch|interest-rates|calendar|^user-agent: \*|disallow: /\$|disallow: /api|disallow: /ff_|crawl-delay"; done
show https://www.cmegroup.com/terms-of-use.html "automat|robot|scrap|spider|crawl|data mining|extract"
show https://www.cmegroup.com/market-data/market-data-api/fedwatch-api.html "fedwatch api|subscription|fee|price|trial|license"
show https://www.cmegroup.com/markets/interest-rates/cme-fedwatch-tool.html "fedwatch|probabilit"
show https://www.forexfactory.com/notices "automat|robot|scrap|spider|crawl|reproduc|commercial|data"
show https://nfs.faireconomy.media/ "terms|usage|license|forexfactory"
show "https://www.investing.com/about-us/terms-and-conditions" "automat|robot|scrap|spider|crawl|data mining|extract"
show https://tradingeconomics.com/terms-of-use.aspx "automat|robot|scrap|spider|crawl|data mining|extract|consensus"
show https://tradingeconomics.com/api/pricing.aspx "free|guest|price|calendar|forecast"
show https://www.atlantafed.org/cenfis/market-probability-tracker "download|xlsx|csv|update|sofr|options"
show https://congbothongtin.ssc.gov.vn/ "công bố|cong bo|disclosure"
show https://www.ssc.gov.vn/ "công bố thông tin|rss"
