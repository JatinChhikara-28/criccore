export default function CricketBall() {
  return (
    <svg viewBox="0 0 320 320" className="cricket-ball" aria-hidden="true">
      <defs>
        <radialGradient id="leather" cx=".3" cy=".22" r=".8">
          <stop stopColor="#fafbff"/><stop offset=".36" stopColor="#e1e8ff"/>
          <stop offset=".68" stopColor="#abbbee"/><stop offset=".94" stopColor="#4056b4"/>
          <stop offset="1" stopColor="#758bfc"/>
        </radialGradient>
        <filter id="grain">
          <feTurbulence baseFrequency=".47" numOctaves="3" stitchTiles="stitch"/>
          <feColorMatrix type="saturate" values="0"/>
        </filter>
        <clipPath id="edge"><circle cx="160" cy="160" r="144"/></clipPath>
      </defs>
      <g clipPath="url(#edge)">
        <circle cx="160" cy="160" r="144" fill="url(#leather)"/>
        <path d="M0 0h320v320H0z" filter="url(#grain)" opacity=".29" style={{mixBlendMode:"multiply"}}/>
        <g transform="rotate(37 160 160)" fill="none">
          <path d="M160 16C37 16 37 304 160 304" stroke="#293d8d" strokeWidth="5"/>
          {[-3,-2,-1,1,2,3].map(n => {
            const x = 37 + n * 10;
            const seam = "M160 16C" + x + " 16 " + x + " 304 160 304";
            return <g key={n} strokeLinecap="round" strokeDasharray="5 5">
              <path d={seam} stroke="#142c84" strokeWidth="4"/>
              <path d={seam} transform="translate(-.8 -1)" stroke="#668aff" strokeWidth="2"/>
            </g>;
          })}
        </g>
      </g>
    </svg>
  );
}
