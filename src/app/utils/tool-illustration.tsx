// Small spot illustrations for the four public tools. All strokes inherit the site palette.
function CalendarArt() {
  return (
    <g transform="rotate(-7 80 50)">
      <path d="M43 26h79l11 54H57Z" fill="currentColor" />
      <path d="M43 26h77l-9 55H33Z" fill="hsl(var(--background))" />
      <path d="M43 26h77l-2 13H41Z" className="fill-brand" />
      {[57, 78, 99].map(x => (
        <path key={x} d={`M${x} 30q-3-16 4-14q5 1 4 8`} strokeWidth="3" />
      ))}
      {[0, 1, 2].map(row =>
        [0, 1, 2, 3, 4].map(col => (
          <path
            key={row + "-" + col}
            d={`M${49 + 13 * col - row * 2} ${49 + 11 * row}h3`}
            strokeWidth="3"
          />
        )),
      )}
      <circle cx="88" cy="60" r="8" className="fill-brand stroke-brand" />
      <path d="m84 60 3 3 5-6" stroke="hsl(var(--background))" />
    </g>
  );
}

function BooksArt() {
  return (
    <g>
      <path d="M26 81h112" />
      <path d="M33 81V28h15v53m3 0V19h19v62" fill="hsl(var(--background))" />
      <path d="M33 36h15m-15 4h15m-15 31h15M51 26h19m-19 44h19m-19 4h19" />
      <path d="M60 38v19" strokeWidth="4" />
      <path d="M73 35h14v46H73Z" fill="currentColor" />
      <path d="M77 44h6m-6 4h6" stroke="hsl(var(--background))" />
      <g transform="rotate(-19 122 81)">
        <path d="M106 21h17v60h-17Z" className="fill-brand" />
        <path d="M106 29h17m-17 43h17m-17-4h17" />
      </g>
    </g>
  );
}

function ChatArt() {
  return (
    <g>
      <path
        d="M69 37h50q14 0 14 14v9q0 10-10 12l4 11-20-10H69q-12 0-12-13V49q0-12 12-12"
        fill="currentColor"
      />
      <path
        d="M36 19h51q16 0 16 16v9q0 15-15 15H57L33 72l5-13q-15-2-15-15V33q0-14 13-14Z"
        fill="hsl(var(--background))"
      />
      {[46, 63, 80].map(x => (
        <circle key={x} cx={x} cy="39" r="4" className="fill-brand stroke-brand" />
      ))}
      <path d="M115 25l4-9m3 13 10-4" />
    </g>
  );
}

function RouteArt() {
  return (
    <g>
      <circle cx="96" cy="32" r="18" className="fill-brand stroke-none" />
      <path d="m15 78 35-46 16 18 13-15 35 43Z" fill="hsl(var(--background))" />
      <path d="m17 78 33-46-2 19 8-3-11 21 34-34-5 16 8-3-8 18 39 12Z" fill="currentColor" />
      <path
        d="M27 78c29-18 49 14 69-6s11-24 37-30"
        className="stroke-brand"
        strokeDasharray="3 5"
        strokeWidth="3"
      />
      <circle cx="132" cy="42" r="5" className="fill-brand" />
      <circle cx="25" cy="78" r="4" fill="hsl(var(--background))" />
    </g>
  );
}

const art = { calendar: CalendarArt, reading: BooksArt, assistant: ChatArt, timeline: RouteArt };

export function ToolIllustration({ name }: { name: keyof typeof art }) {
  const Drawing = art[name];
  return (
    <svg
      aria-hidden
      viewBox="0 0 160 100"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-auto w-20 shrink-0 motion-safe:transition-transform motion-safe:group-hover:-translate-y-1 sm:w-32"
    >
      <Drawing />
    </svg>
  );
}
