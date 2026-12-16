// Isometric rack and signal traces, drawn on a 2:1 grid.
export function EmulatorArt() {
  return <svg className="rack" viewBox="0 0 340 160" fill="none" aria-hidden="true">
    <defs>
      <pattern id="dots" width="12" height="12" patternUnits="userSpaceOnUse">
        <circle cx="2" cy="2" r=".8" fill="currentColor" opacity=".32" />
      </pattern>
      <g id="unit" stroke="currentColor" strokeLinejoin="round">
        <path d="M-56 0v16L0 44V28z" fill="var(--selected)" />
        <path d="M56 0v16L0 44V28z" fill="var(--field)" />
        <path d="M-56 0 0-28 56 0 0 28z" fill="var(--panel)" />
        <path d="M-49 11l4 2m4 2 4 2m4 2 4 2" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M30 20l18-9m-18 5 18-9" opacity=".65" />
      </g>
    </defs>
    <path fill="url(#dots)" d="M0 0h340v160H0z" />
    <g stroke="currentColor" opacity=".45">
      <path d="M184 66 54 131H4m200-55-110 55v26m115-75 102 51h26M133 83 63 48H22m148 20L52 9m157 48 86-43h42m-90 51 42-21h30M136 91l-62 31H38" />
      {[ [54,131], [94,144], [311,133], [63,48], [84,25], [295,14], [319,44], [38,122] ].map(([x,y]) =>
        <circle key={x} cx={x} cy={y} r="3" fill="var(--panel)" />)}
    </g>
    <g transform="translate(188 46)">
      <use href="#unit" y="50" /><use href="#unit" y="25" /><use href="#unit" />
      <path d="M-4-7h18M-9-1H9M-14 5H4" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </g>
  </svg>;
}
