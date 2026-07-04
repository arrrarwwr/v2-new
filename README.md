# Options Edge App v10

A fresh app-style rebuild.

## Vercel Environment Variables

Required for options data:
MARKETDATA_TOKEN = your MarketData.app token

Required for real AI chat:
OPENAI_API_KEY = your OpenAI API key

Optional:
OPENAI_MODEL = gpt-5.5

If OPENAI_API_KEY is missing, the app uses a local fallback parser.

## Deploy

Upload the entire repo to GitHub, then import it into Vercel.

## Features

- AI chat-style options assistant
- Exact matches + relevant contracts
- Deal scanner
- Contract rater 1-100
- Options P/L calculator
- Better app UI
