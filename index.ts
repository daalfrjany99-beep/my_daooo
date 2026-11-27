import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { parseQuotes } from './parser.ts';
Deno.serve(async req => {
  const secret = Deno.env.get('TELEGRAM_WEBHOOK_SECRET');
  if (req.method !== 'POST' || !secret || req.headers.get('x-telegram-bot-api-secret-token') !== secret) return new Response('Unauthorized',{status:401});
  try {
    const body = await req.json();
    const post = body.channel_post ?? body.edited_channel_post;
    if (!post || String(post.chat.id) !== Deno.env.get('MARKET_CHANNEL_ID')) return new Response('Ignored');
    const source = String(post.chat.title ?? 'Telegram').slice(0,120);
    const stamp = new Date((post.edit_date ?? post.date)*1000).toISOString();
    const client = createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const quotes = parseQuotes(String(post.text ?? post.caption ?? ''));
    for (const [metric, price] of quotes) {
      const {error} = await client.rpc('ingest_market_quote',{m:metric,p:price,s:source,t:stamp});
      if(error) throw error;
    }
    return Response.json({accepted:quotes.length});
  } catch { return new Response('Processing failed',{status:500}); }
});
