import os, json, urllib.request

def main():
    token = os.environ['TELEGRAM_BOT_TOKEN']
    url = 'https://' + os.environ['PROJECT_REF'] + '.supabase.co/functions/v1/market-feed'
    payload = dict(url=url, secret_token=os.environ['TELEGRAM_WEBHOOK_SECRET'], allowed_updates=['channel_post','edited_channel_post'])
    try:
        req = urllib.request.Request('https://api.telegram.org/bot'+token+'/setWebhook', data=json.dumps(payload).encode(), headers={'Content-Type':'application/json'})
        with urllib.request.urlopen(req, timeout=30) as response:
            if not json.load(response).get('ok'): raise ValueError()
    except Exception:
        raise SystemExit('Webhook registration failed; check bot credentials and endpoint.') from None
    print('Webhook registered')
if __name__ == '__main__': main()
