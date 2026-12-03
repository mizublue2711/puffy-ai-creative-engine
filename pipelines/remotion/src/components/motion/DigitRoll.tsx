import React from 'react';

export interface DigitRollProps {
  /** Animation progress 0.0 -> 1.0 */
  progress?: number;
  /** Target numeric value to display */
  value: number;
  /** Decimal places to format (default: 0) */
  decimals?: number;
  /** Height and size of digits in pixels (default: 36) */
  fontSize?: number;
  /** Primary text color */
  textColor?: string;
  /** Font family override */
  fontFamily?: string;
  /** Optional container class */
  className?: string;
  /** Optional container style */
  style?: React.CSSProperties;
}

/**
 * Pure deterministic easeOutExpo curve: 1 - 2^(-10 * t)
 */
function easeOutExpo(t: number): number {
  return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

interface SingleDigitColumnProps {
  char: string;
  progress: number;
  digitHeight: number;
  fontSize: number;
  textColor: string;
}

const SingleDigitColumn: React.FC<SingleDigitColumnProps> = ({
  char,
  progress,
  digitHeight,
  fontSize,
  textColor,
}) => {
  const isDigit = char >= '0' && char <= '9';
  if (!isDigit) {
    return (
      <span
        style={{
          display: 'inline-block',
          height: digitHeight,
          lineHeight: `${digitHeight}px`,
          fontSize,
          color: textColor,
        }}
      >
        {char}
      </span>
    );
  }

  const targetDigit = parseInt(char, 10);
  const eased = easeOutExpo(Math.min(1, Math.max(0, progress)));
  const offsetY = -(targetDigit * digitHeight * eased);

  return (
    <div
      style={{
        display: 'inline-block',
        position: 'relative',
        height: digitHeight,
        width: `${fontSize * 0.65}px`,
        overflow: 'hidden',
        verticalAlign: 'top',
      }}
    >
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          transform: `translateY(${offsetY}px)`,
          willChange: 'transform',
        }}
      >
        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((digit) => (
          <div
            key={digit}
            style={{
              height: digitHeight,
              lineHeight: `${digitHeight}px`,
              fontSize,
              textAlign: 'center',
              color: textColor,
            }}
          >
            {digit}
          </div>
        ))}
      </div>
    </div>
  );
};

/**
 * DigitRoll (Tier-1 Universal Primitive)
 * Mechanical ticker / odometer rolling digit effect driven purely by progress.
 * Zero external runtime dependencies, 100% pure deterministic math.
 */
export const DigitRoll: React.FC<DigitRollProps> = ({
  progress = 1,
  value,
  decimals = 0,
  fontSize = 36,
  textColor,
  fontFamily,
  className,
  style,
}) => {
  const digitHeight = fontSize * 1.25;
  const effectiveTextColor = textColor || 'var(--cap-text-primary, #ffffff)';
  const effectiveFontFamily = fontFamily || 'var(--cap-font-mono, monospace)';

  const formattedString = Number(value).toFixed(decimals);
  const characters = formattedString.split('');

  return (
    <div
      className={className}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        fontFamily: effectiveFontFamily,
        height: digitHeight,
        overflow: 'hidden',
        userSelect: 'none',
        ...style,
      }}
    >
      {characters.map((char, index) => (
        <SingleDigitColumn
          key={`${index}-${char}`}
          char={char}
          progress={progress}
          digitHeight={digitHeight}
          fontSize={fontSize}
          textColor={effectiveTextColor}
        />
      ))}
    </div>
  );
};

export default DigitRoll;
