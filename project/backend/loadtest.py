"""Load and soak test against a running backend.

  python loadtest.py                      # 3,000 requests, 50 at a time
  python loadtest.py --requests 30000 --pid <uvicorn pid>   # soak: also reports memory growth (Linux)

Start the server first, with DATA_FILE= and LOGIN_MAX_FAILURES=100000 so the run does not touch your data or hit the throttle.
"""
import argparse
import asyncio
import statistics
import time

import httpx

PATHS = ["/api/resources", "/api/recommendations", "/api/dashboard/overview", "/api/analytics/cost-metrics?days=30",
         "/api/alerts", "/api/executions", "/api/analytics/optimization-impact", "/health"]


def rss_mb(pid):
    for line in open(f"/proc/{pid}/status"):
        if line.startswith("VmRSS"):
            return int(line.split()[1]) / 1024


async def main(a):
    async with httpx.AsyncClient(base_url=a.url, timeout=30, limits=httpx.Limits(max_connections=a.concurrency)) as c:
        tok = (await c.post("/api/auth/login", json={"email": "admin@company.com", "password": "password123"})).json()["access_token"]
        h = {"Authorization": f"Bearer {tok}"}
        sem, lat, codes = asyncio.Semaphore(a.concurrency), [], {}
        before = rss_mb(a.pid) if a.pid else None

        async def one(i):
            async with sem:
                t = time.perf_counter()
                try:
                    code = (await c.get(PATHS[i % len(PATHS)], headers=h)).status_code
                except httpx.HTTPError as e:
                    code = type(e).__name__
                lat.append(time.perf_counter() - t)
                codes[code] = codes.get(code, 0) + 1

        t0 = time.perf_counter()
        await asyncio.gather(*(one(i) for i in range(a.requests)))
        wall = time.perf_counter() - t0
    lat.sort()
    pct = lambda p: lat[min(len(lat) - 1, int(len(lat) * p))] * 1000
    print(f"requests {a.requests}  concurrency {a.concurrency}  time {wall:.1f}s  throughput {a.requests / wall:.0f} req/s")
    print(f"latency ms: median {statistics.median(lat) * 1000:.1f}  p95 {pct(0.95):.1f}  p99 {pct(0.99):.1f}  max {lat[-1] * 1000:.1f}")
    print(f"status codes: {codes}")
    if a.pid:
        print(f"memory: {before:.0f} MB -> {rss_mb(a.pid):.0f} MB")


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--url", default="http://127.0.0.1:8000")
    p.add_argument("--requests", type=int, default=3000)
    p.add_argument("--concurrency", type=int, default=50)
    p.add_argument("--pid", type=int)
    asyncio.run(main(p.parse_args()))
