/** A formatted amount, large, with a smaller currency sign and fainter cents. */
export default function Money({ text, className = "" }: { text: string; className?: string }) {
  const parts = text.match(/^([^\d•-]*)(-?[\d,]+)(\.\d+)?$/);
  return (
    <span className={`amount font-bold ${className}`}>
      {parts ? (
        <>
          <span className="mr-0.5 align-[0.45em] text-[0.55em] opacity-65">{parts[1]}</span>
          {parts[2]}
          <span className="text-[0.55em] opacity-55">{parts[3]}</span>
        </>
      ) : (
        text
      )}
    </span>
  );
}
