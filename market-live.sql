-- Run once in Supabase SQL Editor. No existing tables are modified.
CREATE TABLE IF NOT EXISTS public.market_feed (
  metric text PRIMARY KEY CHECK (metric IN ('usd_cash_benghazi','usd_cash_tripoli','usd_check','eur_cash','gold18','gold21','gold24','gold_scrap','silver','usd_transfer')),
  price numeric NOT NULL CHECK (price > 0),
  source text NOT NULL,
  observed_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS public.market_feed_history (
  metric text NOT NULL REFERENCES public.market_feed(metric),
  price numeric NOT NULL CHECK (price > 0), source text NOT NULL,
  observed_at timestamptz NOT NULL, PRIMARY KEY(metric, observed_at)
);
ALTER TABLE public.market_feed ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.market_feed_history ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS market_feed_read ON public.market_feed;
CREATE POLICY market_feed_read ON public.market_feed FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS market_feed_history_read ON public.market_feed_history;
CREATE POLICY market_feed_history_read ON public.market_feed_history FOR SELECT TO anon, authenticated USING (true);
GRANT SELECT ON public.market_feed, public.market_feed_history TO anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.market_feed, public.market_feed_history FROM anon, authenticated;
CREATE OR REPLACE FUNCTION public.ingest_market_quote(m text, p numeric, s text, t timestamptz) RETURNS void LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
 INSERT INTO market_feed VALUES(m,p,s,t) ON CONFLICT(metric) DO UPDATE SET price=excluded.price, source=excluded.source, observed_at=excluded.observed_at WHERE market_feed.observed_at <= excluded.observed_at;
 INSERT INTO market_feed_history VALUES(m,p,s,t) ON CONFLICT(metric,observed_at) DO UPDATE SET price=excluded.price, source=excluded.source;
END; $$;
REVOKE ALL ON FUNCTION public.ingest_market_quote(text,numeric,text,timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ingest_market_quote(text,numeric,text,timestamptz) TO service_role;
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname='supabase_realtime' AND schemaname='public' AND tablename='market_feed') THEN ALTER PUBLICATION supabase_realtime ADD TABLE public.market_feed; END IF;
END $$;
-- Limit invalid or future observations and remove old history on ingestion.
CREATE OR REPLACE FUNCTION public.ingest_market_quote(m text,p numeric,s text,t timestamptz) RETURNS void LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
 IF p IS NULL OR p <= 0 OR p > 1000000 OR t IS NULL OR t > now()+interval '5 minutes' OR s IS NULL OR length(s)>120 THEN RAISE EXCEPTION 'invalid quote'; END IF;
 INSERT INTO market_feed VALUES(m,p,s,t) ON CONFLICT(metric) DO UPDATE SET price=excluded.price,source=excluded.source,observed_at=excluded.observed_at WHERE market_feed.observed_at <= excluded.observed_at;
 INSERT INTO market_feed_history VALUES(m,p,s,t) ON CONFLICT(metric,observed_at) DO UPDATE SET price=excluded.price,source=excluded.source;
 DELETE FROM market_feed_history WHERE observed_at < now()-interval '30 days';
END; $$;
