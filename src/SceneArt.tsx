// Local vector compositions. No URLs, markup or executable paths come from a model.
const ink = '#102c42',
  paper = '#fff5db',
  peach = '#ff936f',
  mint = '#7fdfca'
export function SceneArt({ art }: { art: string }) {
  const talk = art === 'Interview',
    wallet = art === 'Wallet',
    split = art === 'Decision',
    phone = art === 'Message'
  return (
    <svg
      viewBox="0 0 340 106"
      className="sceneArt"
      role="img"
      aria-label={'Original illustration · ' + art}
    >
      <rect width="340" height="106" fill={talk || split ? '#ffa37e' : '#8ee3d0'} />
      <circle cx={talk ? 182 : 147} cy="62" r="84" fill={talk || split ? '#ffcf94' : '#b8f0df'} />
      <path d="M0 88 Q68 39 154 82 T340 49V106H0" fill={ink} opacity=".13" />
      <path d="M14 27V12H30M310 94H326V79" fill="none" stroke={ink} strokeWidth="2" />
      <g stroke={ink} strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round">
        {talk ? (
          <>
            {[0, 1].map((i) => (
              <g key={i} transform={i ? 'translate(340 0) scale(-1 1)' : ''}>
                <path d="M48 110Q60 69 99 69T149 110" fill={i ? mint : ink} />
                <path d="M86 67V51L116 32L123 54H117Q117 65 104 65V77Q96 87 86 76Z" fill={paper} />
                <path d="M86 60Q57 22 99 19T106 40Q90 38 86 60" fill={ink} />
                <path d="M165 93L145 73" strokeWidth="5" />
                <circle cx="142" cy="70" r="6" fill={ink} />
              </g>
            ))}
            <path d="M148 14H192V39H172L158 49V39H148Z" fill={paper} />
            <path d="M158 25H182" />
          </>
        ) : wallet ? (
          <>
            <g transform="rotate(-12 165 52)">
              <rect x="112" y="12" width="98" height="65" rx="7" fill={paper} />
              <path d="M114 28H209" strokeWidth="10" />
            </g>
            <rect x="97" y="43" width="138" height="54" rx="9" fill={peach} />
            <rect x="191" y="57" width="49" height="25" rx="9" fill={ink} />
            <circle cx="204" cy="69" r="6" fill={paper} />
            <circle cx="244" cy="27" r="18" fill={paper} />
            <path d="M236 27L242 33L253 20" />
          </>
        ) : phone ? (
          <>
            <g transform="rotate(-10 146 55)">
              <rect x="117" y="6" width="59" height="103" rx="11" fill={ink} />
              <rect x="122" y="12" width="49" height="87" rx="7" fill={paper} />
              <path d="M139 17H154" />
            </g>
            <path d="M156 24H251V65H184L163 80V65H156Z" fill={peach} />
            <path d="M169 40H234M169 49H213" />
            <path d="M98 36L84 32M104 23L94 12" />
          </>
        ) : split ? (
          <>
            <path d="M165 108V67L111 32M165 67L233 32" strokeWidth="9" fill="none" />
            <circle cx="106" cy="31" r="24" fill={paper} />
            <path d="M98 23L114 39M114 23L98 39" />
            <circle cx="235" cy="31" r="24" fill={mint} />
            <path d="M224 31L232 40L247 22" />
          </>
        ) : (
          <>
            <g transform="rotate(-7 150 50)">
              <rect x="101" y="13" width="106" height="85" fill={peach} />
              <rect x="110" y="8" width="103" height="84" fill={paper} />
              <path d="M124 24H157M124 38H196M124 50H188M124 62H147M124 74H162" />
            </g>
            {art === 'Records' ? (
              <path d="M91 62H146L155 72H227L215 104H101Z" fill={ink} />
            ) : (
              <>
                <path d="M220 67L249 92" strokeWidth="12" />
                <circle cx="194" cy="46" r="32" fill={mint} strokeWidth="6" />
                <path d="M178 44L191 56L211 35" strokeWidth="5" />
              </>
            )}
          </>
        )}
      </g>
    </svg>
  )
}
