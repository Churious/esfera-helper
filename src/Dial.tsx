// A diagram of tick labels, not a barrel angle or a predicted trajectory.
export function Dial({
  tick,
  direction,
}: {
  tick?: string | null;
  direction?: number;
}) {
  const [major, minor] = (tick || "0-0").split("-").map(Number);
  const step = (major - 1) * 4 + minor;
  return (
    <svg
      className="dial"
      role="img"
      aria-label={tick ? "조준 눈금 " + tick : "조준 눈금 구간"}
      viewBox="0 0 226 186"
    >
      <defs>
        <radialGradient id="fan" cx="0" cy="1" r="1">
          <stop stopColor="#ffd07b" stopOpacity=".14" />
          <stop offset="1" stopColor="#ffc167" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g transform="translate(35 164)">
        <path
          d="M0 0V-138A138 138 0 0 1 138 0Z"
          fill="url(#fan)"
          stroke="#41475a"
        />
        {[50, 90, 120].map((r) => (
          <path
            key={r}
            d={"M0 -" + r + "A" + r + " " + r + " 0 0 1 " + r + " 0"}
            fill="none"
            stroke="#353c51"
            strokeDasharray={r === 120 ? "" : "3 4"}
          />
        ))}
        {Array.from({ length: 24 }, (_, i) => (
          <path
            key={i}
            d="M0 -130L8.1 -129.75"
            transform={"rotate(" + i * 3.75 + ")"}
            stroke={Math.floor(i / 4) === major - 1 ? "#ffc15e" : "#47516a"}
            strokeWidth="12"
          />
        ))}
        {Array.from({ length: 7 }, (_, i) => (
          <g key={i} transform={"rotate(" + i * 15 + ")"}>
            <path d="M0 -15V-140" stroke="#69728b" strokeWidth="1" />
            {i < 6 && (
              <g transform="rotate(7.5) translate(0 -153)">
                <text
                  transform={"rotate(" + (-i * 15 - 7.5) + ")"}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize="13"
                  fontWeight="700"
                  fill={i === major - 1 ? "#ffcb73" : "#aab4ce"}
                >
                  {i + 1}
                </text>
              </g>
            )}
          </g>
        ))}
        {tick && (
          <g transform={"rotate(" + step * 3.75 + ")"}>
            <path d="M0 0V-144" stroke="#ffd37d" strokeWidth="3" />
            <path
              d="M0 -146L-8 -113L0 -119L8 -113Z"
              fill="#ffcf72"
              stroke="#fff2c9"
            />
            <circle cy="-131" r="3" fill="#fff" />
          </g>
        )}
        {direction != null && (
          <g transform={"rotate(" + (90 - direction) + ")"}>
            <path
              d="M0 0V-139"
              stroke="#26dcc5"
              strokeWidth="3"
              strokeDasharray="6 3"
            />
            <circle cy="-133" r="5" fill="#36e4ce" stroke="#173946" />
          </g>
        )}
        <circle r="10" stroke="#ffcd77" strokeWidth="3" fill="#1c2031" />
        <circle r="4" fill="#ffd47a" />
      </g>
    </svg>
  );
}
