import type { ReactNode } from 'react'

/** Compact, local instrument marks. Watchlist symbols never go to a logo server. */
const marks: Record<string, { name: string; color: string; art: ReactNode }> = {
  AAPL: {
    name: 'Apple Inc.',
    color: '#f6f7fa',
    art: (
      <path
        fill="#101114"
        d="M17 3c.1 1.7-.7 3.2-1.7 4.3-1 1.2-2.6 2.1-4.2 2-.2-1.6.7-3.3 1.7-4.3C13.9 3.8 15.5 3 17 3ZM20.8 19.1c.5 1.2 1.6 2.2 2.7 2.6-.4 1.2-.9 2.3-1.7 3.4-1 1.4-2 2.9-3.8 2.9-1.4 0-2.2-1-4.2-1-1.8 0-2.8 1-4.2 1-1.6 0-2.9-1.7-3.8-3-2.1-3-4-8.5-1.9-12.3 1.3-2.1 3.2-3.4 5.6-3.4 1.7 0 3.2 1.1 4.4 1.1 1 0 3.1-1.3 5.1-1.2 2.1.1 3.8 1 4.8 2.6-3.7 2.1-3.8 5.5-3 7.3Z"
        transform="translate(2 0)"
      />
    ),
  },
  MSFT: {
    name: 'Microsoft',
    color: '#fff',
    art: (
      <g>
        <path fill="#f35325" d="M5 5h10v10H5z" />
        <path fill="#81bc06" d="M17 5h10v10H17z" />
        <path fill="#05a6f0" d="M5 17h10v10H5z" />
        <path fill="#ffba08" d="M17 17h10v10H17z" />
      </g>
    ),
  },
  NVDA: {
    name: 'NVIDIA',
    color: '#86c51b',
    art: (
      <path
        fill="#101804"
        fillRule="evenodd"
        d="M2 16c3.1-5 7.3-7.7 13.4-8V5h15v22h-15v-3.4C10 23.1 4.3 19.9 2 16Zm13.4-4.9c-4.2.2-7.3 1.9-9.8 4.8 2.5 3.1 6.4 5.1 9.8 5.3v-2c-2.5-.5-4.3-1.3-6-3.6 1.5-1.5 3.5-2.7 6-2.8v-1.7Zm0-3.1v3.1c4.4-.1 7.6 1.9 9.5 3.7-2.2 3.2-5.6 4.9-9.5 4.4v2c3.6.3 6.9-1 10.8-4.3l2.1 1.3c-4.9 5-8.9 6-12.9 5.4v-2.4 2.4V8Zm0 4.8v6.4l3.8-2.7-2.7-2.9-1.1 1.6v-2.4Zm.1-3.9v-1c6.9-.4 10.4 2.6 13.3 5.5l-2 1.4c-2.2-2.9-6.1-5.6-11.3-5.9Z"
      />
    ),
  },
  TSLA: {
    name: 'Tesla',
    color: '#e52638',
    art: (
      <path
        fill="white"
        d="M2.5 7.6A37 37 0 0 1 29.5 7.6l-.8 1.7A36 36 0 0 0 3.4 9.3zM4 10.4A33 33 0 0 1 14.3 8.3l1.7 2.2 1.7-2.2c3.6.2 7.2 1 10.3 2.1l-3.4 3.2c-1.1-1.2-3.2-1.8-5.3-2L16 29l-3.2-17.4c-2.3.3-4.2.8-5.5 2.1Z"
      />
    ),
  },
  GOOGL: {
    name: 'Alphabet',
    color: '#fff',
    art: (
      <g fill="none" strokeWidth="5.4">
        <path stroke="#ea4335" d="M6 11A11 11 0 0 1 23.8 8.3" />
        <path stroke="#fbbc05" d="M6.1 21.1A11 11 0 0 1 6.2 11" />
        <path stroke="#34a853" d="M6 20.9A11 11 0 0 0 24 24" />
        <path stroke="#4285f4" d="M23.2 24.4c3.1-2.6 3.6-5.8 3.5-8.2H16" />
      </g>
    ),
  },
  AMZN: {
    name: 'Amazon',
    color: '#fff',
    art: (
      <g>
        <path
          fill="#14181b"
          fillRule="evenodd"
          d="M7 9.7C7.7 4 13 3 16.2 3 21 3 23 5.5 23 9.6v6.3c0 2.5.9 3.1 1.9 4.2l-3.5 2.7c-1.1-.7-2.1-1.8-2.6-2.7-1.7 2-3.8 2.8-6.4 2.8C8.7 22.9 6 20.8 6 17c0-5.5 4.7-6.9 11.8-7.5V9c0-3.6-5.1-3.7-5.8 1.1Zm10.8 2.9c-4 .2-6 1.4-6 4.2 0 3.5 4.6 3.3 5.7-.5.4-1 .3-2.8.3-3.7Z"
        />
        <path d="M3 22.2q10 11 24 1-11 4.6-24-1ZM23 22.7l4.3-.1-1 4 3-5.4z" fill="#ff9900" />
      </g>
    ),
  },
  META: {
    name: 'Meta Platforms',
    color: '#fff',
    art: (
      <path
        d="M16 16C11 6 6 3 3 16c-3 11 5 14 10 5L19 11C24 4 28 11 29 18c1 10-6 10-10 3L16 16Z"
        stroke="#087bf5"
        strokeWidth="3.4"
        strokeLinejoin="round"
        fill="none"
      />
    ),
  },
  AMD: {
    name: 'AMD',
    color: '#101113',
    art: <path fill="#fff" d="M4 4h24v24l-7-7V11H11ZM4 28V17l7-7v11h11l-7 7z" />,
  },
  NFLX: {
    name: 'Netflix',
    color: '#202024',
    art: <path fill="#e50914" d="M8 3h6l5 14V3h6v26l-6-1-5-14v14l-6 1z" />,
  },
}

const palette = ['#385471', '#71436c', '#376053', '#7f4e33', '#514989', '#784453', '#2e5a61']
const getMark = (symbol: string) => marks[symbol === 'GOOG' ? 'GOOGL' : symbol]
// The names and drawings live in one registry.
// oxlint-disable-next-line react/only-export-components
export const companyName = (symbol: string) => getMark(symbol)?.name ?? ''

export function SymbolMark({ symbol, size = 36 }: { symbol: string; size?: number }) {
  const mark = getMark(symbol)
  const color =
    palette[Array.from(symbol).reduce((sum, s) => sum + s.charCodeAt(0), 0) % palette.length]
  return (
    <span
      className="symbol-mark"
      aria-hidden
      style={{
        width: size,
        height: size,
        fontSize: size * 0.36,
        background: mark?.color ?? color,
      }}
    >
      {mark ? (
        <svg viewBox="0 0 32 32" width="78%" height="78%">
          {mark.art}
        </svg>
      ) : (
        symbol.slice(0, 2)
      )}
    </span>
  )
}
